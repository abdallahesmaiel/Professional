// كتابة على Realtime Database بصلاحية service account (بتتجاوز قواعد الأمان زي Admin SDK).
// بنستخدمها للحاجات اللي العميل لازم يعملها من غير تسجيل دخول (زي طلب الاسترجاع).
const { serviceToken, DB_SCOPE } = require('./_fcm');

const DB = 'https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app';

/// updates: { 'path/to/node': value, ... } — قيمة null بتحذف.
async function dbPatch(updates) {
  const { token } = await serviceToken(DB_SCOPE);
  const r = await fetch(`${DB}/.json?access_token=${token}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw Object.assign(new Error('db_write_' + r.status), { status: 502, detail: t.slice(0, 200) });
  }
  return true;
}

async function dbRead(path, accessToken) {
  const q = accessToken ? `?access_token=${accessToken}` : '.json';
  const url = accessToken ? `${DB}/${path}.json?access_token=${accessToken}` : `${DB}/${path}.json`;
  const r = await fetch(url);
  if (!r.ok) return null;
  return r.json();
}

module.exports = { dbPatch, dbRead, DB };
