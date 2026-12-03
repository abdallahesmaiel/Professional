// ===== Side Menu =====
function toggleSideMenu(open) {
  const menu = document.getElementById('sideMenu');
  const overlay = document.getElementById('sideMenuOverlay');
  if (open === undefined) {
    const isOpen = menu.classList.contains('open');
    open = !isOpen;
  }
  if (open) {
    menu.classList.add('open');
    overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  } else {
    menu.classList.remove('open');
    overlay.classList.remove('show');
    document.body.style.overflow = '';
  }
}

document.getElementById('hamburgerBtn')?.addEventListener('click', () => toggleSideMenu(true));
document.getElementById('closeMenu')?.addEventListener('click', () => toggleSideMenu(false));
document.getElementById('sideMenuOverlay')?.addEventListener('click', () => toggleSideMenu(false));

// ===== Navigation + Mobile/Tablet Back Button =====
const STORE_HISTORY_KEY = 'smartstore-pro-history-v2';
let suppressStoreHistory = false;

// حالة واحدة فقط تحفظ موضع متجر الصفحة الرئيسية وما يجب استعادته عند الرجوع.
// لا تنشئ هذه الحالة تاريخًا جديدًا ولا تغير بنية بيانات المتجر.
let storeHomeRestore = {
  scrollY: 0,
  productId: null,
  searchQuery: '',
  hasAnchor: false,
  visibleLimit: null
};

function getActiveStorePage() {
  const active = document.querySelector('.page.active-page');
  return active ? active.id.replace(/Page$/, '') : 'home';
}

function captureHomeRestoreState() {
  try {
    const home = document.getElementById('homePage');
    if (!home?.classList.contains('active-page')) return;

    // احفظ آخر موضع فعلي للعميل، وليس منتجًا قديمًا تم تمييزه من بحث سابق.
    // موضع التمرير هو المرجع الأساسي عند الرجوع من السلة/المفضلة/المرتجعات.
    storeHomeRestore.scrollY = Math.max(0, window.scrollY || 0);
    storeHomeRestore.visibleLimit = homeVisibleLimit;
    storeHomeRestore.searchQuery = String(currentSearchQuery || '');
    storeHomeRestore.productId = null;
    storeHomeRestore.hasAnchor = false;

    // ثبّت آخر موضع داخل حالة Home نفسها، حتى لا يعتمد الرجوع على
    // قيمة تمرير قديمة أو على استعادة المتصفح التلقائية.
    const currentState = history.state;
    if (currentState?.[STORE_HISTORY_KEY] === true && currentState.page === 'home') {
      history.replaceState({
        ...currentState,
        scrollY: storeHomeRestore.scrollY
      }, '', location.href);
    }
  } catch (e) {}
}

function setHomeProductRestoreAnchor(productId, scrollY) {
  const id = productId == null ? null : String(productId);
  storeHomeRestore.productId = id;
  storeHomeRestore.scrollY = Math.max(0, Number(scrollY) || window.scrollY || 0);
  storeHomeRestore.searchQuery = String(currentSearchQuery || '');
  storeHomeRestore.hasAnchor = !!id;
}

function restoreHomeView(fromHistory = false) {
  const home = document.getElementById('homePage');
  if (!home) return;

  const restoreY = Math.max(0, Number(storeHomeRestore.scrollY) || 0);
  const restoreProductId = storeHomeRestore.productId;
  const restoreSearch = storeHomeRestore.searchQuery;
  const restoreLimit = Number(storeHomeRestore.visibleLimit) || 0;

  // عند الرجوع إلى الصفحة الرئيسية من صفحة البحث/القسم، نبدأ Home بحالتها الطبيعية:
  // عرض جميع المنتجات بدون بقاء القسم أو السعر أو ترتيب البحث السابق.
  // هذا لا يغيّر بيانات المنتجات ولا أي وظيفة أخرى؛ فقط يصفر حالة الفلاتر أثناء الرجوع.
  currentSearchQuery = '';
  isSearchResultsMode = false;
  currentCategory = 'all';
  currentPriceMin = null;
  currentPriceMax = null;
  currentSort = 'newest';
  targetProductId = null;
  targetProductIds = [];
  isTargetingProduct = false;
  syncCategoryControls('all');
  const homeSort = document.getElementById('sortSelect');
  if (homeSort) homeSort.value = 'newest';
  const homePriceMin = document.getElementById('priceMin');
  const homePriceMax = document.getElementById('priceMax');
  if (homePriceMin) homePriceMin.value = '';
  if (homePriceMax) homePriceMax.value = '';
  const inp = document.getElementById('searchInput');
  const clr = document.getElementById('searchClear');
  if (inp) inp.value = '';
  clr?.classList.remove('visible');
  updateSearchResultsMode(false);
  renderSearchSuggestions('');
  renderSearchSuggestions('', 'searchPageSuggestions');

  if (restoreLimit > 0) homeVisibleLimit = restoreLimit;
  renderHomeProducts();
  renderRecentlyViewed();
  // ارجع لموضع التمرير فورًا قبل أول رسم للشاشة بدون انتظار
  if (!restoreProductId) window.scrollTo(0, restoreY);

  let userMoved = false;
  const stopRetry = () => { userMoved = true; };
  window.addEventListener('touchstart', stopRetry, { once: true, passive: true });
  window.addEventListener('wheel', stopRetry, { once: true, passive: true });
  setTimeout(() => {
    if (!userMoved && !restoreProductId && Math.abs((window.scrollY || 0) - restoreY) > 8) {
      window.scrollTo({ top: restoreY, behavior: 'auto' });
    }
  }, 450);

  // انتظر اكتمال إعادة رسم Home قبل إعادة موضع التمرير،
  // حتى لا يعيد المتصفح الموضع إلى الأعلى بعد استعادته مباشرة.
  setTimeout(() => {
    const target = restoreProductId
      ? document.getElementById(`product-${restoreProductId}`)
      : null;

    if (target) {
      const headerOffset = Math.max(
        72,
        document.querySelector('header')?.getBoundingClientRect().height || 0
      ) + 12;
      const targetTop =
        window.scrollY + target.getBoundingClientRect().top - headerOffset;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' });
      storeHomeRestore.scrollY = Math.max(0, targetTop);
      targetProductId = restoreProductId;
      targetProductIds = [restoreProductId];
    } else {
      window.scrollTo({ top: restoreY, behavior: 'auto' });
    }

    // لا نمسح مرجع المنتج هنا؛ فهو مقصود أن يظل صالحًا عند التنقل
    // بين المفضلة/السلة/المرتجعات ثم العودة للمتجر.
    isTargetingProduct = false;
  }, 80);
}

function ensureStoreHistory() {
  try {
    const state = history.state;
    if (!state || state[STORE_HISTORY_KEY] !== true) {
      history.replaceState({
        [STORE_HISTORY_KEY]: true,
        page: getActiveStorePage(),
        scrollY: window.scrollY || 0,
        base: true
      }, '', location.href);
    }
  } catch (e) {}
}

function pushStorePageHistory(page) {
  try {
    const current = history.state || {};

    // أول انتقال من Home إلى أي صفحة داخلية:
    // نضع ثلاث خطوات واضحة في سجل المتصفح:
    // 1) Home من أعلى الصفحة
    // 2) Home عند آخر موضع كان فيه العميل
    // 3) الصفحة الداخلية الحالية
    // وبذلك يكون الرجوع: الموضع المحفوظ ← أعلى Home ← خارج الموقع.
    if (
      page !== 'home' &&
      current[STORE_HISTORY_KEY] === true &&
      current.page === 'home' &&
      current.base === true
    ) {
      const homeScrollY = Math.max(0, window.scrollY || 0);

      history.replaceState({
        ...current,
        [STORE_HISTORY_KEY]: true,
        page: 'home',
        scrollY: 0,
        base: true,
        layer: null,
        homeTopEntry: true
      }, '', location.href);

      history.pushState({
        [STORE_HISTORY_KEY]: true,
        page: 'home',
        scrollY: homeScrollY,
        visibleLimit: homeVisibleLimit,
        base: false,
        layer: null,
        homeRestoredEntry: true
      }, '', location.href);

      history.pushState({
        [STORE_HISTORY_KEY]: true,
        page,
        scrollY: 0,
        base: false,
        layer: null
      }, '', location.href);
      return;
    }

    // فتح صفحة داخلية مرة أخرى من Home بعد الرجوع: احتفظ بخطوة «آخر مكان» وحدّث موضعها، ثم أضف خطوة جديدة.
    if (
      page !== 'home' &&
      current[STORE_HISTORY_KEY] === true &&
      current.page === 'home' &&
      current.base === false &&
      !current.layer
    ) {
      history.replaceState({
        ...current,
        scrollY: Math.max(0, window.scrollY || 0),
        visibleLimit: homeVisibleLimit
      }, '', location.href);
      history.pushState({
        [STORE_HISTORY_KEY]: true,
        page,
        scrollY: 0,
        base: false,
        layer: null
      }, '', location.href);
      return;
    }

    // إذا كنا بالفعل داخل صفحات المتجر، غيّر الصفحة داخل نفس الخطوة.
    if (current[STORE_HISTORY_KEY] === true && current.base === false && !current.layer) {
      history.replaceState({
        ...current,
        [STORE_HISTORY_KEY]: true,
        page,
        scrollY: 0,
        base: false,
        layer: null
      }, '', location.href);
      return;
    }

    history.pushState({
      ...current,
      [STORE_HISTORY_KEY]: true,
      page,
      scrollY: 0,
      base: false,
      layer: null
    }, '', location.href);
  } catch (e) {}
}

function pushStoreLayerHistory(layer) {
  try {
    const current = history.state || {};
    history.pushState({
      ...current,
      [STORE_HISTORY_KEY]: true,
      page: getActiveStorePage(),
      layer,
      scrollY: window.scrollY || 0
    }, '', location.href);
  } catch (e) {}
}

function closeStoreLayerFromButton(layer, closeFn) {
  const state = history.state;
  if (state && state[STORE_HISTORY_KEY] === true && state.layer === layer) {
    try {
      history.back();
      return;
    } catch (e) {}
  }
  closeFn();
}

function closeDynamicBackLayers() {
  const orderSheet = document.querySelector('.od-ov');
  if (orderSheet) {
    if (typeof orderSheet.__close === 'function') orderSheet.__close(); else orderSheet.remove();
    return true;
  }

  const dynamicReturn = document.querySelector('.return-success-overlay');
  if (dynamicReturn) {
    dynamicReturn.remove();
    return true;
  }

  const refund = document.getElementById('refundSuccessModal');
  if (refund?.classList.contains('show')) {
    refund.classList.remove('show');
    return true;
  }

  return false;
}

window.__mkLayers = [];
window.__mkBack = function () {
  if (window.__mkSkip) { window.__mkSkip = false; return true; }
  const l = window.__mkLayers.pop();
  if (l) { try { l.pop(); } catch (e) {} return true; }
  return false;
};
function handleStoreBackNavigation(event) {
  if (window.__mkBack()) return;
  // طبقة واحدة في كل مرة: المعاينة/الدفع/المقارنة/الماسح/المرتجع
  // تُغلق أولًا، ولا نسمح للرجوع بتغيير الصفحة أسفلها.
  if ($('#productDetailModal')?.classList.contains('show')) {
    closeProductDetail(true);
    return;
  }
  if ($('#checkoutModalOverlay')?.classList.contains('show')) {
    if (window.__ckBack && window.__ckBack()) { pushStoreLayerHistory('checkout'); return; }
    closeCheckoutModal(true);
    return;
  }
  if ($('#compareModal')?.classList.contains('show')) {
    closeCompare(true);
    return;
  }
  if ($('#storeBarcodeReaderModal')?.classList.contains('show')) {
    closeStoreBarcodeReader(true);
    return;
  }
  if (closeDynamicBackLayers()) return;

  const state = event.state;

  if (state && state[STORE_HISTORY_KEY] === true && state.page) {
    suppressStoreHistory = true;

    if (state.page === 'home') {
      if (state.homeRestoredEntry) {
        // أول رجوع: العودة لنفس موضع Home الذي كان محفوظًا قبل فتح الصفحة الداخلية.
        storeHomeRestore.scrollY = Math.max(0, Number(state.scrollY) || 0);
        storeHomeRestore.visibleLimit = Number(state.visibleLimit) || storeHomeRestore.visibleLimit;
        storeHomeRestore.productId = null;
        storeHomeRestore.hasAnchor = false;
        switchPage('home', { fromHistory: true, restoreHome: true });
      } else if (state.homeTopEntry) {
        // ثاني رجوع: هذه هي خطوة بداية Home، وبعدها الرجوع التالي يخرج من الموقع.
        storeHomeRestore.scrollY = 0;
        storeHomeRestore.visibleLimit = null;
        storeHomeRestore.productId = null;
        storeHomeRestore.hasAnchor = false;
        switchPage('home', { fromHistory: true, restoreHome: true });
      } else {
        switchPage('home', { fromHistory: true, restoreHome: true });
      }
    } else {
      switchPage(state.page, { fromHistory: true });
    }

    setTimeout(() => { suppressStoreHistory = false; }, 0);
    return;
  }

  // حالة غير تابعة لسجل المتجر: اترك المتصفح يكمل الرجوع الطبيعي للخارج.
  // لا نعيد فتح Home هنا حتى لا يتحول الرجوع الثالث إلى رجوع وهمي داخل الموقع.
}

window.addEventListener('popstate', handleStoreBackNavigation);
try {
  // التمرير تتم إدارته هنا يدويًا حتى لا يتعارض ترميم المتصفح التلقائي
  // مع restoreHomeView ويسبب حركة للأعلى ثم رجوعًا للمكان السابق.
  history.scrollRestoration = 'manual';
} catch (e) {}
ensureStoreHistory();

function switchPage(p, options = {}) {
  closeSearchSuggestions(true);
  const currentPage = document.querySelector('.page.active-page');

  // الضغط على زر الصفحة المفتوحة من البار لا ينشئ خطوة جديدة،
  // لكنه يعيد العميل إلى بداية الصفحة كما هو متوقع في تطبيقات المتاجر.
  if (currentPage && currentPage.id === `${p}Page`) {
    toggleSideMenu(false);
    if (p === 'home' && options.fromHistory && options.restoreHome) {
      restoreHomeView(true);
    } else if (!options.fromHistory) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    return;
  }

  // قبل مغادرة المتجر الرئيسي احفظ موضعه ومرجع المنتج المستهدف.
  if (currentPage?.id === 'homePage' && p !== 'home' && !options.fromHistory) {
    captureHomeRestoreState();
  }

  if (!options.fromHistory && !suppressStoreHistory) {
    pushStorePageHistory(p);
  }

  if (p !== 'home' && !options.fromHistory) window.scrollTo(0, 0);

  $$('.page').forEach(x => x.classList.remove('active-page'));
  $$('.nav-item').forEach(x => x.classList.remove('active'));
  $$('.menu-item').forEach(x => x.classList.remove('active'));

  if (p === 'home') {
    $('#homePage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="home"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="home"]')?.classList.add('active');

    // زر المتجر في البار السفلي = بداية الصفحة دائمًا.
    // زر رجوع الهاتف = استعادة آخر موضع محفوظ للصفحة الرئيسية.
    if (options.fromHistory && options.restoreHome) {
      restoreHomeView(true);
    } else if (!options.fromHistory) {
      currentSearchQuery = '';
      isSearchResultsMode = false;
      targetProductId = null;
      targetProductIds = [];
      isTargetingProduct = false;
      renderSearchSuggestions('');
      renderSearchSuggestions('', 'searchPageSuggestions');
      updateSearchResultsMode(false);
      renderHomeProducts();
      renderRecentlyViewed();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      restoreHomeView(true);
    }
  } else if (p === 'search') {
    $('#searchPage')?.classList.add('active-page');
    populateSearchPageControls();
    renderSearchPage();
  } else if (p === 'wishlist') {
    $('#wishlistPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="wishlist"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="wishlist"]')?.classList.add('active');
    renderWishlistPage();
  } else if (p === 'cart') {
    $('#cartPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="cart"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="cart"]')?.classList.add('active');
    renderCartPage();
    const __ordSigCart = (typeof myOrders !== 'undefined' && myOrders) ? JSON.stringify(myOrders) : '';
    refreshOrdersStatus().then(() => {
      const __ordSigNow = (typeof myOrders !== 'undefined' && myOrders) ? JSON.stringify(myOrders) : '';
      if (__ordSigNow !== __ordSigCart && $('#cartPage')?.classList.contains('active-page')) renderCartPage();
    }).catch(() => {});
  } else if (p === 'returns') {
    $('#returnsPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="returns"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="returns"]')?.classList.add('active');
    renderReturnsPage();
    const __ordSigRet = (typeof myOrders !== 'undefined' && myOrders) ? JSON.stringify(myOrders) : '';
    refreshOrdersStatus().then(() => {
      const __ordSigNow = (typeof myOrders !== 'undefined' && myOrders) ? JSON.stringify(myOrders) : '';
      if (__ordSigNow !== __ordSigRet && $('#returnsPage')?.classList.contains('active-page')) renderReturnsPage();
    }).catch(() => {});
  } else if (p === 'deals') {
    $('#dealsPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="deals"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="deals"]')?.classList.add('active');
    renderDealsPage();
  } else if (p === 'about') {
    $('#aboutPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="about"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="about"]')?.classList.add('active');
    renderAboutPage();
  } else if (p === 'contact') {
    $('#contactPage')?.classList.add('active-page');
    document.querySelector('.nav-item[data-page="contact"]')?.classList.add('active');
    document.querySelector('.menu-item[data-page="contact"]')?.classList.add('active');
    renderContactPage();
  }

  toggleSideMenu(false);

  // الصفحات الفرعية تبدأ من أعلى الصفحة فقط.
  // الصفحة الرئيسية لها منطق استعادة مستقل أعلاه.
  if (p !== 'home' && !options.fromHistory) {
    window.scrollTo(0, 0);
  }
}

// ربط موحد للأزرار: يعمل حتى لو أعاد المتجر رسم/تحديث عناصر البار.
// لا ننشئ نسخة ثانية من نظام التنقل ولا نكرر مستمعات الأحداث.
document.addEventListener('click', (event) => {
  const button = event.target?.closest?.('.nav-item[data-page], .menu-item[data-page]');
  if (!button) return;

  const page = button.getAttribute('data-page');
  if (!page) return;

  event.preventDefault();
  switchPage(page);
});
$('#cartWidgetTop')?.addEventListener('click', () => switchPage('cart'));
$('#wishlistBtn')?.addEventListener('click', () => switchPage('wishlist'));
$('#logoArea')?.addEventListener('click', () => switchPage('home'));

