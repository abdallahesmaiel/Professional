import { useEffect } from 'react';
import classicScripts from '../legacy/classicScripts.json';

let started = false;

// The original page was a stack of scripts that find elements by id and fill them in.
// Stage 1 keeps them 1:1 (same behaviour, same Firebase logic) and starts them in the original order:
//   1) 27 classic scripts from /public/legacy (downloaded in parallel, executed in order)
//   2) store-core.js (Firebase + products/cart/checkout/orders/returns logic) as a separate lazy chunk,
//      because in the original it was a deferred module and ran last.
export function startLegacyRuntime() {
  if (started) return;
  started = true;

  // Scripts written for "page still loading" must still get their DOMContentLoaded/load callbacks.
  const origDoc = document.addEventListener.bind(document);
  document.addEventListener = (type, fn, opts) =>
    type === 'DOMContentLoaded' && document.readyState !== 'loading'
      ? setTimeout(() => fn.call(document, new Event('DOMContentLoaded')), 0)
      : origDoc(type, fn, opts);
  const origWin = window.addEventListener.bind(window);
  window.addEventListener = (type, fn, opts) =>
    type === 'load' && document.readyState === 'complete'
      ? setTimeout(() => fn.call(window, new Event('load')), 0)
      : origWin(type, fn, opts);

  const base = import.meta.env.BASE_URL;
  // Production: the 27 scripts are concatenated (same order) into one file by scripts/prerender.mjs.
  const bundle = typeof window !== 'undefined' && window.__LEGACY_BUNDLE;
  const files = bundle ? [bundle] : classicScripts.map((name) => `legacy/${name}.js`);
  const loads = files.map(
    (f) =>
      new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = f.startsWith('http') ? f : `${base}${f}`;
        s.async = false; // keep execution order
        s.onload = s.onerror = () => resolve();
        document.body.appendChild(s);
      })
  );
  Promise.all(loads).then(() => import('../legacy/store-core.js'));
}

export function useLegacyRuntimeEffect() {
  useEffect(() => {
    startLegacyRuntime();
  }, []);
}
