import { useCallback, useEffect, useRef, useState } from 'react';

// What identifies a build here is the set of app files it ships, not a build id: Vite names every
// file by content hash, so identical code gives identical names on any rebuild or redeploy, and a
// real change gives new ones. See dist/version.json (written by vite.config.js).

// The app files this page is actually running, taken once at startup from the document the browser
// loaded. Vite names them by content hash, so the list only changes when the code changes: a rebuild
// or an icons-only deploy of the same code ships the same names and is NOT an update.
const RUNNING_APP = (() => {
  try {
    const names = new Set();
    document.querySelectorAll('script[src],link[rel="stylesheet"][href]').forEach((el) => {
      const raw = el.getAttribute('src') || el.getAttribute('href') || '';
      const m = /\/assets\/([^/?#]+\.(?:js|css))/.exec(raw);
      if (m) names.add(m[1]);
    });
    return [...names].sort();
  } catch (_) {
    return [];
  }
})();

// The classic-scripts bundle this page started with (the prerender step names it in the HTML).
const RUNNING_LEGACY = (() => {
  try {
    return typeof window !== 'undefined' && typeof window.__LEGACY_BUNDLE === 'string' ? window.__LEGACY_BUNDLE : '';
  } catch (_) {
    return '';
  }
})();

const sameFiles = (a, b) =>
  Array.isArray(a) && a.length > 0 && a.length === b.length && a.every((n, i) => n === b[i]);

const FIRST_CHECK_MS = 20 * 1000;      // after the store has painted and loaded
const CHECK_EVERY_MS = 10 * 60 * 1000; // while the app is open and visible
const MIN_GAP_MS = 60 * 1000;          // never ask the network twice in a minute
const DISMISS_KEY = 'souq:update-dismissed';

function versionUrl() {
  try {
    return new URL('./version.json', document.baseURI).href;
  } catch (_) {
    return './version.json';
  }
}

export default function UpdatePrompt() {
  const [update, setUpdate] = useState(null); // { version }
  const [busy, setBusy] = useState(false);
  const lastCheck = useRef(0);
  const shownVersion = useRef('');

  const check = useCallback(async (force) => {
    if (!RUNNING_APP.length || typeof document === 'undefined') return;
    if (document.visibilityState !== 'visible' || navigator.onLine === false) return;

    const now = Date.now();
    if (!force && now - lastCheck.current < MIN_GAP_MS) return;
    lastCheck.current = now;

    // Ask the browser to look for a new service worker too: an app that has been open since
    // before a deploy is still running the old one, and the new one makes version.json live.
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) reg.update().catch(() => {});
      } catch (_) {}
    }

    let deployed = '';
    let deployedApp = null;
    let deployedLegacy = '';
    try {
      const res = await fetch(versionUrl(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      deployed = data && typeof data.version === 'string' ? data.version : '';
      deployedApp = data && Array.isArray(data.app) ? data.app : null;
      deployedLegacy = data && typeof data.legacy === 'string' ? data.legacy : '';
    } catch (_) {
      return; // offline or blocked: stay quiet, never nag
    }

    if (!deployed) return;

    // An update means the deployed app FILES differ from the ones running here. The old check compared
    // build ids, and the id carried a build timestamp, so every rebuild of unchanged code (an icons
    // deploy, a dashboard redeploy) looked like a new version and the prompt came back on every visit.
    if (!deployedApp || !deployedApp.length) return; // nothing to compare against: stay quiet
    const sameApp = sameFiles(deployedApp, RUNNING_APP);
    const legacyDiffers = !!(deployedLegacy && RUNNING_LEGACY && deployedLegacy !== RUNNING_LEGACY);
    if (sameApp && !legacyDiffers) return;

    let dismissed = '';
    try {
      dismissed = sessionStorage.getItem(DISMISS_KEY) || '';
    } catch (_) {}

    if (dismissed === deployed || shownVersion.current === deployed) return;
    shownVersion.current = deployed;
    setUpdate({ version: deployed });
  }, []);

  useEffect(() => {
    if (!RUNNING_APP.length) return;

    const first = setTimeout(() => check(), FIRST_CHECK_MS);
    const timer = setInterval(() => check(), CHECK_EVERY_MS);
    const onWake = () => check();
    // a new service worker took over: re-ask right away, it is usually the first sign of a deploy
    const onController = () => check(true);

    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onController);
    }
    // Manual check (debugging / tests); also used by the update button.
    window.__souqUpdateCheck = () => check(true);

    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onController);
      }
    };
  }, [check]);

  const applyUpdate = useCallback(async () => {
    setBusy(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            // give a waiting worker a moment to take control before reloading
            await new Promise((resolve) => {
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                navigator.serviceWorker.removeEventListener('controllerchange', finish);
                resolve();
              };
              navigator.serviceWorker.addEventListener('controllerchange', finish);
              setTimeout(finish, 1200);
            });
          } else {
            await reg.update().catch(() => {});
          }
        }
      }
    } catch (_) {}

    window.location.reload();
  }, []);

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, update.version);
    } catch (_) {}
    setUpdate(null);
  };

  if (!update) return null;

  return (
    <div className="souq-update" role="status" aria-live="polite" dir="rtl">
      <span className="souq-update-ico" aria-hidden="true">
        <svg className="mk-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <path d="M21 3.8v5.8h-5.8" />
        </svg>
      </span>
      <b className="souq-update-txt">يتوفر تحديث جديد</b>
      <button type="button" className="souq-update-go" onClick={applyUpdate} disabled={busy}>
        {busy ? 'جارٍ التحديث…' : 'قم بالتحديث'}
      </button>
      <button type="button" className="souq-update-x" onClick={dismiss} aria-label="لاحقاً">
        ✕
      </button>
    </div>
  );
}
