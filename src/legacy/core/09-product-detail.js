// ============================================================
// ===== Product Detail =====
// ============================================================
// ============================================================
// ===== تحسينات المتجر: مشابهة / اطلب مرة أخرى / سجل البحث =====
// ============================================================
// ===== محرك "المنتجات المشابهة الذكي": تشابه الاسم والوصف (عربي/إنجليزي) =====
const SIM_STOP = new Set(('في من علي الي عن مع او ثم هذا هذه ذلك تلك هو هي ده دي كل بعد قبل حتي لكل جدا ايضا كما اي ان لا ما لم لن قد تم يتم بدون ضد حسب مثل بين عند علي the and for with from your you this that new pro original اصلي جديد عرض خصم سعر جوده عاليه افضل مميز مميزه خاص خاصه للبيع متوفر متوفره قطعه قطع حبه عدد منتج منتجات مناسب مناسبه يناسب استخدام يستخدم').split(/\s+/));
function simNorm(t) {
  return String(t || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
function simStem(w) {
  if (/^(وال|بال|كال|فال)/.test(w) && w.length > 5) w = w.slice(3);
  else if (/^لل/.test(w) && w.length > 4) w = w.slice(2);
  else if (/^ال/.test(w) && w.length > 4) w = w.slice(2);
  if (w.length > 4 && /ات$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 4 && /(ين|ون)$/.test(w)) w = w.slice(0, -2);
  if (w.length > 3 && /ه$/.test(w)) w = w.slice(0, -1);
  return w;
}
function simTokens(text) {
  const out = [];
  simNorm(text).split(' ').forEach(w => {
    if (!w || w.length < 2 || /^\d+$/.test(w)) return;
    const s = simStem(w);
    if (s.length < 2 || SIM_STOP.has(w) || SIM_STOP.has(s)) return;
    out.push(s);
  });
  return out;
}
function simTrigrams(text) {
  const set = new Set();
  simNorm(text).split(' ').forEach(w => { if (w.length < 3) return; const x = ' ' + w + ' '; for (let i = 0; i < x.length - 2; i++) set.add(x.substr(i, 3)); });
  return set;
}
let _simIdx = null;
function simBuildIndex(products) {
  const N = products.length, df = new Map(), docs = new Map();
  products.forEach(p => {
    const nt = simTokens(p.name), dt = simTokens(String(p.description || '').slice(0, 400));
    const uniq = new Set([...nt, ...dt]); uniq.forEach(t => df.set(t, (df.get(t) || 0) + 1));
    docs.set(p.id, { nt, dt, tri: simTrigrams(p.name) });
  });
  const idf = t => Math.log(1 + N / (1 + (df.get(t) || 0)));
  const vec = (tokens, mult, into) => { tokens.forEach(t => into.set(t, (into.get(t) || 0) + mult)); return into; };
  docs.forEach(d => {
    const vn = vec(d.nt, 1, new Map()), va = vec(d.dt, 1, vec(d.nt, 3, new Map()));
    const wn = new Map(), wa = new Map(); let nn = 0, na = 0;
    vn.forEach((tf, t) => { const w = (1 + Math.log(tf)) * idf(t); wn.set(t, w); nn += w * w; });
    va.forEach((tf, t) => { const w = (1 + Math.log(tf)) * idf(t); wa.set(t, w); na += w * w; });
    d.wn = wn; d.wa = wa; d.nn = Math.sqrt(nn) || 1; d.na = Math.sqrt(na) || 1;
  });
  return { docs, key: products, n: N };
}
function simCos(a, an, b, bn) {
  if (!a.size || !b.size) return 0;
  const [s, l] = a.size <= b.size ? [a, b] : [b, a]; let dot = 0;
  s.forEach((w, t) => { const x = l.get(t); if (x) dot += w * x; });
  return dot / (an * bn);
}
function findSimilarProducts(p, products, opts = {}) {
  if (!_simIdx || _simIdx.key !== products || _simIdx.n !== products.length) _simIdx = simBuildIndex(products);
  const A = _simIdx.docs.get(p.id); if (!A) return [];
  const catOf = opts.catKey || (x => x.category || ''), priceOf = opts.price || (x => Number(x.price) || 0);
  const myCat = catOf(p), base = priceOf(p), max = opts.max || 20, MIN = opts.min ?? 0.22;
  const scored = [];
  products.forEach(x => {
    if (x.id === p.id) return;
    const B = _simIdx.docs.get(x.id); if (!B) return;
    const cosN = simCos(A.wn, A.nn, B.wn, B.nn), cosA = simCos(A.wa, A.na, B.wa, B.na);
    let tri = 0; if (A.tri.size && B.tri.size) { let i = 0; A.tri.forEach(g => { if (B.tri.has(g)) i++; }); tri = i / (A.tri.size + B.tri.size - i); }
    const cat = catOf(x) === myCat ? 1 : 0, pd = Math.abs(priceOf(x) - base), price = 1 / (1 + pd / Math.max(base, 1));
    const score = 0.40 * cosN + 0.30 * cosA + 0.12 * tri + 0.12 * cat + 0.06 * price;
    scored.push({ x, score, text: cosN + cosA + tri, cat });
  });
  scored.forEach(o => { o.rank = o.score * ((o.x.quantity || 0) > 0 ? 1 : 0.75); });   // النافد أقل أولوية لكن لا يختفي
  let good = scored.filter(o => o.score >= MIN && o.text > 0.12);
  if (good.length < 2) {   // اسم فريد/قسم صغير: كمّل بأقرب منتجات نفس القسم
    const have = new Set(good.map(o => o.x.id));
    scored.filter(o => o.cat && !have.has(o.x.id)).sort((a, b) => b.rank - a.rank).slice(0, 4 - good.length).forEach(o => good.push(o));
  }
  good.sort((a, b) => b.rank - a.rank);
  return good.slice(0, max).map(o => o.x);
}

function renderSimilarProducts(p) {
  const wrap = document.getElementById('similarWrap'), oldRow = document.getElementById('similarRow');
  if (!wrap || !oldRow) return;
  // عنصر جديد في كل مرة: يضمن أن التمرير يبدأ من أول منتج ولا يتذكر آخر موضع
  const row = oldRow.cloneNode(false); row.innerHTML = '';
  oldRow.replaceWith(row);
  const list = findSimilarProducts(p, allProducts, { catKey: x => getStoreCategoryKey(x.category || ''), price: x => getEffectivePrice(x).finalPrice || 0, max: 20 });
  if (!list.length) { wrap.hidden = true; row.innerHTML = ''; return; }
  row.innerHTML = list.map(x => {
    const pi = getEffectivePrice(x), id = escapeStoreHtml(String(x.id));
    const oos = (x.quantity || 0) <= 0;
    return `<div class="sim-card${oos ? ' out' : ''}" data-sim-id="${id}"><div class="im">${x.image ? `<img loading="lazy" decoding="async" src="${getThumbnailUrl(x.image, 240)}" alt="">` : `<i class="fas ${x.icon || 'fa-box'}"></i>`}</div><div class="nm">${escapeStoreHtml(x.name || '')}</div><div class="pr">${oos ? '<small style="color:var(--discount);font-weight:800">نفد</small>' : `${pi.hasDiscount ? `<s>${pi.basePrice.toFixed(0)}</s>` : ''}${pi.finalPrice.toFixed(2)} ج`}</div></div>`;
  }).join('');
  row.querySelectorAll('[data-sim-id]').forEach(el => el.addEventListener('click', () => openProductDetail(el.getAttribute('data-sim-id'))));
  wrap.hidden = false;
  // ابدأ دائماً من أول منتج مشابه، وارجع لأعلى المعاينة عند فتح منتج جديد
  resetSimilarScroll();
  ['#productDetailModal', '#productDetailModal .modal-card'].forEach(sel => { const el = document.querySelector(sel); if (el) el.scrollTop = 0; });
  // المعاينة قد تكون مخفية الآن (display:none) فلا يُطبَّق التمرير — نعيده بعد ظهورها
  [0, 60, 250, 600].forEach(t => setTimeout(resetSimilarScroll, t));
}
function resetSimilarScroll() {
  const r = document.getElementById('similarRow'); if (!r) return;
  r.scrollLeft = 0; try { r.scrollTo({ left: 0, behavior: 'auto' }); } catch (_) {}
}

function reorderOrder(oid) {
  const o = (myOrders || []).find(x => x.orderId === oid); if (!o) return;
  let added = 0, skipped = 0;
  (o.items || []).forEach(i => {
    const p = allProducts.find(x => x.id === i.productId);
    if (!p || (p.quantity || 0) < 1) { skipped++; return; }
    const note = String(i.customNote || i.note || '').trim().slice(0, 120);
    const find = () => cartItems.find(c => c.productId === i.productId && String(c.note || '') === note);
    const before = find()?.quantity || 0;
    if (addToCartCore(i.productId, note) === false) { skipped++; return; }
    const line = find();
    if (line) { line.quantity = Math.min(before + Math.max(1, Number(i.quantity) || 1), p.quantity || 99); }
    added++;
  });
  saveCart(); updateBadges();
  if ($('#cartPage')?.classList.contains('active-page')) renderCartPage();
  if (added) NotificationSystem.success(`🔁 أُضيف ${added} منتج للسلة${skipped ? ` (${skipped} غير متاح حالياً)` : ''}`);
  else NotificationSystem.warning('المنتجات غير متاحة حالياً');
}

const SH_KEY = 'store_search_history';
const getSearchHistory = () => { try { return JSON.parse(localStorage.getItem(SH_KEY) || '[]').filter(Boolean).slice(0, 8); } catch (_) { return []; } };
function saveSearchHistory(q) {
  q = String(q || '').trim(); if (q.length < 2 || /^\d{8,}$/.test(q)) return;
  const h = getSearchHistory().filter(x => x !== q); h.unshift(q);
  try { localStorage.setItem(SH_KEY, JSON.stringify(h.slice(0, 10))); } catch (_) {}
}
function clearSearchHistory() { try { localStorage.removeItem(SH_KEY); } catch (_) {} }
function renderSearchHistory(box) {
  const h = getSearchHistory();
  if (!h.length) { box.hidden = true; box.innerHTML = ''; box.classList.remove('is-history'); return; }
  box.classList.add('is-history');
  box.innerHTML = `<div class="sh-box"><div class="sh-head"><span><i class="fa-solid fa-clock-rotate-left"></i> عمليات البحث الأخيرة</span><button type="button" data-sh-clear>مسح</button></div><div class="sh-chips">${h.map(q => `<button type="button" class="sh-chip" data-sh-q="${escapeStoreHtml(q)}"><i class="fa-solid fa-magnifying-glass" style="font-size:11px;opacity:.6"></i>${escapeStoreHtml(q)}</button>`).join('')}</div></div>`;
  box.hidden = false;
  box.querySelector('[data-sh-clear]')?.addEventListener('click', e => { e.stopPropagation(); clearSearchHistory(); box.hidden = true; box.innerHTML = ''; box.classList.remove('is-history'); });
  box.querySelectorAll('[data-sh-q]').forEach(b => b.addEventListener('click', () => {
    const q = b.getAttribute('data-sh-q'), inp = document.getElementById('searchInput'), clr = document.getElementById('searchClear');
    if (inp) inp.value = q; clr?.classList.add('visible');
    box.hidden = true; box.classList.remove('is-history'); saveSearchHistory(q); openSearchResultsPage(q);
  }));
}
document.addEventListener('click', e => {
  if (!e.target.closest('.search-container, .search-page-search')) closeSearchSuggestions(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearchSuggestions(true); });
document.addEventListener('click', e => {
  const box = document.getElementById('searchSuggestions');
  if (box && box.classList.contains('is-history') && !e.target.closest('#searchSuggestions') && e.target.id !== 'searchInput') { box.hidden = true; box.classList.remove('is-history'); }
});

function openProductDetail(productId) {
  const p = allProducts.find(x => x.id === productId);
  if (!p) return;
  currentDetailProduct = p;
  rememberRecentlyViewed(productId);
  renderRecentlyViewed();
  
  const pi = getEffectivePrice(p);
  const img = getThumbnailUrl(p.image, 600);
  
  $('#detailImage').src = img || 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22200%22><rect fill=%22%23E8DCD0%22 width=%22200%22 height=%22200%22/><text x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 font-size=%2260%22>📦</text></svg>';
  $('#detailName').textContent = p.name || 'منتج';
  $('#detailDesc').textContent = p.description || '';
  
  const priceHtml = pi.hasDiscount 
    ? `<span class="original">${pi.basePrice.toFixed(2)} ج</span> ${pi.finalPrice.toFixed(2)} ج <small style="font-size:14px;color:var(--discount);font-weight:700;">${pi.discountLabel}</small>` 
    : `${pi.basePrice.toFixed(2)} ج`;
  $('#detailPrice').innerHTML = priceHtml;
  
  const stock = (p.quantity || 0) > 0;
  $('#detailStock').textContent = !stock ? '❌ غير متوفر' : ((p.quantity || 0) <= 5 ? `🔥 متبقي ${p.quantity} قطع فقط — اطلبه قبل النفاذ` : `✅ متوفر (${p.quantity} قطعة)`);
  $('#detailStock').className = `stock-info ${stock ? 'in-stock' : 'out-of-stock'}`;
  
  const detailBarcode = normalizeStoreBarcode(p.barcode || '');
  const detailBarcodeRow = $('#detailBarcodeRow');
  const detailBarcodeValue = $('#detailBarcode');
  if (detailBarcodeRow && detailBarcodeValue) {
    detailBarcodeValue.textContent = detailBarcode;
    detailBarcodeRow.style.display = detailBarcode ? 'flex' : 'none';
  }
  
  updateStoreProductStructuredData(p);
  
  $('#detailAddToCart').disabled = !stock;
  $('#detailQuickBuy').disabled = !stock;
  const waBtn = $('#detailWhatsappOrder');
  if (waBtn) { waBtn.hidden = !storeWhatsappNumber; waBtn.disabled = !stock; }
  $('#detailAddToCart').dataset.productId = productId;
  $('#detailQuickBuy').dataset.productId = productId;
  
  const eligibility = $('#reviewEligibility');
  if (eligibility) {
    eligibility.innerHTML = isCustomerVerifiedBuyer(productId) 
      ? '✅ لديك طلب سابق لهذا المنتج — سيظهر تقييمك كـ <b>شراء موثّق</b>.' 
      : 'شاركنا رأيك ليساعد العملاء الآخرين.';
  }
  
  selectReviewRating(5);
  $('#reviewText').value = '';
  loadProductReviews(productId);
  
  try { renderSimilarProducts(p); } catch (e) { console.warn('similar', e); }
  const modal = $('#productDetailModal');
  const modalCard = modal?.querySelector('.modal-card');
  const reviewPanel = $('#productReviewPanel');
  if (modalCard) modalCard.scrollTop = 0;
  if (reviewPanel) reviewPanel.scrollTop = 0;
  if (!modal?.classList.contains('show')) pushStoreLayerHistory('product-detail');
  modal?.classList.add('show');
  
  requestAnimationFrame(() => {
    if (modalCard) modalCard.scrollTop = 0;
    window.requestAnimationFrame(() => {
      if (modalCard) modalCard.scrollTop = 0;
    });
  });
}

function closeProductDetail(fromHistory = false) {
  const modal = $('#productDetailModal');
  const modalCard = modal?.querySelector('.modal-card');
  if (modalCard) modalCard.scrollTop = 0;
  try { resetSimilarScroll(); } catch (_) {}
  if (!modal) return;

  if (!fromHistory && modal.classList.contains('show')) {
    closeStoreLayerFromButton('product-detail', () => modal.classList.remove('show'));
    return;
  }
  modal.classList.remove('show');
}

// ===== Product preview top controls + share link =====
async function shareCurrentProduct() {
  const p = currentDetailProduct;
  if (!p || !p.id) return;

  // رابط المشاركة يمر عبر Vercel API حتى يحصل واتساب على صورة المنتج وبيانات Open Graph من السيرفر.
  const shareUrl = new URL('/api/product-share?product=' + encodeURIComponent(String(p.id)), window.location.origin).href;
  const shareData = {
    title: p.name || 'المنتج',
    text: `شاهد هذا المنتج: ${p.name || 'منتج'}`,
    url: shareUrl
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast('✅ تم نسخ رابط المنتج للمشاركة', 'success');
  } catch (error) {
    const ta = document.createElement('textarea');
    ta.value = shareUrl;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast('✅ تم نسخ رابط المنتج للمشاركة', 'success'); }
    catch (_) { showToast('⚠️ تعذر نسخ الرابط، يمكنك نسخه من شريط العنوان', 'error'); }
    ta.remove();
  }
}

$('#detailCloseTopBtn')?.addEventListener('click', () => closeProductDetail());
$('#detailShareBtn')?.addEventListener('click', shareCurrentProduct);

// ===== اطلب على واتساب: يسجّل طلباً حقيقياً عبر الخادم (api/place-order) ثم يفتح محادثة المتجر برسالة جاهزة =====
function ensureWaOrderModal() {
  let m = document.getElementById('waOrderModal');
  if (m) return m;
  m = document.createElement('div');
  m.className = 'modal-overlay';
  m.id = 'waOrderModal';
  m.innerHTML = `<div class="modal-card wa-order-card" role="dialog" aria-modal="true" aria-labelledby="waOrderTitle">
    <button type="button" class="product-detail-top-btn" id="waOrderClose" aria-label="إغلاق" style="position:absolute;top:10px;left:10px">×</button>
    <div id="waOrderFormView">
      <h3 id="waOrderTitle"><i class="fa-brands fa-whatsapp"></i> اطلب على واتساب</h3>
      <div class="wa-order-product" id="waOrderProduct"></div>
      <div class="form-group"><label>اسم المستلم</label><input type="text" id="waName" autocomplete="name" placeholder="الاسم الكامل"></div>
      <div class="form-group"><label>رقم الهاتف</label><input type="tel" id="waPhone" autocomplete="tel" inputmode="numeric" placeholder="01xxxxxxxxx" maxlength="11"></div>
      <div class="form-group"><label>منطقة التوصيل</label><select id="waZone"></select></div>
      <div class="form-group"><label>العنوان بالتفصيل</label><input type="text" id="waAddress" autocomplete="street-address" placeholder="الشارع، أقرب معلم"></div>
      <div class="form-group"><label>الكمية</label><input type="number" id="waQty" min="1" max="20" value="1" inputmode="numeric"></div>
      <div class="wa-order-note">الدفع عند الاستلام. سيتم تسجيل الطلب ثم فتح واتساب لإرسال تفاصيله للمتجر.</div>
      <div class="wa-order-error" id="waOrderError" role="alert" hidden></div>
      <button type="button" class="btn wa-order-btn" id="waOrderSubmit" style="width:100%"><i class="fa-brands fa-whatsapp"></i> تسجيل الطلب وفتح واتساب</button>
    </div>
    <div id="waOrderDoneView" hidden>
      <h3><i class="fa-solid fa-circle-check"></i> تم تسجيل طلبك</h3>
      <div class="wa-order-note" id="waOrderDoneText"></div>
      <a class="btn wa-order-btn" id="waOrderOpenLink" href="#" target="_blank" rel="noopener" style="width:100%;text-align:center"><i class="fa-brands fa-whatsapp"></i> إرسال التفاصيل على واتساب</a>
    </div>
  </div>`;
  document.body.appendChild(m);
  const close = () => m.classList.remove('show');
  m.addEventListener('click', e => { if (e.target === m) close(); });
  m.querySelector('#waOrderClose').addEventListener('click', close);
  m.querySelector('#waOrderSubmit').addEventListener('click', submitWaOrder);
  return m;
}

function openWaOrderModal() {
  const p = currentDetailProduct;
  const num = storeWhatsappNumber || window.__waNum || '';
  if (!p || !p.id || !num) { try { NotificationSystem.warning('رقم واتساب المتجر غير متاح الآن'); } catch (_) {} return; }
  const m = ensureWaOrderModal();
  const zoneSrc = document.getElementById('custZone');
  const zoneSel = m.querySelector('#waZone');
  if (zoneSrc && !zoneSel.options.length) zoneSel.innerHTML = zoneSrc.innerHTML;
  const prof = getCheckoutProfile() || {};
  m.querySelector('#waName').value = prof.name || '';
  m.querySelector('#waPhone').value = prof.phone || '';
  m.querySelector('#waAddress').value = prof.address || '';
  if (prof.zone) zoneSel.value = prof.zone;
  m.querySelector('#waQty').value = 1;
  const pi = getEffectivePrice(p);
  m.querySelector('#waOrderProduct').textContent = (p.name || '') + ' — ' + pi.finalPrice.toFixed(2) + ' ج';
  m.querySelector('#waOrderError').hidden = true;
  m.querySelector('#waOrderFormView').hidden = false;
  m.querySelector('#waOrderDoneView').hidden = true;
  m.querySelector('#waOrderSubmit').disabled = false;
  m.classList.add('show');
}

async function submitWaOrder() {
  const m = document.getElementById('waOrderModal');
  const p = currentDetailProduct;
  const num = storeWhatsappNumber || window.__waNum || '';
  if (!m || !p || !p.id || !num) return;
  const err = m.querySelector('#waOrderError');
  const showErr = t => { err.textContent = t; err.hidden = false; };
  const name = m.querySelector('#waName').value.trim();
  const phone = m.querySelector('#waPhone').value.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const address = m.querySelector('#waAddress').value.trim();
  const zoneSel = m.querySelector('#waZone');
  const zoneKey = zoneSel.value;
  const qty = Math.max(1, Math.min(20, Math.floor(Number(m.querySelector('#waQty').value) || 1)));
  err.hidden = true;
  if (!name) return showErr('اكتب اسم المستلم');
  if (!/^01[0-9]{9}$/.test(phone)) return showErr('رقم الهاتف لازم يكون 11 رقم ويبدأ بـ 01');
  if (!zoneKey) return showErr('اختر منطقة التوصيل');
  if (!address) return showErr('اكتب العنوان');
  const btn = m.querySelector('#waOrderSubmit');
  btn.disabled = true;
  const zoneName = zoneSel.selectedOptions[0]?.dataset?.zoneName || zoneSel.selectedOptions[0]?.textContent || '';
  let res = null, json = null;
  try {
    res = await fetch('/api/place-order', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        items: [{ productId: String(p.id), quantity: qty, note: '' }],
        recipientName: name, address, phone, zone: zoneKey, zoneName, paymentMethod: 'cod', couponCode: ''
      })
    });
    json = await res.json().catch(() => null);
  } catch (_) { res = null; }
  if (!(res && res.ok && json && json.ok)) {
    btn.disabled = false;
    return showErr((json && json.message) || 'تعذر تسجيل الطلب الآن، حاول مرة أخرى');
  }
  const order = json.order;
  try {
    saveCheckoutProfile(name, address, phone, zoneKey);
    myOrders.unshift({ orderId: json.orderId, ...order, rejectionReason: '' });
    saveOrders();
  } catch (_) {}
  const shortId = String(json.orderId).slice(-8);
  const it = order.items[0] || {};
  const lines = [
    'مرحباً، سجلت طلب من الموقع (رقم ' + shortId + '):', '',
    'المنتج: ' + (it.name || p.name || ''),
    'الكمية: ' + (it.quantity || qty),
    'السعر: ' + Number(it.price || 0).toFixed(2) + ' ج',
    'التوصيل (' + (order.shippingZoneName || zoneName) + '): ' + Number(order.deliveryFee || 0).toFixed(2) + ' ج',
    ...(order.codFee ? ['رسوم الدفع عند الاستلام: ' + Number(order.codFee).toFixed(2) + ' ج'] : []),
    'الإجمالي: ' + Number(order.total || 0).toFixed(2) + ' ج',
    'الدفع: عند الاستلام',
    ...(order.requiresDeposit ? ['عربون التوصيل المطلوب: ' + Number(order.depositAmount || 0).toFixed(2) + ' ج'] : []),
    '', 'الاسم: ' + name, 'الهاتف: ' + phone, 'العنوان: ' + address
  ];
  const url = 'https://wa.me/' + num + '?text=' + encodeURIComponent(lines.join('\n'));
  m.querySelector('#waOrderFormView').hidden = true;
  m.querySelector('#waOrderDoneView').hidden = false;
  m.querySelector('#waOrderDoneText').textContent = 'رقم الطلب ' + shortId + ' — الإجمالي ' + Number(order.total || 0).toFixed(2) + ' ج. اضغط الزر لإرسال التفاصيل للمتجر على واتساب.';
  m.querySelector('#waOrderOpenLink').href = url;
  try { window.open(url, '_blank', 'noopener'); } catch (_) {}
}

$('#detailWhatsappOrder')?.addEventListener('click', openWaOrderModal);

// ===== استعادة مكان العميل بعد تحديث الصفحة (نفس الصفحة / نفس المنتج / نفس مكان التمرير) =====
// sessionStorage: خاص بنفس التاب فقط. فتح رابط جديد أو تاب جديد يبدأ من الرئيسية كالمعتاد.
const RESUME_KEY = 'store_resume_v1';
function saveResumeState() {
  try {
    const modal = document.getElementById('productDetailModal');
    const open = !!(modal && modal.classList.contains('show') && currentDetailProduct);
    const page = getActiveStorePage();
    let prev = null;
    try { prev = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null'); } catch (_) {}
    // أثناء فتح المنتج التمرير للصفحة اللي وراه مقفول: نحافظ على آخر موضع محفوظ للصفحة
    const scrollY = open ? ((prev && prev.page === page) ? prev.scrollY : 0) : Math.round(window.scrollY || 0);
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ page, productId: open ? String(currentDetailProduct.id) : null, scrollY, t: Date.now() }));
  } catch (_) {}
}
(function setupResumeState() {
  let tmr = null;
  const later = (ms) => { clearTimeout(tmr); tmr = setTimeout(saveResumeState, ms); };
  window.addEventListener('scroll', () => later(250), { passive: true });
  document.addEventListener('click', () => later(500), true);
  window.addEventListener('popstate', () => later(150));
  window.addEventListener('pagehide', saveResumeState);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveResumeState(); });
})();
function restoreResumeOnLoad() {
  try {
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (!nav || nav.type !== 'reload') return;
    const st = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
    if (!st || Date.now() - (st.t || 0) > 6 * 3600 * 1000) return;
    const page = st.page && st.page !== 'search' ? st.page : 'home';
    if (page !== 'home' && document.getElementById(page + 'Page')) switchPage(page);
    const pid = st.productId && allProducts.find(x => String(x.id) === String(st.productId));
    if (pid) setTimeout(() => openProductDetail(pid.id), 150);
    const y = Number(st.scrollY) || 0;
    if (y > 0 && !pid) {
      // الصفحة بتكبر وهي بتتحمّل (صور وأقسام): نثبّت الموضع لحد ما التحميل يهدى، ونوقف فوراً لو العميل لمس الشاشة
      let tries = 0, stop = false;
      const root = document.documentElement;
      root.style.overflowAnchor = 'none';
      const end = () => { stop = true; root.style.overflowAnchor = ''; ['touchstart', 'wheel', 'keydown'].forEach(ev => window.removeEventListener(ev, end)); };
      ['touchstart', 'wheel', 'keydown'].forEach(ev => window.addEventListener(ev, end, { passive: true }));
      const go = () => {
        if (stop) return;
        if (Math.abs((window.scrollY || 0) - y) > 4) window.scrollTo(0, y);
        if (++tries < 16) setTimeout(go, 250); else end();
      };
      setTimeout(go, 100);
    }
  } catch (e) { console.warn('resume', e); }
}

function handleProductUrlOnLoad() {
  const productId = new URLSearchParams(window.location.search).get('product');
  if (!productId) { restoreResumeOnLoad(); return; }
  const product = allProducts.find(x => String(x.id) === String(productId));
  if (!product) return;
  setTimeout(() => openProductDetail(product.id), 0);
}

$('#productDetailModal')?.addEventListener('click', function(e) { 
  if (e.target === this) closeProductDetail(); 
});

$('#detailAddToCart')?.addEventListener('click', function() { 
  const pid = this.dataset.productId; 
  if (pid) addToCart(pid); 
});

$('#detailQuickBuy')?.addEventListener('click', async function() {
  const pid = this.dataset.productId;
  if (!pid) return;
  const added = await addToCart(pid);
  if (added === false) return;     // أُلغيت نافذة التفاصيل أو المنتج غير متاح
  closeProductDetail(); 
  setTimeout(openCheckoutModal, 120); 
});

document.querySelectorAll('#starPicker button').forEach(b => 
  b.addEventListener('click', () => selectReviewRating(b.dataset.rating))
);

$('#submitReviewBtn')?.addEventListener('click', submitProductReview);

