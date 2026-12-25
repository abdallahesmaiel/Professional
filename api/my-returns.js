// قائمة طلبات الاسترجاع بتاعة العميل — من غير تسجيل دخول.
// Body: { phone }
// بيرجع بيانات أقل ما يمكن: id + orderId + status + requestedAt (مفيش فواتير ولا أصناف ولا مبالغ).
// الفهرس مفتاحه HMAC-SHA256(phone) بسر السيرفر، فمش قابل للتخمين من بره.
// بيعمل ترحيل كسول: لو العميل عنده فهرس قديم (sha256) بيتنقل للمفتاح الجديد وبيتمسح القديم.
const { dbPatch, dbReadPublic, dbReadAuth } = require('./_admin_db');
const { keyFor, legacyKeyFor, indexEntry } = require('./_index');

function fail(status, code, message) {
  return Object.assign(new Error(code), { status, userMessage: message });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { res.status(200).json({ ok: true }); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method' }); return; }

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const phone = String(b.phone || '').trim();
    if (!/^01[0-9]{9}$/.test(phone)) throw fail(400, 'bad_phone', 'رقم الهاتف غير صحيح');

    const phoneHash = keyFor(phone);
    if (!phoneHash) throw fail(503, 'index_unavailable', 'خدمة الاسترجاع مش متاحة دلوقتي — كلم المتجر');

    let index = (await dbReadPublic('returnRequestIndex/' + phoneHash)) || {};
    let migrated = 0;

    // ترحيل كسول لأي عميل لسه على المفتاح القديم.
    // كل خطوة لوحدها (مش multi-path ذرّي) عشان فشل مسار واحد ما يمنعش الباقي.
    const diag = { wroteNew: false, phoneHashFixed: 0, deletedOld: 0, errors: [] };
    if (!Object.keys(index).length) {
      const legacy = legacyKeyFor(phone);
      const oldIndex = legacy ? ((await dbReadPublic('returnRequestIndex/' + legacy)) || {}) : {};
      const ids = Object.keys(oldIndex);
      if (ids.length) {
        const fresh = {};
        for (const id of ids) fresh[`returnRequestIndex/${phoneHash}/${id}`] = indexEntry(oldIndex[id]);
        try {
          await dbPatch(fresh);
          diag.wroteNew = true;
        } catch (e) {
          diag.errors.push('write_new:' + ((e && e.message) || 'fail'));
        }
        const afterWrite = (await dbReadPublic('returnRequestIndex/' + phoneHash)) || {};
        if (Object.keys(afterWrite).length) {
          index = afterWrite;
          migrated = Object.keys(afterWrite).length;
          // نخلي سجل الطلب نفسه يشاور على المفتاح الجديد عشان اللوحة تكتب على المسار الصح.
          // لازم نكتب السجل كله (الكتابة الجزئية بترفضها قواعد .validate).
          for (const id of ids) {
            try {
              const rec = await dbReadAuth('returnRequests/' + id);
              if (!rec || typeof rec !== 'object') { diag.errors.push('rec:' + id); continue; }
              if (String(rec.phoneHash || '') === phoneHash) { diag.phoneHashFixed++; continue; }
              const updated = Object.assign({}, rec, { phoneHash });
              await dbPatch({ [`returnRequests/${id}`]: updated });
              diag.phoneHashFixed++;
            } catch (e) {
              diag.errors.push('ph:' + id);
            }
          }
          // وبعد ما اتأكدنا إن الجديد مقروء، نمسح القديم.
          for (const id of ids) {
            try {
              await dbPatch({ [`returnRequestIndex/${legacy}/${id}`]: null });
              diag.deletedOld++;
            } catch (e) {
              diag.errors.push('del:' + id);
            }
          }
        }
      }
    }

    // تصحيح أي سجل لسه شايل المفتاح القديم (sha256) عشان اللوحة تكتب على المسار الجديد.
    for (const id of Object.keys(index)) {
      try {
        const rec = await dbReadAuth('returnRequests/' + id);
        if (!rec || typeof rec !== 'object') continue;
        if (String(rec.phoneHash || '') === phoneHash) continue;
        await dbPatch({ [`returnRequests/${id}`]: Object.assign({}, rec, { phoneHash }) });
        diag.phoneHashFixed++;
      } catch (e) {
        diag.errors.push('ph2:' + id);
      }
    }

    const returns = Object.keys(index).map((id) => {
      const e = index[id] || {};
      return {
        id,
        orderId: String(e.orderId || ''),
        status: String(e.status || 'pending'),
        requestedAt: Number(e.requestedAt) || 0,
      };
    }).sort((a, b) => b.requestedAt - a.requestedAt);

    res.status(200).json({ ok: true, returns, migrated, diag });
  } catch (e) {
    const status = e && e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('my-returns error', e && e.message);
    res.status(status).json({
      ok: false,
      error: (e && e.message) || 'failed',
      message: (e && e.userMessage) || 'تعذر تحميل طلبات الاسترجاع، حاول تاني',
    });
  }
};
