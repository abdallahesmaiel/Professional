// Telegram alert for a new order. Free: the Bot API has no cost and needs no paid plan.
// Needs env: TELEGRAM_BOT_TOKEN (from BotFather) and TELEGRAM_CHAT_ID (the owner's chat with the bot).
// Same four fields the phone push carries: customer, total, item count, area.

const egp = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2)) + ' ج.م';
};

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function textFor(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  const count = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const lines = [
    '🛍️ طلب جديد',
    '',
    '👤 ' + esc(String(order.recipientName || '').slice(0, 40) || '-'),
    '💰 ' + esc(egp(order.total)),
    '📦 ' + count + ' منتج'
  ];
  if (order.shippingZoneName) lines.push('📍 ' + esc(String(order.shippingZoneName).slice(0, 30)));
  return lines.join('\n');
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
      text: textFor(order),
      parse_mode: 'HTML',
      disable_web_page_preview: true
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) return { ok: false, status: r.status, description: j.description || 'failed', orderId };
  return { ok: true, status: r.status, messageId: j.result && j.result.message_id, orderId };
}

module.exports = { sendOrderTelegram, textFor };
