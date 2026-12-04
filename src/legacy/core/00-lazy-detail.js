// ===== Lazy "detail": code lives in ./detail-lazy.js. Preloaded when the browser is idle, or on the first touch/key. =====
const __lz_detail = {
  api: null, p: null,
  load() {
    if (!this.p) {
      this.p = import('./detail-lazy.js').then((m) => (this.api = m.init({ get allProducts(){return allProducts},set allProducts(v){allProducts=v}, get currentDetailProduct(){return currentDetailProduct},set currentDetailProduct(v){currentDetailProduct=v}, get myOrders(){return myOrders},set myOrders(v){myOrders=v}, get storeWhatsappNumber(){return storeWhatsappNumber},set storeWhatsappNumber(v){storeWhatsappNumber=v}, $, NotificationSystem, closeStoreLayerFromButton, escapeStoreHtml, findSimilarProducts, getCheckoutProfile, getEffectivePrice, getStoreCategoryKey, getThumbnailUrl, isCustomerVerifiedBuyer, loadProductReviews, normalizeStoreBarcode, pushStoreLayerHistory, rememberRecentlyViewed, renderRecentlyViewed, saveCheckoutProfile, saveOrders, selectReviewRating, updateStoreProductStructuredData })))
        .catch((e) => { this.p = null; throw e; });
    }
    return this.p;
  }
};
(function () {
  const go = () => { __lz_detail.load().catch(() => {}); };
  window.addEventListener('load', () => { setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(go); else go(); }, 1500); }, { once: true });
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, go, { once: true, capture: true, passive: true }));
})();
function openProductDetail(...a) { const api = __lz_detail.api; if (api) return api.openProductDetail(...a); return __lz_detail.load().then((api) => api.openProductDetail(...a)); }
function closeProductDetail(...a) { const api = __lz_detail.api; if (api) return api.closeProductDetail(...a); return __lz_detail.load().then((api) => api.closeProductDetail(...a)); }
function shareCurrentProduct(...a) { const api = __lz_detail.api; if (api) return api.shareCurrentProduct(...a); return __lz_detail.load().then((api) => api.shareCurrentProduct(...a)); }
function openWaOrderModal(...a) { const api = __lz_detail.api; if (api) return api.openWaOrderModal(...a); return __lz_detail.load().then((api) => api.openWaOrderModal(...a)); }
