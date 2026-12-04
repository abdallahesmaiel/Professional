// ===== Lazy "cart": code lives in ./cart-lazy.js. Preloaded when the browser is idle, or on the first touch/key. =====
const __lz_cart = {
  api: null, p: null,
  load() {
    if (!this.p) {
      this.p = import('./cart-lazy.js').then((m) => (this.api = m.init({ get activeCoupons(){return activeCoupons},set activeCoupons(v){activeCoupons=v}, get allProducts(){return allProducts},set allProducts(v){allProducts=v}, get appliedCoupon(){return appliedCoupon},set appliedCoupon(v){appliedCoupon=v}, get cartItems(){return cartItems},set cartItems(v){cartItems=v}, get codFee(){return codFee},set codFee(v){codFee=v}, get database(){return database},set database(v){database=v}, get myOrders(){return myOrders},set myOrders(v){myOrders=v}, get selectedPaymentMethod(){return selectedPaymentMethod},set selectedPaymentMethod(v){selectedPaymentMethod=v}, get wishlist(){return wishlist},set wishlist(v){wishlist=v}, $, NotificationSystem, OrderTimerManager, PAYMENT_METHODS, STORE_HISTORY_KEY, addToCart, askProductDetails, calculateCouponDiscount, checkFirstOrderEligibility, closeStoreLayerFromButton, escapeStoreHtml, fillCheckoutProfile, fmtMoney, get, getDeliveryFee, getDepositAmount, getEffectivePrice, getSelectedZoneKey, getThumbnailUrl, getZoneName, hasCustomerUsedCoupon, hashFirstOrderPhone, increment, isAuthTermsAccepted, isDepositRequired, isFirstOrderFreeShipping, isFreeShipping, openAuthModal, productQtyInCart, push, pushStoreLayerHistory, ref, remove, removeCoupon, reorderOrder, resetPaymentSelection, saveCart, saveCheckoutProfile, saveOrders, saveWishlist, set, switchPage, update, updateFreeShipHint, updateTotalSummary, validateCoupon })))
        .catch((e) => { this.p = null; throw e; });
    }
    return this.p;
  }
};
(function () {
  const go = () => { __lz_cart.load().catch(() => {}); };
  window.addEventListener('load', () => { setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(go); else go(); }, 1500); }, { once: true });
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, go, { once: true, capture: true, passive: true }));
})();
function removeItem(...a) { const api = __lz_cart.api; if (api) return api.removeItem(...a); return __lz_cart.load().then((api) => api.removeItem(...a)); }
function openCheckoutModal(...a) { const api = __lz_cart.api; if (api) return api.openCheckoutModal(...a); return __lz_cart.load().then((api) => api.openCheckoutModal(...a)); }
function renderCartPage(...a) { const api = __lz_cart.api; if (api) return api.renderCartPage(...a); return __lz_cart.load().then((api) => api.renderCartPage(...a)); }
function closeCheckoutModal(...a) { const api = __lz_cart.api; if (api) return api.closeCheckoutModal(...a); return __lz_cart.load().then((api) => api.closeCheckoutModal(...a)); }
function submitOrderImpl(...a) { const api = __lz_cart.api; if (api) return api.submitOrderImpl(...a); return __lz_cart.load().then((api) => api.submitOrderImpl(...a)); }
function changeQty(...a) { const api = __lz_cart.api; if (api) return api.changeQty(...a); return __lz_cart.load().then((api) => api.changeQty(...a)); }
