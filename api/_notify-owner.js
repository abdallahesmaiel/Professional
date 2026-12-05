// إشعار صاحب المتجر على واتساب عبر CallMeBot (مجاني، ويُرسل إلى رقم صاحب المتجر نفسه فقط).
// متغيرات Vercel: CALLMEBOT_APIKEY و OWNER_WHATSAPP (بصيغة دولية بدون + مثل 201103127696).
// لا يُفشل أي عملية: أي خطأ هنا يعود كـ { sent: false } فقط.
const DEFAULT_ENDPOINT = 'https://api.callmebot.com/whatsapp.php';

function ownerPhone() {
  return String(process.env.OWNER_WHATSAPP || '').replace(/\D/g, '');
}

async function sendOwnerWhatsApp(text) {
  const apikey = String(process.env.CALLMEBOT_APIKEY || '').trim();
  const phone = ownerPhone();
  const message = String(text || '').trim().slice(0, 900);
  if (!apikey || !phone || !message) return { sent: false, reason: 'not_configured' };
  const base = String(process.env.CALLMEBOT_ENDPOINT || DEFAULT_ENDPOINT);
  const url = base + '?phone=' + encodeURIComponent('+' + phone) + '&text=' + encodeURIComponent(message) + '&apikey=' + encodeURIComponent(apikey);
  try {
    const r = await fetch(url, { method: 'GET' });
    const body = String(await r.text().catch(() => '')).slice(0, 200);
    const sent = r.ok && !/error/i.test(body);
    if (!sent) console.error('callmebot not sent', r.status, body);
    return { sent, status: r.status, body };
  } catch (e) {
    console.error('callmebot network', e && e.message);
    return { sent: false, reason: 'network' };
  }
}

module.exports = { sendOwnerWhatsApp, ownerPhone };
