// حذف إشعارات الإلغاء المنتهية (أكثر من 24 ساعة) من قاعدة البيانات.
// يعمل كـ Vercel Cron يوميًا، ومع كل فتح للوحة التحكم يُنظّف العميل ما انتهى وقته فورًا.
// الحماية: إن ضبطت CRON_SECRET في Vercel فلن يعمل الرابط إلا بترويسة Authorization: Bearer <CRON_SECRET>
// (Vercel يضيفها تلقائيًا عند تشغيل الـ cron).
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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET'); res.status(405).json({ ok: false, error: 'method' }); return; }
  // الحماية: إن ضبطت CRON_SECRET فلا يعمل إلا بترويسة Authorization: Bearer <CRON_SECRET>
  // (Vercel يضيفها تلقائيًا لمهام الكرون). لو غير مضبوط، الرابط يعمل بلا مفتاح لكنه
  // لا يقرأ ولا يحذف إلا الصفوف المنتهية مدة صلاحيتها (expiresAt <= now) — لا شيء آخر.
  const secret = String(process.env.CRON_SECRET || '');
  if (secret && String(req.headers.authorization || '') !== 'Bearer ' + secret) {
    res.status(401).json({ ok: false, error: 'unauthorized' }); return;
  }
  try {
    const token = await botToken();
    const r = await fetch(`${DB}/cancellationNotices.json?auth=${token}`);
    if (!r.ok) { res.status(502).json({ ok: false, error: 'db_read_' + r.status }); return; }
    const all = (await r.json()) || {};
    const now = Date.now();
    const updates = {};
    for (const [id, n] of Object.entries(all)) {
      const exp = Number(n && n.expiresAt || 0);
      if (exp > 0 && exp <= now) updates['cancellationNotices/' + id] = null;
    }
    const ids = Object.keys(updates);
    if (ids.length) {
      const w = await fetch(`${DB}/.json?auth=${token}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(updates) });
      if (!w.ok) { res.status(502).json({ ok: false, error: 'write_failed' }); return; }
    }
    res.status(200).json({ ok: true, removed: ids.length });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
};
