import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const calendarVersion = /^1\.[1-9]\d\.[1-9]\d*$/;
const basicVersion = /^\d+\.\d+\.\d+$/;
const maxWindowsBuild = 65535;

const targets = {
  'x86_64-unknown-linux-gnu': ['linux-x64', { deb: '.deb', appimage: '.AppImage' }],
  'aarch64-unknown-linux-gnu': ['linux-arm64', { deb: '.deb', appimage: '.AppImage' }],
  'x86_64-apple-darwin': ['macos-x64', { dmg: '.dmg' }],
  'aarch64-apple-darwin': ['macos-arm64', { dmg: '.dmg' }],
  'x86_64-pc-windows-msvc': ['windows-x64', { nsis: '-setup.exe', msi: '.msi' }],
  'aarch64-pc-windows-msvc': ['windows-arm64', { nsis: '-setup.exe', msi: '.msi' }]
};

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}

export function nextVersion(refs, date = new Date()) {
  const yy = String(date.getUTCFullYear()).slice(-2);
  if (!/^[1-9]\d$/.test(yy)) throw new Error('UTC year cannot be expressed as a SemVer minor');
  const currentYear = new RegExp(`^refs/tags/v?1\\.${yy}\\.([1-9]\\d*)$`);
  let max = 0;
  for (const line of refs.split(/\r?\n/)) {
    const ref = line.split('\t')[1];
    const match = ref?.match(currentYear);
    if (!match) continue;
    const sequence = Number(match[1]);
    if (!Number.isSafeInteger(sequence) || sequence > maxWindowsBuild) {
      throw new Error('A release tag exceeds the Windows installer version limit');
    }
    max = Math.max(max, sequence);
  }
  if (max >= maxWindowsBuild) throw new Error('Windows installer version range exhausted');
  return `1.${yy}.${max + 1}`;
}

export function stampCargoVersion(content, sectionPattern, previous, version) {
  const matches = [...content.matchAll(sectionPattern)];
  if (matches.length !== 1) throw new Error('Expected exactly one WhoisDigger Cargo package');
  const [section] = matches[0];
  const found = section.match(/^version\s*=\s*"([^"]+)"\s*$/m);
  if (found?.[1] !== previous) throw new Error('WhoisDigger versions disagree before stamping');
  const updated = section.replace(/^(version\s*=\s*)"[^"]+"/m, `$1"${version}"`);
  return content.replace(section, () => updated);
}

function plan(candidatePath) {
  const commit = process.env.GITHUB_SHA ?? '';
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Expected a pinned GitHub commit');
  const message = execFileSync('git', ['show', '-s', '--format=%B', commit], { encoding: 'utf8' });
  const eligible =
    process.env.GITHUB_EVENT_NAME === 'push' &&
    process.env.GITHUB_REF === 'refs/heads/master' &&
    !message.includes('[skip release]');
  const refs = eligible
    ? execFileSync('git', ['ls-remote', '--tags', '--refs', 'origin'], { encoding: 'utf8' })
    : '';
  const version = eligible ? nextVersion(refs) : readJson('package.json').version;
  writeJson(candidatePath, { version, commit, eligible });
}

function apply(version) {
  if (!basicVersion.test(version)) throw new Error('Invalid build version');
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  const tauri = readJson('src-tauri/tauri.conf.json');
  const previous = pkg.version;
  if (
    lock.version !== previous ||
    lock.packages?.['']?.version !== previous ||
    tauri.version !== previous
  ) {
    throw new Error('WhoisDigger versions disagree before stamping');
  }
  const cargo = 'src-tauri/Cargo.toml';
  const cargoLock = 'src-tauri/Cargo.lock';
  const manifest = stampCargoVersion(
    readFileSync(cargo, 'utf8'),
    /^\[package\]\r?\n(?:(?!^\[)[\s\S])*/gm,
    previous,
    version
  );
  const resolved = stampCargoVersion(
    readFileSync(cargoLock, 'utf8'),
    /^\[\[package\]\]\r?\nname = "whoisdigger"\r?\nversion = "[^"]+"/gm,
    previous,
    version
  );
  if (version === previous) return;
  if (!calendarVersion.test(version) || Number(version.split('.')[2]) > maxWindowsBuild) {
    throw new Error('Expected a 1.YY.N installer version');
  }
  writeJson('package.json', { ...pkg, version });
  lock.version = lock.packages[''].version = version;
  writeJson('package-lock.json', lock);
  writeJson('src-tauri/tauri.conf.json', { ...tauri, version });
  writeFileSync(cargo, manifest);
  writeFileSync(cargoLock, resolved);
}

export function stage(target, version, bundleDir, outputDir) {
  if (!Object.hasOwn(targets, target) || !basicVersion.test(version)) {
    throw new Error('Unknown target or invalid build version');
  }
  const [platform, kinds] = targets[target];
  const assets = Object.entries(kinds).map(([directory, suffix]) => {
    const folder = join(bundleDir, directory);
    const candidates = readdirSync(folder).filter((name) => name.endsWith(suffix));
    if (candidates.length !== 1) throw new Error(`Expected one ${directory} package for ${target}`);
    const [name] = candidates;
    const delimiter = `${version}_`;
    if (!name.includes(delimiter) && !name.includes(`${version}${suffix}`)) {
      throw new Error(`Package ${name} does not carry expected version ${version}`);
    }
    const source = join(folder, name);
    const stat = statSync(source);
    if (!stat.isFile() || stat.size === 0) throw new Error(`Invalid package ${name}`);
    return [source, `whoisdigger-${platform}${suffix}`];
  });
  mkdirSync(outputDir); // Fresh directory; never intermingle artifacts from different builds.
  for (const [source, name] of assets) copyFileSync(source, join(outputDir, basename(name)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'plan' && args.length === 1) plan(...args);
  else if (command === 'apply' && args.length === 1) apply(...args);
  else if (command === 'stage' && args.length === 4) stage(...args);
  else
    throw new Error(
      'Expected plan <candidate>, apply <version>, or stage <target> <version> <bundle> <output>'
    );
}
