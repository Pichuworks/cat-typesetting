import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';
import packageJson from './package.json';

const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const sourceDirectory = (directory: string) =>
  fileURLToPath(new URL(`./src/${directory}`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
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
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'framework',
              test: /node_modules[\\/](?:react|react-dom|scheduler|zustand)[\\/]/,
              priority: 30,
              includeDependenciesRecursively: false,
            },
            {
              name: 'validation',
              test: /node_modules[\\/]zod[\\/]/,
              priority: 20,
              includeDependenciesRecursively: false,
            },
            {
              name: 'icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 10,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/tests/setup.ts'],
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
  },
});
