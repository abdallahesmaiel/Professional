import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mock = process.env.MOCK_FIREBASE === '1';

// MOCK_FIREBASE=1 swaps the Firebase SDK for an in-memory fake (used only for local tests).
export default defineConfig({
  base: './',
  plugins: [react()],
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
