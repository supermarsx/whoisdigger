import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// CI-only WebView2 debug endpoint. No external targets or live WHOIS requests.
const endpoint = 'http://127.0.0.1:9223/json/list';
const deadline = Date.now() + 45000;
const probe = `(async () => {
  if (sessionStorage.getItem('settingsLoaded') !== 'true' || !window.__TAURI__?.core) return null;
  const styles = [...document.styleSheets].some((sheet) =>
    sheet.href?.endsWith('/css/style.css') && sheet.cssRules.length > 0
  );
  const tab = document.querySelector('#navButtonBulkwhois');
  tab?.click();
  if (!tab?.classList.contains('is-active')) return null;
  const parsed = await window.__TAURI__.core.invoke('whois_parse', {
    text: 'Domain Name: EXAMPLE.COM'
  });
  const locale = await window.__TAURI__.core.invoke('i18n_load', { lang: 'en' });
  return { styles, navigation: tab?.classList.contains('is-active'),
    domain: parsed.domainName, localised: Object.keys(locale).length > 0 };
})()`;

async function evaluate(url) {
  const debuggerUrl = new URL(url);
  assert.equal(debuggerUrl.protocol, 'ws:');
  assert.equal(debuggerUrl.hostname, '127.0.0.1');
  assert.equal(debuggerUrl.port, '9223');
  const ws = new WebSocket(debuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WebView response timed out')), 5000);
      ws.addEventListener(
        'open',
        () => {
          ws.send(
            JSON.stringify({
              id: 1,
              method: 'Runtime.evaluate',
              params: { expression: probe, returnByValue: true, awaitPromise: true }
            })
          );
        },
        { once: true }
      );
      ws.addEventListener('message', ({ data }) => {
        const response = JSON.parse(data);
        if (response.id !== 1) return;
        clearTimeout(timeout);
        if (response.error || response.result?.exceptionDetails) {
          reject(new Error(JSON.stringify(response.error ?? response.result.exceptionDetails)));
        } else {
          resolve(response.result?.result?.value);
        }
      });
      ws.addEventListener(
        'error',
        () => {
          clearTimeout(timeout);
          reject(new Error('WebView connection failed'));
        },
        { once: true }
      );
    });
  } finally {
    ws.close();
  }
}

let result;
let lastError;
while (Date.now() < deadline) {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
    assert.ok(response.ok, 'WebView target listing unavailable');
    const page = (await response.json()).find(
      (target) =>
        target.type === 'page' && new URL(target.url).pathname.endsWith('/html/mainPanel.html')
    );
    if (page) result = await evaluate(page.webSocketDebuggerUrl);
    if (result) break;
  } catch (error) {
    lastError = error;
  }
  await delay(500);
}
assert.ok(
  result,
  'Packaged renderer did not initialise: ' + (lastError?.message ?? 'no ready target')
);
assert.deepEqual(result, {
  styles: true,
  navigation: true,
  domain: 'EXAMPLE.COM',
  localised: true
});
console.log('Packaged WebView styles, navigation, Rust WHOIS parsing, and locale data passed.');
