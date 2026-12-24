// إلغاء / حذف طلب استرجاع من التطبيق.
// قواعد RTDB بتمنع العميل من الحذف على returnRequests، فالحذف بيتم هنا بصلاحية البوت.
// Body: { requestId, phone }
//   pending  → إلغاء (حذف الطلب والفهرس)
//   rejected → حذف (مسحه من قائمة العميل)
//   approved / completed → مرفوض: السجل المالي محفوظ عند المتجر (برسالة عربية)
//
// التحقق من الملكية بالـindex: returnRequestIndex/<sha256(phone)>/<requestId>.
// السبب: البوت عنده صلاحية كتابة على returnRequests من غير قراءة، والـindex مسار عام
// (نفس اللي التطبيق بيقرأه)، ووجود الطلب تحت هاش رقم العميل نفسه هو إثبات الملكية.
const crypto = require('crypto');
const { dbPatch, dbReadPublic } = require('./_admin_db');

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

    const phoneHash = crypto.createHash('sha256').update(phone).digest('hex');
    const index = (await dbReadPublic('returnRequestIndex/' + phoneHash)) || {};
    const entry = index[requestId];
    if (!entry) throw fail(404, 'request_not_found', 'طلب الاسترجاع مش موجود أو اتحذف قبل كده');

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
