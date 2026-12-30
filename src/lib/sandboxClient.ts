import type {
  ExecutionResult,
  SandboxRunRequest,
  WorkerRequestEnvelope,
  WorkerResponseEnvelope,
} from '../types/sandbox';

export interface WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

export interface SandboxClientOptions {
  watchdogMs?: number;
  createWorker?: () => WorkerLike;
}

interface PendingExecution {
  id: number;
  resolve: (result: ExecutionResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_WATCHDOG_MS = 2500;

function defaultCreateWorker(): WorkerLike {
  return new Worker(new URL('../workers/sandbox.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
}

export class SandboxClient {
  private readonly watchdogMs: number;
  private readonly createWorker: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private nextId = 0;
  private pending: PendingExecution | null = null;
  private disposed = false;

  constructor(options: SandboxClientOptions = {}) {
    this.watchdogMs = options.watchdogMs ?? DEFAULT_WATCHDOG_MS;
    this.createWorker = options.createWorker ?? defaultCreateWorker;
    this.spawnWorker();
  }

  private spawnWorker(): void {
    if (this.disposed) return;
    const worker = this.createWorker();
    worker.onmessage = (event) => {
      const msg = event.data as WorkerResponseEnvelope | undefined;
      if (!msg || !this.pending || msg.id !== this.pending.id) return;
      const current = this.pending;
      this.pending = null;
      clearTimeout(current.timer);
      current.resolve(msg.result);
    };
    worker.onerror = (event) => {
      if (!this.pending) {
        if (this.worker === worker) {
          worker.onmessage = null;
          worker.onerror = null;
          worker.terminate();
          this.worker = null;
        }
        return;
      }
      const current = this.pending;
      this.pending = null;
      clearTimeout(current.timer);
      this.respawnWorker();
      current.resolve({
        ok: false,
        kind: 'runtime',
        error: event.message || 'Sandbox worker crashed unexpectedly.',
        logs: [],
        stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
      });
    };
    this.worker = worker;
  }

  private respawnWorker(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.spawnWorker();
  }

  run(request: SandboxRunRequest): Promise<ExecutionResult> {
    if (this.disposed) {
      return Promise.resolve({
        ok: false,
        kind: 'runtime',
        error: 'Sandbox client has been disposed.',
        logs: [],
        stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
      });
    }

    if (!this.worker) {
      this.spawnWorker();
    }

    // Supersede any in-flight request (latest-wins for 60fps slider drags)
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.resolve({
        ok: false,
        kind: 'interrupt',
        error: 'Superseded by newer execution request.',
        logs: [],
        stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
      });
      this.pending = null;
    }

    const id = ++this.nextId;
    return new Promise<ExecutionResult>((resolve) => {
      const timer = setTimeout(() => {
        if (!this.pending || this.pending.id !== id) return;
        this.pending = null;
        this.respawnWorker();
        resolve({
          ok: false,
          kind: 'watchdog_timeout',
          error: `Watchdog terminated unresponsive worker after ${this.watchdogMs}ms and respawned a clean sandbox.`,
          logs: [],
          stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
        });
      }, this.watchdogMs);

      this.pending = { id, resolve, timer };
      const envelope: WorkerRequestEnvelope = { id, request };
      try {
        this.worker?.postMessage(envelope);
      } catch (err) {
        clearTimeout(timer);
        if (this.pending?.id === id) {
          this.pending = null;
        }
        resolve({
          ok: false,
          kind: 'runtime',
          error: err instanceof Error ? err.message : String(err),
          logs: [],
          stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
        });
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending = null;
    }
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }
}
