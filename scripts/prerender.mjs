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
  fs.writeFileSync(file, html.replace('<div id="root"></div>', `<div id="root">${render()}</div>`));
  console.log('prerendered dist/index.html');
} finally {
  await server.close();
}
