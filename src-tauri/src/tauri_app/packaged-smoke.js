// Invoked by the native page-load handler only in explicit packaged smoke mode.
void (async () => {
  const waitUntil = async (condition, timeout) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (condition()) return true;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  };
  if (!(await waitUntil(() => typeof window.__TAURI__?.core?.invoke === 'function', 10000))) {
    // Without the IPC bridge the runner will fail via its process timeout.
    return;
  }
  const invoke = window.__TAURI__.core.invoke;
  let status = 81;
  try {
    if (!(await waitUntil(() => sessionStorage.getItem('settingsLoaded') === 'true', 15000))) {
      return;
    }
    status = 82;
    if (
      ![...document.styleSheets].some(
        (sheet) => sheet.href?.endsWith('/css/style.css') && sheet.cssRules.length > 0
      )
    ) {
      return;
    }
    status = 83;
    const tab = document.querySelector('#navButtonBulkwhois');
    if (
      !(await waitUntil(() => {
        tab?.click();
        return (
          tab?.classList.contains('is-active') &&
          document.querySelector('#bulkwhoisMainContainer')?.classList.contains('current')
        );
      }, 4000))
    ) {
      return;
    }
    status = 84;
    const parsed = await invoke('whois_parse', { text: 'Domain Name: EXAMPLE.COM' });
    if (parsed.domainName !== 'EXAMPLE.COM') return;

    status = 85;
    const locale = await invoke('i18n_load', { lang: 'en' });
    if (!locale || Object.keys(locale).length === 0) return;
    status = 80;
  } finally {
    await invoke('packaged_smoke_result', { status });
  }
})();
