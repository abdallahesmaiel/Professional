import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mock = process.env.MOCK_FIREBASE === '1';

// A human-readable id per build, written to dist/version.json and to the build meta tag so a deploy
// can be told apart from another one in the network tab. It is NOT baked into the bundle and NOT used
// to decide whether an update exists: the app file names below are what the page compares, because a
// timestamped id changes on every rebuild even when the code did not.
const BUILD_ID = ((process.env.VERCEL_GIT_COMMIT_SHA || '').trim().slice(0, 7) || 'local')
  + '-' + Date.now().toString(36);

// The app files a build really ships, read back from the built index.html. Vite names them by
// content hash, so two builds of the same code carry the same names even though BUILD_ID differs
// (it has a timestamp). The page compares this list with the files it is running: identical list
// means identical code, so a rebuild or an icons-only deploy is never shown as an update.
const appFilesOf = (dir) => {
  try {
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const names = new Set();
    const add = (url) => {
      const m = /\/assets\/([^/?#]+\.(?:js|css))/.exec(url || '');
      if (m) names.add(m[1]);
    };
    // Same two tags the page reads at startup: the entry script and the stylesheet(s).
    for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) add(m[1]);
    for (const m of html.matchAll(/<link[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"/g)) add(m[1]);
    return [...names].sort();
  } catch (_) {
    return [];
  }
};

const buildVersion = () => ({
  name: 'souq-build-version',
  apply: 'build',
  writeBundle(outputOptions) {
    const dir = outputOptions.dir || path.join(here, 'dist');
    const indexFile = path.join(dir, 'index.html');
    fs.writeFileSync(
      path.join(dir, 'version.json'),
      JSON.stringify({ version: BUILD_ID, app: appFilesOf(dir), built: new Date().toISOString() }) + '\n'
    );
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
