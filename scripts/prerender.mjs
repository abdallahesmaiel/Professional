// Runs after `vite build`: renders the React shell to HTML and writes it into dist/index.html,
// so Google/Facebook crawlers see real markup (hero, menus, about/contact text) without running JS.
import { createServer } from 'vite';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { render } = await server.ssrLoadModule('/src/entry-server.jsx');
  const file = path.join(root, process.env.OUT||'dist/index.html');
  const html = fs.readFileSync(file, 'utf8');
  // 1) Concatenate the 27 classic scripts (same order) into one hashed file: 1 request instead of 27.
  // 2) Preload hints so the bundle, the store-core chunk and the public products list download in parallel.
  const dir = path.dirname(file);
  const names = JSON.parse(fs.readFileSync(path.join(root, 'src/legacy/classicScripts.json'), 'utf8'));
  const code = names.map((n) => fs.readFileSync(path.join(root, 'public/legacy', n + '.js'), 'utf8')).join('\n;\n');
  const hash = crypto.createHash('sha1').update(code).digest('hex').slice(0, 10);
  const bundleName = `legacy-${hash}.js`;
  fs.writeFileSync(path.join(dir, bundleName), code);
  const core = fs.readdirSync(path.join(dir, 'assets')).find((f) => /^store-core-.*\.js$/.test(f));
  const dbUrl = (fs.readFileSync(path.join(root, 'src/legacy/core/01-firebase-fcm-terms.js'), 'utf8').match(/databaseURL:\s*"([^"]+)"/) || [])[1];
  const hints = `<script>window.__LEGACY_BUNDLE="${bundleName}";</script>\n  <link rel="preload" as="script" href="./${bundleName}">`
    + (core ? `\n  <link rel="modulepreload" href="./assets/${core}">` : '')
    + (dbUrl ? `\n  <link rel="preload" as="fetch" crossorigin="anonymous" href="${dbUrl}/products.json">` : '');
  // version.json already exists (written by vite.config.js). Add the legacy bundle name: the app is
  // also running that file, and a change that only touches the classic scripts must still be an update.
  try {
    const vFile = path.join(dir, 'version.json');
    const v = JSON.parse(fs.readFileSync(vFile, 'utf8'));
    v.legacy = bundleName;
    fs.writeFileSync(vFile, JSON.stringify(v) + '\n');
  } catch (_) {}
  let out = html.replace('<div id="root"></div>', `<div id="root">${render()}</div>`);
  out = out.replace('</head>', `  ${hints}\n</head>`);
  fs.writeFileSync(file, out);
  console.log('prerendered dist/index.html');
} finally {
  await server.close();
}
