import { FileSelection } from '../app/ts/utils/fileSelection';

test('late contents from a previous selection cannot replace the current preview', async () => {
  const selection = new FileSelection();
  const first = selection.select();
  const old = selection.read(first)!;
  let finish!: (contents: string) => void;
  const pending = new Promise<string>((resolve) => {
    finish = resolve;
  });
  const render = jest.fn();
  const oldRead = pending.then((contents) => {
    if (old()) render(contents);
  });

  const second = selection.select();
  const current = selection.read(second)!;
  expect(current()).toBe(true);
  render('new contents');
  finish('old contents');
  await oldRead;
  expect(render.mock.calls).toEqual([['new contents']]);
});

test('older watch callbacks cannot supersede a newer read or a cancelled selection', () => {
  const selection = new FileSelection();
  const old = selection.select();
  const current = selection.select();
  const firstRead = selection.read(current)!;
  const latestRead = selection.read(current)!;
  expect(selection.read(old)).toBeUndefined();
  expect(firstRead()).toBe(false);
  expect(latestRead()).toBe(true);
  selection.select();
  expect(latestRead()).toBe(false);
  expect(selection.read(current)).toBeUndefined();
});
