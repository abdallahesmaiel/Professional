// إرسال إشعارات FCM (HTTP v1) من غير أي مكتبة زيادة — توقيع JWT بـcrypto المدمج.
// الإعداد (متغيرات بيئة على Vercel):
//   FIREBASE_SERVICE_ACCOUNT = محتوى ملف service account JSON كامل (سطر واحد)
//   أو FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
const crypto = require('crypto');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DB_SCOPE = 'https://www.googleapis.com/auth/firebase.database';

function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw && raw.trim().startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      if (j.client_email && j.private_key) {
        return {
          projectId: String(j.project_id || '').trim(),
          clientEmail: String(j.client_email).trim(),
          privateKey: String(j.private_key),
        };
      }
    } catch (e) { /* تحت، بنجرب المتغيرات المنفصلة */ }
  }
  const projectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = String(process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  let privateKey = String(process.env.FIREBASE_PRIVATE_KEY || '');
  if (privateKey.includes('\\n')) privateKey = privateKey.replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) return { projectId, clientEmail, privateKey };
  return null;
}

function fcmReady() {
  const sa = serviceAccount();
  return !!(sa && sa.projectId && sa.clientEmail && sa.privateKey);
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

let cache = { token: '', exp: 0, projectId: '', scope: '' };
const dbCache = { token: '', exp: 0, scope: '' };

async function serviceToken(scope) {
  const sa = serviceAccount();
  if (!sa) throw Object.assign(new Error('service_account_not_configured'), { status: 503 });
  const store = scope === DB_SCOPE ? dbCache : cache;
  const now = Math.floor(Date.now() / 1000);
  if (store.token && store.exp - 90 > now) return { ...store, projectId: sa.projectId };
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.clientEmail,
    scope,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + claims);
  const assertion = header + '.' + claims + '.' + signer.sign(sa.privateKey).toString('base64url');

  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw Object.assign(new Error('fcm_auth_failed'), { status: 502, detail: j });
  }
  const fresh = {
    token: j.access_token,
    exp: now + (Number(j.expires_in) || 3600),
    projectId: sa.projectId,
    scope,
  };
  if (scope === DB_SCOPE) { dbCache.token = fresh.token; dbCache.exp = fresh.exp; dbCache.scope = scope; }
  else { cache = fresh; }
  return fresh;
}

async function accessToken() {
  return serviceToken(SCOPE);
}

// رسالة عربية واضحة لكل حالة — {id} بيتعوّض بآخر 6 أرقام من رقم الطلب.
const STATUS_MESSAGES = {
  pending: { title: 'تم استلام طلبك ⏳', body: 'طلبك رقم {id} وصلنا وهنراجعه حالًا.' },
  accepted: { title: 'تم قبول طلبك ✅', body: 'طلبك رقم {id} اتقبل وجاري تجهيزه.' },
  rejected: { title: 'تم رفض طلبك ❌', body: 'طلبك رقم {id} اترفض. لو محتاج تعرف السبب كلمنا.' },
  delivering: { title: 'طلبك في الطريق 🚚', body: 'جاري توصيل طلبك رقم {id} النهاردة.' },
  shipped: { title: 'تم شحن طلبك 📦', body: 'طلبك رقم {id} اتشحن وجاي في الطريق.' },
  delivered: { title: 'تم توصيل طلبك ✓', body: 'طلبك رقم {id} اتوصل. شكرًا ليك!' },
  cancelled: { title: 'تم إلغاء طلبك', body: 'طلبك رقم {id} اتلغى.' },
  returned: { title: 'تم استرجاع طلبك ↩️', body: 'تم استرجاع طلبك رقم {id}.' },
  // حالات طلب الاسترجاع (بتتبعت من لوحة التحكم لما الأدمن يعتمد/يكمّل/يرفض)
  return_pending: { title: 'طلب الاسترجاع وصلنا ↩️', body: 'استلمنا طلب استرجاع للطلب رقم {id} وهنراجعه في أقرب وقت.' },
  return_approved: { title: 'تم اعتماد الاسترجاع ✅', body: 'طلب الاسترجاع للطلب رقم {id} اتوافق عليه، هنستلم المنتج ونرجّع المبلغ.' },
  return_completed: { title: 'تم استرداد المبلغ 💰', body: 'اترجّع مبلغ الطلب رقم {id}. شكرًا ليك.' },
  return_rejected: { title: 'تم رفض طلب الاسترجاع ❌', body: 'طلب الاسترجاع للطلب رقم {id} اترفض.' },
};

const statuses = () => Object.keys(STATUS_MESSAGES);

function shortId(orderId) {
  const s = String(orderId || '');
  const digits = s.replace(/[^0-9]/g, '');
  // رقم قصير يقرأه العميل بسهولة: آخر 6 أرقام، وإلا آخر 6 حروف من رقم الطلب.
  return digits.length >= 5 ? digits.slice(-6) : s.replace(/^-/, '').slice(-6);
}

function buildMessage({ token, orderId, status, reason }) {
  const m = STATUS_MESSAGES[status];
  if (!m) return null;
  const id = shortId(orderId);
  let body = m.body.replace('{id}', id);
  if ((status === 'rejected' || status === 'return_rejected') && reason) {
    body += ' السبب: ' + String(reason).slice(0, 120);
  }
  return {
    token,
    notification: { title: m.title, body },
    data: {
      orderId: String(orderId),
      status: String(status),
      type: 'order-status',
      title: m.title,
      body,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
    android: {
      priority: 'high',
      notification: {
        channel_id: 'souq_orders',
        icon: 'ic_stat_souq',
        color: '#C9A96E',
        sound: 'default',
        default_sound: true,
        default_vibrate_timings: true,
        tag: 'order-' + orderId,
      },
    },
  };
}

async function sendOrderStatus({ orderId, status, token, reason }) {
  if (!fcmReady()) return { ok: false, sent: false, reason: 'fcm_not_configured' };
  if (!token) return { ok: false, sent: false, reason: 'no_token' };
  const message = buildMessage({ token, orderId, status, reason });
  if (!message) return { ok: false, sent: false, reason: 'bad_status' };
  const auth = await accessToken();
  const url = `https://fcm.googleapis.com/v1/projects/${auth.projectId}/messages:send`;
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + auth.token,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ message }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return { ok: true, sent: true, messageId: (j && j.name) || '' };
  const errCode = (j && j.error && j.error.details && j.error.details[0] && j.error.details[0].errorCode) || '';
  const unregistered = r.status === 404 || errCode === 'UNREGISTERED' || errCode === 'NOT_FOUND';
  return {
    ok: false,
    sent: false,
    reason: unregistered ? 'unregistered' : 'fcm_error',
    status: r.status,
    error: (j && j.error && j.error.message) || '',
    errorCode: errCode,
  };
}

module.exports = {
  sendOrderStatus, buildMessage, fcmReady, statuses, shortId, accessToken,
  serviceToken, serviceAccount, DB_SCOPE,
};
