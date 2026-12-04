// ============================================================
// ===== GLOBAL COMMERCE UPGRADE v2 =====
// ============================================================
let compareProducts = JSON.parse(localStorage.getItem('ps_compare_products') || '[]');
let recentlyViewed = JSON.parse(localStorage.getItem('ps_recently_viewed') || '[]');
let discoveryMode = 'all';

function persistCommerceUX() {
  localStorage.setItem('ps_compare_products', JSON.stringify(compareProducts.slice(0, 3)));
  localStorage.setItem('ps_recently_viewed', JSON.stringify(recentlyViewed.slice(0, 3)));
}

function rememberRecentlyViewed(pid) {
  recentlyViewed = [String(pid), ...recentlyViewed.map(String).filter(id => String(id) !== String(pid))].slice(0, 3);
  persistCommerceUX();
}

function renderRecentlyViewed() {
  const section = document.getElementById('recentSection');
  const box = document.getElementById('recentProductsContainer');
  if (!section || !box) return;
  const products = recentlyViewed
    .map(id => allProducts.find(p => String(p.id) === String(id)))
    .filter(Boolean)
    .slice(0, 3);
  if (!products.length) { 
    section.style.display = 'none'; 
    box.innerHTML = ''; 
    return; 
  }
  section.style.display = 'block';
  box.innerHTML = products.map(p => {
    const pi = getEffectivePrice(p);
    const img = getThumbnailUrl(p.image, 160);
    return `<div class="recent-card" data-recent-id="${p.id}">
      ${img ? `<img src="${img}" alt="${escapeStoreHtml(p.name || '')}" loading="lazy">` : `<span class="recent-icon"><i class="fas ${p.icon || 'fa-box'}"></i></span>`}
      <div>
        <div class="recent-name">${escapeStoreHtml(p.name || 'منتج')}</div>
        <div class="recent-price">${pi.finalPrice.toFixed(2)} ج</div>
      </div>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-recent-id]').forEach(el => 
    el.addEventListener('click', () => openProductDetail(el.dataset.recentId))
  );
}

function clearRecentlyViewed() {
  recentlyViewed = [];
  persistCommerceUX();
  renderRecentlyViewed();
  NotificationSystem.info('تم مسح المنتجات التي شاهدتها مؤخراً');
}

function updateCompareFloating() {
  const wrap = document.getElementById('compareFloating');
  const count = document.getElementById('compareCount');
  if (!wrap || !count) return;
  count.textContent = String(compareProducts.length);
  wrap.classList.toggle('show', compareProducts.length > 0);
  document.querySelectorAll('[data-compare-id]').forEach(btn => {
    btn.classList.toggle('active', compareProducts.includes(String(btn.dataset.compareId)));
  });
}

function toggleCompare(pid) {
  pid = String(pid);
  if (compareProducts.includes(pid)) {
    compareProducts = compareProducts.filter(id => id !== pid);
  } else {
    if (compareProducts.length >= 3) {
      NotificationSystem.warning('يمكنك مقارنة 3 منتجات كحد أقصى');
      return;
    }
    const p = allProducts.find(x => String(x.id) === pid);
    if (!p) return;
    compareProducts.push(pid);
    NotificationSystem.success(`تمت إضافة "${p.name}" للمقارنة`);
  }
  persistCommerceUX();
  updateCompareFloating();
}

function renderCompare() {
  const box = document.getElementById('compareContent');
  if (!box) return;
  const products = compareProducts.map(id => allProducts.find(p => String(p.id) === id)).filter(Boolean);
  if (!products.length) {
    box.innerHTML = '<div class="empty-state"><span class="empty-icon">⚖️</span><h3>لا توجد منتجات للمقارنة</h3><p>اختر حتى 3 منتجات من بطاقات المنتجات.</p></div>';
    return;
  }
  const rows = [
    ['المنتج', ...products.map(p => p.name || 'منتج')],
    ['السعر', ...products.map(p => `${getEffectivePrice(p).finalPrice.toFixed(2)} ج`)],
    ['التقييم', ...products.map(p => `⭐ ${(p.rating?.average || 0).toFixed(1)} (${p.rating?.count || 0})`)],
    ['القسم', ...products.map(p => p.category || '—')],
    ['التوفر', ...products.map(p => (p.quantity || 0) > 0 ? `متوفر (${p.quantity})` : 'غير متوفر')],
    ['الوصف', ...products.map(p => p.description || '—')]
  ];
  box.innerHTML = `<table class="compare-modal-table"><tbody>${rows.map((r, i) => 
    `<tr><td>${r[0]}</td>${r.slice(1).map(v => `<td>${v}</td>`).join('')}</tr>`
  ).join('')}</tbody></table>`;
}

function openCompare() {
  if (!compareProducts.length) { 
    NotificationSystem.info('أضف منتجات إلى المقارنة أولاً'); 
    return; 
  }
  renderCompare();
  document.getElementById('compareModal')?.classList.add('show');
}

function closeCompare() { 
  document.getElementById('compareModal')?.classList.remove('show'); 
}

function clearCompare() {
  compareProducts = [];
  persistCommerceUX();
  updateCompareFloating();
  closeCompare();
}

function applyDiscovery(mode) {
  discoveryMode = mode;
  currentSearchQuery = '';
  const search = document.getElementById('searchInput');
  if (search) search.value = '';
  currentPriceMin = null;
  currentPriceMax = null;
  if (document.getElementById('priceMin')) document.getElementById('priceMin').value = '';
  if (document.getElementById('priceMax')) document.getElementById('priceMax').value = '';
  const buttons = {
    rated: document.getElementById('showBestRatedBtn'),
    discount: document.getElementById('showDiscountsBtn'),
    available: document.getElementById('showAvailableBtn')
  };
  Object.values(buttons).forEach(b => b?.classList.remove('active'));
  buttons[mode]?.classList.add('active');
  renderHomeProductsEnhanced();
}

function renderHomeProductsEnhanced() {
  if (discoveryMode === 'all') { 
    renderHomeProducts(); 
    return; 
  }
  let modeProducts = [...allProducts];
  if (discoveryMode === 'rated') {
    modeProducts.sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0));
  }
  if (discoveryMode === 'discount') {
    modeProducts.sort((a, b) => getEffectivePrice(b).discountValue - getEffectivePrice(a).discountValue);
  }
  if (discoveryMode === 'available') {
    modeProducts = modeProducts.filter(p => (p.quantity || 0) > 0).sort((a, b) => (b.quantity || 0) - (a.quantity || 0));
  }
  const g = document.getElementById('productsContainer');
  const rc = document.getElementById('resultsCount');
  if (!g) return;
  if (rc) rc.textContent = `${modeProducts.length} منتج`;
  const oldSearch = currentSearchQuery;
  const oldCat = currentCategory;
  const oldMin = currentPriceMin;
  const oldMax = currentPriceMax;
  const oldSort = currentSort;
  currentSearchQuery = '';
  currentCategory = 'all';
  currentPriceMin = null;
  currentPriceMax = null;
  currentSort = 'newest';
  renderHomeProducts();
  currentSearchQuery = oldSearch;
  currentCategory = oldCat;
  currentPriceMin = oldMin;
  currentPriceMax = oldMax;
  currentSort = oldSort;
  const cards = [...g.children];
  cards.sort((a, b) => {
    const ai = modeProducts.findIndex(p => String(p.id) === a.id?.replace('product-', ''));
    const bi = modeProducts.findIndex(p => String(p.id) === b.id?.replace('product-', ''));
    return ai - bi;
  });
  cards.forEach(c => g.appendChild(c));
}

function setupGlobalCommerceUX() {
  document.getElementById('showBestRatedBtn')?.addEventListener('click', () => applyDiscovery('rated'));
  document.getElementById('showDiscountsBtn')?.addEventListener('click', () => applyDiscovery('discount'));
  document.getElementById('showAvailableBtn')?.addEventListener('click', () => applyDiscovery('available'));
  document.getElementById('clearDiscoveryBtn')?.addEventListener('click', () => {
    discoveryMode = 'all';
    document.querySelectorAll('.discovery-btn').forEach(b => b.classList.remove('active'));
    renderHomeProducts();
  });
  document.getElementById('clearRecentBtn')?.addEventListener('click', clearRecentlyViewed);
  document.getElementById('openCompareBtn')?.addEventListener('click', openCompare);
  document.getElementById('clearCompareBtn')?.addEventListener('click', clearCompare);
  document.getElementById('closeCompareBtn')?.addEventListener('click', closeCompare);
  document.getElementById('compareModal')?.addEventListener('click', e => {
    if (e.target.id === 'compareModal') closeCompare();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeCompare();
  });
  renderRecentlyViewed();
  updateCompareFloating();
}

// Re-render hook
const _renderHomeProductsOriginal = renderHomeProducts;
renderHomeProducts = function() {
  _renderHomeProductsOriginal();
  updateCompareFloating();
  renderRecentlyViewed();
};

// ============================================================
// ===== Promotional Carousel =====
// ============================================================
let promotionalSlides = [];
let autoPlayTimer = null;
let isUserInteracting = false;
let resumeTimeout = null;
let currentSlideIndex = 0;
const PROMO_DEFAULT_INTERVAL_SECONDS = 5;
let promoServerOffset = 0;
let promoRenderedMode = '';

// عدد العروض اللي بتتشاف مرة واحدة حسب عرض الشاشة (نفس نقاط CSS)
function promoVisibleCount() {
  const w = window.innerWidth;
  return w >= 1024 ? 4 : w >= 768 ? 3 : w >= 480 ? 2 : 1;
}
function promoIsStatic() {
  return promotionalSlides.length > 0 && promotionalSlides.length <= promoVisibleCount();
}
// جدول زمني موحّد: الموضع الحالي بيتحدد من ساعة السيرفر وليس من وقت فتح الموقع،
// فكل الزوار بيشوفوا نفس العرض في نفس اللحظة، والمدة المتبقية دقيقة.
function promoSchedule() {
  const list = promotionalSlides;
  if (list.length < 2) return { index: 0, remaining: 0 };
  const durs = list.map(getPromotionalInterval);
  const cycle = durs.reduce((a, b) => a + b, 0);
  const now = Date.now() + promoServerOffset;
  let t = ((now % cycle) + cycle) % cycle;
  for (let i = 0; i < durs.length; i++) {
    if (t < durs[i]) return { index: i, remaining: Math.max(250, durs[i] - t) };
    t -= durs[i];
  }
  return { index: 0, remaining: durs[0] };
}

function loadPromotionalSlides() {
  console.log('🔄 جاري تحميل العروض الترويجية (Carousel)...');
  
  if (!database) {
    // لا توجد قاعدة بيانات متاحة، لذلك لا نعرض عرضًا وهميًا.
    promotionalSlides = [];
    currentSlideIndex = 0;
    stopAutoPlay();
    renderPromotionalCarousel();
    return;
  }
  
  try {
    onValue(ref(database, '.info/serverTimeOffset'), (o) => {
      const v = Number(o.val());
      if (Number.isFinite(v) && Math.abs(v - promoServerOffset) > 300) {
        promoServerOffset = v;
      }
    });
  } catch (e) {}
  const promoRef = ref(database, 'settings/promotionalSlides');
  onValue(promoRef, (snap) => {
    const slides = [];
    if (snap.exists()) {
      const data = snap.val();
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          const slide = data[key] || {};
          if (slide.active !== false) {
            const parsedInterval = Number(slide.interval);
            slides.push({
              id: key,
              title: slide.title || 'عرض مميز',
              description: slide.description || '',
              image: slide.image || '',
              category: slide.category || 'all',
              linkedProductId: slide.linkedProductId || null,
              linkedProductName: slide.linkedProductName || null,
              linkedProductIds: Array.isArray(slide.linkedProductIds)
                ? slide.linkedProductIds.filter(Boolean).map(String)
                : (slide.linkedProductIds && typeof slide.linkedProductIds === 'object'
                    ? Object.values(slide.linkedProductIds).filter(Boolean).map(String)
                    : (slide.linkedProductId ? [String(slide.linkedProductId)] : [])),
              // Firebase value from the control panel is authoritative.
              // Only missing/invalid values use the same 5-second default as the panel.
              interval: Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : PROMO_DEFAULT_INTERVAL_SECONDS,
              order: Number.isFinite(Number(slide.order)) ? Number(slide.order) : 0,
              active: slide.active !== false
            });
          }
        }
      }
    }
    
    slides.sort((a, b) => a.order - b.order);
    
    // هذا هو منطق لوحة التحكم:
    // لا توجد عروض حصرية ظاهرة إلا إذا كان هناك عرض محفوظ وحالته active ليست false.
    // العروض المحذوفة أو المعطلة لا تُستبدل بعرض افتراضي.
    promotionalSlides = slides;

    // لا نرجّع الشريط لأول عرض: الرسم بيتجاهل التحديث لو العروض لم تتغير،
    // ولو تغيّرت بيحافظ على العرض الحالي قدر الإمكان.
    renderPromotionalCarousel();
  }, (error) => {
    console.error('❌ خطأ في تحميل العروض الترويجية:', error);
    // عند تعذر قراءة العروض من Firebase لا نعرض عرضًا وهميًا.
    promotionalSlides = [];
    currentSlideIndex = 0;
    stopAutoPlay();
    renderPromotionalCarousel();
  });
}

function getSlideImageUrl(slide) {
  if (slide.image && typeof slide.image === 'string' && slide.image.trim().length > 5) {
    const u = slide.image.trim();
    // Cloudinary: serve at the displayed size (about 305 css px), not the 1400-1900 px original.
    return u.includes('cloudinary.com') && u.includes('/upload/') ? u.replace('/upload/', '/upload/q_auto:good,f_auto,w_800,c_limit/') : u;
  }
  const defaultImages = {
    'ملابس': 'https://via.placeholder.com/800x400/4A2C17/C9A96E?text=👔+عرض+ملابس+فاخرة',
    'أجهزة شخصية': 'https://via.placeholder.com/800x400/1A0F07/C9A96E?text=📱+عرض+أجهزة+حديثة',
    'أجهزة كهربائية': 'https://via.placeholder.com/800x400/6B3A2A/C9A96E?text=⚡+عرض+أجهزة+كهربائية',
    'عناية طبيعية': 'https://via.placeholder.com/800x400/2E7D32/C9A96E?text=🌿+عرض+عناية+طبيعية',
    'مستلزمات شخصية': 'https://via.placeholder.com/800x400/7B3FAF/C9A96E?text=🧴+عرض+مستلزمات+شخصية'
  };
  return defaultImages[slide.category] || 'https://via.placeholder.com/800x400/4A2C17/C9A96E?text=🏪+عرض+مميز';
}

function goToCategory(category) {
  if (!category || category === 'all') {
    window.scrollTo(0, 0);
    targetProductId = null;
    isTargetingProduct = false;
    return;
  }
  const categoryChips = document.querySelectorAll('.category-chip');
  let targetChip = null;
  categoryChips.forEach(chip => {
    if (chip.dataset.category === category) { targetChip = chip; }
  });
  if (targetChip) {
    categoryChips.forEach(c => c.classList.remove('active'));
    targetChip.classList.add('active');
    syncCategoryControls(category);
    homeVisibleLimit = 20;
    targetProductId = null;
    isTargetingProduct = false;
    const categoriesSection = document.querySelector('.categories-section');
    if (categoriesSection) {
      categoriesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    renderHomeProducts();
  }
}

// ============================================================
// ===== العروض الحصرية: شريط لا نهائي + نقاط تنقّل =====
// الفكرة: نعرض العروض 3 مرات متتالية [أ ب ج][أ ب ج][أ ب ج] ونبقى دائماً في النسخة
// الوسطى؛ لما يوصل المستخدم لطرف النسخة الأولى/الأخيرة نرجّعه فوراً (بدون أي حركة
// مرئية) لنفس العرض في النسخة الوسطى. فالتقليب يكمل 1➜2➜3➜1➜2➜3 ولا يرجع
// للخلف أبداً ولا يعيد الشريط لأول نقطة. إعادة الرسم لا تحدث إلا لو تغيّرت
// بيانات العروض فعلاً (أو تغيّر عدد العروض الظاهرة حسب الشاشة).
// ============================================================
let promoSig = '';
let promoTouching = false;
let promoSettleT = null;
let promoScrollRaf = 0;
let promoUiBound = false;

function promoSignature() {
  return promotionalSlides.map(s => [s.id, s.image, s.interval, s.category, (s.linkedProductIds || []).join('+')].join('|')).join('~')
    + '#' + promoVisibleCount() + (promoIsStatic() ? 's' : 'l');
}
function promoWrapper() { return document.getElementById('promoCarouselWrapper'); }
function promoEdge(el, rtl) { const r = el.getBoundingClientRect(); return rtl ? r.right : r.left; }
function promoIsRtl(w) { return getComputedStyle(w).direction === 'rtl'; }

// رقم العنصر الأقرب لبداية الشريط (الظاهر حالياً)
function promoNearestIndex(wrapper) {
  const rtl = promoIsRtl(wrapper), we = promoEdge(wrapper, rtl);
  let best = 0, bestDist = Infinity;
  for (let i = 0; i < wrapper.children.length; i++) {
    const d = Math.abs(promoEdge(wrapper.children[i], rtl) - we);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

// تحريك أفقي فقط (لا scrollIntoView حتى لا تتحرك الصفحة رأسياً)
function promoScrollToItem(index, smooth) {
  const wrapper = promoWrapper();
  if (!wrapper || !wrapper.children[index]) return;
  const rtl = promoIsRtl(wrapper);
  const delta = promoEdge(wrapper.children[index], rtl) - promoEdge(wrapper, rtl);
  if (Math.abs(delta) < 1) return;
  wrapper.scrollBy({ left: delta, top: 0, behavior: smooth ? 'smooth' : 'instant' });
}

// قفزة فورية غير مرئية بين النسخ المتطابقة
// (الـ snap بيرجع بعد إطارين فقط؛ تركه مقفول 900ms كان بيعمل رعشة عند الرجوع للعرض الأول)
function promoJump(wrapper, fromIdx, toIdx) {
  const rtl = promoIsRtl(wrapper);
  const delta = promoEdge(wrapper.children[toIdx], rtl) - promoEdge(wrapper.children[fromIdx], rtl);
  wrapper.style.scrollSnapType = 'none';
  wrapper.style.scrollBehavior = 'auto';
  wrapper.scrollBy({ left: delta, top: 0, behavior: 'instant' });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    wrapper.style.scrollBehavior = '';
    wrapper.style.scrollSnapType = '';
  }));
}

// إعادة التمركز بدون أي تبديل للصور: بدل ما نقفز لنسخة تانية (وده سبب الوميض الأسود)،
// بننقل عناصر الشريط نفسها من طرف لطرف (العنصر الظاهر قدام المستخدم بيفضل هو هو)
// ونعدّل مكان التمرير في نفس الإطار، فمفيش أي إعادة رسم للصورة.
function promoNormalize() {
  const wrapper = promoWrapper(), n = promotionalSlides.length;
  if (!wrapper || wrapper.dataset.static === '1' || n < 2 || wrapper.children.length !== n * 3) return;
  const k = promoNearestIndex(wrapper);
  if (k >= n && k < 2 * n) { promoUpdateDots(); return; }
  const rtl = promoIsRtl(wrapper);
  const anchor = wrapper.children[k];
  const before = promoEdge(anchor, rtl) - promoEdge(wrapper, rtl);
  wrapper.style.scrollSnapType = 'none';
  wrapper.style.scrollBehavior = 'auto';
  const kids = Array.from(wrapper.children);
  if (k >= 2 * n) kids.slice(0, n).forEach(el => wrapper.appendChild(el));
  else kids.slice(2 * n).reverse().forEach(el => wrapper.insertBefore(el, wrapper.firstChild));
  const after = promoEdge(anchor, rtl) - promoEdge(wrapper, rtl);
  if (Math.abs(after - before) > 0.5) wrapper.scrollBy({ left: after - before, top: 0, behavior: 'instant' });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    wrapper.style.scrollBehavior = '';
    wrapper.style.scrollSnapType = '';
  }));
  promoUpdateDots();
}

function promoUpdateDots() {
  const wrapper = promoWrapper(), dots = document.getElementById('promoDots');
  if (!wrapper || wrapper.dataset.static === '1' || !wrapper.children.length) return;
  const el = wrapper.children[promoNearestIndex(wrapper)];
  const idx = el ? Number(el.dataset.slideIndex) : 0;
  if (!Number.isFinite(idx)) return;
  currentSlideIndex = idx;
  if (dots) [...dots.children].forEach((d, i) => {
    const on = i === idx;
    d.classList.toggle('on', on);
    d.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

// dir = 1 التالي، -1 السابق
// حركة ناعمة واحدة دايماً للعرض التالي (حتى لو أول عرض في النسخة التالية)،
// وبعد ما تخلص promoNormalize بترجّعنا للنسخة الوسطى بقفزة غير مرئية.
function promoAdvance(dir) {
  const wrapper = promoWrapper();
  if (!wrapper || wrapper.dataset.static === '1' || promotionalSlides.length < 2) return;
  const k = promoNearestIndex(wrapper);
  promoScrollToItem(Math.max(0, Math.min(wrapper.children.length - 1, k + dir)), true);
}
function scrollToPromotionalSlide(index, smooth = true) { promoScrollToItem(index, smooth); }

// الذهاب لعرض معيّن (من النقاط): أقرب نسخة منه للعرض الحالي
function promoGoToSlide(slideIdx) {
  const wrapper = promoWrapper(), n = promotionalSlides.length;
  if (!wrapper || wrapper.dataset.static === '1' || wrapper.children.length !== n * 3) return;
  const k = promoNearestIndex(wrapper);
  let best = -1, bd = Infinity;
  for (let i = 0; i < wrapper.children.length; i++) {
    if (Number(wrapper.children[i].dataset.slideIndex) !== slideIdx) continue;
    const d = Math.abs(i - k);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) promoScrollToItem(best, true);
}

function manualScrollHelper(amount) {
  promoPauseUser();
  promoAdvance(amount < 0 ? -1 : 1);
}

function getPromotionalInterval(slide) {
  // القيمة القادمة من لوحة التحكم بالثواني هي الأساس (الافتراضي 5 ثوانٍ).
  const value = Number(slide && slide.interval);
  return Number.isFinite(value) && value > 0 ? value * 1000 : PROMO_DEFAULT_INTERVAL_SECONDS * 1000;
}

// ----- التشغيل التلقائي: مؤقت واحد فقط بمدة كل عرض -----
function promoIntervalNow() {
  const s = promotionalSlides[currentSlideIndex] || promotionalSlides[0];
  return getPromotionalInterval(s);
}
function startAutoPlay() {
  stopAutoPlay();
  if (!promotionalSlides || promotionalSlides.length < 2 || promoIsStatic()) return;
  const step = () => {
    autoPlayTimer = null;
    if (promotionalSlides.length < 2 || promoIsStatic()) return;
    if (document.hidden || isUserInteracting || promoTouching) { autoPlayTimer = setTimeout(step, 1000); return; }
    promoAdvance(1);
    // بعد التحرك ندي العرض الجديد مدته الخاصة (بنحسبها من العرض اللي هيظهر)
    const s = promotionalSlides[(currentSlideIndex + 1) % promotionalSlides.length];
    autoPlayTimer = setTimeout(step, s ? getPromotionalInterval(s) : promoIntervalNow());
  };
  autoPlayTimer = setTimeout(step, promoIntervalNow());
}
function stopAutoPlay() {
  if (autoPlayTimer) { clearTimeout(autoPlayTimer); autoPlayTimer = null; }
}
// إيقاف مؤقت أثناء تفاعل المستخدم ثم استئناف هادئ
function promoPauseUser() {
  isUserInteracting = true;
  clearTimeout(resumeTimeout);
  resumeTimeout = setTimeout(() => { isUserInteracting = false; startAutoPlay(); }, 2500);
}

function promoOnItemClick(slide) {
  const linkedIds = Array.isArray(slide.linkedProductIds)
    ? slide.linkedProductIds.filter(Boolean).map(String)
    : (slide.linkedProductId ? [String(slide.linkedProductId)] : []);
  const linkedProducts = linkedIds.map(id => allProducts.find(p => String(p.id) === id)).filter(Boolean);
  if (linkedProducts.length > 0) {
    const targetCategory = slide.category || 'all';
    document.querySelectorAll('.category-chip').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.category === targetCategory);
    });
    currentCategory = targetCategory;
    targetProductId = null;
    targetProductIds = linkedProducts.map(p => String(p.id));
    isTargetingProduct = false;
    renderHomeProducts();
    setTimeout(() => { targetProductIds = []; }, 1200);
  } else {
    goToCategory(slide.category);
  }
}

function promoEnsureDots(section, wrapper) {
  let dots = document.getElementById('promoDots');
  if (!dots) {
    dots = document.createElement('div');
    dots.id = 'promoDots';
    dots.className = 'promo-dots';
    dots.setAttribute('role', 'tablist');
    dots.setAttribute('aria-label', 'تنقل بين العروض');
    wrapper.insertAdjacentElement('afterend', dots);
    dots.addEventListener('click', (e) => {
      const b = e.target.closest('.promo-dot'); if (!b) return;
      promoPauseUser();
      promoGoToSlide(Number(b.dataset.i));
    });
  }
  return dots;
}

function renderPromotionalCarousel(force) {
  const wrapper = promoWrapper();
  const section = document.getElementById('promoCarousel');
  const prevBtn = document.getElementById('promoCarouselPrev');
  const nextBtn = document.getElementById('promoCarouselNext');
  if (!wrapper || !section) return;

  if (promotionalSlides.length === 0) {
    // لا توجد عروض حصرية نشطة: أخفِ القسم بالكامل وأوقف المؤقت.
    section.classList.remove('active');
    stopAutoPlay();
    promoSig = '';
    return;
  }

  // مفيش تغيير فعلي في العروض أو في عدد الظاهر → لا نعيد الرسم ولا نرجع للأول.
  const sig = promoSignature();
  if (!force && sig === promoSig && wrapper.children.length) {
    section.classList.add('active');
    return;
  }
  promoSig = sig;

  const n = promotionalSlides.length;
  const staticMode = promoIsStatic();
  const keep = Math.min(Math.max(Number(currentSlideIndex) || 0, 0), n - 1);
  wrapper.innerHTML = '';
  wrapper.dataset.static = staticMode ? '1' : '0';
  wrapper.dataset.count = String(n);
  section.classList.toggle('promo-static', staticMode);
  promoRenderedMode = (staticMode ? 's' : 'l') + promoVisibleCount();
  stopAutoPlay();

  const copies = staticMode || n < 2 ? 1 : 3;
  for (let r = 0; r < copies; r++) {
    promotionalSlides.forEach((slide, index) => {
      const item = document.createElement('div');
      item.className = 'promo-carousel-item';
      item.dataset.slideIndex = String(index);
      if (r !== 1 && copies === 3) item.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.src = getSlideImageUrl(slide);
      img.alt = slide.title || 'عرض مميز';
      img.decoding = 'async';
      img.loading = (r === 1 || copies === 1) ? 'eager' : 'lazy';
      img.draggable = false;
      img.onerror = function () { this.onerror = null; this.src = 'https://via.placeholder.com/800x400/4A2C17/C9A96E?text=🏪+عرض+مميز'; };
      item.appendChild(img);
      item.addEventListener('click', () => promoOnItemClick(slide));
      wrapper.appendChild(item);
    });
  }
  section.classList.add('active');

  // النقاط
  const dots = promoEnsureDots(section, wrapper);
  dots.innerHTML = '';
  dots.style.display = (staticMode || n < 2) ? 'none' : '';
  if (!staticMode && n > 1) {
    promotionalSlides.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'promo-dot';
      b.dataset.i = String(i);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', 'العرض ' + (i + 1) + ' من ' + n);
      dots.appendChild(b);
    });
  }

  if (prevBtn && nextBtn) {
    prevBtn.onclick = () => manualScrollHelper(-1);
    nextBtn.onclick = () => manualScrollHelper(1);
  }

  currentSlideIndex = keep;
  if (staticMode || n < 2) { wrapper.scrollLeft = 0; return; }

  // نبدأ من العرض المحفوظ داخل النسخة الوسطى، بدون حركة.
  requestAnimationFrame(() => {
    wrapper.style.scrollSnapType = 'none';
    wrapper.style.scrollBehavior = 'auto';
    promoScrollToItem(n + keep, false);
    requestAnimationFrame(() => {
      wrapper.style.scrollSnapType = '';
      wrapper.style.scrollBehavior = '';
      promoUpdateDots();
      startAutoPlay();
    });
  });
}

// إعادة الرسم فقط لو تغيّر عدد العروض الظاهرة (حجم الشاشة)، مع حفظ العرض الحالي
let promoResizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(promoResizeT);
  promoResizeT = setTimeout(() => {
    if (!promotionalSlides.length) return;
    renderPromotionalCarousel();
  }, 250);
});
// الرجوع للتبويب: نكمل من مكاننا (بدون إعادة رسم)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (promotionalSlides.length > 1 && !promoIsStatic()) { promoNormalize(); startAutoPlay(); }
});

function setupCarouselInteractions() {
  const section = document.getElementById('promoCarousel');
  const wrapper = promoWrapper();
  if (!section || !wrapper || promoUiBound) return;
  promoUiBound = true;

  section.addEventListener('mouseenter', () => { stopAutoPlay(); isUserInteracting = true; clearTimeout(resumeTimeout); });
  section.addEventListener('mouseleave', () => {
    clearTimeout(resumeTimeout);
    resumeTimeout = setTimeout(() => { isUserInteracting = false; startAutoPlay(); }, 800);
  });
  section.addEventListener('touchstart', () => {
    promoTouching = true; stopAutoPlay(); isUserInteracting = true; clearTimeout(resumeTimeout);
  }, { passive: true });
  const endTouch = () => {
    promoTouching = false;
    clearTimeout(resumeTimeout);
    resumeTimeout = setTimeout(() => { isUserInteracting = false; startAutoPlay(); }, 2500);
  };
  section.addEventListener('touchend', endTouch, { passive: true });
  section.addEventListener('touchcancel', endTouch, { passive: true });
  wrapper.addEventListener('wheel', () => promoPauseUser(), { passive: true });

  const settle = () => {
    clearTimeout(promoSettleT);
    promoSettleT = setTimeout(() => { if (!promoTouching) promoNormalize(); }, 120);
  };
  wrapper.addEventListener('scroll', () => {
    if (!promoScrollRaf) promoScrollRaf = requestAnimationFrame(() => { promoScrollRaf = 0; promoUpdateDots(); });
    settle();
  }, { passive: true });
  if ('onscrollend' in window) wrapper.addEventListener('scrollend', () => { if (!promoTouching) promoNormalize(); });
}

