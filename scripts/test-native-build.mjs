import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { nextVersion, stage, stampCargoVersion } from './native-build.mjs';

test('version sequence uses UTC, resets by year, and respects both tag forms', () => {
  const refs = [
    'sha\trefs/tags/0.0.4',
    'sha\trefs/tags/v1.25.41',
    'sha\trefs/tags/v1.26.7',
    'sha\trefs/tags/1.26.3',
    'sha\trefs/tags/v1.26.88-preview'
  ].join('\n');
  assert.equal(nextVersion(refs, new Date('2026-12-31T23:59:59Z')), '1.26.8');
  assert.equal(nextVersion(refs, new Date('2026-12-31T23:30:00-01:00')), '1.27.1');
  assert.equal(nextVersion('sha\trefs/tags/0.0.4', new Date('2026-01-01T00:00:00Z')), '1.26.1');
  assert.throws(
    () => nextVersion('sha\trefs/tags/v1.26.65535', new Date('2026-01-01')),
    /exhausted/
  );
});

test('Cargo stamping only edits the selected package version and refuses drift', () => {
  const content = '[package]\nname = "whoisdigger"\ndescription = "0.2.0"\nversion = "0.2.0"\n';
  const packageSection = /^\[package\]\n[^]+$/g;
  assert.equal(
    stampCargoVersion(content, packageSection, '0.2.0', '1.26.1'),
    content.replace('version = "0.2.0"', 'version = "1.26.1"')
  );
  assert.throws(() => stampCargoVersion(content, packageSection, '0.1.0', '1.26.1'), /disagree/);
});

const fixtures = [
  ['x86_64-unknown-linux-gnu', { deb: '_amd64.deb', appimage: '_amd64.AppImage' }, 'linux-x64'],
  [
    'aarch64-unknown-linux-gnu',
    { deb: '_arm64.deb', appimage: '_aarch64.AppImage' },
    'linux-arm64'
  ],
  ['x86_64-apple-darwin', { dmg: '_x64.dmg' }, 'macos-x64'],
  ['aarch64-apple-darwin', { dmg: '_aarch64.dmg' }, 'macos-arm64'],
  ['x86_64-pc-windows-msvc', { nsis: '_x64-setup.exe', msi: '_x64_en-US.msi' }, 'windows-x64'],
  [
    'aarch64-pc-windows-msvc',
    { nsis: '_arm64-setup.exe', msi: '_arm64_en-US.msi' },
    'windows-arm64'
  ]
];

test('stage all six native artifact sets, fail on stale or ambiguous packages', (context) => {
  const tmp = mkdtempSync(join(tmpdir(), 'whoisdigger-configuration-'));
  context.after(() => rmSync(tmp, { recursive: true, force: true }));
  for (const [target, kinds, publicName] of fixtures) {
    const bundle = join(tmp, target);
    const staged = join(tmp, `${target}-staged`);
    for (const [kind, suffix] of Object.entries(kinds)) {
      mkdirSync(join(bundle, kind), { recursive: true });
      writeFileSync(join(bundle, kind, `whoisdigger_1.26.1${suffix}`), 'test fixture');
    }
    stage(target, '1.26.1', bundle, staged);
    const names = Object.values(kinds).map(
      (suffix) => `whoisdigger-${publicName}${suffix.match(/(?:-setup)?\.[^.]+$/)[0]}`
    );
    assert.deepEqual(readdirSync(staged).sort(), names.sort());
    assert.throws(() => stage(target, '1.26.2', bundle, `${staged}-stale`), /expected version/);
    const [kind, suffix] = Object.entries(kinds)[0];
    writeFileSync(join(bundle, kind, `duplicate_1.26.1${suffix}`), 'test fixture');
    assert.throws(() => stage(target, '1.26.1', bundle, `${staged}-duplicate`), /Expected one/);
  }
});
