import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../dist/', import.meta.url);
const rootPath = fileURLToPath(root);

const requireText = async (name) => readFile(new URL(name, root), 'utf8');
const assertIncludes = (text, expected, label) => {
  if (!text.includes(expected)) throw new Error(`${label} is missing: ${expected}`);
};

const collectFiles = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? collectFiles(path) : [path];
    }),
  );
  return nested.flat();
};

const [html, headers, redirects] = await Promise.all([
  requireText('index.html'),
  requireText('_headers'),
  requireText('_redirects'),
]);

for (const header of [
  'Cross-Origin-Opener-Policy: same-origin',
  'Cross-Origin-Embedder-Policy: require-corp',
  'Cross-Origin-Resource-Policy: same-origin',
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: no-referrer',
  'Permissions-Policy: camera=(), microphone=(), geolocation=()',
  'Cache-Control: public, max-age=0, must-revalidate',
  'Cache-Control: public, max-age=31536000, immutable',
]) {
  assertIncludes(headers, header, 'dist/_headers');
}
assertIncludes(headers, '/index.html', 'dist/_headers');
assertIncludes(headers, '/assets/*', 'dist/_headers');

if (redirects.trim() !== '/* /index.html 200') {
  throw new Error('dist/_redirects must contain the root SPA fallback');
}

for (const [, attribute, reference] of html.matchAll(/\b(src|href)="([^"]+)"/g)) {
  if (/^(?:https?:)?\/\//i.test(reference)) {
    throw new Error(`index.html contains a remote ${attribute} reference: ${reference}`);
  }
}

const assetFiles = await collectFiles(join(rootPath, 'assets'));
if (!assetFiles.some((path) => /worker-[^\\/]+\.js$/i.test(path))) {
  throw new Error('dist/assets is missing Vite-built worker chunks');
}
if (!assetFiles.some((path) => path.endsWith('.wasm'))) {
  throw new Error('dist/assets is missing the professional imaging WASM binary');
}

console.log(
  `Static build verified: ${assetFiles.length} assets, local entry references, SPA fallback, isolation and cache headers.`,
);
