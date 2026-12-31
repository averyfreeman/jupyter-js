import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import {
  isLoopbackHostHeader,
  isTrustedLocalRequest,
} from './codexProxy';
import {
  attachCodexEndpoints,
  attachDataMiddleware,
} from '../../vite-plugin-codex-bridge';

function createConnectAdapter() {
  const stack: Array<
    (req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void
  > = [];
  return {
    use(
      fn: (
        req: http.IncomingMessage,
        res: http.ServerResponse,
        next: () => void,
      ) => void,
    ) {
      stack.push(fn);
    },
    handle(req: http.IncomingMessage, res: http.ServerResponse) {
      let i = 0;
      const next = () => {
        const fn = stack[i++];
        if (fn) {
          fn(req, res, next);
        } else if (!res.writableEnded) {
          res.statusCode = 404;
          res.end('Not found');
        }
      };
      next();
    },
  };
}

describe('dev-server trust boundary (B1 & B6)', () => {
  const servers: Array<http.Server | WebSocketServer> = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop();
      await new Promise<void>((resolve) => {
        if (!s) return resolve();
        s.close(() => resolve());
      });
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('validates loopback Host headers and same-origin Origin headers', () => {
    expect(isLoopbackHostHeader('localhost:5173')).toBe(true);
    expect(isLoopbackHostHeader('127.0.0.1:5173')).toBe(true);
    expect(isLoopbackHostHeader('[::1]:5173')).toBe(true);
    expect(isLoopbackHostHeader('evil.example:5173')).toBe(false);
    expect(isLoopbackHostHeader('')).toBe(false);

    expect(
      isTrustedLocalRequest({
        host: 'localhost:5173',
        origin: 'http://localhost:5173',
      }),
    ).toBe(true);
    expect(
      isTrustedLocalRequest({
        host: '127.0.0.1:5173',
      }),
    ).toBe(true);
    expect(
      isTrustedLocalRequest({
        host: 'localhost:5173',
        origin: 'https://evil.example',
      }),
    ).toBe(false);
    expect(
      isTrustedLocalRequest({
        host: 'evil.example:5173',
        origin: 'http://evil.example:5173',
      }),
    ).toBe(false);
  });

  it('rejects cross-origin WebSocket upgrades to /__codex_proxy and /__codex_bridge with 403 and allows same-origin proxy', async () => {
    // Echo upstream WS server simulating codex app-server
    const upstream = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    servers.push(upstream);
    await new Promise<void>((resolve) => upstream.once('listening', resolve));
    const upstreamPort = (upstream.address() as AddressInfo).port;
    upstream.on('connection', (ws) => {
      ws.on('message', (msg) => ws.send(`echo:${msg.toString()}`));
    });

    const server = http.createServer((_req, res) => {
      res.statusCode = 404;
      res.end();
    });
    attachCodexEndpoints(server, () => {});
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;

    // 1. Foreign origin against /__codex_proxy -> 403
    const proxyStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(
        `ws://127.0.0.1:${port}/__codex_proxy?target=${encodeURIComponent(`ws://127.0.0.1:${upstreamPort}`)}`,
        { headers: { Origin: 'https://evil.example' } },
      );
      ws.once('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      ws.once('open', () => {
        ws.close();
        resolve(101);
      });
      ws.once('error', reject);
    });
    expect(proxyStatus).toBe(403);

    // 2. Foreign origin against /__codex_bridge -> 403
    const bridgeStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/__codex_bridge`, {
        headers: { Origin: 'https://evil.example' },
      });
      ws.once('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      ws.once('open', () => {
        ws.close();
        resolve(101);
      });
      ws.once('error', reject);
    });
    expect(bridgeStatus).toBe(403);

    // 3. Same-origin against /__codex_proxy -> succeeds and proxies messages
    const echoed = await new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(
        `ws://127.0.0.1:${port}/__codex_proxy?target=${encodeURIComponent(`ws://127.0.0.1:${upstreamPort}`)}`,
        { headers: { Origin: `http://127.0.0.1:${port}` } },
      );
      ws.once('open', () => ws.send('hello'));
      ws.once('message', (data) => {
        ws.close();
        resolve(data.toString());
      });
      ws.once('error', reject);
    });
    expect(echoed).toBe('echo:hello');
  });

  it('blocks foreign-origin /__data requests and symlink escapes outside data/ with 403', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'jupyter-js-data-'));
    tempDirs.push(tmpRoot);
    const dataDir = path.join(tmpRoot, 'data');
    await fs.mkdir(dataDir);
    await fs.writeFile(path.join(dataDir, 'safe.csv'), 'a,b\n1,2\n', 'utf8');

    const outsideFile = path.join(tmpRoot, 'secret.csv');
    await fs.writeFile(outsideFile, 'secret,value\nx,42\n', 'utf8');
    await fs.symlink(outsideFile, path.join(dataDir, 'escape.csv'));

    const connect = createConnectAdapter();
    attachDataMiddleware(connect as never, tmpRoot);
    const server = http.createServer((req, res) => connect.handle(req, res));
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;

    const foreignRes = await fetch(`http://127.0.0.1:${port}/__data/list`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(foreignRes.status).toBe(403);

    const symlinkRes = await fetch(
      `http://127.0.0.1:${port}/__data/file?name=escape.csv`,
      { headers: { Origin: `http://127.0.0.1:${port}` } },
    );
    expect(symlinkRes.status).toBe(403);

    const safeRes = await fetch(
      `http://127.0.0.1:${port}/__data/file?name=safe.csv`,
      { headers: { Origin: `http://127.0.0.1:${port}` } },
    );
    expect(safeRes.status).toBe(200);
    expect(await safeRes.text()).toBe('a,b\n1,2\n');
  });
});
