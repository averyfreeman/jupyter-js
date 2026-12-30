import { describe, expect, it } from 'vitest';
import {
  buildCodexConnectionUrl,
  isLoopbackWsUrl,
  isSafeDataFilename,
} from './codexProxy';

describe('codexProxy helpers', () => {
  it('allows only loopback ws/wss URLs to prevent open proxy abuse', () => {
    expect(isLoopbackWsUrl('ws://127.0.0.1:4500')).toBe(true);
    expect(isLoopbackWsUrl('ws://localhost:4500')).toBe(true);
    expect(isLoopbackWsUrl('wss://[::1]:4500')).toBe(true);

    expect(isLoopbackWsUrl('ws://example.com:4500')).toBe(false);
    expect(isLoopbackWsUrl('http://127.0.0.1:4500')).toBe(false);
    expect(isLoopbackWsUrl('not-a-url')).toBe(false);
  });

  it('routes loopback targets through /__codex_proxy and bridge mode through /__codex_bridge', () => {
    expect(
      buildCodexConnectionUrl({
        wsUrl: 'ws://127.0.0.1:4500',
        useDevBridge: false,
        locationProtocol: 'http:',
        locationHost: 'localhost:5173',
      }),
    ).toBe('ws://localhost:5173/__codex_proxy?target=ws%3A%2F%2F127.0.0.1%3A4500');

    expect(
      buildCodexConnectionUrl({
        wsUrl: 'ws://127.0.0.1:4500',
        useDevBridge: true,
        locationProtocol: 'http:',
        locationHost: 'localhost:5173',
      }),
    ).toBe('ws://localhost:5173/__codex_bridge');

    expect(
      buildCodexConnectionUrl({
        wsUrl: 'wss://remote-codex.example.com/ws',
        useDevBridge: false,
        locationProtocol: 'https:',
        locationHost: 'notebook.example.com',
      }),
    ).toBe('wss://remote-codex.example.com/ws');
  });

  it('validates safe data filenames and rejects path traversal or unsupported extensions', () => {
    expect(isSafeDataFilename('1988-2003_BEA-income-per-capita-50-states.csv')).toBe(true);
    expect(isSafeDataFilename('regions.geojson')).toBe(true);
    expect(isSafeDataFilename('../package.json')).toBe(false);
    expect(isSafeDataFilename('sub/file.csv')).toBe(false);
    expect(isSafeDataFilename('.env')).toBe(false);
    expect(isSafeDataFilename('script.sh')).toBe(false);
  });
});
