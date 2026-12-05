// Lazy chunk "detail": moved verbatim from core; shared names come through ctx (see 00-lazy-detail.js).
export function init(__ctx) {
const { $, NotificationSystem, closeStoreLayerFromButton, escapeStoreHtml, findSimilarProducts, getCheckoutProfile, getEffectivePrice, getStoreCategoryKey, getThumbnailUrl, isCustomerVerifiedBuyer, loadProductReviews, normalizeStoreBarcode, pushStoreLayerHistory, rememberRecentlyViewed, renderRecentlyViewed, saveCheckoutProfile, saveOrders, selectReviewRating, updateStoreProductStructuredData } = __ctx;
function renderSimilarProducts(p) {
  const wrap = document.getElementById('similarWrap'), oldRow = document.getElementById('similarRow');
  if (!wrap || !oldRow) return;
  // عنصر جديد في كل مرة: يضمن أن التمرير يبدأ من أول منتج ولا يتذكر آخر موضع
  const row = oldRow.cloneNode(false); row.innerHTML = '';
  oldRow.replaceWith(row);
  const list = findSimilarProducts(p, __ctx.allProducts, { catKey: x => getStoreCategoryKey(x.category || ''), price: x => getEffectivePrice(x).finalPrice || 0, max: 20 });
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

function openProductDetail(productId) {
  const p = __ctx.allProducts.find(x => x.id === productId);
  if (!p) return;
  __ctx.currentDetailProduct = p;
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
  if (waBtn) { waBtn.hidden = !__ctx.storeWhatsappNumber; waBtn.disabled = !stock; }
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

async function shareCurrentProduct() {
  const p = __ctx.currentDetailProduct;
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
  const p = __ctx.currentDetailProduct;
  const num = __ctx.storeWhatsappNumber || window.__waNum || '';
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
  const p = __ctx.currentDetailProduct;
  const num = __ctx.storeWhatsappNumber || window.__waNum || '';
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
        recipientName: name, address, phone, zone: zoneKey, zoneName, paymentMethod: 'cod', couponCode: '',
        channel: 'whatsapp'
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
    __ctx.myOrders.unshift({ orderId: json.orderId, ...order, rejectionReason: '' });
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

return { openProductDetail, closeProductDetail, shareCurrentProduct, openWaOrderModal };
}
