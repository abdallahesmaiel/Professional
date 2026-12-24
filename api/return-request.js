// إنشاء طلب استرجاع للعميل من غير تسجيل دخول.
// العميل مش مسجل في Firebase، وقواعد RTDB بتمنع الكتابة المباشرة على returnRequests،
// فالكتابة بتحصل هنا بصلاحية service account بعد التحقق من الطلب (تسليم + 24 ساعة).
// Body: { orderId, phone, items:[{productId, quantity}], reason, details }
const crypto = require('crypto');
const { botToken, dbGet } = require('./_push');
const { dbPatch } = require('./_admin_db');

const WINDOW_MS = 24 * 60 * 60 * 1000;

function fail(status, code, message) {
  return Object.assign(new Error(code), { status, userMessage: message });
}

const round2 = (n) => Math.round(n * 100) / 100;

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/// وقت التسليم ممكن يكون مللي/ثواني/نص ISO.
function tsMs(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v < 1e11 ? v * 1000 : v;
  const s = String(v).trim();
  const n = Number(s);
  if (Number.isFinite(n) && s !== '') return n < 1e11 ? n * 1000 : n;
  const d = new Date(s).getTime();
  return Number.isFinite(d) ? d : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, windowHours: 24 });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(b.orderId || '').trim();
    const phone = String(b.phone || '').trim();
    const reason = String(b.reason || '').slice(0, 200);
    const details = String(b.details || '').slice(0, 300);
    const rawItems = Array.isArray(b.items) ? b.items : [];

    if (!/^-[a-z0-9]{4,40}$/i.test(orderId)) throw fail(400, 'bad_order_id', 'رقم الطلب غير صحيح');
    if (!/^01[0-9]{9}$/.test(phone)) throw fail(400, 'bad_phone', 'رقم الهاتف غير صحيح');
    if (!rawItems.length || rawItems.length > 50) throw fail(400, 'bad_items', 'اختر منتجاً واحداً على الأقل');
    if (!reason) throw fail(400, 'bad_reason', 'اختر سبب الاسترجاع');

    const token = await botToken();
    const order = await dbGet('orders/' + orderId, token);
    if (!order) throw fail(404, 'order_not_found', 'الطلب غير موجود');

    // نفس رقم الهاتف اللي اتعمل بيه الطلب (حماية بسيطة من العبث)
    if (String(order.phone || '').trim() !== phone) {
      throw fail(403, 'phone_mismatch', 'رقم الهاتف مش مطابق لصاحب الطلب');
    }
    const status = String(order.status || '').toLowerCase();
    if (status !== 'delivered') throw fail(409, 'not_delivered', 'الطلب لسه مش مسجل كمسلَّم');
    const delivered = tsMs(order.deliveredAt);
    if (!delivered) throw fail(409, 'no_delivery_time', 'وقت التسليم مش مسجل، كلم المتجر');
    const elapsed = Date.now() - delivered;
    if (elapsed < 0) throw fail(409, 'future_delivery', 'وقت التسليم غير صحيح، كلم المتجر');
    if (elapsed > WINDOW_MS) throw fail(409, 'window_closed', 'عدّت 24 ساعة على تسليم الطلب، مدة الاسترجاع قفلت');

    // الكميات والأسعار من الطلب نفسه (مش من العميل)
    const orderItems = Array.isArray(order.items) ? order.items : [];
    const byId = new Map();
    orderItems.forEach((it) => {
      const id = String(it.productId || '');
      if (!id) return;
      const prev = byId.get(id) || { name: String(it.name || 'منتج'), price: num(it.price) || 0, max: 0 };
      prev.max += num(it.quantity) || 0;
      byId.set(id, prev);
    });

    const requestedById = new Map();
    for (const it of rawItems) {
      const id = String(it && it.productId || '');
      const qty = Math.floor(Number(it && it.quantity));
      const src = byId.get(id);
      if (!src) throw fail(400, 'bad_item', 'منتج غير موجود في الطلب');
      if (!(qty >= 1)) throw fail(400, 'bad_qty', 'اختر كمية صحيحة');
      const requested = (requestedById.get(id) || 0) + qty;
      if (requested > src.max) throw fail(400, 'qty_exceeded', `الكمية المطلوبة من "${src.name}" أكبر من المتاح`);
      requestedById.set(id, requested);
    }

    const items = [];
    let total = 0;
    for (const [id, qty] of requestedById) {
      const src = byId.get(id);
      const line = round2(src.price * qty);
      total = round2(total + line);
      items.push({ productId: id, name: src.name, quantity: qty, price: src.price });
    }

    const now = Date.now();
    const id = '-N' + now.toString(36) + crypto.randomBytes(6).toString('hex');
    const invoice = String(order.invoiceCode || order.invoiceNumber || orderId);
    const shortInvoice = invoice.length > 8 ? invoice.slice(-8) : invoice;
    const phoneHash = crypto.createHash('sha256').update(phone).digest('hex');

    const request = {
      orderId,
      invoiceCode: shortInvoice,
      customerName: String(order.recipientName || ''),
      phone,
      phoneHash,
      items,
      total,
      deliveryRefund: 0,
      refundTotal: total,
      reason: details.trim() ? `${reason} - ${details.trim()}` : reason,
      deliveredAt: delivered,
      status: 'pending',
      requestedAt: now,
      source: 'app',
    };

    await dbPatch({
      [`returnRequests/${id}`]: request,
      [`returnRequestIndex/${phoneHash}/${id}`]: {
        orderId,
        invoiceCode: shortInvoice,
        status: 'pending',
        total,
        refundTotal: total,
        items,
        requestedAt: now,
      },
    });

    res.status(200).json({ ok: true, id, total, orderId });
  } catch (e) {
    const status = e && e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('return-request error', e && e.message, e && e.detail);
    res.status(status).json({
      ok: false,
      error: (e && e.message) || 'failed',
      message: (e && e.userMessage) || 'تعذر إرسال طلب الاسترجاع، حاول تاني',
    });
  }
};
