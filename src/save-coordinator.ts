import { canSave } from './model';

export interface SavePort {
  isCurrentFile(): boolean;
  snapshot(base: string): Promise<void>;
  process(update: (disk: string) => string): Promise<unknown>;
  recover(latest: string, error: unknown): Promise<void>;
  status(state: 'saving' | 'saved' | 'blocked'): void;
}

// One coordinator belongs to one file session. Coalesce only queued writes;
// never change an in-flight write or overwrite an externally changed file.
export class SaveCoordinator {
  base: string;
  blocked = false;
  private latest: string;
  private queued?: string;
  private running?: Promise<void>;
  private snapshotted = false;
  constructor(base: string, private port: SavePort) { this.base = this.latest = base; }
  acceptExternal(text: string) {
    if (this.blocked || this.running) throw Error('Cannot replace an active save');
    this.base = this.latest = text;
    this.snapshotted = false;
  }
  get pending() { return !!this.running; }
  get settled(): Promise<void> { return this.running || Promise.resolve(); }
  enqueue(text: string): Promise<void> {
    if (this.blocked) return this.settled;
    this.latest = text;
    this.queued = text;
    if (!this.running) {
      this.port.status('saving');
      this.running = Promise.resolve().then(() => this.drain()).finally(() => {
        this.running = undefined;
        // A caller may enqueue between drain completion and this continuation.
        if (this.queued !== undefined && !this.blocked) return this.enqueue(this.queued);
      });
    }
    return this.running;
  }
  private checkFile() {
    // An identical replacement at the same path passes a content-only check.
    if (!this.port.isCurrentFile()) throw new Error('原文件已删除或被替换');
  }
  private async drain() {
    try {
      while (this.queued !== undefined) {
        const desired = this.queued; this.queued = undefined;
        if (desired === this.base) continue;
        if (!this.snapshotted) {
          this.checkFile();
          await this.port.snapshot(this.base);
          this.snapshotted = true;
        }
        this.checkFile();
        await this.port.process(disk => {
          this.checkFile();
          if (!canSave(disk, this.base, desired)) throw new Error('文件被其他窗口或同步程序修改');
          return desired;
        });
        this.base = desired;
      }
      this.port.status('saved');
    } catch (error) {
      this.blocked = true; this.queued = undefined;
      this.port.status('blocked');
      await this.port.recover(this.latest, error);
    }
  }
}
