// كتابة/قراءة على Realtime Database من السيرفر.
//
// قواعد RTDB عند المتجر بتحصر الكتابة على orders/returnRequests/returnRequestIndex/contactMessages
// على حسابين أدمن بالـuid. وحساب البوت (ORDER_BOT_EMAIL) هو واحد منهم — عشان كده place-order
// بيقدر يكتب. فالكتابة هنا بتتم بنفس توكن البوت (?auth=<idToken>)، ولو فشلت بنجرب
// service account (بيتجاوز القواعد لو الـkey له صلاحية Firebase Realtime Database Admin).
const { botToken } = require('./_push');
const { serviceToken, DB_SCOPE } = require('./_fcm');

const DB = 'https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app';

async function patchWith(query) {
  const r = await fetch(`${DB}/.json${query}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
  });
  return r;
}

/// updates: { 'path/to/node': value } — قيمة null بتحذف.
async function dbPatch(updates) {
  const body = JSON.stringify(updates);
  const attempts = [];

  // 1) توكن البوت (نفس اللي بيستخدمه place-order)
  try {
    const idToken = await botToken();
    const r = await fetch(`${DB}/.json?auth=${idToken}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body,
    });
    if (r.ok) return true;
    attempts.push('bot_' + r.status);
  } catch (e) {
    attempts.push('bot_' + ((e && e.message) || 'error'));
  }

  // 2) service account
  try {
    const { token } = await serviceToken(DB_SCOPE);
    const r = await fetch(`${DB}/.json?access_token=${token}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body,
    });
    if (r.ok) return true;
    attempts.push('sa_' + r.status);
  } catch (e) {
    attempts.push('sa_' + ((e && e.message) || 'error'));
  }

  throw Object.assign(new Error('db_write_failed'), { status: 502, detail: attempts.join(',') });
}

async function dbRead(path) {
  try {
    const idToken = await botToken();
    const r = await fetch(`${DB}/${path}.json?auth=${idToken}`);
    if (r.ok) return r.json();
  } catch (_) {}
  try {
    const { token } = await serviceToken(DB_SCOPE);
    const r = await fetch(`${DB}/${path}.json?access_token=${token}`);
    if (r.ok) return r.json();
  } catch (_) {}
  return null;
}

/// قراءة مسار عام (زي returnRequestIndex): بتجرب توكن البوت، ولو اتفشلت بتقرأ من غير توكن.
/// ليه؟ قواعد RTDB بتسمح للبوت بالكتابة على returnRequests لكن مش بالقراءة،
/// والـindex مسار عام التطبيق نفسه بيقرأه من غير تسجيل دخول.
async function dbReadPublic(path) {
  try {
    const idToken = await botToken();
    const r = await fetch(`${DB}/${path}.json?auth=${idToken}`);
    if (r.ok) return r.json();
  } catch (_) {}
  try {
    const r = await fetch(`${DB}/${path}.json`);
    if (r.ok) return r.json();
  } catch (_) {}
  return null;
}

/// قراءة مسار محمي بتوكن البوت (زي returnRequests/<id>): البوت مش مسموح له يقرأ النود كله،
/// لكن قراءة سجل واحد مسموحة.
async function dbReadAuth(path) {
  try {
    const idToken = await botToken();
    const r = await fetch(`${DB}/${path}.json?auth=${idToken}`);
    if (r.ok) return r.json();
  } catch (_) {}
  return null;
}

module.exports = { dbPatch, dbRead, dbReadPublic, dbReadAuth, DB };
