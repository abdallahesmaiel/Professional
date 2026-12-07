// Stores the owner's phone push subscription (and removes it on request).
// The browser posts here; only this endpoint writes to pushSubs, using the bot account.
const crypto = require('crypto');
const { botToken, DB } = require('./_push');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    if (b.remove) {
      const id = crypto.createHash('sha256').update(String(b.remove)).digest('hex').slice(0, 40);
      const token = await botToken();
      await fetch(`${DB}/pushSubs/${id}.json?auth=${token}`, { method: 'DELETE' }).catch(() => {});
      res.status(200).json({ ok: true, removed: true });
      return;
    }

    const sub = b.subscription || {};
    const endpoint = String(sub.endpoint || '');
    const keys = sub.keys || {};
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 800) throw Object.assign(new Error('bad_endpoint'), { status: 400 });
    if (!keys.p256dh || !keys.auth || String(keys.p256dh).length > 300 || String(keys.auth).length > 120) {
      throw Object.assign(new Error('bad_keys'), { status: 400 });
    }

    const id = crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40);
    const token = await botToken();
    const r = await fetch(`${DB}/pushSubs/${id}.json?auth=${token}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) },
        label: String(b.label || '').slice(0, 120),
        ua: String(req.headers['user-agent'] || '').slice(0, 200),
        createdAt: Date.now()
      })
    });
    if (!r.ok) throw Object.assign(new Error('db_write_' + r.status), { status: 502 });
    res.status(200).json({ ok: true, id });
  } catch (e) {
    res.status(e.status || 400).json({ ok: false, error: e.message });
  }
};
