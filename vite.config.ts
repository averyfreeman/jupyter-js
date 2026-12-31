import fs from 'node:fs';
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import tailwindcss from '@tailwindcss/vite';
import { codexBridgePlugin } from './vite-plugin-codex-bridge.ts';

const pkg = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

export default defineConfig({
  base: process.env.JUPYTER_JS_BASE ?? '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [solid(), tailwindcss(), codexBridgePlugin()],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['@jitl/quickjs-wasmfile-release-sync'],
  },
  build: {
    target: 'es2022',
  },
});
