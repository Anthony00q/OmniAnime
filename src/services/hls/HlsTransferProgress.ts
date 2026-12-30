const SAMPLE_INTERVAL_MS = 250;
const SPEED_WINDOW_MS = 2500;

interface TransferSample {
  bytes: number;
  elapsedMs: number;
  at: number;
}

export class HlsTransferProgress {
  private readonly partial = new Map<number, number>();
  private readonly samples: TransferSample[] = [];
  private completed = 0;
  private pendingBytes = 0;
  private sampledAt = 0;
  private lastReceivedAt = 0;
  private timer?: ReturnType<typeof setTimeout>;
  speedBps = 0;

  constructor(
    private readonly total: number,
    private readonly onSample: () => void,
  ) {}

  get fraction(): number {
    let received = this.completed;
    for (const fraction of this.partial.values()) received += fraction;
    return Math.min(1, received / this.total);
  }

  restorePrefix(count: number): void {
    this.completed = count;
  }

  complete(index: number): void {
    this.partial.delete(index);
    this.completed++;
  }

  retry(index: number): void {
    this.partial.delete(index);
  }

  receive(index: number | undefined, bytes: number, loaded: number, total?: number): void {
    if (bytes <= 0) return;
    if (index !== undefined && total !== undefined && Number.isSafeInteger(total) && total > 0) {
      this.partial.set(index, Math.min(0.99, loaded / total));
    }
    const now = performance.now();
    this.pendingBytes += bytes;
    this.lastReceivedAt = now;
    if (!this.timer) {
      this.sampledAt = now;
      this.schedule();
    }
  }

  private schedule(): void {
    this.timer = setTimeout(() => this.sample(), SAMPLE_INTERVAL_MS);
  }

  private sample(): void {
    this.timer = undefined;
    const now = performance.now();
    if (now - this.lastReceivedAt >= SPEED_WINDOW_MS) {
      this.samples.length = 0;
      this.pendingBytes = 0;
      this.speedBps = 0;
      this.onSample();
      return;
    }

    this.samples.push({ bytes: this.pendingBytes, elapsedMs: now - this.sampledAt, at: now });
    this.pendingBytes = 0;
    this.sampledAt = now;
    while (this.samples.length > 1 && now - this.samples[0].at >= SPEED_WINDOW_MS) this.samples.shift();
    const { bytes, elapsedMs } = this.samples.reduce(
      (sum, sample) => ({ bytes: sum.bytes + sample.bytes, elapsedMs: sum.elapsedMs + sample.elapsedMs }),
      { bytes: 0, elapsedMs: 0 },
    );
    this.speedBps = elapsedMs > 0 ? (bytes * 1000) / elapsedMs : 0;
    this.schedule();
    this.onSample();
  }

  stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.partial.clear();
    this.samples.length = 0;
    this.completed = 0;
    this.pendingBytes = 0;
    this.speedBps = 0;
  }
}
