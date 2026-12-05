import { useCallback, useEffect, useRef, useState } from 'react';

// Build id baked in at build time (see vite.config.js). dist/version.json carries the same id,
// so a difference between the two means a newer build is deployed and the page is running old code.
const RUNNING_BUILD = typeof __SOUQ_BUILD__ === 'string' ? __SOUQ_BUILD__ : '';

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
    if (!RUNNING_BUILD || typeof document === 'undefined') return;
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
    try {
      const res = await fetch(versionUrl(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      deployed = data && typeof data.version === 'string' ? data.version : '';
    } catch (_) {
      return; // offline or blocked: stay quiet, never nag
    }

    if (!deployed || deployed === RUNNING_BUILD) return;

    let dismissed = '';
    try {
      dismissed = sessionStorage.getItem(DISMISS_KEY) || '';
    } catch (_) {}

    if (dismissed === deployed || shownVersion.current === deployed) return;
    shownVersion.current = deployed;
    setUpdate({ version: deployed });
  }, []);

  useEffect(() => {
    if (!RUNNING_BUILD) return;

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
