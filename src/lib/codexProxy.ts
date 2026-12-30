export const CODEX_BRIDGE_PATH = '/__codex_bridge';
export const CODEX_PROXY_PATH = '/__codex_proxy';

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
