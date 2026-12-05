// إشعار صاحب المتجر على واتساب (رقمه هو فقط). القنوات بالترتيب:
//   1) ConvoBest — المدفوع المستخدم بالفعل في لوحة التحكم: CONVOBEST_TOKEN + CONVOBEST_INSTANCE_ID
//   2) CallMeBot — مجاني: CALLMEBOT_APIKEY
// رقم المالك: OWNER_WHATSAPP بصيغة دولية بالأرقام فقط، مثل 201103127696.
// لا يُفشل أي عملية: أي خطأ يعود كـ { sent: false } ولا يتوقف إلغاء الطلب.
const CALLMEBOT_URL = 'https://api.callmebot.com/whatsapp.php';

function ownerPhone() {
  return String(process.env.OWNER_WHATSAPP || '').replace(/\D/g, '');
}

async function viaConvoBest(phone, message) {
  const token = process.env.CONVOBEST_TOKEN;
  const instance = process.env.CONVOBEST_INSTANCE_ID;
  if (!token || !instance) return null;
  try {
    const r = await fetch(process.env.CONVOBEST_API_URL || 'https://api.convobest.com/v1/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instance_id: instance, access_token: token, phone, message })
    });
    const d = await r.json().catch(() => ({}));
    const ok = r.ok && (d.success || d.status === 'success' || d.status === 'sent' || d.id);
    if (!ok) console.error('convobest owner notify failed', r.status, d && (d.message || d.error));
    return { sent: !!ok, via: 'convobest', status: r.status };
  } catch (e) {
    console.error('convobest owner notify network', e && e.message);
    return { sent: false, via: 'convobest', reason: 'network' };
  }
}

async function viaCallMeBot(phone, message) {
  const apikey = String(process.env.CALLMEBOT_APIKEY || '').trim();
  if (!apikey) return null;
  const base = String(process.env.CALLMEBOT_ENDPOINT || CALLMEBOT_URL);
  const url = base + '?phone=' + encodeURIComponent('+' + phone) + '&text=' + encodeURIComponent(message) + '&apikey=' + encodeURIComponent(apikey);
  try {
    const r = await fetch(url, { method: 'GET' });
    const body = String(await r.text().catch(() => '')).slice(0, 200);
    const sent = r.ok && !/error/i.test(body);
    if (!sent) console.error('callmebot owner notify failed', r.status, body);
    return { sent, via: 'callmebot', status: r.status };
  } catch (e) {
    console.error('callmebot owner notify network', e && e.message);
    return { sent: false, via: 'callmebot', reason: 'network' };
  }
}

async function sendOwnerWhatsApp(text) {
  const phone = ownerPhone();
  const message = String(text || '').trim().slice(0, 900);
  if (!phone || !message) return { sent: false, reason: 'not_configured' };
  const convo = await viaConvoBest(phone, message);
  if (convo && convo.sent) return convo;
  const cmb = await viaCallMeBot(phone, message);
  if (cmb) return cmb;
  if (convo) return convo;
  return { sent: false, reason: 'not_configured' };
}

module.exports = { sendOwnerWhatsApp, ownerPhone };
