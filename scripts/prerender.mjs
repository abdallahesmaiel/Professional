// Runs after `vite build`: renders the React shell to HTML and writes it into dist/index.html,
// so Google/Facebook crawlers see real markup (hero, menus, about/contact text) without running JS.
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { render } = await server.ssrLoadModule('/src/entry-server.jsx');
  const file = path.join(root, process.env.OUT||'dist/index.html');
  const html = fs.readFileSync(file, 'utf8');
  // Preload hints: the 27 legacy scripts and the store-core chunk start downloading in parallel
  // with the main bundle instead of one after another (execution order is unchanged).
  const dir = path.dirname(file);
  const core = fs.readdirSync(path.join(dir, 'assets')).find((f) => /^store-core-.*\.js$/.test(f));
  const names = JSON.parse(fs.readFileSync(path.join(root, 'src/legacy/classicScripts.json'), 'utf8'));
  const hints = names.map((n) => `<link rel="preload" as="script" href="./legacy/${n}.js">`).join('\n  ')
    + (core ? `\n  <link rel="modulepreload" href="./assets/${core}">` : '');
  let out = html.replace('<div id="root"></div>', `<div id="root">${render()}</div>`);
  out = out.replace('</head>', `  ${hints}\n</head>`);
  fs.writeFileSync(file, out);
  console.log('prerendered dist/index.html');
} finally {
  await server.close();
}
