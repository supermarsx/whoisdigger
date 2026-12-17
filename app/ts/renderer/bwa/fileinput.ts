import type { FileInfoResult } from '../../common/bridge/types.js';
import { qs, on } from '../../utils/dom.js';
import { settings } from '../state/settings-store.js';
import { debugFactory, errorFactory } from '../../common/logger.js';
import { watch, fileInfo } from '../../common/bridge/filesystem.js';
import { csvParseFile } from '../../common/bridge/textops.js';
import { openCsvJsonDialog } from '../../common/bridge/dialogs.js';
import { bwaAnalyserStart } from '../../common/bridge/bwa.js';
import { listen } from '../../common/bridge/core.js';

const debug = debugFactory('renderer.bwa.fileinput');
const error = errorFactory('renderer.bwa.fileinput');
debug('loaded');

import { formatString } from '../../common/stringformat.js';
import { renderAnalyser } from './analyser.js';
import { FileWatcherManager } from '../../utils/fileWatcher.js';
import { FileSelection } from '../../utils/fileSelection.js';

let bwaFileContents: any;
const watcher = new FileWatcherManager(watch);
const selection = new FileSelection();

function showFileError(message: string): void {
  const notice = qs('#bwaFileSelectionError');
  if (notice) {
    notice.textContent = message;
    notice.classList.toggle('is-hidden', !message);
  }
  if (message) {
    qs('#bwaFileinputloading')!.classList.add('is-hidden');
    qs('#bwaEntry')!.classList.remove('is-hidden');
  }
}


function renderBwaFileInfo(info: FileInfoResult, lineCount: number, preview: string, errors: string): void {
  qs('#bwaFileTdFilename')!.textContent = info.filename;
  qs('#bwaFileTdLastmodified')!.textContent = info.mtimeFormatted ?? '';
  qs('#bwaFileTdLastaccessed')!.textContent = info.atimeFormatted ?? '';
  qs('#bwaFileTdFilesize')!.textContent =
    info.humanSize + formatString(' ({0} record(s))', String(lineCount));
  qs('#bwaFileTdFilepreview')!.textContent = preview + '...';
  qs('#bwaFileTextareaErrors')!.textContent = errors || 'No errors';
}

function useParsedFile(info: FileInfoResult, contents: any): void {
  const lineCount = contents.data.length;
  const preview = JSON.stringify(contents.data[0], null, '\t')?.slice(0, 50) ?? '';
  const errors = JSON.stringify(contents.errors).slice(1, -1);
  renderBwaFileInfo(info, lineCount, preview, errors);
  bwaFileContents = contents;
}

async function refreshBwaFile(pathToFile: string, selected: number): Promise<void> {
  const request = selection.read(selected);
  if (!request) return;
  try {
    const info = await fileInfo(pathToFile, { si: settings.lookupMisc.useStandardSize });
    if (!request()) return;
    const contents = await csvParseFile(pathToFile);
    if (request()) useParsedFile(info, contents);
  } catch (e) {
    if (request()) error(`Failed to reload file: ${e}`);
  }
}

/*
  File input, path and information confirmation container
 */
async function handleFileConfirmation(
  filePath: string | string[] | null = null,
  isDragDrop = false
) {
  const selected = selection.select();
  showFileError('');
  watcher.close();
  bwaFileContents = undefined;
  qs('#bwaFileinputconfirm')!.classList.add('is-hidden');
  const chosenPath = Array.isArray(filePath) ? filePath[0] : filePath;

  qs('#bwaFileSpanInfo')!.textContent = 'Waiting for file...';

  if (!chosenPath) {
    qs('#bwaFileinputloading')!.classList.add('is-hidden');
    qs('#bwaEntry')!.classList.remove('is-hidden');
    return;
  }

  qs('#bwaFileSpanInfo')!.textContent = 'Loading file info...';
  if (isDragDrop === true) {
    qs('#bwaEntry')!.classList.add('is-hidden');
    qs('#bwaFileinputloading')!.classList.remove('is-hidden');
  }

  const request = selection.read(selected)!;
  try {
    const info = await fileInfo(chosenPath, { si: settings.lookupMisc.useStandardSize });
    if (!request()) return;
    qs('#bwaFileSpanInfo')!.textContent = 'Loading file contents...';
    const contents = await csvParseFile(chosenPath);
    if (!request()) return;
    useParsedFile(info, contents);
  } catch (e) {
    if (!request()) return;
    error(`Failed to read file: ${e}`);
    showFileError('Could not load the file. Choose another file or try again.');
    return;
  }

  qs('#bwaFileinputloading')!.classList.add('is-hidden');
  qs('#bwaFileinputconfirm')!.classList.remove('is-hidden');

  try {
    await watcher.watch('bwa', chosenPath, { persistent: false }, (evt) => {
      if (evt.event === 'change') void refreshBwaFile(chosenPath, selected);
    });
  } catch (e) {
    if (selection.isCurrent(selected)) error(`Failed to watch file: ${e}`);
  }
}

void listen<{ filePath: string | string[] | null; isDragDrop?: boolean }>('bwa:fileinput.confirmation', ({ filePath, isDragDrop }) => {
  void handleFileConfirmation(filePath, isDragDrop);
});

/*
  $('#bwaEntryButtonOpen').click(function() {...});
    Bulk whois, file input, entry container button
 */
void on('click', '#bwaEntryButtonOpen', () => {
  qs('#bwaEntry')!.classList.add('is-hidden');
  const loader = qs('#bwaFileinputloading')!;
  loader.classList.remove('is-hidden');
  const selected = selection.select();
  setTimeout(async () => {
    try {
      if (!selection.isCurrent(selected)) return;
      const filePath = await openCsvJsonDialog();
      if (selection.isCurrent(selected)) await handleFileConfirmation(filePath);
    } catch (e) {
      if (!selection.isCurrent(selected)) return;
      error(`Failed to open file picker: ${e}`);
      await handleFileConfirmation();
      showFileError('Could not open the file picker. Try again.');
    }
  }, 10);
});

/*
  $('#bwaFileinputconfirmButtonCancel').click(function() {...});
    Bulk whois, file input, cancel button, file confirmation
 */
void on('click', '#bwaFileinputconfirmButtonCancel', () => {
  selection.select();
  watcher.close();
  bwaFileContents = undefined;
  qs('#bwaFileinputconfirm')!.classList.add('is-hidden');
  qs('#bwaEntry')!.classList.remove('is-hidden');
});

/*
  $('#bwaFileinputconfirmButtonStart').click(function() {...});
    Bulk whois, file input, start button, file confirmation
 */
void on('click', '#bwaFileinputconfirmButtonStart', () => {
  const contents = bwaFileContents;
  if (!contents) return;
  const selected = selection.select();
  watcher.close();
  void (async () => {
    try {
      const data = await bwaAnalyserStart(contents);
      if (selection.isCurrent(selected)) renderAnalyser(data);
    } catch (e) {
      if (selection.isCurrent(selected)) error(`Failed to start analysis: ${e}`);
    }
  })();
});
