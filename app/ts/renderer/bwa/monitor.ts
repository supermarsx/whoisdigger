import { qs, on } from '../../utils/dom.js';
import { debugFactory } from '../../common/logger.js';
import { settings, saveSettings } from '../state/settings-store.js';
import { monitorStart, monitorStop } from '../../common/bridge/monitor.js';
import { listen } from '../../common/bridge/core.js';
import type DomainStatus from '../../common/status.js';

const debug = debugFactory('renderer.bwa.monitor');
debug('loaded');

function setTab(active: 'table' | 'monitor') {
  const tableLi = qs('#bwaTabTable')!;
  const monLi = qs('#bwaTabMonitor')!;
  tableLi.classList.toggle('is-active', active === 'table');
  monLi.classList.toggle('is-active', active === 'monitor');
  qs('#bwaAnalyserTabTable')!.classList.toggle('is-hidden', active !== 'table');
  qs('#bwaAnalyserTabMonitor')!.classList.toggle('is-hidden', active !== 'monitor');
}

void on('click', '#bwaTabTable', () => setTab('table'));
void on('click', '#bwaTabMonitor', () => setTab('monitor'));

const MIN_INTERVAL = 5_000;
const MAX_INTERVAL = 3_600_000;
const DEFAULT_INTERVAL = 60_000;
let state: 'idle' | 'saving' | 'starting' | 'running' | 'stopping' = 'idle';
let listening = false;

function normalizedDomain(value: string): string {
  return value.trim().replace(/\.$/, '').toLowerCase();
}

function validDomain(domain: string): boolean {
  const labels = domain.split('.');
  return (
    domain.length <= 253 &&
    labels.length >= 2 &&
    /[a-z]/.test(labels[labels.length - 1]) &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  );
}

function setStatus(message: string, error = false): void {
  const element = qs('#monStatus');
  if (element) {
    element.textContent = message;
    element.classList.toggle('has-text-danger', error);
  }
}

function syncControls(): void {
  for (const id of ['#monStart', '#monAdd', '#monDomain', '#monInterval']) {
    const control = qs<HTMLInputElement | HTMLButtonElement>(id);
    if (control) control.disabled = state !== 'idle';
  }
  const stop = qs<HTMLButtonElement>('#monStop');
  if (stop) stop.disabled = state !== 'running';
}

function renderMonitorList(): void {
  const body = qs('#monTable tbody');
  if (!body) return;
  body.replaceChildren();
  for (const d of settings.monitor?.list ?? []) {
    const row = body.appendChild(document.createElement('tr'));
    const domain = row.appendChild(document.createElement('td'));
    const status = row.appendChild(document.createElement('td'));
    domain.textContent = d;
    status.dataset.domain = normalizedDomain(d);
    status.textContent = '-';
  }
}

async function persistMonitor(): Promise<void> {
  const result = await saveSettings(settings);
  if (result !== 'SAVED' && result !== undefined)
    throw new Error('Could not save monitor settings.');
}

void on('click', '#monAdd', async () => {
  if (state !== 'idle') return;
  const input = qs<HTMLInputElement>('#monDomain');
  const domain = normalizedDomain(input?.value ?? '');
  if (!input || !validDomain(domain)) {
    setStatus('Enter a domain name, not a URL. Use Punycode for international names.', true);
    return;
  }
  settings.monitor ??= { list: [], interval: DEFAULT_INTERVAL };
  if (!settings.monitor.list.some((entry) => normalizedDomain(entry) === domain)) {
    if (settings.monitor.list.length >= 250) {
      setStatus('The monitor supports up to 250 domains.', true);
      return;
    }
    state = 'saving';
    syncControls();
    settings.monitor.list.push(domain);
    try {
      await persistMonitor();
    } catch (error) {
      settings.monitor.list.pop();
      setStatus(String(error), true);
      return;
    } finally {
      state = 'idle';
      syncControls();
    }
  }
  renderMonitorList();
  input.value = '';
  setStatus('');
});

void on('click', '#monStart', async () => {
  if (state !== 'idle') return;
  const domains = [...new Set((settings.monitor?.list ?? []).map(normalizedDomain))];
  const value = qs<HTMLInputElement>('#monInterval')?.value;
  const interval = value ? Number(value) : (settings.monitor?.interval ?? DEFAULT_INTERVAL);
  if (!domains.length || domains.length > 250 || !domains.every(validDomain)) {
    setStatus('Add 1–250 valid domain names before starting.', true);
    return;
  }
  if (!Number.isInteger(interval) || interval < MIN_INTERVAL || interval > MAX_INTERVAL) {
    setStatus('Choose an interval from 5,000 to 3,600,000 milliseconds.', true);
    return;
  }
  state = 'starting';
  syncControls();
  try {
    if (!listening) {
      await listen<{ domain: string; status: DomainStatus }>(
        'monitor:update',
        ({ domain, status }) => {
          if (state !== 'starting' && state !== 'running') return;
          for (const cell of document.querySelectorAll<HTMLTableCellElement>(
            '#monTable td[data-domain]'
          )) {
            if (cell.dataset.domain === domain) cell.textContent = String(status);
          }
        }
      );
      listening = true;
    }
    settings.monitor = { list: domains, interval };
    await persistMonitor();
    renderMonitorList();
    await monitorStart(domains, interval);
    state = 'running';
    setStatus('Monitoring. The next interval starts when the current round finishes.');
  } catch (error) {
    state = 'idle';
    setStatus(String(error), true);
  } finally {
    syncControls();
  }
});

void on('click', '#monStop', async () => {
  if (state !== 'running') return;
  state = 'stopping';
  syncControls();
  setStatus('Stopping after the current lookup...');
  try {
    await monitorStop();
    state = 'idle';
    setStatus('Monitoring stopped.');
  } catch (error) {
    state = 'running';
    setStatus(String(error), true);
  } finally {
    syncControls();
  }
});

function initMonitor(): void {
  renderMonitorList();
  const interval = qs<HTMLInputElement>('#monInterval');
  if (interval) interval.value = String(settings.monitor?.interval ?? DEFAULT_INTERVAL);
  syncControls();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMonitor, { once: true });
} else {
  initMonitor();
}
window.addEventListener('settings-loaded', initMonitor);
