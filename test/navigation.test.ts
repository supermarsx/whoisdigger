/** @jest-environment jsdom */

import jQuery from 'jquery';

const mockDebug = jest.fn();
jest.mock('../app/ts/common/logger.ts', () => ({
  debugFactory: () => mockDebug
}));

const mockToggleDevtools = jest.fn();
const mockListen = jest.fn();
const mockMinimize = jest.fn();
const mockClose = jest.fn();
const mockSettings = { appWindowNavigation: { developerTools: false }, ui: { confirmExit: true } };
const mockPopulate = jest.fn();

jest.mock('../app/ts/common/bridge/app.js', () => ({
  app: {
    toggleDevtools: mockToggleDevtools,
    minimize: mockMinimize,
    close: mockClose,
    getBaseDir: jest.fn().mockResolvedValue('/tmp')
  }
}));

jest.mock('../app/ts/common/bridge/core.js', () => ({
  listen: mockListen
}));

jest.mock('../app/ts/renderer/state/settings-store.js', () => ({
  settings: mockSettings,
  saveSettings: jest.fn(),
  loadSettings: jest.fn(),
  customSettingsLoaded: false,
  getUserDataPath: () => '/tmp'
}));

jest.mock('../app/ts/renderer/features/settings/index.js', () => ({
  populateInputs: mockPopulate
}));

beforeEach(() => {
  jest.resetModules();
  document.body.innerHTML = '<button id="navButtonDevtools"></button>';
  (window as any).$ = (window as any).jQuery = jQuery;
  mockDebug.mockClear();
  mockToggleDevtools.mockClear();
  mockListen.mockClear();
});

afterEach(() => {
  jest.resetModules();
  delete (window as any).$;
  delete (window as any).jQuery;
});

function loadModule(): void {
  require('../app/ts/renderer/features/navigation');
}

test('drop event prevents default and logs debug', () => {
  loadModule();
  const dropEvent = new Event('drop');
  dropEvent.preventDefault = jest.fn();

  document.dispatchEvent(dropEvent);

  expect(dropEvent.preventDefault).toHaveBeenCalled();
  expect(mockDebug).toHaveBeenCalledWith('Preventing drag and drop redirect');
});

test('dragover event prevents default', () => {
  loadModule();
  const dragEvent = new Event('dragover');
  dragEvent.preventDefault = jest.fn();

  document.dispatchEvent(dragEvent);

  expect(dragEvent.preventDefault).toHaveBeenCalled();
});

test('devtools button triggers toggleDevtools', () => {
  loadModule();

  jQuery('#navButtonDevtools').trigger('click');

  expect(mockToggleDevtools).toHaveBeenCalled();
  expect(mockDebug).toHaveBeenCalledWith('#navButtonDevtools was clicked');
});

test('native navigation switches settings tabs, dismisses notices and keeps exit explicit', () => {
  document.body.innerHTML = `
    <button id="navButtonDevtools" class="is-hidden"></button>
    <button id="navButtonExit"></button><button id="navButtonMinimize"></button>
    <button id="navButtonExtendedmenu"></button>
    <section class="tabs"><ul>
      <li id="navButtonSinglewhois" class="is-active" data-tab="single"></li>
      <li id="navButtonBulkwhois" data-tab="bulk"></li>
      <li id="navSettings" class="is-specialmenu is-hidden" data-tab="settingsMainContainer"></li>
    </ul></section>
    <div class="container">
      <div id="single" class="tab-content current"></div>
      <div id="bulk" class="tab-content"></div>
      <div id="settingsMainContainer" class="tab-content"></div>
    </div>
    <article id="notice" class="notification"><button class="delete" data-notif="notice"></button></article>
    <div id="appModalExit" class="modal">
      <div class="modal-background"></div>
      <button id="appModalExitButtonNo"></button><button id="appModalExitButtonYes"></button>
    </div>
    <div id="singlewhoisTableWhoisinfo"></div>
    <div id="singlewhoisDomainCopied" class="is-active"><button id="singlewhoisDomainCopiedClose"></button></div>
    <div id="singlewhoisMessageWhois" class="is-active"><button id="singlewhoisMessageWhoisClose"></button></div>
    <div id="bwProcessingModalStop" class="is-active"><button id="bwProcessingModalStopButtonContinue"></button></div>`;
  loadModule();

  const get = (id: string) => document.getElementById(id)!;
  const esc = () => document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
  const copied = jest.fn(() => get('singlewhoisDomainCopied').classList.remove('is-active'));
  const message = jest.fn(() => get('singlewhoisMessageWhois').classList.remove('is-active'));
  const bulkContinue = jest.fn();
  get('singlewhoisDomainCopiedClose').addEventListener('click', copied);
  get('singlewhoisMessageWhoisClose').addEventListener('click', message);
  get('bwProcessingModalStopButtonContinue').addEventListener('click', bulkContinue);

  esc();
  expect(copied).toHaveBeenCalled();
  esc();
  expect(message).toHaveBeenCalled();
  esc();
  expect(get('singlewhoisTableWhoisinfo').classList.contains('is-hidden')).toBe(true);
  get('navButtonBulkwhois').click();
  esc();
  expect(bulkContinue).toHaveBeenCalled();

  mockSettings.appWindowNavigation.developerTools = true;
  document.dispatchEvent(new Event('DOMContentLoaded'));
  expect(get('navButtonDevtools').classList.contains('is-hidden')).toBe(false);
  get('navButtonExtendedmenu').click();
  expect(get('navSettings').classList.contains('is-hidden')).toBe(false);
  get('navSettings').click();
  expect(get('settingsMainContainer').classList.contains('current')).toBe(true);
  expect(get('single').classList.contains('current')).toBe(false);
  expect(mockPopulate).toHaveBeenCalled();
  get('notice').querySelector('button')!.click();
  expect(get('notice').classList.contains('is-hidden')).toBe(true);

  get('navButtonMinimize').click();
  expect(mockMinimize).toHaveBeenCalled();
  get('navButtonExit').click();
  expect(get('appModalExit').classList.contains('is-active')).toBe(true);
  esc();
  expect(get('appModalExit').classList.contains('is-active')).toBe(false);
  expect(mockClose).not.toHaveBeenCalled();

  const [, confirmExit] = mockListen.mock.calls.find(([event]) => event === 'app:confirm-exit')!;
  confirmExit();
  get('appModalExit').querySelector<HTMLElement>('.modal-background')!.click();
  expect(get('appModalExit').classList.contains('is-active')).toBe(false);
  get('navButtonExit').click();
  get('appModalExitButtonYes').click();
  expect(mockClose).toHaveBeenCalledTimes(1);

  mockSettings.ui.confirmExit = false;
  get('navButtonExit').click();
  confirmExit();
  expect(mockClose).toHaveBeenCalledTimes(3);
});
