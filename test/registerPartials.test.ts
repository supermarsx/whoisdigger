import * as fs from 'node:fs';
import * as path from 'node:path';
import Handlebars from '../app/vendor/handlebars.runtime.js';
import { registerPartials } from '../app/ts/renderer/services/register-partials.js';

test('registers every bundled template partial without desktop filesystem access', () => {
  const templateDir = path.resolve(__dirname, '../app/html/templates');
  const expected = fs
    .readdirSync(templateDir)
    .filter((name) => name.endsWith('.hbs') && name !== 'mainPanel.hbs')
    .map((name) => name.slice(0, -4))
    .sort();
  expect(expected.length).toBeGreaterThan(10);

  const register = jest.spyOn(Handlebars, 'registerPartial');
  try {
    registerPartials();
    expect(register.mock.calls.map(([name]) => name).sort()).toEqual(expected);
    expect(register.mock.calls.every(([, template]) => typeof template === 'function')).toBe(true);
  } finally {
    register.mockRestore();
  }
});
