/**
 * Dedicated ES-module Web Worker hosting the QuickJS WebAssembly runtime.
 *
 * @remarks
 * Loads `@jitl/quickjs-wasmfile-release-sync` via Vite's `?url` asset import so the
 * `.wasm` binary bundles cleanly in both `vite dev` and `vite build` without main-thread
 * blocking or CSP violations.
 *
 * @module
 */
import RELEASE_SYNC from '@jitl/quickjs-wasmfile-release-sync';
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten';
import { QuickJSSandboxCore } from '../lib/sandboxCore';
import type {
  WorkerRequestEnvelope,
  WorkerResponseEnvelope,
} from '../types/sandbox';

let corePromise: Promise<QuickJSSandboxCore> | null = null;

function getCore(): Promise<QuickJSSandboxCore> {
  if (!corePromise) {
    const variant = newVariant(RELEASE_SYNC, {
      wasmLocation: wasmUrl,
    });
    corePromise = newQuickJSWASMModuleFromVariant(variant).then((wasmModule) =>
      QuickJSSandboxCore.create({ wasmModule }),
    );
  }
  return corePromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequestEnvelope>) => {
  const { id, request } = event.data;
  try {
    const core = await getCore();
    const result = core.execute(request);
    const response: WorkerResponseEnvelope = { id, result };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponseEnvelope = {
      id,
      result: {
        ok: false,
        kind: 'runtime',
        error: err instanceof Error ? err.message : String(err),
        logs: [],
        stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
      },
    };
    self.postMessage(response);
  }
};
