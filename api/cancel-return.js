// إلغاء / حذف طلب استرجاع من التطبيق.
// قواعد RTDB بتمنع العميل من الحذف على returnRequests، فالحذف بيتم هنا بصلاحية البوت.
// Body: { requestId, phone }
//   pending  → إلغاء (حذف الطلب والفهرس)
//   rejected → حذف (مسحه من قائمة العميل)
//   approved / completed → مرفوض: السجل المالي محفوظ عند المتجر (403/409 برسالة عربية)
const crypto = require('crypto');
const { dbRead, dbPatch } = require('./_admin_db');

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

    const all = (await dbRead('returnRequests')) || {};
    const request = all[requestId];
    if (!request) throw fail(404, 'request_not_found', 'طلب الاسترجاع مش موجود أو اتحذف قبل كده');

    if (String(request.phone || '').trim() !== phone) {
      throw fail(403, 'phone_mismatch', 'رقم الهاتف مش مطابق لصاحب طلب الاسترجاع');
    }

    const status = String(request.status || 'pending').toLowerCase();
    if (status !== 'pending' && status !== 'rejected') {
      throw fail(
        409,
        'not_cancellable',
        status === 'completed'
          ? 'الاسترجاع اتنفذ واتسجل عند المتجر — كلمنا لو فيه مشكلة'
          : 'طلب الاسترجاع اتوافق عليه، كلم المتجر لو عايز تلغيه'
      );
    }

    const phoneHash = String(
      request.phoneHash || crypto.createHash('sha256').update(phone).digest('hex')
    );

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
