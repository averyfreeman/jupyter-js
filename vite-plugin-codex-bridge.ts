import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Plugin, ViteDevServer } from 'vite';

export const CODEX_BRIDGE_PATH = '/__codex_bridge';

export function codexBridgePlugin(): Plugin {
  return {
    name: 'vite-plugin-codex-bridge',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      const httpServer = server.httpServer;
      if (!httpServer) return;

      const wss = new WebSocketServer({ noServer: true });
      const activeChildren = new Set<ChildProcessWithoutNullStreams>();

      httpServer.on('upgrade', (req, socket, head) => {
        if (!req.url || !req.url.startsWith(CODEX_BRIDGE_PATH)) return;
        wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
          wss.emit('connection', ws, req);
        });
      });

      wss.on('connection', (ws: WebSocket) => {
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
            if (line.length > 0 && ws.readyState === ws.OPEN) {
              ws.send(line);
            }
            idx = stdoutBuffer.indexOf('\n');
          }
        });

        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk: string) => {
          server.config.logger.warn(`[codex-bridge] ${chunk.trim()}`);
        });

        child.on('exit', (code) => {
          activeChildren.delete(child);
          if (ws.readyState === ws.OPEN) {
            ws.close(1000, `codex app-server exited (${code ?? 'null'})`);
          }
        });

        child.on('error', (err) => {
          activeChildren.delete(child);
          if (ws.readyState === ws.OPEN) {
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
        wss.close();
      });
    },
  };
}
