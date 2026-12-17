/** Options accepted by the watch function (mirrors a subset of Node's fs.WatchOptions) */
export interface WatchOptions {
  persistent?: boolean;
  recursive?: boolean;
  encoding?: BufferEncoding | null;
}

export interface WatchEvent {
  event: string;
  filename: string | null;
}

export type WatchFn = (
  prefix: string,
  path: string,
  opts: WatchOptions,
  cb: (evt: WatchEvent) => void
) => Promise<{ close: () => void }>;

export class FileWatcherManager {
  private watcher: { close: () => void } | undefined;
  private generation = 0;
  constructor(private readonly watchFn: WatchFn) {}

  async watch(
    prefix: string,
    path: string,
    opts: WatchOptions,
    cb: (evt: WatchEvent) => void
  ): Promise<void> {
    this.close();
    const generation = this.generation;
    let watcher: { close: () => void };
    try {
      watcher = await this.watchFn(prefix, path, opts, (evt) => {
        if (generation === this.generation) cb(evt);
      });
    } catch (error) {
      if (generation === this.generation) throw error;
      return;
    }
    if (generation !== this.generation) {
      watcher.close();
      return;
    }
    this.watcher = watcher;
  }

  close(): void {
    this.generation += 1;
    const watcher = this.watcher;
    this.watcher = undefined;
    watcher?.close();
  }
}
