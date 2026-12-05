import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mock = process.env.MOCK_FIREBASE === '1';

// One id per build. It is baked into the bundle (__SOUQ_BUILD__) and written to dist/version.json,
// so a running page can tell whether a newer build has been deployed.
const BUILD_ID = ((process.env.VERCEL_GIT_COMMIT_SHA || '').trim().slice(0, 7) || 'local')
  + '-' + Date.now().toString(36);

const buildVersion = () => ({
  name: 'souq-build-version',
  apply: 'build',
  writeBundle(outputOptions) {
    const dir = outputOptions.dir || path.join(here, 'dist');
    fs.writeFileSync(
      path.join(dir, 'version.json'),
      JSON.stringify({ version: BUILD_ID, built: new Date().toISOString() }) + '\n'
    );
    const indexFile = path.join(dir, 'index.html');
    try {
      const html = fs.readFileSync(indexFile, 'utf8');
      const next = html.replace(
        /(<meta name="professional-store-build" content=")[^"]*(")/,
        '$1' + BUILD_ID + '$2'
      );
      if (next !== html) fs.writeFileSync(indexFile, next);
    } catch (_) {}
  },
});

// store-core.js is split into src/legacy/core/NN-*.js for readability. Joined in order at build time
// into ONE module, so every top-level let/const/function keeps sharing a single scope (no behaviour change).
const coreDir = path.join(here, 'src/legacy/core');
const storeCoreParts = () => ({
  name: 'store-core-parts',
  enforce: 'pre',
  transform(_code, id) {
    if (!id.split('?')[0].endsWith('src/legacy/store-core.js')) return null;
    const files = fs.readdirSync(coreDir).filter((f) => /^\d\d-.*\.js$/.test(f)).sort();
    files.forEach((f) => this.addWatchFile(path.join(coreDir, f)));
    return { code: files.map((f) => fs.readFileSync(path.join(coreDir, f), 'utf8')).join(''), map: null };
  },
});

// MOCK_FIREBASE=1 swaps the Firebase SDK for an in-memory fake (used only for local tests).
export default defineConfig({
  base: './',
  plugins: [storeCoreParts(), react(), buildVersion()],
  define: { __SOUQ_BUILD__: JSON.stringify(BUILD_ID) },
  resolve: {
    alias: mock
      ? {
          'firebase/app': path.join(here, 'src/test/firebase-mock.js'),
          'firebase/database': path.join(here, 'src/test/firebase-mock.js'),
          'firebase/messaging': path.join(here, 'src/test/firebase-mock.js'),
        }
      : {},
  },
  build: { chunkSizeWarningLimit: 900, target: 'es2019' },
});
