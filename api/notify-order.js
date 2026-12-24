// إشعار العميل بحالة طلبه على الموبايل (FCM HTTP v1).
// بيتنادى من لوحة التحكم لما حالة الطلب تتغير.
// الحماية: توكن Firebase ID بتاع الأدمن (Authorization: Bearer <idToken>).
// السيرفر بيتحقق من التوكن، وبعدين يتأكد إن الـuid موجود في /admins في قاعدة البيانات
// (نفس اللي قواعد Firebase بتعتبره أدمن) — مفيش أي مفتاح سري في صفحة اللوحة.
const { botToken, dbGet } = require('./_push');
const { sendOrderStatus, fcmReady, statuses } = require('./_fcm');

const API_KEY = 'AIzaSyARX12v1lvgKaFhIoYWRtv1Nqxpt8zz8HE';

// كاش قائمة الأدمن (دقيقة) عشان مانقرأش قاعدة البيانات مع كل إشعار.
let adminsCache = { map: null, exp: 0 };

async function adminUids() {
  const now = Date.now();
  if (adminsCache.map && adminsCache.exp > now) return adminsCache.map;
  const token = await botToken();
  const raw = (await dbGet('admins', token)) || {};
  const map = {};
  Object.keys(raw).forEach((uid) => { if (raw[uid] === true) map[uid] = true; });
  adminsCache = { map, exp: now + 60 * 1000 };
  return map;
}

// بيتحقق من توكن Firebase ID ويرجع الـuid (أو null).
async function verifyIdToken(idToken) {
  if (!idToken || idToken.length < 20) return null;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + API_KEY, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return null;
  const u = j && Array.isArray(j.users) ? j.users[0] : null;
  return u && u.localId ? String(u.localId) : null;
}

// اللوحة (moderrashfa.vercel.app) بتنادي الـendpoint من أصل تاني، وفيه هيدر authorization
// فالبراوزر بيعمل preflight OPTIONS الأول. من غير الهيدرز دي الطلب بيتمنع قبل ما يتنفذ خالص.
const ALLOWED_ORIGINS = ['https://moderrashfa.vercel.app', 'https://professional-rose.vercel.app'];

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  res.setHeader('Vary', 'Origin');
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  applyCors(req, res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  // فحص سريع إن النشر والإعدادات شغالة (مفيهوش أي بيانات).
  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      fcmConfigured: fcmReady(),
      auth: 'firebase-id-token',
      statuses: statuses(),
    });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }

  try {
    const auth = String(req.headers.authorization || '');
    const idToken = auth.replace(/^Bearer\s+/i, '').trim();
    if (!idToken) { res.status(401).json({ ok: false, error: 'missing_token' }); return; }

    const uid = await verifyIdToken(idToken);
    if (!uid) { res.status(401).json({ ok: false, error: 'invalid_token' }); return; }

    const admins = await adminUids();
    if (!admins[uid]) { res.status(403).json({ ok: false, error: 'not_admin' }); return; }

    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(b.orderId || '').trim();
    const status = String(b.status || '').trim();
    const reason = b.reason ? String(b.reason).slice(0, 120) : '';
    if (!/^-[a-z0-9]{4,40}$/i.test(orderId)) {
      res.status(400).json({ ok: false, error: 'bad_order_id' });
      return;
    }
    if (!statuses().includes(status)) {
      res.status(400).json({ ok: false, error: 'bad_status', allowed: statuses() });
      return;
    }

    let token = String(b.token || '').trim();
    if (!token) {
      const t = await botToken();
      const order = await dbGet('orders/' + orderId, t);
      if (!order) { res.status(404).json({ ok: false, error: 'order_not_found' }); return; }
      token = String(order.customerFcmToken || '');
    }
    if (!token) {
      // العميل عنده نسخة قديمة من التطبيق أو رفض الإشعارات.
      res.status(200).json({ ok: true, sent: false, reason: 'no_token' });
      return;
    }

    const out = await sendOrderStatus({ orderId, status, token, reason });
    if (out.reason === 'fcm_not_configured') {
      res.status(503).json({ ok: false, error: 'fcm_not_configured' });
      return;
    }
    res.status(200).json(out);
  } catch (e) {
    const status = e && e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('notify-order error', e && e.message);
    res.status(status).json({ ok: false, error: (e && e.message) || 'failed' });
  }
};

module.exports.verifyIdToken = verifyIdToken;
module.exports.adminUids = adminUids;
