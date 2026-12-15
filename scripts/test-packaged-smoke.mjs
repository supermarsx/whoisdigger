import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const probe = readFileSync(
  new URL('../src-tauri/src/tauri_app/packaged-smoke.js', import.meta.url),
  'utf8'
);

function runProbe({ configured = true, styled = true, nav = true, parser = true, locale = true }) {
  return new Promise((resolve) => {
    let enteredTab = false;
    let clock = 0;
    const input = {
      click() {
        enteredTab = nav;
      },
      classList: { contains: () => enteredTab }
    };
    runInNewContext(probe, {
      Date: { now: () => clock },
      window: {
        __TAURI__: {
          core: {
            async invoke(command, args) {
              if (command === 'whois_parse') {
                assert.equal(args.text, 'Domain Name: EXAMPLE.COM');
                return { domainName: parser ? 'EXAMPLE.COM' : '' };
              }
              if (command === 'i18n_load') return locale ? { title: 'WhoisDigger' } : {};
              assert.equal(command, 'packaged_smoke_result');
              resolve(args.status);
            }
          }
        }
      },
      document: {
        querySelector: (selector) =>
          selector === '#navButtonBulkwhois' ? input : { classList: input.classList },
        styleSheets: styled
          ? [{ href: 'http://tauri.localhost/css/style.css', cssRules: [{}] }]
          : []
      },
      sessionStorage: { getItem: () => String(configured) },
      setTimeout(callback, millis) {
        clock += millis;
        queueMicrotask(callback);
      }
    });
  });
}

test('the packaged probe requires each renderer and native check', async () => {
  assert.equal(await runProbe({}), 80);
  assert.equal(await runProbe({ configured: false }), 81);
  assert.equal(await runProbe({ styled: false }), 82);
  assert.equal(await runProbe({ nav: false }), 83);
  assert.equal(await runProbe({ parser: false }), 84);
  assert.equal(await runProbe({ locale: false }), 85);
});
