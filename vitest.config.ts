import fs from 'node:fs';
import { defineConfig } from 'vitest/config';
import solid from 'vite-plugin-solid';

const pkg = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

const sharedDefine = {
  __APP_VERSION__: JSON.stringify(pkg.version),
};

export default defineConfig({
  define: sharedDefine,
  test: {
    projects: [
      {
        define: sharedDefine,
        plugins: [solid({ ssr: true })],
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts'],
        },
      },
      {
        define: sharedDefine,
        plugins: [solid()],
        resolve: {
          conditions: ['development', 'browser'],
        },
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
        },
      },
    ],
  },
});
