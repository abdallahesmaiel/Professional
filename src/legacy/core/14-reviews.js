// ===== Reviews: loaded lazily from ../reviews-lazy.js =====
let __reviewsApi = null;
function loadReviewsModule() {
  if (!__reviewsApi) {
    __reviewsApi = import('./reviews-lazy.js').then((m) => m.init({
      db: () => database, detail: () => currentDetailProduct,
      $, starsText, escReview, loadFromStorage, onValue, ref, get, update, remove, push,
      NotificationSystem, getCustomerIdentity, getCheckoutProfile, isCustomerVerifiedBuyer
    })).catch((e) => { __reviewsApi = null; throw e; });
  }
  return __reviewsApi;
}
function selectReviewRating(n) { return loadReviewsModule().then((a) => a.selectReviewRating(n)); }
function loadProductReviews(pid) { return loadReviewsModule().then((a) => a.loadProductReviews(pid)); }
function submitProductReview() { return loadReviewsModule().then((a) => a.submitProductReview()); }
