/**
 * Main-thread Web Worker supervisor and watchdog client for the QuickJS WASM sandbox (ADR 0001).
 *
 * @module
 */
import type {
  ExecutionResult,
  SandboxRunRequest,
  WorkerRequestEnvelope,
  WorkerResponseEnvelope,
} from '../types/sandbox';

/** Minimal Web Worker interface enabling deterministic unit tests without a browser DOM. */
export interface WorkerLike {
  /** Message handler invoked when the worker posts a {@link WorkerResponseEnvelope}. */
  onmessage: ((event: { data: unknown }) => void) | null;
  /** Error handler invoked when the worker crashes or fails to load. */
  onerror: ((event: { message?: string }) => void) | null;
  /** Posts a structured-cloneable payload to the worker. */
  postMessage(message: unknown): void;
  /** Immediately terminates the underlying worker thread. */
  terminate(): void;
}

/** Configuration options for {@link SandboxClient}. */
export interface SandboxClientOptions {
  /** Hard main-thread watchdog timeout in milliseconds before terminating and respawning (default: 2500 ms). */
  watchdogMs?: number;
  /** Optional worker factory override for tests. */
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

/**
 * Supervises a dedicated QuickJS sandbox Web Worker with latest-wins request superseding,
 * synchronous `postMessage` error recovery, and a hard watchdog timer (2500 ms default).
 */
export class SandboxClient {
  private readonly watchdogMs: number;
  private readonly createWorker: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private nextId = 0;
  private pending: PendingExecution | null = null;
  private disposed = false;

  /**
   * Creates a new client and spawns its initial sandbox Web Worker.
   *
   * @param options - Optional watchdog timeout and worker factory overrides.
   */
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

  /**
   * Evaluates a Notebook Cell in the background Web Worker, superseding any earlier
   * in-flight request (latest-wins semantics for 60fps slider drags).
   *
   * @param request - Cell source, reactive `params`, and frozen `datasets`.
   * @returns Resolves with an {@link ExecutionResult}; never rejects on worker crashes,
   *   `postMessage` clone errors, or watchdog timeouts.
   */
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

  /** Permanently disposes the client, clearing active timers and terminating the worker. */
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
