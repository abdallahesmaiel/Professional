// ===== Returns System: loaded lazily from ../returns-lazy.js (see that file) =====
function getSavedPhone() {
  try {
    const p = JSON.parse(localStorage.getItem('professional_checkout_profile_v1') || '{}');
    return String(p.phone || localStorage.getItem('professional_checkout_phone') || '').trim();
  } catch (e) {
    return String(localStorage.getItem('professional_checkout_phone') || '').trim();
  }
}

let __returnsApi = null;
function loadReturnsModule() {
  if (!__returnsApi) {
    __returnsApi = import('./returns-lazy.js').then((m) => m.init({
      db: () => database,
      myOrders: () => myOrders,
      hashFirstOrderPhone, get, ref, push, update,
      CompletedReturnsTimerManager, NotificationSystem, escapeStoreHtml, showPhoneNotification, getSavedPhone
    })).catch((e) => { __returnsApi = null; throw e; });
  }
  return __returnsApi;
}
function renderReturnsPage(options) {
  return loadReturnsModule().then((api) => api.renderReturnsPage(options));
}
function submitReturnRequest(order, selections, reason, details) {
  return loadReturnsModule().then((api) => api.submitReturnRequest(order, selections, reason, details));
}
