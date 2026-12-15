/** @jest-environment jsdom */

const mockSettings = { monitor: { list: ['example.com'], interval: 60000 } };
const mockListen = jest.fn().mockResolvedValue(() => {});
const mockStart = jest.fn().mockResolvedValue(undefined);
const mockStop = jest.fn().mockResolvedValue(undefined);
const mockSave = jest.fn().mockResolvedValue('SAVED');

jest.mock('../app/ts/common/bridge/core.js', () => ({ listen: mockListen }));
jest.mock('../app/ts/common/bridge/monitor.js', () => ({
  monitorStart: mockStart,
  monitorStop: mockStop
}));
jest.mock('../app/ts/renderer/state/settings-store.js', () => ({
  settings: mockSettings,
  saveSettings: mockSave
}));

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

test('explicit Start submits validated domains; Stop waits before another Start', async () => {
  document.body.innerHTML = `
    <input id="monDomain"><input id="monInterval"><button id="monAdd"></button>
    <button id="monStart"></button><button id="monStop"></button><p id="monStatus"></p>
    <table id="monTable"><tbody></tbody></table>`;
  require('../app/ts/renderer/bwa/monitor');
  if (document.readyState === 'loading') {
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }
  expect(mockStart).not.toHaveBeenCalled();
  expect(input('monInterval').value).toBe('60000');
  expect(button('monStop').disabled).toBe(true);

  input('monDomain').value = 'https://example.net';
  button('monAdd').click();
  expect(mockSave).not.toHaveBeenCalled();
  input('monDomain').value = ' Example.NET. ';
  button('monAdd').click();
  await settle();
  expect(mockSettings.monitor.list).toEqual(['example.com', 'example.net']);

  input('monInterval').value = '4000';
  button('monStart').click();
  expect(mockStart).not.toHaveBeenCalled();
  input('monInterval').value = '5000';
  button('monStart').click();
  button('monStart').click();
  await settle();
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockStart).toHaveBeenCalledWith(['example.com', 'example.net'], 5000);
  expect(mockListen).toHaveBeenCalledWith('monitor:update', expect.any(Function));
  const [, update] = mockListen.mock.calls[0];
  const cell = document.querySelector<HTMLElement>('[data-domain="example.net"]')!;
  update({ domain: 'example.net', status: 'unavailable' });
  expect(cell.textContent).toBe('unavailable');

  let finishStop!: () => void;
  mockStop.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishStop = resolve;
      })
  );
  button('monStop').click();
  expect(button('monStart').disabled).toBe(true);
  update({ domain: 'example.net', status: 'available' });
  expect(cell.textContent).toBe('unavailable');
  finishStop();
  await settle();
  expect(button('monStart').disabled).toBe(false);
  expect(document.getElementById('monStatus')?.textContent).toBe('Monitoring stopped.');
});
