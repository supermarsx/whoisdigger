/** @jest-environment jsdom */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mockSave = jest.fn().mockResolvedValue('SAVED');
const mockLoad = jest.fn().mockResolvedValue(undefined);
const mockList = jest
  .fn()
  .mockResolvedValue([{ id: 'default', name: 'Default', file: 'default.json' }]);
const mockCreate = jest.fn().mockResolvedValue(undefined);
const mockRename = jest.fn().mockResolvedValue(undefined);
const mockDelete = jest.fn().mockResolvedValue(undefined);
const mockSet = jest.fn().mockResolvedValue(undefined);
const mockExport = jest.fn().mockResolvedValue('/data/export.json');
const mockImport = jest.fn().mockResolvedValue(true);
const mockStatsStart = jest.fn().mockResolvedValue(7);
const mockStatsStop = jest.fn().mockResolvedValue(undefined);
const mockStatsRefresh = jest.fn().mockResolvedValue(undefined);
const mockExists = jest.fn().mockResolvedValue(true);
const mockListen = jest.fn();

jest.mock('../app/ts/renderer/state/settings-store.js', () => {
  const defaults = require('../app/ts/appsettings.js').default.settings;
  return {
    settings: JSON.parse(JSON.stringify(defaults)),
    customSettingsLoaded: true,
    saveSettings: mockSave,
    loadSettings: mockLoad,
    getUserDataPath: () => '/data',
    validateSettings: () => JSON.parse(JSON.stringify(defaults))
  };
});

jest.mock('../app/ts/common/bridge/profiles.js', () => ({
  profilesList: mockList,
  profilesCreate: mockCreate,
  profilesRename: mockRename,
  profilesDelete: mockDelete,
  profilesSetCurrent: mockSet,
  profilesExport: mockExport,
  profilesImport: mockImport
}));

jest.mock('../app/ts/common/bridge/stats.js', () => ({
  statsStart: mockStatsStart,
  statsStop: mockStatsStop,
  statsRefresh: mockStatsRefresh
}));

jest.mock('../app/ts/common/bridge/core.js', () => ({
  listen: mockListen,
  unlisten: jest.fn()
}));

jest.mock('../app/ts/common/bridge/filesystem.js', () => ({
  fs: { exists: mockExists },
  path: { join: (...parts: string[]) => parts.join('/') }
}));

const el = <T extends HTMLElement = HTMLElement>(id: string) => {
  const found = document.getElementById(id);
  if (!found) throw new Error('Missing settings control: ' + id);
  return found as T;
};

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

const click = async (id: string) => {
  el(id).click();
  await settle();
};

const toast = () => [...document.querySelectorAll('.toast')].at(-1)?.textContent;

beforeAll(async () => {
  jest.useFakeTimers();
  sessionStorage.setItem('settingsLoaded', 'true');
  const template = readFileSync(
    join(process.cwd(), 'app/html/templates/settingsEntry.hbs'),
    'utf8'
  );
  const modals = readFileSync(join(process.cwd(), 'app/html/templates/modals.hbs'), 'utf8');
  const markup = (template + modals).replace(/{{t\s+['"]([^'"]+)['"]}}/g, '$1');
  document.body.innerHTML =
    '<main id="contents-container"><section id="settingsMainContainer" class="current">' +
    '<div id="settingsEntry">' +
    markup +
    '</div></section></main>';
  require('../app/ts/renderer/features/settings');
  if (document.readyState === 'loading') {
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }
  await settle();
});

afterAll(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('settings search, edits, reset, and database switch use the actual settings form', async () => {
  const search = el<HTMLInputElement>('opSearch');
  search.value = 'no-such-whoisdigger-setting';
  search.dispatchEvent(new Event('input'));
  expect(el('opSearchNoResults').classList.contains('is-hidden')).toBe(false);
  search.value = 'language';
  search.dispatchEvent(new Event('input'));
  expect(el('opSearchNoResults').classList.contains('is-hidden')).toBe(true);
  search.value = '';
  search.dispatchEvent(new Event('input'));

  const language = el<HTMLSelectElement>('appSettings.ui.language');
  const previous = language.value;
  language.value = previous === 'es' ? 'en' : 'es';
  language.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
  expect(mockSave).toHaveBeenLastCalledWith(
    expect.objectContaining({
      ui: expect.objectContaining({ language: language.value })
    })
  );
  expect(language.closest('.field')?.querySelector('.fa-check')).not.toBeNull();

  const reset = document.querySelector<HTMLButtonElement>('[data-path="ui.language"]');
  expect(reset).not.toBeNull();
  reset!.click();
  await settle();
  expect(language.value).toBe(previous);

  const historyName = el<HTMLInputElement>('appSettings.database.historyName');
  historyName.value = 'fixture.sqlite';
  historyName.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
  expect(mockExists).toHaveBeenCalledWith('/data/fixture.sqlite');
  expect(toast()).toBe('Switching to existing database');
});

test('profile controls call native bridge and report both successful and failed actions', async () => {
  const profileName = el<HTMLInputElement>('opProfileName');
  expect(profileName.value).toBe('Default');
  profileName.value = '  Work  ';
  await click('opProfileCreate');
  expect(mockCreate).toHaveBeenCalledWith('Work', true);
  expect(toast()).toBe('Profile created');

  profileName.value = 'Renamed';
  await click('opProfileRename');
  expect(mockRename).toHaveBeenCalledWith('default', 'Renamed');
  await click('opProfileSet');
  expect(mockSet).toHaveBeenCalledWith('default');
  expect(mockLoad).toHaveBeenCalled();

  await click('opProfileExport');
  expect(mockExport).toHaveBeenCalledWith('default');
  expect(toast()).toBe('Exported');
  await click('opProfileImport');
  expect(toast()).toBe('Imported');

  mockDelete.mockRejectedValueOnce(new Error('Access denied'));
  await click('opProfileDelete');
  expect(toast()).toBe('Failed to delete profile');
  await click('opProfileDelete');
  expect(mockDelete).toHaveBeenCalledWith('default');
  expect(toast()).toBe('Profile deleted');
});

test('the stats subscription redraws config details and saving refreshes the watcher', async () => {
  const registrations = mockListen.mock.calls.filter(([name]) => name === 'stats:update');
  expect(registrations.length).toBeGreaterThan(0);
  const [, update] = registrations[registrations.length - 1];
  await update({
    configPath: '/data/settings.json',
    configSizeHuman: '24 B',
    loaded: true,
    mtime: Date.UTC(2026, 0, 1),
    readWrite: true,
    dataPath: '/data',
    dataSizeHuman: '1 KiB'
  });
  expect(el('stat-config-loaded').textContent).toBe('Loaded');
  expect(el('stat-config-perms').textContent).toBe('Read/Write');
  expect(el('stat-data-size').textContent).toBe('1 KiB');

  await click('saveConfig');
  expect(toast()).toBe('Configuration saved');
  expect(mockStatsRefresh).toHaveBeenCalledWith(7);
  await click('reloadSettings');
  expect(toast()).toBe('Configuration reloaded');

  window.dispatchEvent(new Event('settings-reloaded'));
  await settle();
  expect(mockStatsStop).toHaveBeenCalledWith(7);
  expect(mockStatsStart.mock.calls.length).toBeGreaterThan(1);
});

test('restoring defaults requires an explicit confirmation', async () => {
  await click('restoreDefaults');
  expect(el('restoreDefaultsModal').classList.contains('is-active')).toBe(true);
  await click('restoreDefaultsNo');
  expect(el('restoreDefaultsModal').classList.contains('is-active')).toBe(false);
  await click('restoreDefaults');
  await click('restoreDefaultsYes');
  expect(el('restoreDefaultsModal').classList.contains('is-active')).toBe(false);
  expect(toast()).toBe('Defaults restored');
});
