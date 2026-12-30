export const CODEX_BRIDGE_PATH = '/__codex_bridge';
export const CODEX_PROXY_PATH = '/__codex_proxy';
export const DATA_LIST_PATH = '/__data/list';
export const DATA_FILE_PATH = '/__data/file';

const ALLOWED_DATA_EXT_RE = /\.(csv|tsv|json|geojson)$/i;

export function isSafeDataFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.startsWith('.')) return false;
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return false;
  }
  return ALLOWED_DATA_EXT_RE.test(trimmed);
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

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

export interface BuildConnectionUrlOptions {
  wsUrl: string;
  useDevBridge: boolean;
  locationProtocol: string;
  locationHost: string;
}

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
