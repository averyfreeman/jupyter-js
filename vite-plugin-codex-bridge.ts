/**
 * Vite dev- and preview-server plugin providing loopback-guarded WebSocket endpoints
 * (`/__codex_proxy`, `/__codex_bridge`) and read-only, `realpath`-contained local dataset
 * routes (`/__data/list`, `/__data/file`) (ADRs 0002, 0004, and 0005).
 *
 * @module
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';
import {
  CODEX_BRIDGE_PATH,
  CODEX_PROXY_PATH,
  DATA_FILE_PATH,
  DATA_LIST_PATH,
  isLoopbackWsUrl,
  isSafeDataFilename,
  isTrustedLocalRequest,
} from './src/lib/codexProxy.ts';

export { CODEX_BRIDGE_PATH, CODEX_PROXY_PATH, DATA_FILE_PATH, DATA_LIST_PATH };

/**
 * Mounts the read-only `/__data/list` and `/__data/file` HTTP middleware onto a Vite Connect
 * server, enforcing {@link isTrustedLocalRequest} and `fs.realpath` containment inside `data/`.
 *
 * @param middlewares - Vite Connect middleware pipeline.
 * @param projectRoot - Workspace root directory containing the `data/` folder.
 */
export function attachDataMiddleware(
  middlewares: Connect.Server,
  projectRoot: string,
): void {
  const dataDir = path.resolve(projectRoot, 'data');

  middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const rawUrl = req.url ?? '';
    const isList = rawUrl === DATA_LIST_PATH || rawUrl.startsWith(`${DATA_LIST_PATH}?`);
    const isFile = rawUrl.startsWith(DATA_FILE_PATH);
    if (!isList && !isFile) {
      next();
      return;
    }

    if (!isTrustedLocalRequest({ origin: req.headers.origin, host: req.headers.host })) {
      res.statusCode = 403;
      res.end('Forbidden: cross-origin or non-loopback request rejected.');
      return;
    }

    if (isList) {
      try {
        const realDataDir = await fs.realpath(dataDir).catch(() => null);
        if (!realDataDir) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json;charset=utf-8');
          res.end(JSON.stringify({ files: [] }));
          return;
        }
        const entries = await fs.readdir(realDataDir, { withFileTypes: true }).catch(() => []);
        const files: Array<{ name: string; size: number }> = [];
        for (const entry of entries) {
          if (!isSafeDataFilename(entry.name)) continue;
          const candidate = path.join(realDataDir, entry.name);
          const realCandidate = await fs.realpath(candidate).catch(() => null);
          if (!realCandidate || !realCandidate.startsWith(realDataDir + path.sep)) continue;
          const stat = await fs.stat(realCandidate).catch(() => null);
          if (!stat || !stat.isFile()) continue;
          files.push({ name: entry.name, size: stat.size });
        }
        files.sort((a, b) => a.name.localeCompare(b.name));
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json;charset=utf-8');
        res.end(JSON.stringify({ files }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json;charset=utf-8');
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to list data/' }));
      }
      return;
    }

    if (isFile) {
      const parsed = new URL(rawUrl, 'http://localhost');
      const name = parsed.searchParams.get('name') ?? '';
      if (!isSafeDataFilename(name)) {
        res.statusCode = 400;
        res.end('Invalid dataset filename');
        return;
      }
      const targetPath = path.resolve(dataDir, name);
      if (!targetPath.startsWith(dataDir + path.sep)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }
      try {
        const realDataDir = await fs.realpath(dataDir);
        const realTarget = await fs.realpath(targetPath);
        if (!realTarget.startsWith(realDataDir + path.sep)) {
          res.statusCode = 403;
          res.end('Forbidden: symlink escapes data/');
          return;
        }
        const content = await fs.readFile(realTarget, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain;charset=utf-8');
        res.end(content);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        res.statusCode = code === 'ENOENT' ? 404 : 403;
        res.end(code === 'ENOENT' ? 'Dataset not found' : 'Forbidden');
      }
      return;
    }
  });
}

/**
 * Attaches `/__codex_proxy` (same-origin loopback WS proxy) and `/__codex_bridge`
 * (`codex app-server --stdio` WebSocket bridge) upgrade handlers to a Vite HTTP server,
 * rejecting any cross-origin or non-loopback `Host` upgrades with HTTP `403`.
 *
 * @param httpServer - Underlying Node `http.Server` managed by Vite.
 * @param warn - Logger callback for rejected upgrades and upstream errors.
 */
export function attachCodexEndpoints(
  httpServer: Server,
  warn: (msg: string) => void,
): void {
  const bridgeWss = new WebSocketServer({ noServer: true });
  const proxyWss = new WebSocketServer({ noServer: true });
  const activeChildren = new Set<ChildProcessWithoutNullStreams>();
  const activeUpstreams = new Set<WebSocket>();

  httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
    const rawUrl = req.url ?? '';
    const isBridge = rawUrl.startsWith(CODEX_BRIDGE_PATH);
    const isProxy = rawUrl.startsWith(CODEX_PROXY_PATH);
    if (!isBridge && !isProxy) return;

    if (!isTrustedLocalRequest({ origin: req.headers.origin, host: req.headers.host })) {
      warn(
        `[codex-bridge] rejected untrusted WebSocket upgrade (host=${String(req.headers.host ?? '')}, origin=${String(req.headers.origin ?? '')})`,
      );
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (isBridge) {
      bridgeWss.handleUpgrade(req, socket, head, (ws) => {
        bridgeWss.emit('connection', ws, req);
      });
      return;
    }

    if (isProxy) {
      proxyWss.handleUpgrade(req, socket, head, (ws) => {
        proxyWss.emit('connection', ws, req);
      });
    }
  });

  // 1. Localhost WS Proxy: strips browser Origin header so codex app-server does not 403
  proxyWss.on('connection', (clientWs: WebSocket, req: IncomingMessage) => {
    const parsed = new URL(req.url ?? CODEX_PROXY_PATH, 'http://localhost');
    const target = parsed.searchParams.get('target') ?? 'ws://127.0.0.1:4500';

    if (!isLoopbackWsUrl(target)) {
      clientWs.close(1008, 'Only loopback ws:// targets (127.0.0.1 / localhost) are permitted.');
      return;
    }

    const pendingClientMessages: Array<{ data: WebSocket.RawData; isBinary: boolean }> = [];
    const upstream = new WebSocket(target);
    activeUpstreams.add(upstream);

    upstream.on('open', () => {
      for (const msg of pendingClientMessages) {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.send(msg.data, { binary: msg.isBinary });
        }
      }
      pendingClientMessages.length = 0;
    });

    upstream.on('message', (data, isBinary) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(data, { binary: isBinary });
      }
    });

    upstream.on('close', (code, reason) => {
      activeUpstreams.delete(upstream);
      if (clientWs.readyState === WebSocket.OPEN) {
        const safeCode = code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000;
        clientWs.close(safeCode, reason.toString('utf8'));
      }
    });

    upstream.on('error', (err) => {
      activeUpstreams.delete(upstream);
      warn(`[codex-proxy] upstream error (${target}): ${err.message}`);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, `Upstream error: ${err.message}`);
      }
    });

    clientWs.on('message', (data, isBinary) => {
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary: isBinary });
      } else if (upstream.readyState === WebSocket.CONNECTING) {
        pendingClientMessages.push({ data, isBinary });
      }
    });

    clientWs.on('close', () => {
      if (
        upstream.readyState === WebSocket.OPEN ||
        upstream.readyState === WebSocket.CONNECTING
      ) {
        upstream.close();
      }
      activeUpstreams.delete(upstream);
    });
  });

  // 2. Stdio Bridge: spawns `codex app-server --stdio` per connection
  bridgeWss.on('connection', (ws: WebSocket) => {
    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn('codex', ['app-server', '--stdio'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: process.env,
      });
    } catch (err) {
      ws.close(1011, err instanceof Error ? err.message : 'Failed to spawn codex');
      return;
    }

    activeChildren.add(child);
    let stdoutBuffer = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdoutBuffer += chunk;
      let idx = stdoutBuffer.indexOf('\n');
      while (idx !== -1) {
        const line = stdoutBuffer.slice(0, idx).trim();
        stdoutBuffer = stdoutBuffer.slice(idx + 1);
        if (line.length > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(line);
        }
        idx = stdoutBuffer.indexOf('\n');
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      warn(`[codex-bridge] ${chunk.trim()}`);
    });

    child.on('exit', (code) => {
      activeChildren.delete(child);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, `codex app-server exited (${code ?? 'null'})`);
      }
    });

    child.on('error', (err) => {
      activeChildren.delete(child);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, err.message);
      }
    });

    ws.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      if (!child.killed && child.stdin.writable) {
        child.stdin.write(text.endsWith('\n') ? text : `${text}\n`);
      }
    });

    ws.on('close', () => {
      if (!child.killed) {
        child.kill('SIGTERM');
      }
      activeChildren.delete(child);
    });
  });

  httpServer.on('close', () => {
    for (const child of activeChildren) {
      if (!child.killed) child.kill('SIGTERM');
    }
    activeChildren.clear();
    for (const upstream of activeUpstreams) {
      try {
        upstream.terminate();
      } catch {
        // ignore
      }
    }
    activeUpstreams.clear();
    bridgeWss.close();
    proxyWss.close();
  });
}

/**
 * Creates the `vite-plugin-codex-bridge` plugin registered in `vite.config.ts` for both
 * `vite dev` (`configureServer`) and `vite preview` (`configurePreviewServer`).
 *
 * @returns Configured Vite `Plugin`.
 */
export function codexBridgePlugin(): Plugin {
  return {
    name: 'vite-plugin-codex-bridge',
    configureServer(server: ViteDevServer) {
      attachDataMiddleware(server.middlewares, server.config.root);
      if (!server.httpServer) return;
      attachCodexEndpoints(server.httpServer as Server, (msg) =>
        server.config.logger.warn(msg),
      );
    },
    configurePreviewServer(server: PreviewServer) {
      attachDataMiddleware(server.middlewares, server.config.root);
      if (!server.httpServer) return;
      attachCodexEndpoints(server.httpServer as Server, (msg) =>
        server.config.logger.warn(msg),
      );
    },
  };
}
