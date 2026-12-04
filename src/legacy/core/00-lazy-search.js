// ===== Lazy "search": code lives in ./search-lazy.js. Preloaded when the browser is idle, or on the first touch/key. =====
const __lz_search = {
  api: null, p: null,
  load() {
    if (!this.p) {
      this.p = import('./search-lazy.js').then((m) => (this.api = m.init({ get allProducts(){return allProducts},set allProducts(v){allProducts=v}, get currentCategory(){return currentCategory},set currentCategory(v){currentCategory=v}, get currentPriceMax(){return currentPriceMax},set currentPriceMax(v){currentPriceMax=v}, get currentPriceMin(){return currentPriceMin},set currentPriceMin(v){currentPriceMin=v}, get currentSearchQuery(){return currentSearchQuery},set currentSearchQuery(v){currentSearchQuery=v}, get currentSort(){return currentSort},set currentSort(v){currentSort=v}, get homeVisibleLimit(){return homeVisibleLimit},set homeVisibleLimit(v){homeVisibleLimit=v}, get isSearchResultsMode(){return isSearchResultsMode},set isSearchResultsMode(v){isSearchResultsMode=v}, get isTargetingProduct(){return isTargetingProduct},set isTargetingProduct(v){isTargetingProduct=v}, get sugDebounceT(){return sugDebounceT},set sugDebounceT(v){sugDebounceT=v}, get targetProductId(){return targetProductId},set targetProductId(v){targetProductId=v}, get targetProductIds(){return targetProductIds},set targetProductIds(v){targetProductIds=v}, $, NotificationSystem, bindProductGridEvents, captureHomeRestoreState, closeStoreBarcodeReader, didYouMean, escapeStoreHtml, findCategoryFromSearch, findProductByBarcode, findSimilarProducts, getEffectivePrice, getFilteredAndSortedProducts, getSearchMatches, getStoreCategoryKey, getStoreCategoryLabel, getThumbnailUrl, handleStoreBarcodeImage, logSearchQuery, normalizeStoreBarcode, normalizeStoreSearchText, openProductDetail, renderHomeProducts, renderProductCardsHtml, renderSearchHistory, saveSearchHistory, searchStoreByBarcode, setBarcodeSearchStatus, setHomeProductRestoreAnchor, startStoreBarcodeCamera, stopStoreBarcodeCamera, storeFacets, switchPage, syncCategoryControls })))
        .catch((e) => { this.p = null; throw e; });
    }
    return this.p;
  }
};
(function () {
  const go = () => { __lz_search.load().catch(() => {}); };
  window.addEventListener('load', () => { setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(go); else go(); }, 1500); }, { once: true });
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, go, { once: true, capture: true, passive: true }));
})();
function updateSearchResultsMode(...a) { const api = __lz_search.api; if (api) return api.updateSearchResultsMode(...a); return __lz_search.load().then((api) => api.updateSearchResultsMode(...a)); }
function renderSearchSuggestions(...a) { const api = __lz_search.api; if (api) return api.renderSearchSuggestions(...a); return __lz_search.load().then((api) => api.renderSearchSuggestions(...a)); }
function closeSearchSuggestions(...a) { const api = __lz_search.api; if (api) return api.closeSearchSuggestions(...a); return __lz_search.load().then((api) => api.closeSearchSuggestions(...a)); }
function populateSearchPageControls(...a) { const api = __lz_search.api; if (api) return api.populateSearchPageControls(...a); return __lz_search.load().then((api) => api.populateSearchPageControls(...a)); }
function renderSearchPage(...a) { const api = __lz_search.api; if (api) return api.renderSearchPage(...a); return __lz_search.load().then((api) => api.renderSearchPage(...a)); }
function openSearchResultsPage(...a) { const api = __lz_search.api; if (api) return api.openSearchResultsPage(...a); return __lz_search.load().then((api) => api.openSearchResultsPage(...a)); }
function activateStoreSearch(...a) { const api = __lz_search.api; if (api) return api.activateStoreSearch(...a); return __lz_search.load().then((api) => api.activateStoreSearch(...a)); }
function setupSearch(...a) { const api = __lz_search.api; if (api) return api.setupSearch(...a); return __lz_search.load().then((api) => api.setupSearch(...a)); }
