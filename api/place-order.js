// Server-side order placement: recomputes prices, shipping, COD fee, first-order
// free shipping and coupon use from Firebase, so the browser cannot dictate totals.
// Needs env: ORDER_BOT_EMAIL, ORDER_BOT_PASSWORD (a Firebase Auth user whose UID the rules allow).
const DB = 'https://rashfa-9d95d-default-rtdb.asia-southeast1.firebasedatabase.app';
const API_KEY = 'AIzaSyARX12v1lvgKaFhIoYWRtv1Nqxpt8zz8HE';
const crypto = require('crypto');
const { sendOrderPush } = require('./_push');
const { sendOrderTelegram } = require('./_telegram');
const { notifyNewOrder, notifyLowStock } = require('./_admin-push');

let tokenCache = { token: '', exp: 0 };
async function botToken() {
  if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
  const email = process.env.ORDER_BOT_EMAIL, password = process.env.ORDER_BOT_PASSWORD;
  if (!email || !password) throw Object.assign(new Error('not_configured'), { status: 503 });
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API_KEY, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const j = await r.json();
  if (!r.ok || !j.idToken) throw Object.assign(new Error('bot_login_failed'), { status: 503 });
  tokenCache = { token: j.idToken, exp: Date.now() + (Number(j.expiresIn || 3600) - 300) * 1000 };
  return tokenCache.token;
}

async function dbGet(path, token) {
  const r = await fetch(`${DB}/${path}.json?auth=${token}`);
  if (!r.ok) throw Object.assign(new Error('db_read_' + r.status), { status: 502 });
  return r.json();
}
async function dbGetEtag(path, token) {
  const r = await fetch(`${DB}/${path}.json?auth=${token}`, { headers: { 'X-Firebase-ETag': 'true' } });
  if (!r.ok) throw Object.assign(new Error('db_read_' + r.status), { status: 502 });
  return { val: await r.json(), etag: r.headers.get('etag') };
}
async function dbPutIf(path, token, body, etag) {
  const r = await fetch(`${DB}/${path}.json?auth=${token}`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'if-match': etag }, body: JSON.stringify(body)
  });
  return r.ok;
}
async function dbDelete(path, token) {
  await fetch(`${DB}/${path}.json?auth=${token}`, { method: 'DELETE' }).catch(() => {});
}
async function dbPatchRoot(token, updates) {
  const r = await fetch(`${DB}/.json?auth=${token}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(updates) });
  return r.ok;
}

const num = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) ? Number(v) : null;
const round2 = (n) => Math.round(n * 100) / 100;
function fail(status, code, message) { return Object.assign(new Error(code), { status, userMessage: message }); }

function effectivePrice(p) {
  const bp = Number(p.price || 0), dt = p.discountType || 'none', dv = parseFloat(p.discountValue) || 0;
  let fp = bp;
  if (dt === 'amount' && dv) fp = Math.max(0, bp - dv);
  else if (dt === 'percent' && dv) fp = Math.max(0, bp - bp * (Math.min(dv, 100) / 100));
  return (dt !== 'none' && dv > 0 && fp < bp) ? fp : bp;
}


module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const name = String(b.recipientName || '').trim();
    const address = String(b.address || '').trim();
    const phone = String(b.phone || '').trim();
    const zoneKey = String(b.zone || '').trim();
    const zoneName = String(b.zoneName || '').slice(0, 100);
    const method = String(b.paymentMethod || '').trim();
    const couponCode = String(b.couponCode || '').toUpperCase().trim();
    // توكن FCM بتاع جهاز العميل — بيتبعت مع الطلب عشان نقدر نبلّغه بتغيّر الحالة
    // والتطبيق مقفول (api/notify-order.js). لو مش موجود أو مش صالح، الطلب بيكمل عادي.
    const fcmToken = String(b.customerFcmToken || '').trim().slice(0, 400);
    const fcmValid = /^[A-Za-z0-9_:\-]{20,400}$/.test(fcmToken);
    const pushPlatform = String(b.platform || 'android').slice(0, 20);
    const rawItems = Array.isArray(b.items) ? b.items : [];
    if (!name || name.length > 100 || !address || address.length > 400) throw fail(400, 'bad_fields', 'بيانات الطلب ناقصة');
    if (!/^01[0-9]{9}$/.test(phone)) throw fail(400, 'bad_phone', 'رقم هاتف غير صحيح');
    if (!zoneKey || !/^[a-z_]{2,40}$/.test(zoneKey)) throw fail(400, 'bad_zone', 'اختر منطقة التوصيل');
    if (!/^[a-zA-Z_]{2,30}$/.test(method)) throw fail(400, 'bad_method', 'طريقة دفع غير صحيحة');
    if (!rawItems.length || rawItems.length > 50) throw fail(400, 'bad_items', 'السلة فارغة');

    const token = await botToken();

    const [deliverySet, ratesSet, codSet] = await Promise.all([
      dbGet('settings/deliveryFee', token), dbGet('settings/shippingRates', token), dbGet('settings/codFee', token)
    ]);
    const d = deliverySet || {};
    const baseFee = Number.isFinite(parseFloat(d.fee)) ? parseFloat(d.fee) : 5;
    const firstOrderFree = deliverySet ? d.firstOrderFree !== false : true;
    const freeEnabled = d.freeShippingEnabled === true;
    const freeThreshold = Math.max(0, parseFloat(d.freeShippingThreshold) || 0);
    const rates = ratesSet || {};
    const zoneRate = zoneKey === 'edfu' ? num(rates.edfu) : num((rates.governorates || {})[zoneKey]);
    const zoneBase = zoneRate !== null ? zoneRate : baseFee;
    const codFee = method === 'cod' ? (parseFloat((codSet || {}).fee) || 0) : 0;

    // items: price and name always come from the database
    const items = [];
    const merged = new Map();
    for (const it of rawItems) {
      const id = String(it && it.productId || '');
      const qty = Math.floor(Number(it && it.quantity));
      if (!/^[-\w]{1,60}$/.test(id) || !(qty >= 1) || qty > 100) throw fail(400, 'bad_item', 'منتج غير صحيح في السلة');
      const note = it.note ? String(it.note).slice(0, 120) : '';
      const k = id + '\u0000' + note;
      merged.set(k, { id, qty: (merged.get(k)?.qty || 0) + qty, note });
    }
    const productCache = {};
    let subtotal = 0;
    for (const { id, qty, note } of merged.values()) {
      if (!(id in productCache)) productCache[id] = await dbGet('products/' + id, token);
      const p = productCache[id];
      if (!p) throw fail(409, 'gone', 'منتج في السلة لم يعد متوفرًا');
      if (p.vendorId && (p.approval !== 'approved' || p.vendorSuspended === true)) throw fail(409, 'gone', 'منتج في السلة لم يعد متوفرًا');
      const stock = p.quantity ?? 10;
      const inCart = [...merged.values()].filter(x => x.id === id).reduce((s, x) => s + x.qty, 0);
      if (Number(stock) < inCart) throw fail(409, 'stock', `"${p.name || 'منتج'}" الكمية المتاحة أقل من المطلوبة`);
      if (p.needsDetails === true && !note) throw fail(400, 'details', `"${p.name || 'منتج'}" يحتاج تفاصيل`);
      const unit = round2(effectivePrice(p));
      subtotal += unit * qty;
      let image = p.image || '';
      if (!image && p.cloudinary_public_id) image = `https://res.cloudinary.com/dzprjrvu7/image/upload/${p.cloudinary_public_id}`;
      items.push({
        productId: id, name: p.name || 'منتج', price: unit, quantity: qty, image: String(image).slice(0, 600),
        ...(note ? { customNote: note } : {}), ...(p.vendorId ? { vendorId: p.vendorId } : {})
      });
    }
    subtotal = round2(subtotal);

    // first-order free shipping
    const phoneHash = crypto.createHash('sha256').update(phone).digest('hex');
    const firstOrderEligible = firstOrderFree ? !(await dbGet('orderPhoneIndex/' + phoneHash, token)) : false;

    // coupon
    let coupon = null, couponId = null, discount = 0, couponFreeShip = false;
    if (couponCode) {
      const all = (await dbGet('coupons', token)) || {};
      const found = Object.entries(all).find(([, c]) => c && String(c.code || '').toUpperCase().trim() === couponCode);
      if (!found) throw fail(400, 'coupon_invalid', 'كود غير صحيح');
      couponId = found[0]; coupon = found[1];
      if (coupon.active === false) throw fail(400, 'coupon_inactive', 'هذا الكوبون غير مفعل حالياً');
      if (coupon.expiryDate && new Date(coupon.expiryDate).getTime() < Date.now()) throw fail(400, 'coupon_expired', 'انتهت صلاحية الكوبون');
      const maxUses = coupon.maxUses !== undefined && coupon.maxUses !== null ? Number(coupon.maxUses) : null;
      if (maxUses !== null && Number(coupon.usedCount || 0) >= maxUses) throw fail(400, 'coupon_maxed', 'تم استخدام الحد الأقصى للكوبون');
      const type = coupon.type || 'percent', val = Number(coupon.value) || 0;
      if (type === 'percent') discount = subtotal * (Math.min(Math.max(val, 0), 100) / 100);
      else if (type === 'fixed') discount = Math.min(Math.max(val, 0), subtotal);
      else if (type === 'free_shipping') couponFreeShip = true;
      discount = round2(discount);
    }

    const thresholdFree = freeEnabled && freeThreshold > 0 && subtotal >= freeThreshold;
    const zoneFee = (firstOrderEligible || thresholdFree) ? 0 : zoneBase;
    const deliveryFee = couponFreeShip ? 0 : zoneFee;
    const total = Math.max(0, round2(subtotal + deliveryFee + codFee - discount));
    const requiresDeposit = zoneKey !== 'edfu' && method === 'cod' && zoneBase > 0;

    // count the coupon use first (atomic with ETag), roll back with a decrement if the order is not saved.
    // The once-per-phone mark is written in the same atomic write as the order, so a failed order never strands it.
    let counted = false;
    if (couponId) {
      const usePath = `couponUses/${couponId}/${phoneHash}`;
      if (await dbGet(usePath, token)) throw fail(409, 'coupon_used', 'لقد استخدمت هذا الكوبون من قبل. كل عميل يمكنه استخدامه مرة واحدة فقط.');
      const maxUses = coupon.maxUses !== undefined && coupon.maxUses !== null ? Number(coupon.maxUses) : null;
      for (let i = 0; i < 6 && !counted; i++) {
        const cur = await dbGetEtag(`coupons/${couponId}/usedCount`, token);
        const n = Number(cur.val || 0);
        if (maxUses !== null && n >= maxUses) break;
        counted = await dbPutIf(`coupons/${couponId}/usedCount`, token, n + 1, cur.etag);
      }
      if (!counted) throw fail(409, 'coupon_maxed', 'تم استخدام الحد الأقصى للكوبون');
    }

    const createdAt = Date.now();
    const orderKey = '-' + Date.now().toString(36) + crypto.randomBytes(8).toString('hex');
    const order = {
      items, subtotal, deliveryFee, shippingZone: zoneKey, shippingZoneName: zoneName,
      ...(requiresDeposit ? { requiresDeposit: true, depositAmount: Math.min(zoneBase, total), depositPaid: false } : {}),
      codFee, total, recipientName: name, address, phone, paymentMethod: method,
      coupon: couponCode ? { code: couponCode, discount } : null,
      status: 'pending', createdAt,
      ...(fcmValid ? { customerFcmToken: fcmToken, pushPlatform } : {})
    };
    const updates = { ['orders/' + orderKey]: order, ['orderPhoneIndex/' + phoneHash]: { hasOrder: true, createdAt } };
    if (couponId) updates[`couponUses/${couponId}/${phoneHash}`] = { usedAt: createdAt };
    const byVendor = {};
    items.forEach(it => { if (!it.vendorId) return; const { vendorId, ...clean } = it; (byVendor[vendorId] = byVendor[vendorId] || []).push(clean); });
    Object.entries(byVendor).forEach(([vid, its]) => {
      updates[`vendorOrders/${vid}/${orderKey}`] = {
        orderId: orderKey, shortId: orderKey.slice(-8), createdAt, status: 'pending', items: its,
        subtotal: its.reduce((t, x) => t + x.price * x.quantity, 0)
      };
    });
    const ok = await dbPatchRoot(token, updates);
    if (!ok) {
      if (counted) {
        const cur = await dbGetEtag(`coupons/${couponId}/usedCount`, token).catch(() => null);
        if (cur) await dbPutIf(`coupons/${couponId}/usedCount`, token, Math.max(0, Number(cur.val || 0) - 1), cur.etag);
      }
      if (couponId && await dbGet(`couponUses/${couponId}/${phoneHash}`, token).catch(() => null)) throw fail(409, 'coupon_used', 'لقد استخدمت هذا الكوبون من قبل. كل عميل يمكنه استخدامه مرة واحدة فقط.');
      throw fail(502, 'write_failed', 'تعذر حفظ الطلب، حاول مرة أخرى');
    }
    // تنبيه على تليفون صاحب المتجر — لو فشل أو اتأخر مبيوقفش الطلب أبدًا
    try {
      await Promise.race([
        sendOrderPush(orderKey, order).catch((e) => console.warn('order push:', e && e.message)),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch (e) { console.warn('order push:', e && e.message); }
    // تنبيه تليجرام — نفس الأربعة حقول، ولو فشل أو اتأخر مايوقفش الطلب أبدًا
    try {
      await Promise.race([
        sendOrderTelegram(orderKey, order).catch((e) => console.warn('order telegram:', e && e.message)),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch (e) { console.warn('order telegram:', e && e.message); }
    // إشعار تطبيق لوحة التحكم (FCM) — مستقل، ولو فشل مايوقفش الطلب
    try {
      await Promise.race([
        notifyNewOrder(orderKey, order),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch (e) { console.warn('admin push order:', e && e.message); }
    // تنبيه نفاذ المخزون بعد خصم الطلب (لو المنتج هيخلص)
    try {
      const low = [];
      const seen = {};
      for (const it of items) {
        const pid = it.productId;
        if (!pid || seen[pid]) continue;
        seen[pid] = true;
        const p = productCache[pid] || {};
        const stock = Number(p.quantity ?? 10);
        const ordered = items.filter((x) => x.productId === pid).reduce((s, x) => s + Number(x.quantity || 0), 0);
        const left = stock - ordered;
        const base = Number(p.initialStock || stock) || stock;
        const thr = Math.max(1, Math.ceil(base * 0.05));
        if (left <= thr) low.push({ name: p.name || it.name || 'منتج', left });
      }
      if (low.length) {
        await Promise.race([
          notifyLowStock(low),
          new Promise((r) => setTimeout(r, 2000))
        ]);
      }
    } catch (e) { console.warn('admin push stock:', e && e.message); }
    res.status(200).json({ ok: true, orderId: orderKey, order });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('place-order error', e.message);
    res.status(status).json({ ok: false, error: e.message, message: e.userMessage || 'تعذر إرسال الطلب' });
  }
};
