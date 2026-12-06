import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/00-icons.css';
import './styles/00-icons-color.css';
import './styles/01-souq-base.css';
import './styles/02-sx2026-enhance.css';
import './styles/03-dark-v5.css';
import './styles/04-dark-v6.css';
import './styles/05-update-prompt.css';
import './styles/06-finder.css';
import { useLegacyRuntimeEffect } from './hooks/useLegacyRuntime.js';

function Root() {
  useLegacyRuntimeEffect(); // starts store logic after the markup is on screen
  return <App />;
}

const el = document.getElementById('root');
// dist/index.html is pre-rendered (see scripts/prerender.mjs) -> hydrate; in dev the root is empty -> render.
if (el.hasChildNodes()) hydrateRoot(el, <Root />);
else createRoot(el).render(<Root />);
