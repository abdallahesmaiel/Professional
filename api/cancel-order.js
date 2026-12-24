// إلغاء طلب من العميل (من غير تسجيل دخول).
// قواعد RTDB بتمنع العميل من الكتابة على orders، فالكتابة بتحصل هنا بصلاحية service account.
// Body: { orderId, phone }
// مسموح بس للطلبات اللي لسه pending، ولصاحب نفس رقم الهاتف.
const { botToken, dbGet } = require('./_push');
const { dbPatch } = require('./_admin_db');

function fail(status, code, message) {
  return Object.assign(new Error(code), { status, userMessage: message });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { res.status(200).json({ ok: true }); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(b.orderId || '').trim();
    const phone = String(b.phone || '').trim();
    if (!/^-[a-z0-9]{4,40}$/i.test(orderId)) throw fail(400, 'bad_order_id', 'رقم الطلب غير صحيح');
    if (!/^01[0-9]{9}$/.test(phone)) throw fail(400, 'bad_phone', 'رقم الهاتف غير صحيح');

    const token = await botToken();
    const order = await dbGet('orders/' + orderId, token);
    if (!order) throw fail(404, 'order_not_found', 'الطلب غير موجود');
    if (String(order.phone || '').trim() !== phone) {
      throw fail(403, 'phone_mismatch', 'رقم الهاتف مش مطابق لصاحب الطلب');
    }
    const status = String(order.status || 'pending').toLowerCase();
    if (status !== 'pending') {
      throw fail(409, 'not_cancellable', 'الطلب اتقبل خلاص، مينفعش يتلغي من التطبيق — كلم المتجر');
    }

    // مهم: كل كتابة لوحدها. لو جمعناهم في multi-path update واحد والـrules رفضت مسار
    // واحد، الـupdate كله بيفشل ومفيش حاجة بتتحذف. حذف الطلب نفسه هو اللي بيحدد النجاح،
    // وحذف نسخة التاجر best-effort (الـrules بتسمح بحذفها بس لو حالتها pending).
    await dbPatch({ ['orders/' + orderId]: null });

    const items = Array.isArray(order.items) ? order.items : [];
    const vendors = [...new Set(items.map((it) => it && it.vendorId).filter(Boolean))];
    let vendorCleared = true;
    for (const v of vendors) {
      try {
        await dbPatch({ [`vendorOrders/${v}/${orderId}`]: null });
      } catch (e) {
        vendorCleared = false;
        console.warn('vendorOrders cleanup skipped', v, e && e.message, e && e.detail);
      }
    }

    res.status(200).json({ ok: true, orderId, vendorCleared });
  } catch (e) {
    const status = e && e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('cancel-order error', e && e.message);
    res.status(status).json({
      ok: false,
      error: (e && e.message) || 'failed',
      message: (e && e.userMessage) || 'تعذر إلغاء الطلب، تواصل مع المتجر',
    });
  }
};
