import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import tailwindcss from '@tailwindcss/vite';
import { codexBridgePlugin } from './vite-plugin-codex-bridge.ts';

export default defineConfig({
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
