import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const sourceDirectory = (directory: string) =>
  fileURLToPath(new URL(`./src/${directory}`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@/app': sourceDirectory('app'),
      '@/components': sourceDirectory('components'),
      '@/crop-marks': sourceDirectory('crop-marks'),
      '@/domain': sourceDirectory('domain'),
      '@/editor': sourceDirectory('editor'),
      '@/geometry': sourceDirectory('geometry'),
      '@/layout': sourceDirectory('layout'),
      '@/persistence': sourceDirectory('persistence'),
      '@/presets': sourceDirectory('presets'),
      '@/rendering': sourceDirectory('rendering'),
      '@/export': sourceDirectory('export'),
      '@/workers': sourceDirectory('workers'),
    },
  },
  server: {
    headers: isolationHeaders,
  },
  preview: {
    headers: isolationHeaders,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/tests/setup.ts'],
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
  },
});
