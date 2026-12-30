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
} from './src/lib/codexProxy.ts';

export { CODEX_BRIDGE_PATH, CODEX_PROXY_PATH, DATA_FILE_PATH, DATA_LIST_PATH };

function attachDataMiddleware(
  middlewares: Connect.Server,
  projectRoot: string,
): void {
  const dataDir = path.resolve(projectRoot, 'data');

  middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const rawUrl = req.url ?? '';
    if (rawUrl === DATA_LIST_PATH || rawUrl.startsWith(`${DATA_LIST_PATH}?`)) {
      try {
        const entries = await fs.readdir(dataDir, { withFileTypes: true }).catch(() => []);
        const files: Array<{ name: string; size: number }> = [];
        for (const entry of entries) {
          if (!entry.isFile() || !isSafeDataFilename(entry.name)) continue;
          const stat = await fs.stat(path.join(dataDir, entry.name));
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

    if (rawUrl.startsWith(DATA_FILE_PATH)) {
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
        const content = await fs.readFile(targetPath, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain;charset=utf-8');
        res.end(content);
      } catch {
        res.statusCode = 404;
        res.end('Dataset not found');
      }
      return;
    }

    next();
  });
}

function attachCodexEndpoints(
  httpServer: Server,
  warn: (msg: string) => void,
): void {
  const bridgeWss = new WebSocketServer({ noServer: true });
  const proxyWss = new WebSocketServer({ noServer: true });
  const activeChildren = new Set<ChildProcessWithoutNullStreams>();
  const activeUpstreams = new Set<WebSocket>();

  httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
    const rawUrl = req.url ?? '';
    if (rawUrl.startsWith(CODEX_BRIDGE_PATH)) {
      bridgeWss.handleUpgrade(req, socket, head, (ws) => {
        bridgeWss.emit('connection', ws, req);
      });
      return;
    }

    if (rawUrl.startsWith(CODEX_PROXY_PATH)) {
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
