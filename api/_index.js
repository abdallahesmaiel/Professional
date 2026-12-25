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

/// مدخل الفهرس.
/// ملاحظة مهمة: قواعد Firebase فيها .validate على المسار ده بيرفض أي مدخل ناقص
/// (اتأكدنا عمليًا: مدخل بـ3 حقول بس بيرجع 401 Permission denied، والشكل القديم الكامل بيعدّي).
/// فبنكتب نفس الشكل القديم، والحماية بقت من المفتاح نفسه (HMAC) + إن واجهة العميل
/// (api/my-returns) بترجع 3 حقول بس.
function indexEntry(request) {
  const r = request || {};
  return {
    orderId: String(r.orderId || ''),
    invoiceCode: String(r.invoiceCode || ''),
    status: String(r.status || 'pending'),
    total: Number(r.total) || 0,
    refundTotal: Number(r.refundTotal || r.total) || 0,
    items: Array.isArray(r.items) ? r.items : [],
    requestedAt: Number(r.requestedAt) || Date.now(),
  };
}

module.exports = { keyFor, legacyKeyFor, indexEntry, secret };
