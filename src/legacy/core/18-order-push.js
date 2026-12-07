// ===== تنبيه الطلبات على تليفون صاحب المتجر (Web Push) =====
// مجاني بالكامل: اشتراك Web Push بمفتاح VAPID، والإرسال من دالة الخادم وقت تسجيل الطلب.
(function () {
  'use strict';
  if (window.__orderPushReady) return;
  window.__orderPushReady = true;

  var VAPID_PUBLIC_KEY = 'BPBjPY6hA-mxx72IkGyYry0dqO0lcctmCuzjYPnS_MKNMiloc_oHWkv3koD6ohelx1IfdN4cX2C_y2Rue1YhhxU';
  var FLAG = 'professional_order_push_v1';

  function b64ToU8(base64) {
    var pad = new Array(5 - (base64.length % 4 || 4)).join('=');
    var s = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(s);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function u8ToB64(buf) {
    var bytes = new Uint8Array(buf);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function supported() {
    return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  }

  async function getRegistration() {
    try {
      if (window.__professionalServiceWorkerRegistration) return window.__professionalServiceWorkerRegistration;
      var reg = await navigator.serviceWorker.getRegistration();
      if (reg) return reg;
      await navigator.serviceWorker.ready;
      return await navigator.serviceWorker.getRegistration();
    } catch (e) {
      return null;
    }
  }

  async function enableOrderPush() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    var perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return { ok: false, reason: 'denied' };

    var reg = await getRegistration();
    if (!reg) return { ok: false, reason: 'no_service_worker' };

    var sub = await reg.pushManager.getSubscription();
    if (sub) {
      var cur = sub.options && sub.options.applicationServerKey;
      if (!cur || u8ToB64(cur) !== VAPID_PUBLIC_KEY) {
        try { await sub.unsubscribe(); } catch (e) {}
        sub = null;
      }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToU8(VAPID_PUBLIC_KEY)
      });
    }

    var json = sub.toJSON ? sub.toJSON() : { endpoint: sub.endpoint, keys: {} };
    var res = await fetch('/api/push-subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subscription: { endpoint: json.endpoint, keys: json.keys }, label: 'phone' })
    });
    var out = {};
    try { out = await res.json(); } catch (e) {}
    if (!res.ok || !out.ok) return { ok: false, reason: 'server_' + res.status };
    try { localStorage.setItem(FLAG, '1'); } catch (e) {}
    return { ok: true, endpoint: json.endpoint };
  }

  async function disableOrderPush() {
    try {
      var reg = await getRegistration();
      var sub = reg && (await reg.pushManager.getSubscription());
      if (!sub) return { ok: true, reason: 'not_subscribed' };
      var endpoint = sub.endpoint;
      try { await sub.unsubscribe(); } catch (e) {}
      await fetch('/api/push-subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ remove: endpoint })
      }).catch(function () {});
      try { localStorage.removeItem(FLAG); } catch (e) {}
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'error' };
    }
  }

  async function isOrderPushOn() {
    try {
      if (!supported() || Notification.permission !== 'granted') return false;
      var reg = await getRegistration();
      if (!reg) return false;
      return !!(await reg.pushManager.getSubscription());
    } catch (e) {
      return false;
    }
  }

  window.enableOrderAlerts = enableOrderPush;
  window.disableOrderAlerts = disableOrderPush;
  window.isOrderAlertsOn = isOrderPushOn;
})();
