// ===== Lazy "pages": code lives in ./pages-lazy.js. Preloaded when the browser is idle, or on the first touch/key. =====
const __lz_pages = {
  api: null, p: null,
  load() {
    if (!this.p) {
      this.p = import('./pages-lazy.js').then((m) => (this.api = m.init({ get allProducts(){return allProducts},set allProducts(v){allProducts=v}, get database(){return database},set database(v){database=v}, get dealsMin(){return dealsMin},set dealsMin(v){dealsMin=v}, get dealsSort(){return dealsSort},set dealsSort(v){dealsSort=v}, get dealsTimer(){return dealsTimer},set dealsTimer(v){dealsTimer=v}, get wishlist(){return wishlist},set wishlist(v){wishlist=v}, CATEGORIES, NotificationSystem, addToCart, bindProductGridEvents, dealPct, dealsCountdownText, escapeStoreHtml, get, getEffectivePrice, getThumbnailUrl, ref, renderProductCardsHtml, saveWishlist, toggleWishlist })))
        .catch((e) => { this.p = null; throw e; });
    }
    return this.p;
  }
};
(function () {
  const go = () => { __lz_pages.load().catch(() => {}); };
  window.addEventListener('load', () => { setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(go); else go(); }, 1500); }, { once: true });
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, go, { once: true, capture: true, passive: true }));
})();
function renderWishlistPage(...a) { const api = __lz_pages.api; if (api) return api.renderWishlistPage(...a); return __lz_pages.load().then((api) => api.renderWishlistPage(...a)); }
function renderDealsPage(...a) { const api = __lz_pages.api; if (api) return api.renderDealsPage(...a); return __lz_pages.load().then((api) => api.renderDealsPage(...a)); }
function renderAboutPage(...a) { const api = __lz_pages.api; if (api) return api.renderAboutPage(...a); return __lz_pages.load().then((api) => api.renderAboutPage(...a)); }
function renderContactPage(...a) { const api = __lz_pages.api; if (api) return api.renderContactPage(...a); return __lz_pages.load().then((api) => api.renderContactPage(...a)); }
