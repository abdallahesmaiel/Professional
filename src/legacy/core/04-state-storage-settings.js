// ===== State =====
let allProducts = [];
let cartItems = [];
let myOrders = [];
let wishlist = [];
let currentCategory = 'all';
const storeFacets = { cats: new Set(), rating: 0, inStock: false, discount: 0 };
let sugDebounceT = null;
let currentSort = 'newest';
let currentPriceMin = null;
let currentPriceMax = null;
let currentSearchQuery = '';
let selectedPaymentMethod = 'cod';
let codFee = 0;
let deliveryFee = 5;
let shippingRates = { edfu: null, governorates: {} };
let storeWhatsappNumber = '';
let firstOrderFreeDelivery = true;
let freeShipEnabled = false;
let freeShipThreshold = 0;
let firstOrderEligible = false;
let firstOrderCheckInProgress = false;
let appliedCoupon = null;
let couponDiscount = 0;
let targetProductId = null;
let targetProductIds = [];
let isTargetingProduct = false;
let homeVisibleLimit = 20;
let isSearchResultsMode = false;
let currentDetailProduct = null;
let returnsActiveTab = 'eligible';

// ===== V3 customer profile + product reviews =====
const REVIEW_STORAGE_KEY = 'professional_review_identity_v1';
const CHECKOUT_PROFILE_KEY = 'professional_checkout_profile_v1';
let selectedReviewRating = 5;
let currentProductReviews = [];

function getCustomerIdentity() {
  let x = loadFromStorage(REVIEW_STORAGE_KEY, null);
  if (!x?.customerId) {
    x = { customerId: 'guest-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36) };
    try { localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(x)); } catch (e) {}
  }
  return x;
}

function getCheckoutProfile() {
  return loadFromStorage(CHECKOUT_PROFILE_KEY, {});
}

function saveCheckoutProfile(name, address, phone, zone = '') {
  try {
    localStorage.setItem(CHECKOUT_PROFILE_KEY, JSON.stringify({ name, address, phone, zone, savedAt: Date.now() }));
    localStorage.setItem('professional_checkout_phone', phone);
  } catch (e) {}
}

function clearCheckoutProfile() {
  try { 
    localStorage.removeItem(CHECKOUT_PROFILE_KEY); 
    localStorage.removeItem('professional_checkout_phone');
  } catch (e) {}
  const el = $('#checkoutSavedNote');
  if (el) el.style.display = 'none';
  NotificationSystem.info('تم مسح بيانات الشراء المحفوظة');
}

function fillCheckoutProfile() {
  const p = getCheckoutProfile();
  if (!p.name && !p.address && !p.phone) return;
  const note = $('#checkoutSavedNote');
  if (note) note.style.display = 'flex';
  if (p.name && $('#custName')) $('#custName').value = p.name;
  if (p.address && $('#custAddress')) $('#custAddress').value = p.address;
  if (p.phone && $('#custPhone')) $('#custPhone').value = p.phone;
  if (p.zone && $('#custZone') && $('#custZone option[value="' + p.zone + '"]')) $('#custZone').value = p.zone;
}

function isCustomerVerifiedBuyer(pid) {
  return myOrders.some(o => 
    ['pending', 'processing', 'shipped', 'delivered'].includes(o.status) && 
    Array.isArray(o.items) && 
    o.items.some(i => String(i.productId) === String(pid))
  );
}

function starsText(a) {
  const n = Math.max(0, Math.min(5, Math.round(Number(a) || 0)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function escReview(v) {
  return String(v || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
}

// ===== طرق الدفع المصرية =====
const walletNumbers = {
  vodafone: '01097570965',
  etisalat: '01152321199',
  orange: '01234567890',
  we: '01012345678',
  instapay: '01098765432',
  bank: 'EG28 1234 5678 9012 3456 7890',
  visa: '0000-0000-0000-0000'
};

const PAYMENT_METHODS = {
  cod: { name: 'الدفع عند الاستلام', icon: 'fa-hand-holding-dollar', color: '' },
  vodafone: { name: 'فودافون كاش', icon: 'fa-mobile-screen', color: '#E60000' },
  etisalat: { name: 'اتصالات كاش', icon: 'fa-mobile-screen', color: '#0054A6' },
  orange: { name: 'أورنج كاش', icon: 'fa-mobile-screen', color: '#FF6600' },
  we: { name: 'وي باي', icon: 'fa-wallet', color: '#7B3FAF' },
  instapay: { name: 'إنستا باي', icon: 'fa-bolt', color: '#00BFA5' },
  bank: { name: 'تحويل بنكي', icon: 'fa-university', color: '#2E7D32' },
  visa: { name: 'فيزا كارد', icon: 'fa-cc-visa', color: '#1A1F71' }
};

window.__pay = { wallets: walletNumbers, methods: PAYMENT_METHODS, codFee: () => codFee };
window.__layer = { push: pushStoreLayerHistory, close: closeStoreLayerFromButton };

const CATEGORIES = [
  { id: 'all', name: 'الكل', icon: 'fa-grid-2' },
  { id: 'مستلزمات شخصية', name: 'البقالة', icon: 'fa-basket-shopping' },
  { id: 'أجهزة كهربائية', name: 'أجهزة كهربائية', icon: 'fa-plug' },
  { id: 'أجهزة شخصية', name: 'أجهزة شخصية', icon: 'fa-mobile-screen' },
  { id: 'عناية طبيعية', name: 'عناية طبيعية', icon: 'fa-leaf' },
  { id: 'ملابس', name: 'ملابس', icon: 'fa-shirt' },
  { id: 'ألعاب وإكسسوارات', name: 'ألعاب وإكسسوارات', icon: 'fa-gamepad' }
];

// ===== Storage =====
function loadFromStorage(k, f = []) {
  try { 
    const d = localStorage.getItem(k); 
    return d ? JSON.parse(d) : f; 
  } catch (e) { 
    localStorage.removeItem(k); 
    return f; 
  }
}

cartItems = loadFromStorage('professional_cart_v4', []);
myOrders = loadFromStorage('professional_orders_v4', []);

// استرجاع الطلبات المسلّمة التي حُفظت في ذاكرة المرتجعات قبل انتهاء الـ24 ساعة.
try {
  const returnCache = loadFromStorage('professional_return_orders_v1', []);
  if (Array.isArray(returnCache) && returnCache.length) {
    const byId = new Map(myOrders.map(o => [String(o.orderId), o]));
    returnCache.forEach(o => {
      if (!o?.orderId) return;
      const age = Date.now() - Number(o.deliveredAt || 0);
      if (o.status === 'delivered' && o.deliveredAt && age >= 0 && age < 24 * 60 * 60 * 1000 && !byId.has(String(o.orderId))) {
        myOrders.push(o);
      }
    });
  }
} catch (e) {}

wishlist = loadFromStorage('professional_wishlist_v4', []);

function saveCart() {
  try { localStorage.setItem('professional_cart_v4', JSON.stringify(cartItems)); } catch (e) {}
  updateBadges();
}

function saveOrders() {
  try { localStorage.setItem('professional_orders_v4', JSON.stringify(myOrders)); } catch (e) {}
  // الطلبات الجديدة يجب أن تدخل المراقبة فورًا.
  try {
    if (database) {
      setTimeout(() => setupOrderPhoneNotificationListeners(), 0);
    }
  } catch (_) {}
  // نسخة محلية مخصصة للمرتجعات: الطلب المسلّم يبقى متاحاً حتى نهاية نافذة الـ24 ساعة.
  try {
    const returnEligibleOrders = myOrders.filter(o => {
      if (o.status !== 'delivered' || !o.deliveredAt) return false;
      return (Date.now() - Number(o.deliveredAt)) < 24 * 60 * 60 * 1000;
    });
    localStorage.setItem('professional_return_orders_v1', JSON.stringify(returnEligibleOrders));
  } catch (e) {}
}

function saveWishlist() {
  try { localStorage.setItem('professional_wishlist_v4', JSON.stringify(wishlist)); } catch (e) {}
  updateWishlistBadge();
  renderWishlistPage();
}

function updateBadges() {
  const t = cartItems.reduce((s, i) => s + (i.quantity || 0), 0);
  const tb = $('#cartCountTop');
  const bb = $('#bottomCartBadge');
  const mb = $('#menuCartBadge');
  if (tb) tb.textContent = t;
  if (bb) { bb.textContent = t; bb.classList.toggle('show', t > 0); }
  if (mb) { mb.textContent = t; mb.classList.toggle('hidden', t === 0); }
}

function updateWishlistBadge() {
  const b = $('#wishlistBadge');
  const mb = $('#menuWishlistBadge');
  const count = wishlist.length;
  if (b) { b.textContent = count; b.classList.toggle('hidden', count === 0); }
  if (mb) { mb.textContent = count; mb.classList.toggle('hidden', count === 0); }
}

function getCartProductsSubtotal() {
  return (cartItems || []).reduce((s, i) => s + ((i.finalPrice || i.price || 0)) * (i.quantity || 0), 0);
}

// شحن مجاني عند تخطي مبلغ معين: يُحسب على سعر المنتجات فقط (قبل الشحن ورسوم الدفع).
function isThresholdFreeShipping(subtotal = getCartProductsSubtotal()) {
  return freeShipEnabled && freeShipThreshold > 0 && subtotal > 0 && subtotal >= freeShipThreshold;
}

function getSelectedZoneKey() {
  return document.getElementById('custZone')?.value || '';
}

function getZoneName(key = getSelectedZoneKey()) {
  const o = key ? document.querySelector('#custZone option[value="' + key + '"]') : null;
  return o ? (o.dataset.zoneName || o.textContent.trim()) : '';
}

// سعر الشحن الأساسي للمنطقة (إن لم يُحدَّد سعر لها يُستخدم السعر الافتراضي)
function getZoneBaseFee(key = getSelectedZoneKey()) {
  if (!key) return deliveryFee;
  const v = key === 'edfu' ? shippingRates.edfu : shippingRates.governorates[key];
  return Number.isFinite(v) ? v : deliveryFee;
}

function getDeliveryFee() {
  return (isFirstOrderFreeShipping() || isThresholdFreeShipping()) ? 0 : getZoneBaseFee();
}

// إثبات الجدية: مطلوب لأي طلب COD خارج أدفو، حتى لو الشحن مجاني، وقيمته = سعر الشحن الفعلي للمنطقة.
// يُخصم من الفاتورة، ولا يُسترد إن رفض العميل الاستلام.
function getDepositAmount() {
  const k = getSelectedZoneKey();
  if (!k || k === 'edfu') return 0;
  return Math.max(0, Number(getZoneBaseFee(k)) || 0);
}

function isDepositRequired(df) {
  const k = getSelectedZoneKey();
  return !!k && k !== 'edfu' && selectedPaymentMethod === 'cod' && getDepositAmount() > 0;
}

const fmtMoney = n => Number(n).toFixed(2).replace(/\.00$/, '');

function updateDepositNotice(df, gt) {
  const box = document.getElementById('depositNotice');
  if (!box) return;
  if (!isDepositRequired(df)) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  const total = Math.max(0, gt);
  const dep = getDepositAmount();
  const freeShip = Number(df) === 0;
  const head = box.querySelector('.dn-head span');
  if (head) head.textContent = freeShip ? 'الشحن مجاني — لكن إثبات الجدية مطلوب' : 'إثبات الجدية — مطلوب لطلبات الشحن';
  const txt = box.querySelector('.dn-text');
  if (txt) txt.innerHTML = (freeShip
    ? 'التوصيل مجاني لطلبك 🎉، ولكن لتأكيد الطلب خارج مركز أدفو يرجى <b>تحويل <span id="dnFee">0</span> ج أولاً</b> (قيمة الشحن الفعلية) كإثبات للجدية، ثم إرسال <b>لقطة شاشة التحويل</b> عبر واتساب. سيتم <b>خصم المبلغ المحوَّل من إجمالي فاتورتك</b>، فلا تدفع أي زيادة.'
    : 'لتأكيد طلبك خارج مركز أدفو، يرجى <b>تحويل رسوم الشحن <span id="dnFee">0</span> ج أولاً</b> كإثبات للجدية، ثم إرسال <b>لقطة شاشة التحويل</b> عبر واتساب. سيتم <b>خصم المبلغ المحوَّل من إجمالي فاتورتك</b>.');
  const warn = box.querySelector('.dn-warn');
  if (warn) warn.innerHTML = '⚠️ المبلغ المحوَّل <b>غير قابل للاسترداد</b> إذا رفض العميل استلام الطلب أو لم يرد، لأنه يغطي مصاريف الشحن والمرتجع لدى شركة الشحن. وإذا استلمت الطلب يُخصم كاملاً من الفاتورة.';
  document.getElementById('dnFee').textContent = fmtMoney(dep);
  document.getElementById('dnTotal').textContent = fmtMoney(total) + ' ج';
  document.getElementById('dnPay').textContent = fmtMoney(dep) + ' ج';
  document.getElementById('dnRest').textContent = fmtMoney(Math.max(0, total - dep)) + ' ج';
  const ul = document.getElementById('dnNumbers');
  if (ul && !ul.dataset.ready) {
    ul.innerHTML = '';
    ['vodafone','etisalat','orange','we','instapay','bank'].forEach(k => {
      const num = walletNumbers[k];
      if (!num) return;
      const li = document.createElement('li');
      const n = document.createElement('span'); n.textContent = PAYMENT_METHODS[k].name;
      const b = document.createElement('b'); b.textContent = num;
      const c = document.createElement('button'); c.type = 'button'; c.textContent = 'نسخ';
      c.addEventListener('click', () => { try { navigator.clipboard.writeText(num); NotificationSystem.success('تم نسخ الرقم'); } catch (e) {} });
      li.append(n, b, c); ul.appendChild(li);
    });
    ul.dataset.ready = '1';
  }
  const wa = document.getElementById('dnWhatsapp');
  if (wa) {
    if (storeWhatsappNumber) {
      const nm = document.getElementById('custName')?.value.trim() || '';
      wa.href = 'https://wa.me/' + storeWhatsappNumber + '?text=' + encodeURIComponent('مرحباً، هذه لقطة شاشة تحويل رسوم الشحن (' + fmtMoney(dep) + ' ج) إثبات جدية لطلبي' + (nm ? ' باسم ' + nm : '') + '.');
      wa.style.display = 'flex';
    } else wa.style.display = 'none';
  }
}

function refreshZoneUI() {
  const sel = document.getElementById('custZone');
  if (!sel) return;
  sel.querySelectorAll('option[data-zone-name]').forEach(o => {
    const fee = getZoneBaseFee(o.value);
    o.textContent = o.dataset.zoneName + ' — ' + (fee === 0 ? 'مجاناً' : fee.toFixed(2).replace(/\.00$/, '') + ' ج');
  });
  const box = document.getElementById('zonePrice');
  if (!box) return;
  const key = sel.value;
  if (!key) {
    box.className = 'zone-price';
    box.innerHTML = '<i class="fa-solid fa-truck-fast"></i><span>اختر المنطقة لتظهر لك رسوم التوصيل</span>';
    return;
  }
  const fee = getDeliveryFee();
  const name = getZoneName(key);
  if (fee === 0) {
    box.className = 'zone-price ready free';
    const dep0 = (key !== 'edfu' && selectedPaymentMethod === 'cod') ? getDepositAmount() : 0;
    box.innerHTML = '<i class="fa-solid fa-gift"></i><span>التوصيل إلى ' + name + ': مجاناً 🎉' + (dep0 > 0 ? ' <small style="display:block;font-weight:700;opacity:.85">مع إثبات جدية ' + fmtMoney(dep0) + ' ج يُخصم من فاتورتك</small>' : '') + '</span>';
  } else {
    box.className = 'zone-price ready';
    box.innerHTML = '<i class="fa-solid fa-truck-fast"></i><span>التوصيل إلى ' + name + ': ' + fee.toFixed(2).replace(/\.00$/, '') + ' ج</span>';
  }
}

function loadShippingRates() {
  if (!database) return;
  try {
    onValue(ref(database, 'settings/shippingRates'), s => {
      const d = s.exists() ? (s.val() || {}) : {};
      const num = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) ? Number(v) : null;
      shippingRates = { edfu: num(d.edfu), governorates: {} };
      Object.keys(d.governorates || {}).forEach(k => { const n = num(d.governorates[k]); if (n !== null) shippingRates.governorates[k] = n; });
      updateTotalSummary();
    });
  } catch (e) {}
}

function updateFreeShipHint() {
  const html = (() => {
    if (!freeShipEnabled || freeShipThreshold <= 0) return '';
    const st = getCartProductsSubtotal();
    if (st <= 0) return `<i class="fa-solid fa-truck-fast"></i><span>شحن مجاني للطلبات من ${freeShipThreshold.toFixed(0)} ج</span>`;
    if (st >= freeShipThreshold) return `<i class="fa-solid fa-circle-check"></i><span>🎉 مبروك! حصلت على شحن مجاني</span>`;
    const left = freeShipThreshold - st;
    const pct = Math.max(4, Math.min(100, Math.round((st / freeShipThreshold) * 100)));
    return `<div style="width:100%"><div style="display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-truck-fast"></i><span>أضف منتجات بـ <b>${left.toFixed(2)} ج</b> للحصول على شحن مجاني</span></div><div class="free-ship-bar"><span style="width:${pct}%"></span></div></div>`;
  })();
  document.querySelectorAll('.free-ship-hint').forEach(el => {
    el.innerHTML = html;
    el.style.display = html ? 'flex' : 'none';
    el.classList.toggle('reached', !!html && isThresholdFreeShipping());
  });
}

// ===== Settings =====
function loadCODFee() {
  if (!database) return;
  try {
    onValue(ref(database, 'settings/codFee'), s => {
      if (s.exists()) { codFee = parseFloat(s.val().fee) || 0; } 
      else { codFee = 0; }
      updateCODFeeDisplay();
      updateTotalSummary();
    });
  } catch (e) { codFee = 0; }
}

function loadDeliveryFee() {
  if (!database) return;
  try {
    onValue(ref(database, 'settings/deliveryFee'), s => {
      if (s.exists()) {
        const d = s.val() || {};
        deliveryFee = Number.isFinite(parseFloat(d.fee)) ? parseFloat(d.fee) : 5;
        firstOrderFreeDelivery = d.firstOrderFree !== false;
        freeShipEnabled = d.freeShippingEnabled === true;
        freeShipThreshold = Math.max(0, parseFloat(d.freeShippingThreshold) || 0);
      } else {
        deliveryFee = 5;
        firstOrderFreeDelivery = true;
        freeShipEnabled = false;
        freeShipThreshold = 0;
      }
      updateFirstOrderDeliveryUI();
      updateTotalSummary();
    });
  } catch (e) {
    deliveryFee = 5;
    firstOrderFreeDelivery = true;
  }
}

function hasLocalOrderForPhone(phone) {
  const normalized = String(phone || '').trim();
  if (!normalized) return false;
  return Array.isArray(myOrders) && myOrders.some(o => String(o.phone || '').trim() === normalized);
}

async function hashFirstOrderPhone(phone) {
  const normalized = String(phone || '').trim();
  if (!normalized) return '';
  try {
    const data = new TextEncoder().encode(normalized);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (e) {
    console.error('❌ تعذر إنشاء بصمة رقم الهاتف:', e);
    return '';
  }
}

async function checkFirstOrderEligibility(phone, silent = true) {
  const normalized = String(phone || '').trim();
  firstOrderEligible = false;
  
  if (!firstOrderFreeDelivery || !normalized) {
    updateFirstOrderDeliveryUI();
    updateTotalSummary();
    return false;
  }

  if (hasLocalOrderForPhone(normalized)) {
    updateFirstOrderDeliveryUI();
    updateTotalSummary();
    return false;
  }

  if (!database) {
    firstOrderEligible = true;
    updateFirstOrderDeliveryUI();
    updateTotalSummary();
    return true;
  }

  firstOrderCheckInProgress = true;
  updateFirstOrderDeliveryUI();

  try {
    const phoneHash = await hashFirstOrderPhone(normalized);
    if (!phoneHash) throw new Error('PHONE_HASH_FAILED');
    const snap = await get(ref(database, 'orderPhoneIndex/' + phoneHash));
    firstOrderEligible = !snap.exists();
  } catch (e) {
    firstOrderEligible = false;
    if (!silent) NotificationSystem.warning('تعذر التحقق من حالة أول طلب، حاول مرة أخرى.');
  } finally {
    firstOrderCheckInProgress = false;
    updateFirstOrderDeliveryUI();
    updateTotalSummary();
  }
  return firstOrderEligible;
}

function isFirstOrderFreeShipping() {
  return firstOrderFreeDelivery && firstOrderEligible;
}

function updateFirstOrderDeliveryUI() {
  const badge = document.getElementById('firstOrderFreeBadge');
  if (!badge) return;
  if (!firstOrderFreeDelivery) {
    badge.style.display = 'none';
    return;
  }
  badge.style.display = 'flex';
  badge.innerHTML = isFirstOrderFreeShipping()
    ? '<i class="fa-solid fa-gift"></i><span>🎁 أول طلب لك — التوصيل مجانًا</span>'
    : '<i class="fa-solid fa-truck-fast"></i><span>التوصيل مجاني للطلب الأول</span>';
}

function updateCODFeeDisplay() {
  const b = document.getElementById('codFeeBadge');
  if (b) {
    if (codFee > 0) { 
      b.textContent = `+${codFee.toFixed(0)} ج`; 
      b.style.display = 'inline'; 
    } else { 
      b.style.display = 'none'; 
    }
  }
}

