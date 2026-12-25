// مفتاح فهرس طلبات الاسترجاع.
//
// المشكلة القديمة: المسار كان returnRequestIndex/<sha256(phone)> — والـsha256 لرقم موبايل
// سهل التخمين (أرقام مصرية = 10^9 احتمال بس)، والمسار مقروء من غير توكن. يعني أي حد يقدر
// يقرأ طلبات استرجاع أي عميل. الحل: HMAC-SHA256 بسر من السيرفر، فالمسار مش قابل للتخمين.
//
// السر مش متغير بيئة جديد: بنستخدم مفتاح service account (سري، موجود في env، ومش متاح للعميل).
// لو مش موجود نرجع null — والـendpoints بترفض الشغل بدل ما تكتب مسار ضعيف.
const crypto = require('crypto');
const { serviceAccount } = require('./_fcm');

let cached = null;

function secret() {
  if (cached) return cached;
  const sa = serviceAccount();
  const base = (sa && sa.privateKey) || String(process.env.ORDER_BOT_PASSWORD || '');
  if (!base) return null;
  cached = crypto.createHash('sha256').update(base).digest();
  return cached;
}

/// مفتاح الفهرس الجديد (HMAC) — string hex أو null لو مفيش سر.
function keyFor(phone) {
  const s = secret();
  if (!s) return null;
  const p = String(phone || '').trim();
  if (!p) return null;
  return crypto.createHmac('sha256', s).update(p).digest('hex');
}

/// المفتاح القديم (sha256 خام) — للترحيل والتحقق من المسارات القديمة بس.
function legacyKeyFor(phone) {
  const p = String(phone || '').trim();
  if (!p) return null;
  return crypto.createHash('sha256').update(p).digest('hex');
}

/// فهرس بلا بيانات حساسة: orderId + status + requestedAt بس.
function indexEntry(request) {
  const r = request || {};
  return {
    orderId: String(r.orderId || ''),
    status: String(r.status || 'pending'),
    requestedAt: Number(r.requestedAt) || Date.now(),
  };
}

module.exports = { keyFor, legacyKeyFor, indexEntry, secret };
