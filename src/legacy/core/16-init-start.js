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
// ===== تنظيف إشعارات الإلغاء المنتهية (لوحة التحكم) =====
// نداء واحد كل ساعة كحد أقصى لكل جهاز، وبدون أي بيانات: الخادم يحذف فقط
// الصفوف التي انتهت مدة صلاحيتها (expiresAt <= now).
// ============================================================
function purgeExpiredCancellationsOnce() {
  try {
    const K = 'cancel_purge_at';
    const last = Number(localStorage.getItem(K) || 0);
    if (Date.now() - last < 3600000) return;
    localStorage.setItem(K, String(Date.now()));
    fetch('/api/purge-cancellations', { cache: 'no-store' }).catch(() => {});
  } catch (_) {}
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
  purgeExpiredCancellationsOnce();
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

// ===== Header: logo tab shrinks into the bar while scrolling =====
(function() {
  const root = document.documentElement;
  let scrolled = false, ticking = false, lastY = window.scrollY || 0, upDist = 0, lastToggle = 0;
  const update = () => {
    ticking = false;
    const y = window.scrollY || window.pageYOffset || 0;
    const dy = y - lastY;
    lastY = y;
    if (dy < 0) upDist += -dy; else if (dy > 0) upDist = 0;
    const now = Date.now();
    const cool = now - lastToggle < 350; // no flip-flop: each toggle re-lays out the header
    let next = scrolled;
    if (!scrolled && y > 60 && dy > 0 && !cool) next = true;
    else if (scrolled && (y < 12 || (upDist >= 70 && !cool))) next = false;
    if (next !== scrolled) { scrolled = next; upDist = 0; lastToggle = now; }
    root.classList.toggle('sx-scrolled', scrolled);
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();
