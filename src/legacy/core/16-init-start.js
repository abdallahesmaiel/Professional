// ============================================================
// ===== Periodic Refresh =====
// ============================================================
function startPeriodicRefresh() {
  window.__tick(refreshOrdersStatus, 30000);
  window.__tick(checkAppliedCouponValidity, 30000);
  window.__tick(() => {
    if (document.querySelector('#returnsPage')?.classList.contains('active-page')) {
      renderReturnsPage();
    }
  }, 60000);
}

// ============================================================
// ===== Init =====
// ============================================================
function init() {
  console.log('🚀 بدء تشغيل المتجر...');
  
  loadProducts();
  setupStoreSocialLinks();
  loadLogo();
  loadWalletNumbers();
  loadCODFee();
  loadDeliveryFee();
  loadShippingRates();
  loadCouponsFromFirebase();
  setupPaymentMethods();
  updateBadges();
  updateWishlistBadge();
  setupSearch();
  setupPrettySelects();
setupCategoriesAndFilters();
  syncCategoryControls(currentCategory);
  setupLanguage();
  OrderTimerManager.checkExistingOrders();
  startPeriodicRefresh();
  refreshOrdersStatus();
  setTimeout(() => { try { setupOrderPhoneNotificationListeners(); } catch (e) {} }, 800);
  loadPromotionalSlides();
  bindPhoneNotificationButton();
  if ('Notification' in window && Notification.permission === 'granted') {
    phoneNotificationReady = true;
    setTimeout(async () => {
      setupOrderPhoneNotificationListeners();
      setupReturnPhoneNotificationListener();
      await initFirebaseWebPush();
      if (getSavedFcmToken()) setFcmButtonState();
    }, 500);
  }
  
  setTimeout(setupCarouselInteractions, 2000);
  
  bindFlashSaleListener();
  
  // Expose to window
  window.switchPage = switchPage;
  window.__getCart = () => cartItems;
  window.updateTotalSummary = updateTotalSummary;
  window.addToCart = addToCart;
  window.resetAllFilters = resetAllFilters;
  window.openProductDetail = openProductDetail;
  window.__cart = {
  items: () => cartItems.map(i => ({ ...i })),
  qty: (idx, d) => changeQty(idx, d),
  remove: (idx) => removeItem(idx),
  detach: (idx) => { if (idx < 0 || idx >= cartItems.length) return null; const r = { ...cartItems[idx] }; cartItems.splice(idx, 1); saveCart(); renderCartPage(); return r; },
  restore: (it) => { const p = allProducts.find(x => x.id === it.productId); if (!p || (p.quantity || 0) < 1) { NotificationSystem.warning('المنتج غير متوفر حاليًا'); return false; } const pi = getEffectivePrice(p); const note = String(it.note || ''); const ei = cartItems.findIndex(i => i.productId === it.productId && String(i.note || '') === note); const q = Math.max(1, Math.min(it.quantity || 1, (p.quantity || 1) - productQtyInCart(it.productId))); if (q < 1) { NotificationSystem.warning('الحد الأقصى للكمية'); return false; } if (ei >= 0) cartItems[ei].quantity += q; else cartItems.push({ ...it, quantity: q, originalPrice: pi.basePrice, finalPrice: pi.finalPrice, hasDiscount: pi.hasDiscount, discountLabel: pi.discountLabel }); saveCart(); renderCartPage(); return true; },
  subtotal: () => cartItems.reduce((s, i) => s + (i.finalPrice || i.price || 0) * (i.quantity || 0), 0),
  freeShip: () => ({ enabled: freeShipEnabled, threshold: freeShipThreshold }),
  checkout: () => openCheckoutModal(),
  summary: () => {
    const items = cartItems.map(i => ({ id: i.productId, name: i.name || '', note: i.note || '', quantity: i.quantity || 0, price: Number(i.finalPrice || i.price || 0), original: Number(i.originalPrice || i.price || 0), hasDiscount: !!i.hasDiscount }));
    const subtotal = items.reduce((t, i) => t + i.price * i.quantity, 0);
    const savings = items.reduce((t, i) => t + Math.max(0, i.original - i.price) * i.quantity, 0);
    const couponFree = !!isFreeShipping();
    const free = couponFree || !!isFirstOrderFreeShipping() || !!isThresholdFreeShipping();
    const zoneKey = getSelectedZoneKey();
    const ship = free ? 0 : (zoneKey ? getZoneBaseFee(zoneKey) : null);
    const cf = selectedPaymentMethod === 'cod' ? Number(codFee) || 0 : 0;
    const discount = calculateCouponDiscount(subtotal);
    return { items, subtotal, savings, discount, coupon: appliedCoupon ? appliedCoupon.code : null, free, ship, shipFrom: getZoneBaseFee(''), zoneName: zoneKey ? getZoneName(zoneKey) : '', codFee: cf, total: Math.max(0, subtotal - discount + (ship || 0) + cf) };
  },
  orders: () => myOrders.map(o => ({ ...o })),
  render: () => renderCartPage(),
  fbGet: async (path) => { if (!database) return null; const s = await get(ref(database, path)); return s.exists() ? s.val() : null; }
};
window.__store = { price: (p) => getEffectivePrice(p).finalPrice, toggleWish: (id) => toggleWishlist(id), thumb: getThumbnailUrl, get products(){ return allProducts; }, get wishlist(){ return wishlist; }, get flashEnd(){ return (flashSaleSettings.status === 'active' && Number.isFinite(flashSaleSettings.endTime) && flashSaleSettings.endTime > 0) ? flashEffectiveEnd() : null; }, now(){ return flashNow(); } };
  window.closeProductDetail = closeProductDetail;
  window.goToCategory = goToCategory;
  window.renderReturnsPage = renderReturnsPage;
  window.submitReturnRequest = submitReturnRequest;
  window.renderCartPage = renderCartPage;
  window.openAuthModal = openAuthModal;
  
  console.log('✅ تم تشغيل المتجر بنجاح');
}

// ============================================================
// ===== Reviews helper =====
// ============================================================
function scrollToReviews() {
  const anchor = document.getElementById('reviewsAnchor');
  const panel = document.getElementById('productReviewPanel');
  if (panel) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (anchor) {
    anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ============================================================
// ===== Start everything =====
// ============================================================
navigator.serviceWorker?.addEventListener?.('message', (event) => {
  if (event.data?.type === 'OPEN_NOTIFICATION_TARGET') {
    const target = event.data.url || './index.html';
    try {
      const u = new URL(target, location.href);
      if (u.origin === location.origin) { window.location.href = u.href; }
    } catch (_) {}
  }
});

setupGlobalCommerceUX();
init();

// ===== V6 modal scroll lock =====
(function() {
  const modal = document.getElementById('productDetailModal');
  if (!modal) return;
  const sync = () => {
    document.documentElement.classList.toggle('product-modal-open', modal.classList.contains('show'));
    document.body.classList.toggle('product-modal-open', modal.classList.contains('show'));
  };
  new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ['class'] });
  sync();
})();

// ===== Header: the logo is full size only at the very top of the page =====
// Position based, not direction based: scrolling back up does NOT grow it back.
(function() {
  const root = document.documentElement;
  const EXPAND_AT = 2;   // at/below this scroll offset the logo is full size
  const COLLAPSE_AT = 8; // above it the logo is small, wherever you are on the page
  let scrolled = null, ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY || window.pageYOffset || 0;
    // hysteresis so a jitter right at the top does not re-lay out the header over and over
    const next = scrolled === null ? y > EXPAND_AT : (scrolled ? y > EXPAND_AT : y > COLLAPSE_AT);
    if (next === scrolled) return;
    scrolled = next;
    root.classList.toggle('sx-scrolled', scrolled);
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  window.addEventListener('pageshow', update);
  update();
})();


/* الموبايل: البحث والفلتر والمنتجات أول حاجة في الصفحة، قبل البانر والأقسام */
(function () {
  if (window.__mobileHomeOrder) return;
  window.__mobileHomeOrder = true;
  function apply() {
    if (!matchMedia('(max-width:640px)').matches) return;
    var hp = document.getElementById('homePage');
    if (!hp) return;
    var first = hp.firstElementChild;
    ['#searchResultsHeading', '#storeFilterBar', '#productsContainer', '#loadMoreWrap'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (el && el.parentElement === hp && first) hp.insertBefore(el, first);
    });
  }
  function banner() {
    if (!matchMedia('(max-width:640px)').matches) return;
    var el = document.getElementById('mkInstall');
    if (!el) return;
    var cards = document.querySelectorAll('#productsContainer .product-card');
    if (cards.length < 2) return;
    var top0 = cards[0].offsetTop, next = null;
    for (var i = 1; i < cards.length; i++) { if (cards[i].offsetTop > top0) { next = cards[i]; break; } }
    if (!next) next = cards[cards.length - 1].nextElementSibling;
    if (next === el) return;
    if (next && next.parentNode) next.parentNode.insertBefore(el, next);
    else cards[cards.length - 1].parentNode.appendChild(el);
  }
  function all() { apply(); banner(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all);
  else all();
  [1200, 3000, 6500, 9000].forEach(function (t) { setTimeout(all, t); });
})();


/* الموافقة على الشروط جوه نموذج الطلب: زرار الإرسال ما يشتغلش غير بعد ما العميل يعلّم */
(function () {
  if (window.__ckTermsGate) return;
  window.__ckTermsGate = true;
  var KEY = 'professional_auth_terms_v1';
  function sync() {
    var cb = document.getElementById('ckTermsConsent');
    var btn = document.getElementById('confirmOrder');
    if (!cb || !btn) return;
    var on = !!cb.checked;
    if (btn.disabled === on) btn.disabled = !on;
    btn.style.opacity = on ? '' : '.55';
    btn.style.cursor = on ? '' : 'not-allowed';
  }
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'ckTermsConsent') return;
    if (e.target.checked) { try { localStorage.setItem(KEY, 'accepted'); } catch (x) {} }
    sync();
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#ckNext,[data-goto],#ckBack')) setTimeout(sync, 60);
  }, true);
  var ov = document.getElementById('checkoutModalOverlay');
  if (ov && window.MutationObserver) new MutationObserver(sync).observe(ov, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
