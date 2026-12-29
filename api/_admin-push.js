// إشعارات لوحة التحكم على تطبيق الأندرويد (FCM HTTP v1).
// - التوكنات بتتخزن في نفس عقدة pushSubs اللي بوت الطلبات بيقراها (صفوف من نوع fcm،
//   من غير endpoint/keys فإرسال الويب بيعديها)، عشان مفيش حاجة محتاجة تغيير في قواعد Firebase.
// - التوكنات الباطلة بتتشال تلقائيًا.
const { accessToken } = require('./_fcm');
const { botToken, dbGet, dbDelete } = require('./_push');

const PROJECT = 'rashfa-9d95d';

async function adminDevices() {
  try {
    const token = await botToken();
    const subs = (await dbGet('settings/adminDevices', token)) || {};
    return Object.entries(subs)
      .filter(([, s]) => s && s.kind === 'fcm' && s.fcmToken)
      .map(([id, s]) => ({ id, token: String(s.fcmToken) }));
  } catch (e) {
    console.warn('adminDevices:', e && e.message);
    return [];
  }
}

async function dropDevice(id) {
  try {
    const token = await botToken();
    await dbDelete('settings/adminDevices/' + id, token);
  } catch (e) { /* تجاهل */ }
}

/**
 * @param {{title:string, body:string, type:'order'|'return'|'stock', data?:object}} msg
 */
async function sendAdminPush(msg) {
  const list = await adminDevices();
  if (!list.length) return { sent: 0, failed: 0, devices: 0 };
  const auth = await accessToken();
  let sent = 0, failed = 0;
  await Promise.all(list.map(async (d) => {
    const payload = {
      message: {
        token: d.token,
        notification: { title: msg.title, body: msg.body },
        data: Object.assign({ type: msg.type || 'info' }, msg.data || {}),
        android: {
          priority: 'high',
          notification: { channel_id: 'admin_alerts', sound: 'default' },
        },
      },
    };
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (r.ok) { sent++; return; }
      const j = await r.json().catch(() => ({}));
      const status = j && j.error && j.error.status;
      const code = j && j.error && j.error.details && j.error.details[0] && j.error.details[0].errorCode;
      if (status === 'NOT_FOUND' || code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT') {
        await dropDevice(d.id);
      }
      failed++;
    } catch (e) {
      failed++;
    }
  }));
  return { sent, failed, devices: list.length };
}

function money(n) {
  return Number(n || 0).toFixed(2);
}

async function notifyNewOrder(orderId, order) {
  if (!order) return;
  const name = order.recipientName || order.customerName || 'عميل';
  const items = Array.isArray(order.items) ? order.items.length : 0;
  return sendAdminPush({
    title: '🛒 طلب جديد',
    body: `${name} — ${money(order.total)} ج · ${items} منتج`,
    type: 'order',
    data: { orderId: String(orderId || '') },
  }).catch((e) => console.warn('admin push order:', e && e.message));
}

async function notifyNewReturn(returnId, ret) {
  if (!ret) return;
  return sendAdminPush({
    title: '↩️ مرتجع جديد',
    body: `${ret.name || ret.customerName || 'عميل'} — ${String(ret.reason || 'بدون سبب مكتوب').slice(0, 80)}`,
    type: 'return',
    data: { returnId: String(returnId || '') },
  }).catch((e) => console.warn('admin push return:', e && e.message));
}

async function notifyLowStock(items) {
  const list = (items || []).filter(Boolean);
  if (!list.length) return;
  const first = list[0];
  const body = list.length === 1
    ? `${first.name} — باقي ${first.left}`
    : `${list.length} منتجات قربت تخلص (${first.name} — باقي ${first.left})`;
  return sendAdminPush({
    title: '⚠️ تنبيه مخزون',
    body,
    type: 'stock',
  }).catch((e) => console.warn('admin push stock:', e && e.message));
}

module.exports = { sendAdminPush, notifyNewOrder, notifyNewReturn, notifyLowStock, adminDevices };
