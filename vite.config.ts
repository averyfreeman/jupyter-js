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
    // vendor-echarts holds full ECharts 6 (~1.1 MB) so Codex cells can render any chart type dynamically
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-echarts',
              test: /node_modules[\\/](echarts|zrender)[\\/]/,
            },
            {
              name: 'vendor-codemirror',
              test: /node_modules[\\/](codemirror|@codemirror|@lezer)[\\/]/,
            },
            {
              name: 'vendor-solid',
              test: /node_modules[\\/]solid-js[\\/]/,
            },
          ],
        },
      },
    },
  },
});
