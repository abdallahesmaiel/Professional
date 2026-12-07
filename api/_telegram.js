// Telegram alert for a new order. Free: the Bot API has no cost and needs no paid plan.
// Needs env: TELEGRAM_BOT_TOKEN (from BotFather) and TELEGRAM_CHAT_ID (the owner's chat with the bot).
// Full order details: customer + phone, zone + address, payment method, every item with qty and price,
// subtotal / delivery / COD fee / discount / total, order id and the Cairo time of the order.

const MAX_TEXT = 3800; // keep well under Telegram's 4096-char message limit

const egp = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2)) + ' ج.م';
};

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const cut = (s, n) => {
  const str = String(s == null ? '' : s).trim();
  return str.length > n ? str.slice(0, n - 1) + '…' : str;
};

const PAYMENT_NAMES = {
  cod: 'الدفع عند الاستلام',
  vodafone: 'فودافون كاش',
  etisalat: 'اتصالات كاش',
  orange: 'أورنج كاش',
  we: 'وي بي',
  instapay: 'إنستا باي',
  bank: 'تحويل بنكي',
  visa: 'فيزا كارد',
  manual: 'دفع يدوي'
};

const paymentName = (m) => PAYMENT_NAMES[String(m || 'cod').toLowerCase()] || String(m || 'غير معروف');

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// Cairo wall-clock time, no Intl/locale dependency surprises on the server.
function cairoTime(ms) {
  const t = Number(ms) || 0;
  if (!t) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date(t));
    const g = (k) => (parts.find((p) => p.type === k) || {}).value;
    const day = Number(g('day')), month = Number(g('month')), year = g('year');
    let hour = Number(g('hour'));
    const minute = g('minute');
    const suffix = hour >= 12 ? 'م' : 'ص';
    hour = hour % 12 || 12;
    return `${day} ${MONTHS[month - 1] || ''} ${year} — ${hour}:${minute} ${suffix}`;
  } catch (e) {
    return new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  }
}

function textFor(order, orderId) {
  const o = order || {};
  const items = Array.isArray(o.items) ? o.items : [];
  const count = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const shortId = String(orderId || '').slice(-8);

  const head = [];
  head.push('🛍️ <b>طلب جديد</b>' + (shortId ? ' — <code>#' + esc(shortId) + '</code>' : ''));
  const when = cairoTime(o.createdAt);
  if (when) head.push('🕐 ' + esc(when));
  head.push('');
  head.push('👤 ' + esc(cut(o.recipientName, 40) || '-'));
  if (o.phone) head.push('📱 ' + esc(cut(o.phone, 25)));
  const place = [cut(o.shippingZoneName, 30), cut(o.address, 140)].filter(Boolean).join(' — ');
  if (place) head.push('📍 ' + esc(place));
  head.push('💳 ' + esc(paymentName(o.paymentMethod)));

  // items block, trimmed to fit the message limit
  const itemLines = [];
  let shown = 0, hiddenCount = 0;
  const used = () => head.join('\n').length + 120;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const qty = Number(it.quantity) || 0;
    const price = Number(it.price) || 0;
    const line = `${i + 1}) ${esc(cut(it.name, 60) || 'منتج')} ×${qty} — ${esc(egp(price))} = <b>${esc(egp(price * qty))}</b>`;
    const note = it.customNote ? `\n     ✍️ ${esc(cut(it.customNote, 60))}` : '';
    if (used() + itemLines.join('\n').length + line.length + note.length > MAX_TEXT - 400) { hiddenCount += items.length - i; break; }
    itemLines.push(line + note);
    shown++;
  }
  if (!items.length) itemLines.push('لا توجد منتجات');

  const tail = [];
  tail.push('');
  tail.push(items.length && items.length !== count
    ? `📦 <b>المنتجات (${items.length} صنف — ${count} قطعة)</b>`
    : `📦 <b>المنتجات (${count})</b>`);
  tail.push(...itemLines);
  if (hiddenCount > 0) tail.push(`… و ${hiddenCount} منتج آخر (افتح الطلب في لوحة التحكم)`);
  tail.push('');
  tail.push('🧾 <b>الحساب</b>');
  tail.push('المجموع الفرعي: ' + esc(egp(o.subtotal)));
  tail.push('التوصيل: ' + esc(egp(o.deliveryFee)));
  if (Number(o.codFee) > 0) tail.push('رسوم الدفع عند الاستلام: ' + esc(egp(o.codFee)));
  const couponDiscount = Number(o.coupon && o.coupon.discount) || 0;
  if (couponDiscount > 0) {
    const code = o.coupon && o.coupon.code ? ' (' + esc(cut(o.coupon.code, 20)) + ')' : '';
    tail.push('خصم' + code + ': -' + esc(egp(couponDiscount)));
  }
  tail.push('<b>الإجمالي: ' + esc(egp(o.total)) + '</b>');
  if (o.requiresDeposit) {
    tail.push('🔒 عربون مطلوب: ' + esc(egp(o.depositAmount)) + (o.depositPaid ? ' (مدفوع)' : ' (لسه متدفعش)'));
  }
  if (orderId) tail.push('🆔 <code>' + esc(orderId) + '</code>');

  return head.concat(tail).join('\n');
}

async function sendOrderTelegram(orderId, order) {
  const base = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org';
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return { ok: false, reason: 'not_configured' };
  const r = await fetch(`${base}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chat,
      text: textFor(order, orderId),
      parse_mode: 'HTML',
      disable_web_page_preview: true
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) return { ok: false, status: r.status, description: j.description || 'failed', orderId };
  return { ok: true, status: r.status, messageId: j.result && j.result.message_id, orderId };
}

module.exports = { sendOrderTelegram, textFor };
