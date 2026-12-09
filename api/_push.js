// Web Push sender for new orders. Uses VAPID only (no service account, no paid tier).
// Needs env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, optional VAPID_SUBJECT.
// Subscriptions live in RTDB at pushSubs/{sha256(endpoint)[0:40]}.
const webpush = require('web-push');

const DB = 'https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app';
const API_KEY = 'AIzaSyARX12v1lvgKaFhIoYWRtv1Nqxpt8zz8HE';

let tokenCache = { token: '', exp: 0 };
async function botToken() {
  if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
  const email = process.env.ORDER_BOT_EMAIL, password = process.env.ORDER_BOT_PASSWORD;
  if (!email || !password) throw Object.assign(new Error('not_configured'), { status: 503 });
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API_KEY, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const j = await r.json();
  if (!r.ok || !j.idToken) throw Object.assign(new Error('bot_login_failed'), { status: 503 });
  tokenCache = { token: j.idToken, exp: Date.now() + (Number(j.expiresIn || 3600) - 300) * 1000 };
  return tokenCache.token;
}

async function dbGet(path, token) {
  const r = await fetch(`${DB}/${path}.json?auth=${token}`);
  if (!r.ok) throw Object.assign(new Error('db_read_' + r.status), { status: 502 });
  return r.json();
}

async function dbDelete(path, token) {
  await fetch(`${DB}/${path}.json?auth=${token}`, { method: 'DELETE' }).catch(() => {});
}

function vapidReady() {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:orders@professional-store.example', pub, priv);
  return true;
}

const egp = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2)) + ' ج.م';
};

function payloadFor(order, orderId) {
  const count = Array.isArray(order.items) ? order.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0;
  const name = String(order.recipientName || '').slice(0, 40);
  const bits = [name, egp(order.total), count + ' منتج'];
  if (order.shippingZoneName) bits.push(String(order.shippingZoneName).slice(0, 30));
  return {
    data: {
      title: 'طلب جديد 🛍️',
      body: bits.filter(Boolean).join(' · '),
      url: './?order=' + encodeURIComponent(orderId),
      orderId: String(orderId),
      type: 'order',
      status: String(order.status || 'pending'),
      notificationId: 'order-' + orderId,
      tag: 'order-' + orderId,
      icon: 'https://professional-rose.vercel.app/brand-badge.png',
      badge: 'https://professional-rose.vercel.app/notification-badge-96.png'
    }
  };
}

async function sendOrderPush(orderId, order) {
  if (!vapidReady()) return { ok: false, reason: 'vapid_not_configured' };
  const token = await botToken();
  const subs = (await dbGet('pushSubs', token)) || {};
  const entries = Object.entries(subs).filter(([, s]) => s && s.endpoint && s.keys && s.keys.p256dh && s.keys.auth);
  if (!entries.length) return { ok: true, sent: 0, failed: 0, removed: 0, reason: 'no_subscribers' };

  const body = JSON.stringify(payloadFor(order, orderId));
  let sent = 0, failed = 0, removed = 0;
  await Promise.all(entries.map(async ([id, s]) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, body, {
        TTL: 3600, urgency: 'high'
      });
      sent++;
    } catch (e) {
      failed++;
      const code = e && e.statusCode;
      if (code === 404 || code === 410) { await dbDelete('pushSubs/' + id, token); removed++; }
      else console.warn('push failed', id, code || '', String((e && (e.body || e.message)) || '').slice(0, 160));
    }
  }));
  return { ok: true, sent, failed, removed, subscribers: entries.length };
}

module.exports = { sendOrderPush, payloadFor, botToken, dbGet, dbDelete, DB, API_KEY };
