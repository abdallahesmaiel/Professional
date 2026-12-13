// ============================================================
// ===== Filter & Sort =====
// ============================================================
function getStoreCategoryKey(category) {
  const c = String(category || '').trim();
  if (c === 'بقالة' || c === 'مستلزمات شخصية') return 'مستلزمات شخصية';
  if (c === 'ألعاب و اكسسوارات' || c === 'العاب و اكسسوارات' || c === 'ألعاب وإكسسوارات') return 'ألعاب وإكسسوارات';
  return c;
}

function getStoreCategoryLabel(category) {
  const c = getStoreCategoryKey(category);
  return c === 'مستلزمات شخصية' ? 'البقالة' : (c || 'أجهزة شخصية');
}

function findCategoryFromSearch(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const aliases = [
    {key:'مستلزمات شخصية', terms:['بقالة','بقاله','مستلزمات شخصية','مستلزمات شخصيه','سوبر ماركت','سوبرماركت']},
    {key:'أجهزة كهربائية', terms:['أجهزة كهربائية','اجهزة كهربائية','أجهزة كهربائيه','اجهزة كهربائيه']},
    {key:'أجهزة شخصية', terms:['أجهزة شخصية','اجهزة شخصية','أجهزة شخصيه','اجهزة شخصيه']},
    {key:'عناية طبيعية', terms:['عناية طبيعية','عنايه طبيعيه']},
    {key:'ملابس', terms:['ملابس','ملابس رجالي','ملابس حريمي','ملابس اطفال']},
    {key:'ألعاب وإكسسوارات', terms:['العاب','ألعاب','اكسسوارات','إكسسوارات','العاب و اكسسوارات','ألعاب و اكسسوارات','ألعاب وإكسسوارات']}
  ];
  const hit=aliases.find(x=>x.terms.some(t=>q===t || (q.includes(t)&&t.length>=4)));
  return hit ? hit.key : null;
}

function normalizeStoreSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getProductSearchText(p) {
  return normalizeStoreSearchText([
    p.name, p.description, p.category, p.brand, p.manufacturer, p.model,
    p.barcode, p.sku, p.code
  ].filter(Boolean).join(' '));
}

function getSearchTokens(query) {
  return normalizeStoreSearchText(query).split(' ').filter(Boolean);
}

function tokenMatchesProduct(token, p, corpus) {
  if (corpus.includes(token)) return true;

  const genericCategoryMap = {
    'هاتف': ['أجهزة شخصية','هاتف','موبايل','جوال','تليفون'],
    'موبايل': ['أجهزة شخصية','هاتف','موبايل','جوال','تليفون'],
    'جوال': ['أجهزة شخصية','هاتف','موبايل','جوال','تليفون'],
    'تليفون': ['أجهزة شخصية','هاتف','موبايل','جوال','تليفون'],
    'لابتوب': ['أجهزة شخصية','كمبيوتر','لابتوب','حاسوب'],
    'كمبيوتر': ['أجهزة شخصية','كمبيوتر','لابتوب','حاسوب'],
    'العاب': ['ألعاب وإكسسوارات'],
    'ألعاب': ['ألعاب وإكسسوارات'],
    'اكسسوارات': ['ألعاب وإكسسوارات'],
    'إكسسوارات': ['ألعاب وإكسسوارات']
  };
  const aliases = genericCategoryMap[token];
  if (aliases) {
    const cat = getStoreCategoryKey(p.category || '');
    if (aliases.some(x => normalizeStoreSearchText(x) === normalizeStoreSearchText(cat) || corpus.includes(normalizeStoreSearchText(x)))) return true;
  }
  return false;
}

function getSearchMatches(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const normalized = normalizeStoreSearchText(q);
  const categoryFromSearch = findCategoryFromSearch(normalized);
  if (categoryFromSearch) {
    return allProducts.filter(p => getStoreCategoryKey(p.category || 'أجهزة شخصية') === categoryFromSearch);
  }

  // أرقام البحث تُعامل كجزء من الباركود: أثناء الكتابة، اعرض كل المنتجات
  // التي يبدأ باركودها بنفس الأرقام المكتوبة، حتى قبل اكتمال الـ 13 رقمًا.
  const barcode = normalizeStoreBarcode(q).toLowerCase();
  if (/^\d+$/.test(barcode) && barcode.length <= 13) {
    const barcodeMatches = allProducts.filter(p => {
      const productBarcode = normalizeStoreBarcode(p.barcode || '').toLowerCase();
      return productBarcode.startsWith(barcode);
    });
    if (barcodeMatches.length) return barcodeMatches;
    // لا نُسقط البحث الرقمي على الاسم إذا كان المستخدم يكتب باركودًا.
    return [];
  }

  const tokens = getSearchTokens(q);
  return allProducts.filter(p => {
    const corpus = getProductSearchText(p);
    return tokens.length > 0 && tokens.every(token => tokenMatchesProduct(token, p, corpus));
  });
}

// ترتيب الأنسب: الاسم أهم من الماركة والقسم والوصف، والمطابقة من أول الكلمة أقوى
function searchRelevanceScore(p, query) {
  const q = normalizeStoreSearchText(query);
  if (!q) return 0;
  const tokens = q.split(' ').filter(Boolean);
  const name = normalizeStoreSearchText(p.name || '');
  const nameWords = name.split(' ');
  const brand = normalizeStoreSearchText([p.brand, p.manufacturer, p.model].filter(Boolean).join(' '));
  const cat = normalizeStoreSearchText(getStoreCategoryLabel(p.category || ''));
  const desc = normalizeStoreSearchText(p.description || '');
  let score = 0;
  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 60;
  else if (name.includes(q)) score += 40;
  tokens.forEach(t => {
    if (nameWords.includes(t)) score += 12;
    else if (nameWords.some(w => w.startsWith(t))) score += 8;
    else if (name.includes(t)) score += 5;
    if (brand.includes(t)) score += 4;
    if (cat.includes(t)) score += 2;
    if (desc.includes(t)) score += 1;
  });
  if ((p.quantity ?? 1) > 0) score += 3;
  if ((p.rating?.count || 0) > 0) score += Math.min(3, (p.rating.average || 0) * 0.6);
  return score;
}

function facetDiscountPct(p) {
  const e = getEffectivePrice(p);
  return e.hasDiscount && e.basePrice > 0 ? Math.round((1 - e.finalPrice / e.basePrice) * 100) : 0;
}

// ===== هل تقصد؟ (تصحيح إملائي بسيط) =====
function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return dp[a.length][b.length];
}
function didYouMean(query) {
  const q = normalizeStoreSearchText(query);
  if (q.length < 3) return '';
  const words = new Map();
  allProducts.forEach(p => {
    String(p.name || '').split(/\s+/).forEach(w => { const n = normalizeStoreSearchText(w); if (n.length >= 3) words.set(n, w); });
    const c = getStoreCategoryLabel(p.category || ''); const nc = normalizeStoreSearchText(c); if (nc) words.set(nc, c);
  });
  const qTokens = q.split(/\s+/).filter(Boolean);
  const fixed = qTokens.map(t => {
    if (words.has(t) || t.length < 3) return t;
    let best = null, bd = 3;
    words.forEach((orig, n) => { const d = editDistance(t, n); if (d < bd && d <= (t.length >= 6 ? 2 : 1)) { bd = d; best = n; } });
    return best || t;
  });
  const out = fixed.join(' ');
  if (out === q) return '';
  const original = qTokens.map((t, i) => (words.get(fixed[i]) || fixed[i]));
  return getSearchMatches(out).length ? original.join(' ') : '';
}

// ===== سجل البحث للمدير (searchLogs): خفيف، ويتوقف تلقائياً لو القواعد ترفض الكتابة =====
let lastSearchLogAt = 0, lastLoggedQuery = '';
function logSearchQuery(q, n) {
  try {
    if (!database || String(q).length < 2 || /^\d+$/.test(q)) return;
    if (Date.now() < Number(localStorage.getItem('search_log_off_until') || 0)) return;
    if (Date.now() - lastSearchLogAt < 10000) return;
    if (q === lastLoggedQuery) return;
    lastLoggedQuery = q;
    lastSearchLogAt = Date.now();
    push(ref(database, 'searchLogs'), { q: String(q).slice(0, 60), n: Number(n) || 0, t: Date.now() })
      .catch(() => { try { localStorage.setItem('search_log_off_until', String(Date.now() + 24 * 3600 * 1000)); } catch (_) {} });
  } catch (_) {}
}

window.__facets = {
  state: () => ({ cats: [...storeFacets.cats], rating: storeFacets.rating, inStock: storeFacets.inStock, discount: storeFacets.discount, min: currentPriceMin, max: currentPriceMax, sort: currentSort }),
  activeCount: () => (storeFacets.cats.size ? 1 : 0) + (storeFacets.rating ? 1 : 0) + (storeFacets.inStock ? 1 : 0) + (storeFacets.discount ? 1 : 0) + ((currentPriceMin !== null || currentPriceMax !== null) ? 1 : 0),
  categories: () => {
    const m = new Map();
    allProducts.forEach(p => { const k = getStoreCategoryKey(p.category || 'أجهزة شخصية'); m.set(k, (m.get(k) || 0) + 1); });
    return [...m].map(([key, count]) => ({ key, label: getStoreCategoryLabel(key), count })).sort((a, b) => b.count - a.count);
  },
  priceBounds: () => { const v = allProducts.map(p => getEffectivePrice(p).finalPrice).filter(x => x > 0); return v.length ? [Math.floor(Math.min(...v)), Math.ceil(Math.max(...v))] : [0, 1000]; },
  preview: (t) => {
    const keep = { c: new Set(storeFacets.cats), r: storeFacets.rating, s: storeFacets.inStock, d: storeFacets.discount, mn: currentPriceMin, mx: currentPriceMax };
    storeFacets.cats = new Set(t.cats || []); storeFacets.rating = t.rating || 0; storeFacets.inStock = !!t.inStock; storeFacets.discount = t.discount || 0;
    currentPriceMin = t.min ?? null; currentPriceMax = t.max ?? null;
    let n = 0; try { n = getFilteredAndSortedProducts().length; } finally {
      storeFacets.cats = keep.c; storeFacets.rating = keep.r; storeFacets.inStock = keep.s; storeFacets.discount = keep.d; currentPriceMin = keep.mn; currentPriceMax = keep.mx;
    }
    return n;
  },
  apply: (t) => {
    storeFacets.cats = new Set(t.cats || []); storeFacets.rating = t.rating || 0; storeFacets.inStock = !!t.inStock; storeFacets.discount = t.discount || 0;
    currentPriceMin = (t.min === null || t.min === undefined || isNaN(t.min)) ? null : Number(t.min);
    currentPriceMax = (t.max === null || t.max === undefined || isNaN(t.max)) ? null : Number(t.max);
    if (storeFacets.cats.size) { currentCategory = 'all'; try { syncCategoryControls('all'); } catch (_) {} }
    const pm = document.getElementById('priceMin'), px = document.getElementById('priceMax');
    if (pm) pm.value = currentPriceMin ?? ''; if (px) px.value = currentPriceMax ?? '';
    homeVisibleLimit = 20;
    if (t.sort && t.sort !== currentSort) {
      const opt = document.querySelector('[data-select-id="sortSelect"] .pretty-select-option[data-value="' + t.sort + '"]');
      currentSort = t.sort;
      if (opt) opt.click();
    }
    if (document.getElementById('searchPage')?.classList.contains('active-page')) renderSearchPage(); else renderHomeProducts();
    const sp = document.getElementById('searchPageSortSelect'); if (sp && t.sort) sp.value = t.sort;
  },
  reset: () => window.__facets.apply({ cats: [], rating: 0, inStock: false, discount: 0, min: null, max: null, sort: currentSort }),
  didYouMean
};

function getFilteredAndSortedProducts() {
  let f = [...allProducts];

  if (currentCategory !== 'all') {
    const selected = getStoreCategoryKey(currentCategory);
    f = f.filter(p => getStoreCategoryKey(p.category || 'أجهزة شخصية') === selected);
  }

  if (currentSearchQuery) {
    const matches = getSearchMatches(currentSearchQuery);
    const ids = new Set(matches.map(p => String(p.id)));
    f = f.filter(p => ids.has(String(p.id)));
  }

  if (currentPriceMin !== null && !isNaN(currentPriceMin)) {
    f = f.filter(p => getEffectivePrice(p).finalPrice >= currentPriceMin);
  }
  if (currentPriceMax !== null && !isNaN(currentPriceMax)) {
    f = f.filter(p => getEffectivePrice(p).finalPrice <= currentPriceMax);
  }

  // ===== فلاتر متقدمة (Facets) =====
  if (storeFacets.cats.size) f = f.filter(p => storeFacets.cats.has(getStoreCategoryKey(p.category || 'أجهزة شخصية')));
  if (storeFacets.rating) f = f.filter(p => (p.rating?.count || 0) > 0 && (p.rating?.average || 0) >= storeFacets.rating);
  if (storeFacets.inStock) f = f.filter(p => (p.quantity ?? 1) > 0);
  if (storeFacets.discount) f = f.filter(p => facetDiscountPct(p) >= storeFacets.discount);

  switch (currentSort) {
    case 'relevance': {
      if (currentSearchQuery) {
        const sc = new Map(f.map(p => [String(p.id), searchRelevanceScore(p, currentSearchQuery)]));
        f.sort((a,b) => (sc.get(String(b.id)) - sc.get(String(a.id))) || (b.createdAt||0) - (a.createdAt||0));
      } else f.sort((a,b) => (b.createdAt||0) - (a.createdAt||0));
      break;
    }
    case 'discount': f.sort((a,b) => facetDiscountPct(b) - facetDiscountPct(a) || (b.createdAt||0) - (a.createdAt||0)); break;
    case 'rating': f.sort((a,b) => ((b.rating?.average||0) - (a.rating?.average||0)) || ((b.rating?.count||0) - (a.rating?.count||0))); break;
    case 'newest': f.sort((a,b) => (b.createdAt||0) - (a.createdAt||0)); break;
    case 'oldest': f.sort((a,b) => (a.createdAt||0) - (b.createdAt||0)); break;
    case 'price-asc': f.sort((a,b) => getEffectivePrice(a).finalPrice - getEffectivePrice(b).finalPrice); break;
    case 'price-desc': f.sort((a,b) => getEffectivePrice(b).finalPrice - getEffectivePrice(a).finalPrice); break;
    case 'name-asc': f.sort((a,b) => (a.name||'').localeCompare(b.name||'','ar')); break;
    default: f.sort((a,b) => (b.createdAt||0) - (a.createdAt||0));
  }
  return f;
}

// ============================================================
// ===== Render Home Products =====
// ============================================================
var homeAppendFrom = 0; // var لتفادي خطأ الاستدعاء المبكر
function renderHomeProducts() {
  const g = $('#productsContainer');
  const rc = $('#resultsCount');
  if (!g) return;
  
  let f = getFilteredAndSortedProducts();
  
  // أثناء البحث لا نغيّر ترتيب الشبكة ولا نعزل المنتج المطابق؛
  // الإطار الذهبي فقط هو الذي يوضح النتيجة.
  if (!currentSearchQuery) {
    if (Array.isArray(targetProductIds) && targetProductIds.length > 0) {
      const linked = targetProductIds
        .map(id => allProducts.find(p => String(p.id) === String(id)))
        .filter(Boolean);
      if (linked.length > 0) {
        const linkedIds = new Set(linked.map(p => String(p.id)));
        f = [...linked, ...f.filter(p => !linkedIds.has(String(p.id)))];
      }
    } else if (targetProductId) {
      const targetProduct = allProducts.find(p => p.id === targetProductId);
      if (targetProduct && (targetProduct.category === currentCategory || currentCategory === 'all')) {
        f = f.filter(p => p.id !== targetProductId);
        f.unshift(targetProduct);
      }
    }
  }
  
  const totalMatches = f.length;
  const visibleProducts = f.slice(0, homeVisibleLimit);
  if (rc) rc.textContent = `${totalMatches} منتج`;
  
  if (allProducts.length === 0) { 
    g.innerHTML = '<div class="loading-spinner" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i> جاري تحميل المنتجات...</div>'; 
    return; 
  }
  
  if (f.length === 0) { 
    g.innerHTML = `
      <div class="search-no-results">
        <span class="icon">🔍</span>
        <h3>لا توجد نتائج</h3>
        <button type="button" class="btn btn-outline" id="noResultsResetBtn">إعادة ضبط</button>
      </div>
    `; 
    document.getElementById('noResultsResetBtn')?.addEventListener('click', e=>{
      e.preventDefault();
      window.resetAllFilters();
    });
    return; 
  }
  
  let cardsArr = visibleProducts.map(p => {
    const av = (p.quantity || 0) > 0;
    const img = getThumbnailUrl(p.image, 400);
    const hi = p.image && p.image.length > 0;
    const pi = getEffectivePrice(p);
    const cn = p.category || 'أجهزة شخصية';
    const ci = CATEGORIES.find(c => c.id === cn)?.icon || 'fa-box';
    const inWishlist = wishlist.includes(p.id);
    const rating = p.rating || { average: 0, count: 0 };
    const stars = '★'.repeat(Math.round(rating.average)) + '☆'.repeat(5 - Math.round(rating.average));
    
    let ph = pi.hasDiscount 
      ? `<div class="price-container">
          <span class="original-price">${pi.basePrice.toFixed(2)} ج</span>
          <span class="discounted-price">${pi.finalPrice.toFixed(2)} <small>ج</small></span>
          <span class="discount-label">🏷️ ${pi.discountLabel}</span>
        </div>` 
      : `<span class="price">${pi.basePrice.toFixed(2)} <small>ج</small></span>`;
    
    const isHighlighted = (targetProductId && String(p.id) === String(targetProductId))
      || (Array.isArray(targetProductIds) && targetProductIds.some(id => String(id) === String(p.id)));
    const highlightClass = isHighlighted ? 'highlighted-product' : '';
    
    return `
      <div class="product-card ${highlightClass}" id="product-${p.id}" data-card-id="${p.id}" 
        style="${isHighlighted ? 'border-color: var(--accent); box-shadow: 0 0 0 4px rgba(201,169,110,0.4), 0 8px 28px rgba(201,169,110,0.2); transition: all 0.5s ease;' : ''}">
        <button class="wishlist-btn ${inWishlist ? 'active' : ''}" data-wishlist-id="${p.id}">
          <i class="fa-${inWishlist ? 'solid' : 'regular'} fa-heart"></i>
        </button>
        <div class="product-img-wrap" onclick="window.openProductDetail('${p.id}')">
          ${hi ? `<img src="${img}" width="200" height="200" alt="${escapeStoreHtml(p.name || '')}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">` : ''}
          <i class="fas ${p.icon || 'fa-box'} product-img-placeholder" style="${hi ? 'display:none;' : ''}"></i>
          ${pi.hasDiscount ? `<span class="discount-badge"><i class="fa-solid fa-tag"></i> ${pi.discountLabel}</span>` : ''}

          <span class="category-badge"><i class="fa-solid ${ci}"></i> ${getStoreCategoryLabel(cn)}</span>
        </div>
        <div class="product-info">
          <div class="product-name">${escapeStoreHtml(p.name || '')}</div>
          <div class="product-meta"><div class="product-rating"><span class="stars">${stars}</span> (${rating.count})</div><button type="button" class="compare-btn-mini" title="مقارنة" aria-label="مقارنة" data-compare-id="${p.id}"><i class="fa-solid fa-scale-balanced"></i><span>قارن</span></button></div>
          <div class="product-desc">${escapeStoreHtml(p.description || '')}</div>
          ${(() => {
            const qty = Number(p.quantity ?? 0);
            const status = qty <= 0
              ? { cls: 'stock-out', text: '✗ نفذ' }
              : qty <= 5
                ? { cls: 'stock-low', text: '🔥 متبقي ' + qty + ' فقط' }
                : { cls: 'stock-available', text: '✓ متوفر' };
            return `<div class="stock-badge ${status.cls}">${status.text}</div>`;
          })()}
          <div class="price-row">
            ${ph}
            <button class="add-btn" ${!av ? 'disabled' : ''} data-add-id="${p.id}">
              <i class="fa-solid fa-cart-plus"></i> أضف للسلة
            </button>
          </div>
        </div>
      </div>
    `;
  });
  
  // وضع الإضافة فقط: نُبقي البطاقات الحالية كما هي ونضيف الجديدة بعدها
  const appendFrom = homeAppendFrom; homeAppendFrom = 0;
  const existingCards = g.querySelectorAll(':scope > .product-card');
  const canAppend = appendFrom > 0
    && existingCards.length === appendFrom
    && cardsArr.length > appendFrom
    && existingCards[appendFrom - 1].id === 'product-' + visibleProducts[appendFrom - 1].id;
  let bindRoot = g;
  if (canAppend) {
    const tmp = document.createElement('div');
    tmp.innerHTML = cardsArr.slice(appendFrom).join('');
    bindRoot = document.createDocumentFragment();
    while (tmp.firstChild) bindRoot.appendChild(tmp.firstChild);
    const newNodes = [...bindRoot.querySelectorAll('.product-card')];
    g.appendChild(bindRoot);
    bindRoot = { querySelectorAll: sel => newNodes.flatMap(n => [...n.querySelectorAll(sel)]) };
  } else {
    g.innerHTML = cardsArr.join('');
  }

  const moreWrap=document.getElementById('loadMoreWrap');
  const moreBtn=document.getElementById('loadMoreBtn');
  const moreCount=document.getElementById('loadMoreCount');
  const hasMore=totalMatches>homeVisibleLimit;
  if(moreWrap) moreWrap.hidden=!hasMore;
  if(moreBtn) moreBtn.disabled=!hasMore;
  if(moreCount) moreCount.textContent=hasMore?`عرض ${visibleProducts.length} من ${totalMatches} منتج`:'';

  bindRoot.querySelectorAll('[data-add-id]').forEach(b => 
    b.addEventListener('click', () => addToCart(b.getAttribute('data-add-id')))
  );
  bindRoot.querySelectorAll('[data-wishlist-id]').forEach(b => 
    b.addEventListener('click', () => toggleWishlist(b.getAttribute('data-wishlist-id')))
  );
  bindRoot.querySelectorAll('[data-compare-id]').forEach(b => 
    b.addEventListener('click', (e) => {
      e.stopPropagation(); 
      toggleCompare(b.getAttribute('data-compare-id'));
    })
  );
  
  const activeTargetIds = Array.isArray(targetProductIds) && targetProductIds.length
    ? targetProductIds.map(String)
    : (targetProductId ? [String(targetProductId)] : []);

  if (activeTargetIds.length > 0 && !isTargetingProduct) {
    isTargetingProduct = true;
    setTimeout(() => {
      const targetElement = activeTargetIds
        .map(id => document.getElementById(`product-${id}`))
        .find(Boolean);

      if (targetElement) {
        // Keep the selected product fully visible below the fixed header.
        // Store the exact resulting position so later page navigation can restore it.
        const headerOffset = Math.max(72, document.querySelector('header')?.getBoundingClientRect().height || 0) + 12;
        const targetTop = window.scrollY + targetElement.getBoundingClientRect().top - headerOffset;
        const finalTop = Math.max(0, targetTop);
        window.scrollTo({ top: finalTop, behavior: 'smooth' });
        setHomeProductRestoreAnchor(targetElement.id.replace(/^product-/, ''), finalTop);
      }

      setTimeout(() => {
        if (targetProductId) targetProductId = null;
        targetProductIds = [];
        isTargetingProduct = false;
        captureHomeRestoreState();
      }, 5000);
    }, 250);
  } else if (activeTargetIds.length === 0) {
    isTargetingProduct = false;
  }
}

// ============================================================
// ===== Add to Cart =====
// ============================================================
function addToCart(pid) {
  const p = allProducts.find(x => x.id === pid);
  if (p && p.needsDetails === true && (p.quantity || 0) > 0) {
    // المنتج يحتاج تفاصيل (رقم / لون ...) فنطلبها من العميل أولًا
    return askProductDetails(p).then(note => (note === null ? false : addToCartCore(pid, note)));
  }
  return addToCartCore(pid, '');
}

function productQtyInCart(pid, exceptIdx = -1) {
  return cartItems.reduce((s, i, k) => s + (i.productId === pid && k !== exceptIdx ? (i.quantity || 0) : 0), 0);
}

function addToCartCore(pid, note = '') {
  const p = allProducts.find(x => x.id === pid);
  if (!p) { 
    NotificationSystem.error('المنتج غير موجود'); 
    return false; 
  }
  if ((p.quantity || 0) < 1) { 
    NotificationSystem.warning(`"${p.name}" غير متوفر`); 
    return false; 
  }
  note = String(note || '').trim().slice(0, 120);
  const pi = getEffectivePrice(p);
  // نفس المنتج بتفاصيل مختلفة (رقم 1 / رقم 5) يكون سطرًا مستقلًا في السلة
  const ei = cartItems.findIndex(i => i.productId === pid && String(i.note || '') === note);
  const label = note ? ` (${note})` : '';
  
  if (productQtyInCart(pid) >= (p.quantity || 0)) {
    NotificationSystem.warning(`الحد الأقصى لـ"${p.name}"`);
    return false;
  }
  if (ei >= 0) {
    const item = cartItems[ei];
    item.quantity = (item.quantity || 0) + 1;
    item.originalPrice = pi.basePrice;
    item.finalPrice = pi.finalPrice;
    item.hasDiscount = pi.hasDiscount;
    item.discountLabel = pi.discountLabel;
    saveCart();
    NotificationSystem.success(`تمت زيادة "${p.name}"${label}`);
  } else {
    cartItems.push({
      productId: p.id,
      name: p.name,
      originalPrice: pi.basePrice,
      finalPrice: pi.finalPrice,
      price: pi.finalPrice,
      hasDiscount: pi.hasDiscount,
      discountLabel: pi.discountLabel,
      image: p.image || '',
      icon: p.icon || 'fa-box',
      quantity: 1,
      maxQty: p.quantity || 99,
      ...(note ? { note } : {}),
      ...(p.needsDetails === true ? { detailsLabel: p.detailsLabel || '', detailsOptions: Array.isArray(p.detailsOptions) ? p.detailsOptions : [] } : {})
    });
    saveCart();
    NotificationSystem.success(`تمت إضافة "${p.name}"${label}`);
  }
  if ($('#cartPage')?.classList.contains('active-page')) renderCartPage();
  return true;
}

// نافذة جميلة تطلب من العميل تفاصيل المنتج. تُرجع النص أو null عند الإلغاء.
function askProductDetails(p, current = '') {
  return new Promise(resolve => {
    const label = String(p.detailsLabel || 'اكتب التفاصيل المطلوبة (مثال: الرقم أو اللون)');
    const options = Array.isArray(p.detailsOptions) ? p.detailsOptions.filter(Boolean) : [];
    const ov = document.createElement('div');
    ov.className = 'pd-overlay';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `
      <div class="pd-box">
        <div class="pd-icon"><i class="fa-solid fa-pen-to-square"></i></div>
        <div class="pd-title">تفاصيل طلبك</div>
        <div class="pd-prod">${escapeStoreHtml(p.name || '')}</div>
        <label class="pd-label" for="pdInput">${escapeStoreHtml(label)}</label>
        ${options.length ? `<div class="pd-chips">${options.map(o => `<button type="button" class="pd-chip" data-v="${escapeStoreHtml(o)}">${escapeStoreHtml(o)}</button>`).join('')}</div>` : ''}
        <input id="pdInput" class="pd-input" type="text" maxlength="120" autocomplete="off" placeholder="${options.length ? 'أو اكتب تفاصيل أخرى...' : 'اكتب هنا...'}">
        <div class="pd-error" id="pdError"></div>
        <div class="pd-actions">
          <button type="button" class="pd-ok"><i class="fa-solid fa-cart-plus"></i> ${current ? 'حفظ التفاصيل' : 'إضافة للسلة'}</button>
          <button type="button" class="pd-cancel">إلغاء</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    const input = ov.querySelector('#pdInput');
    const err = ov.querySelector('#pdError');
    input.value = current || '';
    const sync = () => ov.querySelectorAll('.pd-chip').forEach(c => c.classList.toggle('on', c.dataset.v === input.value.trim()));
    sync();
    ov.querySelectorAll('.pd-chip').forEach(c => c.addEventListener('click', () => { input.value = c.dataset.v; err.textContent = ''; sync(); input.focus(); }));
    input.addEventListener('input', () => { err.textContent = ''; sync(); });
    let done = false;
    const close = v => {
      if (done) return; done = true;
      document.removeEventListener('keydown', onKey, true);
      ov.classList.remove('show'); setTimeout(() => ov.remove(), 220);
      resolve(v);
    };
    const submit = () => {
      const v = input.value.trim();
      if (!v) { err.textContent = '⚠️ من فضلك اكتب التفاصيل المطلوبة أولاً'; input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
      close(v);
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); }
      else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); submit(); }
    };
    document.addEventListener('keydown', onKey, true);
    ov.querySelector('.pd-ok').addEventListener('click', submit);
    ov.querySelector('.pd-cancel').addEventListener('click', () => close(null));
    ov.addEventListener('click', e => { if (e.target === ov) close(null); });
    setTimeout(() => input.focus(), 120);
  });
}

// ============================================================
// ===== Wishlist =====
// ============================================================
function toggleWishlist(pid) {
  const idx = wishlist.indexOf(pid);
  if (idx >= 0) { 
    wishlist.splice(idx, 1); 
    NotificationSystem.info('تمت الإزالة من المفضلة'); 
  } else { 
    wishlist.push(pid); 
    NotificationSystem.success('تمت الإضافة إلى المفضلة'); 
  }
  saveWishlist();
  const __inList = wishlist.includes(pid);
  const __onList = document.getElementById('wishlistPage')?.classList.contains('active-page');
  const __onDeals = document.getElementById('dealsPage')?.classList.contains('active-page');
  if (!__onList && !__onDeals) {
    document.querySelectorAll('.wishlist-btn[data-wishlist-id]').forEach(b => {
      if (String(b.getAttribute('data-wishlist-id')) !== String(pid)) return;
      b.classList.toggle('active', __inList);
      b.setAttribute('aria-pressed', __inList ? 'true' : 'false');
      b.setAttribute('aria-label', __inList ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
      const ic = b.querySelector('i');
      if (ic) { ic.classList.toggle('fa-solid', __inList); ic.classList.toggle('fa-regular', !__inList); }
    });
    return;
  }
  if (document.getElementById('dealsPage')?.classList.contains('active-page')) {
    renderDealsPage();
  } else if (document.getElementById('searchPage')?.classList.contains('active-page')) {
    renderSearchPage();
  } else if (document.getElementById('wishlistPage')?.classList.contains('active-page')) {
    renderWishlistPage();
  } else {
    renderHomeProducts();
  }
}

// ============================================================
// ===== Setup Categories & Filters =====
// ============================================================
function syncCategoryControls(value) {
  currentCategory=value||'all';
  const a=document.getElementById('categorySelect');
  const b=document.getElementById('sortCategorySelect');
  if(a) a.value=currentCategory;
  if(b) b.value=currentCategory;
}

function setupPrettySelects(){
  document.querySelectorAll('.pretty-select-wrap').forEach(w=>{
    if(w.dataset.prettyReady==='1') return;
    const native=w.querySelector('.pretty-select-native'), trigger=w.querySelector('.pretty-select-trigger'), valueEl=w.querySelector('.pretty-select-value'), options=[...w.querySelectorAll('.pretty-select-option')];
    if(!native||!trigger||!valueEl||!options.length) return;
    const sync=()=>{const val=native.value,opt=options.find(x=>x.dataset.value===val)||options[0];options.forEach(x=>x.classList.toggle('active',x===opt));valueEl.textContent=opt.textContent.replace(/✓/g,'').trim();};
    trigger.addEventListener('click',e=>{e.stopPropagation();document.querySelectorAll('.pretty-select-wrap.open').forEach(x=>{if(x!==w)x.classList.remove('open')});w.classList.toggle('open');trigger.setAttribute('aria-expanded',w.classList.contains('open')?'true':'false');});
    options.forEach(opt=>opt.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();native.value=opt.dataset.value;native.dispatchEvent(new Event('change',{bubbles:true}));sync();w.classList.remove('open');trigger.setAttribute('aria-expanded','false');}));
    native.addEventListener('change',sync); sync(); w.dataset.prettyReady='1';
  });
  if(!window.__prettySelectOutside){document.addEventListener('click',()=>document.querySelectorAll('.pretty-select-wrap.open').forEach(w=>w.classList.remove('open')));window.__prettySelectOutside=true;}
}

function setupCategoriesAndFilters() {
  const categoryHandler=value=>{
    syncCategoryControls(value);
    homeVisibleLimit=20;
    targetProductId=null;
    isTargetingProduct=false;
    renderHomeProducts();
  };
  $('#categorySelect')?.addEventListener('change',e=>categoryHandler(e.target.value));
  $('#sortCategorySelect')?.addEventListener('change',e=>categoryHandler(e.target.value));
  $('#sortSelect')?.addEventListener('change',function(){
    currentSort=this.value;
    homeVisibleLimit=20;
    renderHomeProducts();
  });
  $('#applyPriceFilter')?.addEventListener('click',()=>{
    const mn=$('#priceMin')?.value, mx=$('#priceMax')?.value;
    currentPriceMin=mn!==''&&!isNaN(parseFloat(mn))?parseFloat(mn):null;
    currentPriceMax=mx!==''&&!isNaN(parseFloat(mx))?parseFloat(mx):null;
    if(currentPriceMin!==null&&currentPriceMax!==null&&currentPriceMin>currentPriceMax){
      NotificationSystem.warning('السعر الأدنى أكبر من الأعلى');return;
    }
    homeVisibleLimit=20;
    targetProductId=null;isTargetingProduct=false;
    renderHomeProducts();
  });
  $('#resetFilters')?.addEventListener('click',resetAllFilters);
  $('#loadMoreBtn')?.addEventListener('click',()=>{
    // إضافة المنتجات الجديدة فقط بعد آخر منتج ظاهر دون إعادة بناء الشبكة (بلا اهتزاز ولا قفز)
    homeAppendFrom=document.querySelectorAll('#productsContainer > .product-card').length;
    homeVisibleLimit+=20;
    targetProductId=null;targetProductIds=[];isTargetingProduct=false;
    renderHomeProducts();
  });
}

window.resetAllFilters = function() {
  storeFacets.cats.clear(); storeFacets.rating = 0; storeFacets.inStock = false; storeFacets.discount = 0;
  currentCategory='all';
  currentSort='newest';
  currentPriceMin=null;
  currentPriceMax=null;
  currentSearchQuery='';
  homeVisibleLimit=20;
  isSearchResultsMode=false;
  targetProductId=null;
  targetProductIds=[];
  isTargetingProduct=false;
  syncCategoryControls('all');
  const ss=$('#sortSelect');
  if(ss) ss.value='newest';
  document.querySelectorAll('.pretty-select-wrap').forEach(w=>{
    const native=w.querySelector('.pretty-select-native');
    const valueEl=w.querySelector('.pretty-select-value');
    const options=[...w.querySelectorAll('.pretty-select-option')];
    if(!native || !valueEl || !options.length) return;
    const opt=options.find(x=>x.dataset.value===native.value)||options[0];
    options.forEach(x=>x.classList.toggle('active',x===opt));
    if(opt) valueEl.textContent=opt.textContent.replace(/✓/g,'').trim();
  });

  const pm=$('#priceMin'), px=$('#priceMax'); if(pm) pm.value=''; if(px) px.value='';
  const si=$('#searchInput'); if(si) si.value='';
  const sc=$('#searchClear'); if(sc) sc.classList.remove('visible');
  setBarcodeSearchStatus('');
  updateSearchResultsMode(false);
  renderSearchSuggestions('');
  renderSearchSuggestions('','searchPageSuggestions');
  renderHomeProducts();
};



/* الضغط على أي حتة في الكارت يفتح المنتج، مش الصورة بس */
(function () {
  if (window.__cardTapBound) return;
  window.__cardTapBound = true;
  document.addEventListener('click', function (e) {
    var card = e.target && e.target.closest ? e.target.closest('.product-card') : null;
    if (!card) return;
    if (e.target.closest('.product-img-wrap, .add-btn, .wishlist-btn, .compare-btn-mini, button, a, input, select')) return;
    var id = card.getAttribute('data-card-id');
    if (id && typeof window.openProductDetail === 'function') {
      e.preventDefault();
      window.openProductDetail(id);
    }
  }, false);
})();
