// إلغاء / حذف طلب استرجاع من التطبيق.
// قواعد RTDB بتمنع العميل من الحذف على returnRequests، فالحذف بيتم هنا بصلاحية البوت.
// Body: { requestId, phone }
//   pending  → إلغاء (حذف الطلب والفهرس)
//   rejected → حذف (مسحه من قائمة العميل)
//   approved / completed → مرفوض: السجل المالي محفوظ عند المتجر (برسالة عربية)
//
// التحقق: فهرس العميل مفتاحه HMAC-SHA256(phone) بسر السيرفر — يعني الوصول للمفتاح نفسه
// دليل إن اللي بيطلب عارف رقم الموبايل. وزيادة: لو الطلب لسه موجود في orders بنتأكد إن
// رقمه هو نفس الرقم.
const crypto = require('crypto');
const { dbPatch, dbReadPublic } = require('./_admin_db');
const { botToken, dbGet } = require('./_push');
const { keyFor, legacyKeyFor } = require('./_index');

function fail(status, code, message) {
  return Object.assign(new Error(code), { status, userMessage: message });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { res.status(200).json({ ok: true }); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const requestId = String(b.requestId || '').trim();
    const phone = String(b.phone || '').trim();

    if (!/^-?[A-Za-z0-9_-]{6,60}$/.test(requestId)) throw fail(400, 'bad_request_id', 'رقم طلب الاسترجاع غير صحيح');
    if (!/^01[0-9]{9}$/.test(phone)) throw fail(400, 'bad_phone', 'رقم الهاتف غير صحيح');

    const phoneHash = keyFor(phone);
    if (!phoneHash) throw fail(503, 'index_unavailable', 'خدمة الاسترجاع مش متاحة دلوقتي — كلم المتجر');

    const index = (await dbReadPublic('returnRequestIndex/' + phoneHash)) || {};
    let entry = index[requestId] || null;
    let legacyHash = '';

    // توافق للخلف: طلبات لسه ما اترحّلتش من المفتاح القديم (sha256).
    if (!entry) {
      const legacy = legacyKeyFor(phone);
      if (legacy) {
        const oldIndex = (await dbReadPublic('returnRequestIndex/' + legacy)) || {};
        if (oldIndex[requestId]) { entry = oldIndex[requestId]; legacyHash = legacy; }
      }
    }
    if (!entry) throw fail(404, 'request_not_found', 'طلب الاسترجاع مش موجود أو اتحذف قبل كده');

    // تحقق إضافي: لو الطلب لسه في قاعدة البيانات، لازم يكون على نفس رقم الموبايل.
    const orderId = String(entry.orderId || '');
    if (orderId) {
      try {
        const token = await botToken();
        const order = await dbGet('orders/' + orderId, token);
        if (order && String(order.phone || '').trim() !== phone) {
          throw fail(403, 'phone_mismatch', 'رقم الهاتف مش مطابق لصاحب طلب الاسترجاع');
        }
      } catch (e) {
        if (e && e.status === 403) throw e;
        // الطلب مش موجود (اتحذف بعد 24 ساعة) — مفتاح الـHMAC نفسه كفاية كدليل ملكية.
      }
    }

    const status = String(entry.status || 'pending').toLowerCase();
    if (status !== 'pending' && status !== 'rejected') {
      throw fail(
        409,
        'not_cancellable',
        status === 'completed'
          ? 'الاسترجاع اتنفذ واتسجل عند المتجر — كلمنا لو فيه مشكلة'
          : 'طلب الاسترجاع اتوافق عليه، كلم المتجر لو عايز تلغيه'
      );
    }

    // كل مسار في كتابة لوحده: multi-path update ذرّي، ولو مسار واحد اترفض كله بيفشل.
    await dbPatch({ ['returnRequests/' + requestId]: null });
    let indexCleared = true;
    try {
      await dbPatch({ ['returnRequestIndex/' + phoneHash + '/' + requestId]: null });
    } catch (_) {
      indexCleared = false;
    }
    if (legacyHash) {
      try { await dbPatch({ ['returnRequestIndex/' + legacyHash + '/' + requestId]: null }); } catch (_) {}
    }

    res.status(200).json({ ok: true, deleted: true, status, indexCleared });
  } catch (e) {
    const status = e && e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('cancel-return error', e && e.message, e && e.detail);
    res.status(status).json({
      ok: false,
      error: (e && e.message) || 'failed',
      message: (e && e.userMessage) || 'تعذر إلغاء طلب الاسترجاع، حاول تاني',
    });
  }
};
