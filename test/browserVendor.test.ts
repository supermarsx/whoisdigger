/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function loadBrowserVendor(file: string, exportedGlobal: string): void {
  const script = readFileSync(join(__dirname, '../app/vendor', file), 'utf8');
  // Load the browser part exactly as emitted, minus the module wrapper export.
  const wrapper = `export default window.${exportedGlobal};`;
  expect(script).toContain(wrapper);
  window.eval(script.replace(wrapper, ''));
}

test('the packaged jQuery and DataTables bundles load and render a table', () => {
  loadBrowserVendor('jquery.js', 'jQuery');
  loadBrowserVendor('datatables.js', 'DataTable');
  const globals = window as unknown as {
    jQuery: (selector: string) => { length: number };
    DataTable: new (
      selector: string,
      options: { paging: boolean; info: boolean; searching: boolean; order: [number, string][] }
    ) => { destroy: () => void };
  };
  document.body.innerHTML =
    '<table id="lookup-results"><thead><tr><th>Domain</th></tr></thead><tbody><tr><td>zeta.test</td></tr><tr><td>alpha.test</td></tr></tbody></table>';
  expect(globals.jQuery('#lookup-results')).toHaveLength(1);
  const table = new globals.DataTable('#lookup-results', {
    paging: false,
    info: false,
    searching: false,
    order: [[0, 'asc']]
  });
  expect(document.querySelector('#lookup-results tbody td')?.textContent).toBe('alpha.test');
  table.destroy();
});
