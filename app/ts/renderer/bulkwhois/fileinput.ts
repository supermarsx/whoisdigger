import type { FileInfoResult } from '../../common/bridge/types.js';
import { debugFactory, errorFactory } from '../../common/logger.js';
import { fs, path, fileInfo } from '../../common/bridge/filesystem.js';
import { watch } from '../../common/bridge/filesystem.js';
import { openTextFileDialog } from '../../common/bridge/dialogs.js';
import { bulkWhoisLookupFromFile } from '../../common/bridge/bulk.js';
import { listen } from '../../common/bridge/core.js';
const debug = debugFactory('bulkwhois.fileinput');
const error = errorFactory('bulkwhois.fileinput');
debug('loaded');

import { tableReset } from './auxiliary.js';
import { qs, on } from '../../utils/dom.js';

import { formatString } from '../../common/stringformat.js';
import { settings } from '../state/settings-store.js';
import { IpcChannel } from '../../common/ipcChannels.js';
import { FileWatcherManager } from '../../utils/fileWatcher.js';
import { FileSelection } from '../../utils/fileSelection.js';

let bwFilePath: string | null = null;
let bwLineCount = 0;
const watcher = new FileWatcherManager(watch);
const selection = new FileSelection();

function showFileError(message: string): void {
  const notice = qs('#bwFileSelectionError');
  if (notice) {
    notice.textContent = message;
    notice.classList.toggle('is-hidden', !message);
  }
  if (message) {
    qs('#bwFileinputloading')!.classList.add('is-hidden');
    qs('#bwEntry')!.classList.remove('is-hidden');
  }
}


function getTimingOptions() {
  return {
    si: settings.lookupMisc.useStandardSize,
    timeBetween: settings.lookupGeneral.timeBetween,
    timeBetweenMin: settings.lookupRandomizeTimeBetween.minimum,
    timeBetweenMax: settings.lookupRandomizeTimeBetween.maximum,
    randomize: settings.lookupRandomizeTimeBetween.randomize
  };
}

function renderFileInfo(info: FileInfoResult): void {
  qs('#bwFileTdName')!.textContent = info.filename;
  qs('#bwFileTdLastmodified')!.textContent = info.mtimeFormatted ?? '';
  qs('#bwFileTdLastaccess')!.textContent = info.atimeFormatted ?? '';
  qs('#bwFileTdFilesize')!.textContent =
    info.humanSize + formatString(' ({0} line(s))', String(info.lineCount));
  qs('#bwFileTdFilepreview')!.textContent = info.filePreview + '...';

  if (info.maxEstimate) {
    qs('#bwFileSpanTimebetweenmin')!.textContent = formatString(
      '{0}ms ',
      settings.lookupRandomizeTimeBetween.minimum
    );
    qs('#bwFileSpanTimebetweenmax')!.textContent = formatString(
      '/ {0}ms',
      settings.lookupRandomizeTimeBetween.maximum
    );
    qs('#bwFileTdEstimate')!.textContent = formatString(
      '{0} to {1}',
      info.minEstimate,
      info.maxEstimate
    );
  } else {
    qs('#bwFileSpanTimebetweenminmax')!.classList.add('is-hidden');
    qs('#bwFileSpanTimebetweenmin')!.textContent = settings.lookupGeneral.timeBetween + 'ms';
    qs('#bwFileTdEstimate')!.textContent = formatString('> {0}', info.minEstimate);
  }
}

async function refreshBwFile(pathToFile: string, selected: number): Promise<void> {
  const request = selection.read(selected);
  if (!request) return;
  try {
    const info = await fileInfo(pathToFile, getTimingOptions());
    if (!request()) return;
    bwLineCount = info.lineCount;
    renderFileInfo(info);
  } catch (e) {
    if (request()) error(`Failed to reload file: ${e}`);
  }
}

async function handleFileConfirmation(
  filePath: string | string[] | null = null,
  isDragDrop = false
): Promise<void> {
  const selected = selection.select();
  showFileError('');
  watcher.close();
  bwFilePath = null;
  bwLineCount = 0;
  qs('#bwFileinputconfirm')!.classList.add('is-hidden');
  const chosenPath = Array.isArray(filePath) ? filePath[0] : filePath;
  debug(filePath);
  if (!chosenPath) {
    debug(filePath);
    qs('#bwFileinputloading')!.classList.add('is-hidden');
    qs('#bwEntry')!.classList.remove('is-hidden');
  } else {
    qs('#bwFileSpanInfo')!.textContent = 'Loading file info...';
    if (isDragDrop === true) {
      qs('#bwEntry')!.classList.add('is-hidden');
      qs('#bwFileinputloading')!.classList.remove('is-hidden');
    }

    const request = selection.read(selected)!;

    let info: FileInfoResult;
    try {
      info = await fileInfo(chosenPath, getTimingOptions());
    } catch (e) {
      if (!request()) return;
      error(`Failed to read file: ${e}`);
      showFileError('Could not load the file. Choose another file or try again.');
      return;
    }

    // Store file path for later use (content stays server-side)
    if (!request()) return;
    bwFilePath = chosenPath;
    bwLineCount = info.lineCount;

    qs('#bwFileinputloading')!.classList.add('is-hidden');
    qs('#bwFileinputconfirm')!.classList.remove('is-hidden');

    renderFileInfo(info);
    debug(info.filePreview);
    debug(info.lineCount);

    try {
      await watcher.watch('bw', chosenPath, { persistent: false }, (evt) => {
        if (evt.event === 'change') void refreshBwFile(chosenPath, selected);
      });
    } catch (e) {
      if (selection.isCurrent(selected)) error(`Failed to watch file: ${e}`);
    }
  }

  return;
}

/*
  electron.on('bulkwhois:fileinput.confirmation', function(...) {...});
    // File input, path and information confirmation container
  parameters
    event
    filePath
    isDragDrop
 */
void listen<{ filePath: string | string[] | null; isDragDrop?: boolean }>(
  IpcChannel.BulkwhoisFileinputConfirmation,
  ({ filePath, isDragDrop }) => {
    void handleFileConfirmation(filePath, isDragDrop);
  }
);

/*
  $('#bwEntryButtonFile').click(function() {...});
    File Input, Entry container button
 */
void on('click', '#bwEntryButtonFile', () => {
  qs('#bwEntry')!.classList.add('is-hidden');
  const loader = qs('#bwFileinputloading')!;
  loader.classList.remove('is-hidden');
  const selected = selection.select();
  setTimeout(async () => {
    try {
      if (!selection.isCurrent(selected)) return;
      const filePath = await openTextFileDialog();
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
  $('#bwFileButtonCancel').click(function() {...});
    File Input, cancel file confirmation
 */
void on('click', '#bwFileButtonCancel', () => {
  selection.select();
  watcher.close();
  bwFilePath = null;
  bwLineCount = 0;
  qs('#bwFileinputconfirm')!.classList.add('is-hidden');
  qs('#bwEntry')!.classList.remove('is-hidden');
});

/*
  $('#bwFileButtonConfirm').click(function() {...});
    File Input, proceed to bulk whois
 */
void on('click', '#bwFileButtonConfirm', () => {
  if (!bwFilePath) return;
  selection.select();
  watcher.close();
  const input = qs<HTMLInputElement>('#bwFileInputTlds');
  const bwTldsArray = (input?.value || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  tableReset(bwLineCount, bwTldsArray.length);
  qs('#bwFileinputconfirm')!.classList.add('is-hidden');
  qs('#bwProcessing')!.classList.remove('is-hidden');

  debug(bwFilePath);
  debug(bwTldsArray);

  // File content stays server-side — rayon splits lines in parallel
  void bulkWhoisLookupFromFile(bwFilePath, bwTldsArray);
});

/*
  dragDropInitialization (self-executing)
    Bulk whois file input by drag and drop
 */
document.addEventListener('DOMContentLoaded', () => {
  const holder = document.getElementById('bulkwhoisMainContainer') as HTMLElement | null;
  if (!holder) return;

  holder.ondragover = () => false;
  holder.ondragleave = () => false;
  holder.ondragend = () => false;
  holder.ondrop = (event) => {
    event.preventDefault();
    for (const f of Array.from(event.dataTransfer!.files)) {
      const file = f as any;
      debug(`File(s) you dragged here: ${file.path}`);
      void handleFileConfirmation(file.path, true);
    }
    return false;
  };
});

/*
  $('#bulkwhoisMainContainer').on('drop', function(...) {...});
    On Drop ipsum
 */
void on('drop', '#bulkwhoisMainContainer', (event: DragEvent) => {
  event.preventDefault();
  for (const f of Array.from(event.dataTransfer!.files)) {
    const file = f as any;
    debug(`File(s) you dragged here: ${file.path}`);
    void handleFileConfirmation(file.path, true);
  }
  return false;
});

/*
  $('#bwFileInputTlds').keyup(function(...) {...});
    ipsum
 */
qs('#bwFileInputTlds')?.addEventListener('keyup', (event: KeyboardEvent) => {
  event.preventDefault();
  if (event.key === 'Enter' || event.keyCode === 13) {
    qs('#bwFileButtonConfirm')?.dispatchEvent(new Event('click', { bubbles: true }));
  }
});
