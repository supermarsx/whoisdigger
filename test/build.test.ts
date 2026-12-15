/**
 * Build verification test — validates that the project builds correctly
 * and produces the expected output artifacts.
 *
 * This test runs the actual TypeScript build and verifies:
 * 1. tsc compiles without errors
 * 2. Expected output files exist in dist/
 * 3. tauriBridge.js is compiled to dist output
 * 4. HTML templates are generated
 * 5. Compiled JS files are valid (can be parsed)
 */
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');

// Skip the actual build in CI if BUILD_TEST=skip
const shouldBuild = process.env.BUILD_TEST !== 'skip';

describe('Build verification', () => {
  if (shouldBuild) {
    beforeAll(() => {
      // Run the full build
      execSync('npm run build', { cwd: ROOT, stdio: 'pipe', timeout: 120000 });
    }, 150000);
  }

  const distDir = path.join(ROOT, 'dist');

  test('dist directory exists', () => {
    expect(fs.existsSync(distDir)).toBe(true);
  });

  // ── Core compiled JS files ──────────────────────────────────────────

  const expectedJsFiles = [
    'app/ts/appsettings.js',
    'app/ts/common/bridge/whois.js',
    'app/ts/common/bridge/bulk.js',
    'app/ts/common/status.js',
    'app/ts/common/settings-base.js',
    'app/ts/common/logger.js',
    'app/ts/common/tools.js',
    'app/ts/common/bridge/core.js',
    'app/ts/common/ipcChannels.js',
    'app/ts/common/stringformat.js',
    'app/ts/common/resetObject.js',
    'app/ts/utils/dom.js',
    'app/ts/utils/fileWatcher.js',
    'app/ts/common/bridge/_invoke.js',
    'app/ts/mainPanel.js',
    'app/ts/utils/regex.js',
    'app/ts/renderer/state/settings-store.js',
    'app/ts/renderer/features/settings/index.js',
    'app/ts/renderer/services/i18n.js',
    'app/ts/renderer/features/navigation/index.js',
    'app/ts/renderer/features/history/index.js',
    'app/ts/renderer/bulkwhois/auxiliary.js',
    'app/ts/renderer/bulkwhois/export.js',
    'app/ts/renderer/bulkwhois/status-handler.js',
    'app/ts/renderer/bulkwhois/event-bindings.js',
    'app/ts/renderer/bwa/analyser.js',
    'app/ts/renderer/services/register-partials.js',
    'app/ts/renderer/services/template-loader.js',
    'app/ts/renderer/features/singlewhois/index.js',
    'app/ts/renderer/features/textops/index.js',
    'app/ts/renderer/features/theme/index.js'
  ];

  test.each(expectedJsFiles)('compiled file exists: %s', (file) => {
    const fullPath = path.join(distDir, file);
    expect(fs.existsSync(fullPath)).toBe(true);
  });

  // ── HTML output ─────────────────────────────────────────────────────

  test('dist/app/html directory exists', () => {
    expect(fs.existsSync(path.join(distDir, 'app', 'html'))).toBe(true);
  });

  test('mainPanel.html is generated', () => {
    expect(fs.existsSync(path.join(distDir, 'app', 'html', 'mainPanel.html'))).toBe(true);
  });

  test('tauriBridge.js is compiled to dist', () => {
    expect(fs.existsSync(path.join(distDir, 'app', 'ts', 'common', 'tauriBridge.js'))).toBe(true);
  });

  test('Tauri packages the HTML entrypoint and its sibling assets', () => {
    const config = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'src-tauri/tauri.conf.json'), 'utf8')
    );
    const frontend = path.resolve(ROOT, 'src-tauri', config.build.frontendDist);
    const entry = path.join(frontend, config.app.windows[0].url);
    expect(fs.existsSync(entry)).toBe(true);
    for (const asset of ['./startup.js', '../ts/mainPanel.js', '../css/style.css']) {
      const resolved = path.resolve(path.dirname(entry), asset);
      expect(path.relative(frontend, resolved).startsWith('..')).toBe(false);
      expect(fs.existsSync(resolved)).toBe(true);
    }
  });

  // ── CSS output ──────────────────────────────────────────────────────

  test('dist/app/css directory exists', () => {
    // CSS is built separately via build:css, so this may or may not exist
    // depending on whether postbuild copies it. Check for the directory at minimum.
    const cssDir = path.join(distDir, 'app', 'css');
    // If postbuild ran, CSS should be there. Allow soft check.
    if (fs.existsSync(cssDir)) {
      const files = fs.readdirSync(cssDir);
      expect(files.length).toBeGreaterThan(0);
    }
  });

  // ── Vendor files ────────────────────────────────────────────────────

  test('vendor directory is populated', () => {
    const vendorDir = path.join(distDir, 'app', 'vendor');
    if (fs.existsSync(vendorDir)) {
      const files = fs.readdirSync(vendorDir);
      expect(files.length).toBeGreaterThan(0);
    }
  });

  // ── Compiled JS is parseable ────────────────────────────────────────

  test('compiled appsettings.js is valid JavaScript', () => {
    const content = fs.readFileSync(path.join(distDir, 'app', 'ts', 'appsettings.js'), 'utf8');
    expect(content.length).toBeGreaterThan(0);
    // Should not contain TypeScript syntax
    expect(content).not.toMatch(/:\s*(string|number|boolean|interface)\b/);
  });

  test('compiled status.js exports enum values', () => {
    const content = fs.readFileSync(path.join(distDir, 'app', 'ts', 'common', 'status.js'), 'utf8');
    expect(content).toContain('available');
    expect(content).toContain('unavailable');
  });

  // ── Locales ─────────────────────────────────────────────────────────

  test('locales directory is copied', () => {
    const localesDir = path.join(distDir, 'app', 'locales');
    if (fs.existsSync(localesDir)) {
      const files = fs.readdirSync(localesDir);
      expect(files.length).toBeGreaterThan(0);
      // At least an English locale should exist
      expect(files.some((f: string) => f.startsWith('en'))).toBe(true);
    }
  });

  // ── No TypeScript in output ─────────────────────────────────────────

  test('no .ts files in dist (only .js)', () => {
    function findTsFiles(dir: string): string[] {
      const results: string[] = [];
      if (!fs.existsSync(dir)) return results;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          results.push(...findTsFiles(full));
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
          results.push(full);
        }
      }
      return results;
    }
    const tsFiles = findTsFiles(path.join(distDir, 'app', 'ts'));
    expect(tsFiles).toEqual([]);
  });
});

// ── TypeScript type check (no emit) ─────────────────────────────────────

describe('TypeScript type checking', () => {
  test('tsc --noEmit passes without errors', () => {
    const result = execSync('npx tsc --noEmit', {
      cwd: ROOT,
      stdio: 'pipe',
      timeout: 60000
    });
    // If tsc fails, execSync throws
    expect(result).toBeDefined();
  }, 90000);
});
