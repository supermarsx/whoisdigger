/** Keep asynchronous file reads tied to the selection that started them. */
export class FileSelection {
  private selected = 0;
  private readVersion = 0;

  select(): number {
    return ++this.selected;
  }

  isCurrent(selected: number): boolean {
    return selected === this.selected;
  }

  /** Start a read only for the current file; only its latest read may commit. */
  read(selected: number): (() => boolean) | undefined {
    if (!this.isCurrent(selected)) return undefined;
    const version = ++this.readVersion;
    return () => this.isCurrent(selected) && version === this.readVersion;
  }
}
