/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { listen } from '../app/ts/common/bridge/core';
import { fileInfo } from '../app/ts/common/bridge/filesystem';
import { bulkWhoisLookupFromFile } from '../app/ts/common/bridge/bulk';
import { tableReset } from '../app/ts/renderer/bulkwhois/auxiliary';
import type { FileInfoResult } from '../app/ts/common/bridge/types';

jest.mock('../app/ts/common/bridge/core', () => ({ listen: jest.fn() }));
jest.mock('../app/ts/common/bridge/filesystem', () => ({
  fileInfo: jest.fn(),
  watch: jest.fn().mockResolvedValue({ close: jest.fn() })
}));
jest.mock('../app/ts/common/bridge/dialogs', () => ({ openTextFileDialog: jest.fn() }));
jest.mock('../app/ts/common/bridge/bulk', () => ({
  bulkWhoisLookupFromFile: jest.fn().mockResolvedValue(null)
}));
jest.mock('../app/ts/renderer/bulkwhois/auxiliary', () => ({ tableReset: jest.fn() }));
jest.mock('../app/ts/renderer/state/settings-store', () => ({
  settings: {
    lookupMisc: { useStandardSize: true },
    lookupGeneral: { timeBetween: 100 },
    lookupRandomizeTimeBetween: { minimum: 50, maximum: 100, randomize: false }
  }
}));

function section(id: string, template?: string): string {
  const html = template ? readFileSync(`app/html/templates/${template}.hbs`, 'utf8') : '';
  return `<section id="${id}">${html}</section>`;
}

function info(filename: string, lineCount: number): FileInfoResult {
  return {
    filename,
    lineCount,
    humanSize: '32 B',
    filePreview: 'synthetic input',
    minEstimate: '1 second'
  } as FileInfoResult;
}

test('the real bulk input template preserves the latest file and recovers from a read error', async () => {
  document.body.innerHTML = [
    section('bwEntry', 'bulkwhoisEntry'),
    section('bwFileinputloading', 'bulkwhoisFileInputLoading'),
    section('bwFileinputconfirm', 'bulkwhoisFileInputConfirm'),
    section('bwProcessing')
  ].join('');
  await import('../app/ts/renderer/bulkwhois/fileinput');

  const confirm = jest.mocked(listen).mock.calls[0][1] as (input: {
    filePath: string;
    isDragDrop: boolean;
  }) => void;
  const read = jest.mocked(fileInfo);
  read.mockRejectedValueOnce(new Error('missing fixture file'));
  confirm({ filePath: '/fixture/missing.txt', isDragDrop: true });
  await Promise.resolve();
  expect(document.querySelector('#bwEntry')!.classList.contains('is-hidden')).toBe(false);
  expect(document.querySelector('#bwFileSelectionError')!.textContent).toContain(
    'Could not load the file'
  );

  let finishOld!: (info: FileInfoResult) => void;
  read.mockImplementationOnce(
    () =>
      new Promise<FileInfoResult>((resolve) => {
        finishOld = resolve;
      })
  );
  read.mockResolvedValueOnce(info('latest.txt', 7));
  confirm({ filePath: '/fixture/old.txt', isDragDrop: true });
  confirm({ filePath: '/fixture/latest.txt', isDragDrop: true });
  await Promise.resolve();
  finishOld(info('old.txt', 3));
  await Promise.resolve();

  expect(document.querySelector('#bwFileTdName')!.textContent).toBe('latest.txt');
  expect(document.querySelector('#bwFileSelectionError')!.classList.contains('is-hidden')).toBe(
    true
  );
  expect(bulkWhoisLookupFromFile).not.toHaveBeenCalled();
  document.querySelector<HTMLElement>('#bwFileButtonConfirm')!.click();
  expect(tableReset).toHaveBeenCalledWith(7, 0);
  expect(bulkWhoisLookupFromFile).toHaveBeenCalledWith('/fixture/latest.txt', []);
});
