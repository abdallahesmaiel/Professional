// إنشاء طلب استرجاع للعميل من غير تسجيل دخول.
// العميل مش مسجل في Firebase، وقواعد RTDB بتمنع الكتابة المباشرة على returnRequests،
// فالكتابة بتحصل هنا بصلاحية service account بعد التحقق من الطلب (تسليم + 24 ساعة).
// Body: { orderId, phone, items:[{productId, quantity}], reason, details }
const crypto = require('crypto');
const { botToken, dbGet } = require('./_push');
const { dbPatch, dbReadPublic } = require('./_admin_db');
const { keyFor, indexEntry } = require('./_index');
const { notifyNewReturn } = require('./_admin-push');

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

    // ===== حماية من التكرار والعبث =====
    // كل القراءات من returnRequestIndex بتاع رقم العميل (مسار عام، زي اللي التطبيق بيقرأه)،
    // لأن قواعد RTDB بتسمح للبوت بالكتابة على returnRequests من غير قراءة.
    // والمفتاح حتمي (rq_<orderId>) مش عشوائي: القراءة ثم الكتابة مش ذرّية، فدوسة مزدوجة
    // أو شبكة بطيئة كانت بتعدّي الفحص وتعمل طلبين. بالمفتاح الثابت التانية بتستبدل الأولى.
    // HMAC بسر السيرفر — مش sha256 خام (كان سهل التخمين ويكشف طلبات العميل).
    const phoneHash = keyFor(phone);
    if (!phoneHash) throw fail(503, 'index_unavailable', 'خدمة الاسترجاع مش متاحة دلوقتي — كلم المتجر');
    const index = (await dbReadPublic('returnRequestIndex/' + phoneHash)) || {};
    const reqId = 'rq_' + orderId;
    const entry = index[reqId] || null;
    const entryStatus = entry ? String(entry.status || 'pending').toLowerCase() : '';
    const OPEN_STATES = ['pending', 'approved', 'processing', 'in_progress'];

    if (entry && OPEN_STATES.includes(entryStatus)) {
      throw fail(409, 'duplicate_request', 'عندك طلب استرجاع مفتوح للطلب ده — استنى رد المتجر عليه الأول، ولو عايز تعدّله كلمنا');
    }
    if (entry && entryStatus === 'completed') {
      throw fail(409, 'already_returned', 'الطلب ده اتعمله استرجاع والمبلغ رجع خلاص');
    }

    const entries = Object.keys(index).map((k) => Object.assign({ id: k }, index[k] || {}));
    const sameOrder = entries.filter((r) => String(r.orderId || '') === orderId);
    // توافق للخلف: طلبات قديمة اتعملت بمفاتيح عشوائية قبل المفتاح الحتمي.
    if (sameOrder.some((r) => r.id !== reqId && OPEN_STATES.includes(String(r.status || 'pending').toLowerCase()))) {
      throw fail(409, 'duplicate_request', 'عندك طلب استرجاع مفتوح للطلب ده — استنى رد المتجر عليه الأول');
    }

    const dayAgo = Date.now() - WINDOW_MS;
    const today = entries.filter((r) => (num(r.requestedAt) || 0) >= dayAgo);
    if (today.filter((r) => String(r.orderId || '') === orderId).length >= 3) {
      throw fail(429, 'too_many_order_requests', 'عدّيت حد طلبات الاسترجاع للطلب ده (3 في اليوم) — كلم المتجر');
    }
    if (today.length >= 5) {
      throw fail(429, 'too_many_phone_requests', 'عدّيت حد طلبات الاسترجاع النهاردة — جرّب تاني بعد شوية');
    }

    // الكميات المعتمدة/المكتملة قبل كده ما تتطلبش تاني
    const alreadyQty = new Map();
    for (const r of sameOrder) {
      const st = String(r.status || '').toLowerCase();
      if (st !== 'approved' && st !== 'completed') continue;
      for (const it of (Array.isArray(r.items) ? r.items : [])) {
        const pid = String((it && it.productId) || '');
        if (!pid) continue;
        alreadyQty.set(pid, (alreadyQty.get(pid) || 0) + (num(it.quantity) || 0));
      }
    }

    const items = [];
    let total = 0;
    for (const it of rawItems) {
      const id = String(it && it.productId || '');
      const qty = Math.floor(Number(it && it.quantity));
      const src = byId.get(id);
      if (!src) throw fail(400, 'bad_item', 'منتج غير موجود في الطلب');
      if (!(qty >= 1)) throw fail(400, 'bad_qty', 'اختر كمية صحيحة');
      const remaining = src.max - (alreadyQty.get(id) || 0);
      if (remaining <= 0) {
        throw fail(409, 'already_returned', `"${src.name}" اتعمل له استرجاع قبل كده`);
      }
      if (qty > remaining) {
        throw fail(400, 'qty_exceeded', `الكمية المطلوبة من "${src.name}" أكبر من المتاح (${remaining})`);
      }
      const line = round2(src.price * qty);
      total = round2(total + line);
      items.push({ productId: id, name: src.name, quantity: qty, price: src.price });
    }

    const now = Date.now();
    const id = reqId;
    const invoice = String(order.invoiceCode || order.invoiceNumber || orderId);
    const shortInvoice = invoice.length > 8 ? invoice.slice(-8) : invoice;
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

    const updates = {
      [`returnRequests/${id}`]: request,
      // مدخل الفهرس (نفس شكل القواعد ما بتطلبه) — المفتاح نفسه بقى HMAC مش قابل للتخمين.
      [`returnRequestIndex/${phoneHash}/${id}`]: indexEntry(request),
    };
    // طلب مرفوض قديم على نفس المفتاح: بنحفظه في الأرشيف في نفس الكتابة الذرّية قبل ما نستبدله،
    // عشان سجل المتجر مايضيعش.
    if (entry && entryStatus === 'rejected') {
      const archId = 'arch_' + orderId + '_' + (num(entry.requestedAt) || now);
      const entryData = Object.assign({}, entry);
      delete entryData.id;
      updates['returnRequests/' + archId] = Object.assign(entryData, {
        orderId, phone, phoneHash, status: 'rejected',
        archivedAt: now, archivedReason: 'resubmitted',
      });
    }
    await dbPatch(updates);

    // إشعار تطبيق لوحة التحكم — مستقل، ولو فشل مايوقفش الطلب
    try {
      await Promise.race([
        notifyNewReturn(id, request),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch (e) { console.warn('admin push return:', e && e.message); }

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
