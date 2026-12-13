// ============================================================
// ===== Store Barcode / SEO helpers =====
// ============================================================
function normalizeStoreBarcode(value) {
  return String(value ?? '')
    .trim()
    .replace(/[\s\u200B-\u200D\uFEFF]/g, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function escapeStoreHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ 
    '&': '&amp;', 
    '<': '&lt;', 
    '>': '&gt;', 
    '"': '&quot;', 
    "'": '&#39;' 
  }[ch]));
}

function setBarcodeSearchStatus(message, type = 'info') {
  const el = document.getElementById('barcodeSearchStatus');
  if (!el) return;
  el.textContent = message || '';
  el.style.color = type === 'error' 
    ? 'var(--danger)' 
    : type === 'success' 
      ? 'var(--success)' 
      : 'var(--primary-light)';
}

function findProductByBarcode(value) {
  const q = normalizeStoreBarcode(value);
  if (!q) return null;
  return allProducts.find(p => normalizeStoreBarcode(p.barcode || '') === q) || null;
}

function searchStoreByBarcode(value, openDetails = true) {
  const q = normalizeStoreBarcode(value);
  if (!q) return null;
  const p = findProductByBarcode(q);
  const inp = document.getElementById('searchInput');
  const clr = document.getElementById('searchClear');
  if (inp) inp.value = q;
  if (clr) clr.classList.add('visible');

  // عند اكتمال الباركود: اعرض كل المنتجات، واجعل المنتج المطابق هو الهدف
  // حتى يظل ظاهرًا مع باقي المنتجات ويتم الانتقال إليه تلقائيًا.
  if (p) {
    currentSearchQuery = '';
    currentCategory = 'all';
    currentPriceMin = null;
    currentPriceMax = null;
    currentSort = 'newest';
    homeVisibleLimit = 20;
    targetProductId = p.id;
    targetProductIds = [p.id];
    isTargetingProduct = false;
    syncCategoryControls('all');
    const ss = document.getElementById('sortSelect');
    if (ss) ss.value = 'newest';
    updateSearchResultsMode(false);
    renderSearchSuggestions('');
    if (document.getElementById('searchPage')?.classList.contains('active-page')) switchPage('home');
    if (document.getElementById('homePage')?.classList.contains('active-page')) renderHomeProducts();
    setBarcodeSearchStatus(`تم العثور على: ${p.name || 'المنتج'}`, 'success');
    return p;
  }

  // لو لم يكتمل/لا يوجد باركود مطابق، اترك البحث النصي يعمل بشكل طبيعي.
  activateStoreSearch(q);
  targetProductId = null;
  targetProductIds = [];
  isTargetingProduct = false;
  if (document.getElementById('homePage')?.classList.contains('active-page')) renderHomeProducts();
  setBarcodeSearchStatus('لم يتم العثور على منتج بهذا الباركود', 'error');
  return null;
}

let storeBarcodeStream = null;
let storeBarcodeTimer = null;
let storeBarcodeDetector = null;
let storeBarcodeReader = null;
let storeBarcodeHits = { value: '', count: 0 };

function stopStoreBarcodeCamera() {
  if (storeBarcodeTimer) { 
    clearTimeout(storeBarcodeTimer); 
    storeBarcodeTimer = null; 
  }
  try { storeBarcodeReader?.reset?.(); } catch (e) {}
  storeBarcodeReader = null;
  if (storeBarcodeStream) { 
    storeBarcodeStream.getTracks().forEach(t => { 
      try { t.stop(); } catch (e) {} 
    }); 
    storeBarcodeStream = null; 
  }
  storeBarcodeDetector = null;
}

function closeStoreBarcodeReader(fromHistory = false) {
  const modal = document.getElementById('storeBarcodeReaderModal');
  if (!modal) return;
  if (!fromHistory && modal.classList.contains('show')) {
    closeStoreLayerFromButton('barcode', () => {
      stopStoreBarcodeCamera();
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
    });
    return;
  }
  stopStoreBarcodeCamera();
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}

async function handleStoreBarcodeImage(file) {
  if (!file) return;
  setBarcodeSearchStatus('جاري قراءة الباركود من الصورة...', 'info');
  try {
    let value = '';
    if ('BarcodeDetector' in window) {
      try {
        const detector = new BarcodeDetector({ 
          formats: ['ean_8', 'ean_13', 'upc_a', 'upc_e', 'code_39', 'code_93', 'code_128', 'itf', 'codabar', 'qr_code', 'data_matrix'] 
        });
        const bitmap = await createImageBitmap(file);
        const results = await detector.detect(bitmap);
        bitmap.close?.();
        value = results?.[0]?.rawValue || '';
      } catch (e) { 
        console.warn('BarcodeDetector image failed', e); 
      }
    }
    if (!value) {
      try {
        const mod = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm');
        const ZX = mod.BrowserMultiFormatReader || mod.BrowserBarcodeReader;
        if (ZX) {
          const reader = new ZX();
          const url = URL.createObjectURL(file);
          try {
            const result = await reader.decodeFromImageUrl(url);
            value = result?.getText?.() || '';
          } finally { 
            URL.revokeObjectURL(url); 
          }
        }
      } catch (e) { 
        console.warn('ZXing image fallback failed', e); 
      }
    }
    value = normalizeStoreBarcode(value);
    if (!value) throw new Error('NO_BARCODE');
    closeStoreBarcodeReader();
    searchStoreByBarcode(value, true);
  } catch (e) {
    console.error('Barcode image read failed', e);
    setBarcodeSearchStatus('تعذر قراءة الباركود من الصورة. استخدم صورة أوضح.', 'error');
  }
}

async function startStoreBarcodeCamera() {
  const modal = document.getElementById('storeBarcodeReaderModal');
  const video = document.getElementById('storeBarcodeVideo');
  const status = document.getElementById('storeBarcodeReaderStatus');
  if (!modal || !video) return;
  stopStoreBarcodeCamera();
  if (!modal.classList.contains('show')) pushStoreLayerHistory('barcode');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  if (status) status.textContent = 'جاري تشغيل الكاميرا...';
  
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('NO_CAMERA_API');
    storeBarcodeStream = await navigator.mediaDevices.getUserMedia({ 
      video: { 
        facingMode: { ideal: 'environment' }, 
        width: { ideal: 1280 }, 
        height: { ideal: 720 } 
      }, 
      audio: false 
    });
    video.srcObject = storeBarcodeStream;
    await video.play();
    
    if ('BarcodeDetector' in window) {
      try {
        storeBarcodeDetector = new BarcodeDetector({ 
          formats: ['ean_8', 'ean_13', 'upc_a', 'upc_e', 'code_39', 'code_93', 'code_128', 'itf', 'codabar'] 
        });
      } catch (e) { 
        storeBarcodeDetector = null; 
      }
    }
    
    storeBarcodeHits = { value: '', count: 0 };
    
    const scan = async () => {
      if (!storeBarcodeStream || video.readyState < 2) return;
      try {
        let value = '';
        if (storeBarcodeDetector) {
          const results = await storeBarcodeDetector.detect(video);
          value = results?.[0]?.rawValue || '';
        } else {
          return;
        }
        value = normalizeStoreBarcode(value);
        if (value) {
          if (storeBarcodeHits.value === value) storeBarcodeHits.count++;
          else storeBarcodeHits = { value, count: 1 };
          if (storeBarcodeHits.count >= 2) {
            stopStoreBarcodeCamera();
            modal.classList.remove('show');
            modal.setAttribute('aria-hidden', 'true');
            searchStoreByBarcode(value, true);
            return;
          }
          if (status) status.textContent = 'تم التقاط الباركود...';
        }
      } catch (e) {}
      storeBarcodeTimer = setTimeout(scan, 90);
    };
    
    if (storeBarcodeDetector) scan();
    else {
      try {
        const mod = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm');
        const Reader = mod.BrowserMultiFormatReader || mod.BrowserBarcodeReader;
        if (!Reader) throw new Error('ZXING_UNAVAILABLE');
        storeBarcodeReader = new Reader();
        if (status) status.textContent = 'وجّه الكاميرا إلى الباركود';
        storeBarcodeReader.decodeFromVideoDevice(undefined, video, (result, err) => {
          if (!result) return;
          const value = normalizeStoreBarcode(result.getText?.() || '');
          if (!value) return;
          if (storeBarcodeHits.value === value) storeBarcodeHits.count++;
          else storeBarcodeHits = { value, count: 1 };
          if (storeBarcodeHits.count >= 2) {
            stopStoreBarcodeCamera();
            modal.classList.remove('show');
            modal.setAttribute('aria-hidden', 'true');
            searchStoreByBarcode(value, true);
          }
        });
      } catch (e) { 
        throw e; 
      }
    }
  } catch (e) {
    console.error('Store camera error', e);
    stopStoreBarcodeCamera();
    if (status) status.textContent = 'تعذر تشغيل الكاميرا. يمكنك اختيار صورة للباركود.';
  }
}

function updateStoreProductStructuredData(product) {
  if (!product) return;
  const barcode = normalizeStoreBarcode(product.barcode || '');
  let script = document.getElementById('storeProductStructuredData');
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'storeProductStructuredData';
    document.head.appendChild(script);
  }
  const price = Number(getEffectivePrice(product).finalPrice ?? product.price ?? 0);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name || 'منتج',
    description: product.description || '',
    image: product.image ? [product.image] : undefined,
    sku: barcode || String(product.id),
    url: location.origin + location.pathname + '?product=' + encodeURIComponent(String(product.id)),
    ...(product.brand ? { brand: { '@type': 'Brand', name: String(product.brand) } } : {}),
    ...(product.rating && Number(product.rating.count) > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(product.rating.average || 0).toFixed(1), reviewCount: Number(product.rating.count) } } : {}),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'EGP',
      price: price.toFixed(2),
      availability: (Number(product.quantity || 0) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'),
      itemCondition: 'https://schema.org/NewCondition',
      url: location.origin + location.pathname + '?product=' + encodeURIComponent(String(product.id))
    }
  };
  if (/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(barcode)) data.gtin = barcode;
  script.textContent = JSON.stringify(data);
}

function updateStoreProductsStructuredData() {
  if (currentDetailProduct) updateStoreProductStructuredData(currentDetailProduct);
}

function handleBarcodeUrlOnLoad() {
  const params = new URLSearchParams(location.search);
  const barcode = normalizeStoreBarcode(params.get('barcode') || params.get('gtin') || '');
  if (barcode) searchStoreByBarcode(barcode, true);
}

// ============================================================
// ===== Load Products =====
// ============================================================
// ===== كاش المنتجات: عرض فوري من آخر نسخة محفوظة ثم تحديث من Firebase =====
const PRODUCTS_CACHE_KEY = 'store_products_cache_v1';
const PRODUCTS_CACHE_MAX_AGE = 12 * 60 * 60 * 1000;
function readProductsCache() {
  try {
    const c = JSON.parse(localStorage.getItem(PRODUCTS_CACHE_KEY) || 'null');
    if (!c || !Array.isArray(c.p) || !c.p.length) return null;
    if (Date.now() - (c.t || 0) > PRODUCTS_CACHE_MAX_AGE) return null;
    return c.p;
  } catch (_) { return null; }
}
function writeProductsCache(list) {
  try { localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify({ t: Date.now(), p: list })); }
  catch (_) { try { localStorage.removeItem(PRODUCTS_CACHE_KEY); } catch (__) {} }
}
let productsFromCache = false;

function loadProducts() {
  console.log('🔄 جاري تحميل المنتجات...');
  const cached = readProductsCache();
  if (cached && !allProducts.length) {
    allProducts = cached;
    productsFromCache = true;
    try {
      renderFlashSale();
      if ($('#homePage')?.classList.contains('active-page')) renderHomeProducts();
    } catch (e) { console.warn('cache render', e); }
  }
  if (!database) { 
    console.warn('⚠️ لا يوجد اتصال بقاعدة البيانات'); 
    loadDefaultProducts(); 
    return; 
  }
  try {
    let __fbDelivered = false;
    const __applyProducts = (snap) => {
      allProducts = [];
      if (snap.exists()) {
        snap.forEach(child => {
          const d = child.val();
          // منتجات التجار تظهر فقط بعد اعتماد المدير وطالما التاجر غير موقوف
          if (d.vendorId && (d.approval !== 'approved' || d.vendorSuspended === true)) return;
          let img = d.image || '';
          if (d.cloudinary_public_id && !img) {
            img = `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/${d.cloudinary_public_id}`;
          }
          img = optimizeCloudinaryUrl(img);
          allProducts.push({
            id: child.key,
            vendorId: d.vendorId || '',
            name: d.name || 'منتج',
            price: Number(d.price) || 0,
            finalPrice: d.finalPrice ? Number(d.finalPrice) : null,
            description: d.description || '',
            icon: d.icon || 'fa-box',
            image: img,
            images: (() => { const v = d.images || d.gallery || d.extraImages || d.photos; const arr = Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []); return arr.filter(u => typeof u === 'string' && u).slice(0, 8).map(optimizeCloudinaryUrl); })(),
            quantity: d.quantity ?? 10,
            discountType: d.discountType || 'none',
            discountValue: parseFloat(d.discountValue) || 0,
            category: d.category || 'أجهزة شخصية',
            barcode: normalizeStoreBarcode(d.barcode || d.barCode || d.gtin || ''),
            createdAt: d.createdAt || Date.now(),
            rating: d.rating || { average: 0, count: 0 },
            // تفاصيل يكتبها العميل (رقم / لون ...) — بدونها لا تظهر نافذة التفاصيل
            needsDetails: d.needsDetails === true,
            detailsLabel: typeof d.detailsLabel === 'string' ? d.detailsLabel : '',
            detailsOptions: Array.isArray(d.detailsOptions) ? d.detailsOptions.filter(x => typeof x === 'string' && x) : (d.detailsOptions && typeof d.detailsOptions === 'object' ? Object.values(d.detailsOptions).filter(x => typeof x === 'string' && x) : [])
          });
        });
        console.log(`✅ تم تحميل ${allProducts.length} منتج`);
        if (allProducts.length) { writeProductsCache(allProducts); productsFromCache = false; }
      }
      if (allProducts.length === 0) { 
        console.warn('⚠️ لا توجد منتجات، جاري تحميل الافتراضية'); 
        loadDefaultProducts(); 
      }
      syncCartWithProducts();
      saveCart();
      renderFlashSale();
      renderWishlistPage();
      if ($('#homePage')?.classList.contains('active-page')) renderHomeProducts();
      updateStoreProductsStructuredData();
      if (!window.__storeBarcodeUrlHandled) { 
        window.__storeBarcodeUrlHandled = true; 
        setTimeout(handleBarcodeUrlOnLoad, 0); 
      }
      if (!window.__storeProductUrlHandled) {
        window.__storeProductUrlHandled = true;
        handleProductUrlOnLoad();
      }
    };
    // Fast first paint: the products list is public, so fetch it over plain HTTPS in parallel
    // (preloaded from index.html) instead of waiting for the Firebase socket. Firebase still
    // takes over as soon as it connects (live updates), and wins if it answers first.
    try {
      fetch(`${firebaseConfig.databaseURL}/products.json`).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (__fbDelivered || !j || typeof j !== 'object') return;
        __applyProducts({
          exists: () => true,
          forEach: (fn) => { Object.keys(j).forEach((k) => { const v = j[k]; if (v && typeof v === 'object') fn({ key: k, val: () => v }); }); }
        });
      }).catch(() => {});
    } catch (_) {}
    onValue(ref(database, 'products'), (snap) => { __fbDelivered = true; __applyProducts(snap); }, (err) => { 
      console.error('❌ خطأ Firebase:', err); 
      if (allProducts.length && productsFromCache) {
        NotificationSystem.warning('تعذر التحديث، بنعرض آخر نسخة محفوظة من المنتجات', 'اتصال ضعيف');
        return;
      }
      loadDefaultProducts(); 
    });
  } catch (e) { 
    console.error('❌ خطأ في تحميل المنتجات:', e); 
    loadDefaultProducts(); 
  }
}

function loadDefaultProducts() {
  console.log('📦 تحميل المنتجات الافتراضية');
  allProducts = [
    { id: '1', name: 'مجموعة أدوات حلاقة احترافية', price: 450, icon: 'fa-cut', description: 'مجموعة متكاملة للعناية الشخصية', quantity: 15, image: '', discountType: 'percent', discountValue: 10, category: 'مستلزمات شخصية', createdAt: Date.now() - 500000, rating: { average: 4.8, count: 24 } },
    { id: '2', name: 'فرشاة أسنان كهربائية', price: 320, icon: 'fa-tooth', description: 'تنظيف عميق مع 3 سرعات', quantity: 20, image: '', discountType: 'none', discountValue: 0, category: 'مستلزمات شخصية', createdAt: Date.now() - 450000, rating: { average: 4.5, count: 18 } },
    { id: '3', name: 'جهاز قهوة اسبريسو', price: 890, icon: 'fa-mug-hot', description: 'قهوة احترافية في المنزل', quantity: 8, image: '', discountType: 'none', discountValue: 0, category: 'أجهزة كهربائية', createdAt: Date.now() - 400000, rating: { average: 4.9, count: 32 } },
    { id: '4', name: 'خلاط مطبخ متعدد الاستخدامات', price: 550, icon: 'fa-blender', description: '5 سرعات مع ملحقات', quantity: 12, image: '', discountType: 'percent', discountValue: 15, category: 'أجهزة كهربائية', createdAt: Date.now() - 350000, rating: { average: 4.3, count: 15 } },
    { id: '5', name: 'هاتف ذكي 128GB', price: 3200, icon: 'fa-mobile-screen-button', description: 'شاشة 6.7 بوصة، كاميرا 108MP', quantity: 6, image: '', discountType: 'none', discountValue: 0, category: 'أجهزة شخصية', createdAt: Date.now() - 300000, rating: { average: 4.7, count: 42 } },
    { id: '6', name: 'سماعات لاسلكية', price: 399, icon: 'fa-headphones', description: 'صوت نقي مع إلغاء الضوضاء', quantity: 10, image: '', discountType: 'percent', discountValue: 20, category: 'أجهزة شخصية', createdAt: Date.now() - 250000, rating: { average: 4.4, count: 28 } },
    { id: '7', name: 'زيت أركان طبيعي', price: 180, icon: 'fa-flask', description: 'زيت عضوي 100% للعناية بالبشرة', quantity: 25, image: '', discountType: 'none', discountValue: 0, category: 'عناية طبيعية', createdAt: Date.now() - 200000, rating: { average: 4.6, count: 19 } },
    { id: '8', name: 'مجموعة كريمات عناية', price: 280, icon: 'fa-jar', description: 'مجموعة متكاملة للبشرة', quantity: 18, image: '', discountType: 'percent', discountValue: 10, category: 'عناية طبيعية', createdAt: Date.now() - 150000, rating: { average: 4.2, count: 11 } },
    { id: '9', name: 'قميص رسمي رجالي', price: 450, icon: 'fa-shirt', description: 'قطن فاخر، مقاس M-XXL', quantity: 30, image: '', discountType: 'none', discountValue: 0, category: 'ملابس', createdAt: Date.now() - 100000, rating: { average: 4.1, count: 8 } },
    { id: '10', name: 'جاكيت شتوي رجالي', price: 750, icon: 'fa-vest', description: 'مقاوم للماء والرياح', quantity: 15, image: '', discountType: 'percent', discountValue: 20, category: 'ملابس', createdAt: Date.now() - 50000, rating: { average: 4.8, count: 14 } },
    { id: '11', name: 'فستان سهرة أنيق', price: 620, icon: 'fa-dress', description: 'تصميم عصري وفاخر', quantity: 10, image: '', discountType: 'none', discountValue: 0, category: 'ملابس', createdAt: Date.now() - 30000, rating: { average: 4.9, count: 9 } },
    { id: '12', name: 'بنطلون جينز كلاسيك', price: 380, icon: 'fa-vest', description: 'جينز مريح لمختلف المناسبات', quantity: 25, image: '', discountType: 'percent', discountValue: 15, category: 'ملابس', createdAt: Date.now() - 10000, rating: { average: 4.3, count: 7 } }
  ];
  syncCartWithProducts();
  saveCart();
  renderFlashSale();
  renderWishlistPage();
  if ($('#homePage')?.classList.contains('active-page')) renderHomeProducts();
  if (!window.__storeProductUrlHandled) {
    window.__storeProductUrlHandled = true;
    handleProductUrlOnLoad();
  }
}

function syncCartWithProducts() {
  cartItems.forEach(item => {
    const p = allProducts.find(x => x.id === item.productId);
    if (p) {
      const pi = getEffectivePrice(p);
      item.maxQty = p.quantity;
      item.name = p.name;
      item.originalPrice = pi.basePrice;
      item.finalPrice = pi.finalPrice;
      item.hasDiscount = pi.hasDiscount;
      item.discountLabel = pi.discountLabel;
      if (p.image && p.image !== item.image) item.image = p.image;
    }
  });
}

// ============================================================
// ===== Flash Sale =====
// ============================================================
let flashSaleSettings = { status: 'inactive', count: 4, endTime: null, autoReset: false, periodMs: 0 };

// عرض متكرر (autoReset = true في لوحة التحكم): لما الوقت ينتهي بيبدأ دورة جديدة بنفس المدة تلقائياً.
// الحساب بيتم عند كل زائر من قيمة endTime + المدة (من غير ما نكتب في قاعدة البيانات)، فبيشتغل حتى لو محدش فاتح لوحة التحكم.
function flashEffectiveEnd() {
  const s = flashSaleSettings, end = s.endTime;
  if (!Number.isFinite(end) || end <= 0) return end;
  const now = flashNow();
  if (s.autoReset === true && s.periodMs >= 60000 && now > end) {
    return end + Math.ceil((now - end) / s.periodMs) * s.periodMs;
  }
  return end;
}

// وقت السيرفر (مش ساعة جهاز العميل) عشان الوقت يكون واحد عند كل المستخدمين
function flashNow() { return Date.now() + (typeof promoServerOffset === 'number' ? promoServerOffset : 0); }

function parseFlashTime(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e11 ? v * 1000 : v;
  if (typeof v === 'string') {
    const t = v.trim();
    if (/^\d+(\.\d+)?$/.test(t)) { const n = Number(t); return n < 1e11 ? n * 1000 : n; }
    const d = Date.parse(t);
    return Number.isFinite(d) ? d : null;
  }
  return null;
}

// وقت الانتهاء بييجي من قاعدة البيانات فقط، ومفيش وقت افتراضي بيتولّد عند فتح الموقع.
function flashEndFromData(d) {
  if (!d || typeof d !== 'object') return null;
  for (const k of ['endTime', 'endAt', 'endsAt', 'end', 'expiresAt', 'expiry', 'endDate']) {
    const t = parseFlashTime(d[k]);
    if (t) return t;
  }
  const st = parseFlashTime(d.startTime ?? d.startedAt ?? d.startAt ?? d.start);
  let dur = null;
  if (Number(d.durationMs) > 0) dur = Number(d.durationMs);
  else if (Number(d.durationMinutes) > 0) dur = Number(d.durationMinutes) * 60000;
  else if (Number(d.durationHours) > 0 || Number(d.hours) > 0) dur = Number(d.durationHours || d.hours) * 3600000;
  else if (Number(d.duration) > 0) dur = Number(d.duration) <= 720 ? Number(d.duration) * 3600000 : Number(d.duration);
  if (st && dur) return st + dur;
  console.warn('⚠️ settings/flashSale ليس فيه وقت انتهاء صالح (endTime بالميلي ثانية):', d);
  return null;
}

function applyFlashSaleData(snap) {
  if (snap && snap.exists()) {
    const data = snap.val() || {};
    flashSaleSettings.status = data.status || 'inactive';
    flashSaleSettings.count = data.count || 4;
    flashSaleSettings.endTime = flashEndFromData(data);
    flashSaleSettings.autoReset = data.autoReset === true;
    let per = 0;
    if (Number(data.durationMs) > 0) per = Number(data.durationMs);
    else if (Number(data.durationMinutes) > 0) per = Number(data.durationMinutes) * 60000;
    else if (Number(data.durationHours) > 0 || Number(data.hours) > 0) per = Number(data.durationHours || data.hours) * 3600000;
    else if (Number(data.duration) > 0) per = Number(data.duration) <= 720 ? Number(data.duration) * 3600000 : Number(data.duration);
    flashSaleSettings.periodMs = per;
  } else {
    flashSaleSettings = { status: 'inactive', count: 4, endTime: null, autoReset: false, periodMs: 0 };
  }
}

// مستمع واحد فقط لإعدادات الخصم السريع (كان بيتكرر مع كل تحديث للمنتجات)
let flashSaleListenerBound = false;
function bindFlashSaleListener() {
  if (flashSaleListenerBound || !database) return;
  flashSaleListenerBound = true;
  onValue(ref(database, 'settings/flashSale'), (snap) => {
    applyFlashSaleData(snap);
    updateFlashSaleDisplay();
    updateFlashSaleTimer();
  });
}

function renderFlashSale() {
  const container = document.getElementById('flashSaleProducts');
  const section = document.getElementById('flashSaleSection');
  if (!container || !section) return;
  bindFlashSaleListener();
  updateFlashSaleDisplay();
  updateFlashSaleTimer();
}

function updateFlashSaleDisplay() {
  const container = document.getElementById('flashSaleProducts');
  const section = document.getElementById('flashSaleSection');
  if (!container || !section) return;
  const isActive = flashSaleSettings.status === 'active';
  const hasEnd = Number.isFinite(flashSaleSettings.endTime) && flashSaleSettings.endTime > 0;
  const isExpired = hasEnd && flashNow() > flashEffectiveEnd();
  const hasProducts = allProducts.some(p => p.discountType !== 'none' && parseFloat(p.discountValue) > 0);
  
  if (isActive && !isExpired && hasProducts) {
    section.classList.add('active');
    section.style.display = 'block';
  } else {
    section.classList.remove('active');
    section.style.display = 'none';
    return;
  }
  
  const count = flashSaleSettings.count || 4;
  const saleProducts = allProducts
    .filter(p => (p.discountType !== 'none' && parseFloat(p.discountValue) > 0))
    .sort((a, b) => (parseFloat(b.discountValue) || 0) - (parseFloat(a.discountValue) || 0))
    .slice(0, count);
  
  if (saleProducts.length === 0) {
    container.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:rgba(255,255,255,0.7);padding:20px;">لا توجد عروض حالياً</div>';
    return;
  }
  
  container.innerHTML = saleProducts.map(p => {
    const pi = getEffectivePrice(p);
    const img = getThumbnailUrl(p.image, 200);
    return `
      <div class="product-card" style="background:rgba(255,255,255,0.95);">
        <div class="product-img-wrap" style="aspect-ratio:1/1;padding:8px;cursor:pointer;" onclick="window.openProductDetail('${p.id}')">
          ${img ? `<img src="${img}" alt="${escapeStoreHtml(p.name)}" loading="lazy" decoding="async" onerror="this.style.display='none';">` : `<i class="fas ${p.icon || 'fa-box'} product-img-placeholder"></i>`}
          <span class="discount-badge">🔥 ${pi.discountLabel}</span>
        </div>
        <div class="product-info">
          <div class="product-name">${escapeStoreHtml(p.name)}</div>
          <div class="price-row">
            <div class="price-container">
              <span class="original-price">${pi.basePrice.toFixed(2)} ج</span>
              <span class="discounted-price">${pi.finalPrice.toFixed(2)} <small>ج</small></span>
            </div>
            <button class="add-btn" data-add-id="${p.id}"><i class="fa-solid fa-cart-plus"></i> أضف للسلة</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
  
  container.querySelectorAll('[data-add-id]').forEach(b => 
    b.addEventListener('click', () => addToCart(b.getAttribute('data-add-id')))
  );
}

function updateFlashSaleTimer() {
  const timerEl = document.getElementById('flashSaleTimer');
  if (!timerEl) return;
  const hasEnd = Number.isFinite(flashSaleSettings.endTime) && flashSaleSettings.endTime > 0;
  timerEl.style.display = hasEnd ? '' : 'none';
  if (!hasEnd) return;
  const diff = Math.max(0, flashEffectiveEnd() - flashNow());
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  
  const fsDays = document.getElementById('fsDays');
  const fsHours = document.getElementById('fsHours');
  const fsMinutes = document.getElementById('fsMinutes');
  const fsSeconds = document.getElementById('fsSeconds');
  
  const put = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  put(fsDays, String(days).padStart(2, '0'));
  put(fsHours, String(hours).padStart(2, '0'));
  put(fsMinutes, String(minutes).padStart(2, '0'));
  put(fsSeconds, String(seconds).padStart(2, '0'));
  
  // عند انتهاء الوقت المحدد في قاعدة البيانات: يختفي العرض ولا يُعاد تشغيله تلقائياً.
  if (diff <= 0) updateFlashSaleDisplay();
}

window.__tick(() => { if (document.visibilityState !== 'hidden') updateFlashSaleTimer(); }, 1000);

