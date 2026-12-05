// إلغاء الطلب من جانب العميل: يتحقق أن الرقم يطابق الطلب، يحذف الطلب ونسخ التجار على السيرفر،
// ثم يكتب "إشعار إلغاء" للوحة التحكم في cancellationNotices (يُحذف تلقائيًا بعد 24 ساعة).
// لا يُرسل شيئًا للعميل. يعيد: ok / forbidden / not_pending / already.
const DB = 'https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app';
const API_KEY = 'AIzaSyARX12v1lvgKaFhIoYWRtv1Nqxpt8zz8HE';
const NOTICE_TTL_MS = 24 * 60 * 60 * 1000;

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
async function dbPatchRoot(token, updates) {
  const r = await fetch(`${DB}/.json?auth=${token}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(updates) });
  return r.ok;
}

function buildNotice(order, orderId) {
  const now = Date.now();
  return {
    orderId,
    shortId: String(orderId).slice(-8),
    name: String(order.recipientName || '').slice(0, 100),
    phone: String(order.phone || '').slice(0, 20),
    total: Number(order.total || 0),
    cancelledAt: now,
    expiresAt: now + NOTICE_TTL_MS,
    source: 'customer'
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(b.orderId || '').trim();
    const phone = String(b.phone || '').replace(/\D/g, '');
    if (!/^[-\w]{1,60}$/.test(orderId)) { res.status(400).json({ ok: false, error: 'bad_order' }); return; }
    if (!/^01[0-9]{9}$/.test(phone)) { res.status(400).json({ ok: false, error: 'bad_phone' }); return; }

    const token = await botToken();
    const order = await dbGet('orders/' + orderId, token);
    if (!order) { res.status(200).json({ ok: true, already: true }); return; }
    if (String(order.phone || '').replace(/\D/g, '') !== phone) { res.status(403).json({ ok: false, error: 'forbidden' }); return; }
    if (order.status && order.status !== 'pending') { res.status(409).json({ ok: false, error: 'not_pending' }); return; }

    // 1) الحذف أولاً (هو الأهم): الطلب ونسخ التجار.
    const updates = { ['orders/' + orderId]: null };
    const vendors = [...new Set((order.items || []).map(i => i && i.vendorId).filter(Boolean))];
    vendors.forEach(v => { updates['vendorOrders/' + v + '/' + orderId] = null; });
    const ok = await dbPatchRoot(token, updates);
    if (!ok) { res.status(502).json({ ok: false, error: 'write_failed' }); return; }

    // 2) إشعار الإلغاء للوحة التحكم. لا يُفشل الإلغاء لو منعته قواعد Firebase بعد.
    //    محاولتان: لو رفضت القواعد الكتابة، الطلب يبقى ملغيًا والرسالة على واتساب هي الإشعار المضمون.
    let notice = false;
    for (let attempt = 0; attempt < 2 && !notice; attempt++) {
      try { notice = await dbPatchRoot(token, { ['cancellationNotices/' + orderId]: buildNotice(order, orderId) }); }
      catch (_) { notice = false; }
    }
    if (!notice) console.error('cancellation notice not written for', orderId);

    res.status(200).json({ ok: true, notice });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('cancel-order error', e.message);
    res.status(status).json({ ok: false, error: e.message });
  }
};
