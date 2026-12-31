/**
 * URL routing, loopback/Origin trust-boundary validation, and safe filename checks
 * shared between the browser client and `vite-plugin-codex-bridge.ts` (ADRs 0002, 0004, 0005).
 *
 * @module
 */

/** Vite dev-server WebSocket endpoint that spawns `codex app-server --stdio`. */
export const CODEX_BRIDGE_PATH = '/__codex_bridge';
/** Vite dev/preview WebSocket proxy endpoint that strips browser `Origin` for loopback Codex servers. */
export const CODEX_PROXY_PATH = '/__codex_proxy';
/** Read-only HTTP endpoint listing safe dataset files inside `data/`. */
export const DATA_LIST_PATH = '/__data/list';
/** Read-only HTTP endpoint serving a single safe dataset file from `data/`. */
export const DATA_FILE_PATH = '/__data/file';

const ALLOWED_DATA_EXT_RE = /\.(csv|tsv|json|geojson)$/i;

/**
 * Validates that a requested dataset filename is a flat basename with an allowed
 * tabular/JSON extension (`.csv`, `.tsv`, `.json`, `.geojson`) and no path traversal.
 *
 * @param name - Raw filename query parameter or directory entry name.
 * @returns `true` if the filename is safe to resolve inside `data/`.
 */
export function isSafeDataFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.startsWith('.')) return false;
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return false;
  }
  return ALLOWED_DATA_EXT_RE.test(trimmed);
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/**
 * Checks whether an HTTP `Host` header refers strictly to a loopback interface
 * (`localhost`, `127.0.0.1`, or `[::1]`), defeating DNS-rebinding attacks.
 *
 * @param rawHost - Raw HTTP `Host` header value (with optional port).
 * @returns `true` when the header parses cleanly as a loopback host.
 */
export function isLoopbackHostHeader(rawHost: string | undefined): boolean {
  const trimmed = (rawHost ?? '').trim();
  if (!trimmed || /\s|\//.test(trimmed)) return false;
  try {
    const parsed = new URL(`http://${trimmed}`);
    if (parsed.host.toLowerCase() !== trimmed.toLowerCase()) return false;
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Enforces the dev-server trust boundary (ADR 0005): requires a loopback `Host` header
 * and, whenever an `Origin` header is present (all browser requests), requires its
 * scheme to be `http:`/`https:` and its `host` to exactly match `Host`.
 *
 * @param headers - Incoming HTTP or WebSocket upgrade request headers.
 * @returns `true` if the request is trusted for `/__codex_*` and `/__data/*`.
 */
export function isTrustedLocalRequest(headers: {
  origin?: string | string[];
  host?: string | string[];
}): boolean {
  const rawHost = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const host = (rawHost ?? '').trim().toLowerCase();
  if (!isLoopbackHostHeader(host)) return false;

  const rawOrigin = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  const origin = (rawOrigin ?? '').trim();
  if (!origin) return true; // Non-browser local client (e.g. curl / CLI)
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

/**
 * Validates that a WebSocket URL uses `ws:` or `wss:` and targets a loopback host.
 *
 * @param raw - User-entered WebSocket URL string.
 * @returns `true` if `raw` points to a loopback WebSocket server.
 */
export function isLoopbackWsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
      return false;
    }
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Inputs required to resolve the browser WebSocket connection URL. */
export interface BuildConnectionUrlOptions {
  /** User-configured target WebSocket URL (e.g. `'ws://127.0.0.1:4500'`). */
  wsUrl: string;
  /** When `true`, connects to the Vite stdio bridge (`/__codex_bridge`). */
  useDevBridge: boolean;
  /** Active page protocol (`window.location.protocol`). */
  locationProtocol: string;
  /** Active page host and port (`window.location.host`). */
  locationHost: string;
}

/**
 * Resolves the browser WebSocket URL for connecting to `codex app-server`.
 *
 * @remarks
 * Loopback `ws://` targets are automatically routed through `/__codex_proxy?target=...`
 * so `codex app-server` does not reject browser `Origin` headers with `403 Forbidden`,
 * while the proxy enforces same-origin protection via {@link isTrustedLocalRequest}.
 *
 * @param opts - Target URL, bridge toggle, and current page origin components.
 * @returns WebSocket URL to pass to `new WebSocket(...)`.
 */
export function buildCodexConnectionUrl(opts: BuildConnectionUrlOptions): string {
  const wsProto = opts.locationProtocol === 'https:' ? 'wss:' : 'ws:';
  const baseOrigin = `${wsProto}//${opts.locationHost}`;

  if (opts.useDevBridge) {
    return `${baseOrigin}${CODEX_BRIDGE_PATH}`;
  }

  const trimmed = opts.wsUrl.trim();
  if (isLoopbackWsUrl(trimmed)) {
    return `${baseOrigin}${CODEX_PROXY_PATH}?target=${encodeURIComponent(trimmed)}`;
  }

  return trimmed;
}
