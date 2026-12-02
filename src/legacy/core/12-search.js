// ============================================================
// ===== Search =====
// ============================================================
function updateSearchResultsMode(active){
  isSearchResultsMode=!!active;
  const heading=document.getElementById('searchResultsHeading');
  const title=document.getElementById('searchResultsTitle');
  if(heading) heading.hidden=!active;
  if(title) title.textContent=currentSearchQuery?`نتائج البحث عن «${currentSearchQuery}»`:'نتائج البحث';
  document.body.classList.toggle('search-results-mode',!!active);
  document.getElementById('homePage')?.classList.toggle('is-search-results',!!active);
}

function closeSearchSuggestions(blur){
  clearTimeout(sugDebounceT);
  ['searchSuggestions','searchPageSuggestions'].forEach(id=>{
    const b=document.getElementById(id);
    if(b){ b.hidden=true; b.innerHTML=''; b.classList.remove('is-history'); }
  });
  if(blur){
    ['searchInput','searchPageInput'].forEach(id=>{
      const i=document.getElementById(id);
      if(i && document.activeElement===i) i.blur();
    });
  }
}
window.closeSearchSuggestions=closeSearchSuggestions;

function renderSearchSuggestions(query, targetId='searchSuggestions') {
  const box=document.getElementById(targetId);
  if(!box) return;
  const q=String(query||'').trim();
  if(!q){
    const inpEl=document.getElementById('searchInput');
    if(targetId==='searchSuggestions' && inpEl && document.activeElement===inpEl){ renderSearchHistory(box); return; }
    box.hidden=true;
    box.innerHTML='';
    box.classList.remove('is-history');
    return;
  }
  box.classList.remove('is-history');

  const normalized=normalizeStoreSearchText(q);
  const category=findCategoryFromSearch(normalized);
  const matches=getSearchMatches(q);
  const preview=matches.slice(0,5);
  let html='';

  if(category){
    html+=`<button type="button" class="search-suggestion-category" data-search-category="${escapeStoreHtml(category)}">
      <span class="suggestion-icon"><i class="fa-solid fa-layer-group"></i></span>
      <span><strong>عرض قسم ${escapeStoreHtml(getStoreCategoryLabel(category))}</strong><small>${matches.length} منتج مطابق</small></span>
      <i class="fa-solid fa-arrow-left"></i>
    </button>`;
  }

  preview.forEach(p=>{
    const img=getThumbnailUrl(p.image,120);
    const pi=getEffectivePrice(p);
    const hasImg=!!p.image;
    html+=`<button type="button" class="search-suggestion-item" data-search-product="${escapeStoreHtml(String(p.id))}">
      <span class="suggestion-thumb">${hasImg?`<img loading="lazy" decoding="async" src="${img}" alt="${escapeStoreHtml(p.name||'')}">`:`<i class="fas ${p.icon||'fa-box'}"></i>`}</span>
      <span class="suggestion-info"><strong>${escapeStoreHtml(p.name||'منتج')}</strong><small>${escapeStoreHtml(getStoreCategoryLabel(p.category||''))} • ${pi.finalPrice.toFixed(2)} ج</small></span>
      <i class="fa-solid fa-chevron-left suggestion-arrow"></i>
    </button>`;
  });

  if(matches.length>preview.length){
    html+=`<button type="button" class="search-suggestion-all" data-search-all="1">
      <span>عرض كل النتائج (${matches.length})</span><i class="fa-solid fa-arrow-left"></i>
    </button>`;
  }

  if(!html){
    const dym=didYouMean(q);
    html=`<div class="search-suggestion-empty"><i class="fa-solid fa-magnifying-glass"></i><span>لا توجد نتائج مطابقة</span></div>`;
    if(dym) html+=`<button type="button" class="search-suggestion-item search-dym" data-dym="${escapeStoreHtml(dym)}"><span class="suggestion-info"><strong>هل تقصد: ${escapeStoreHtml(dym)}؟</strong><small>اضغط لعرض النتائج</small></span><i class="fa-solid fa-chevron-left suggestion-arrow"></i></button>`;
  }

  box.innerHTML=html;
  box.hidden=false;

  box.querySelector('[data-dym]')?.addEventListener('click',(ev)=>{
    const v=ev.currentTarget.dataset.dym; const i=document.getElementById('searchInput'); if(i) i.value=v; saveSearchHistory(v); openSearchResultsPage(v);
  });
  box.querySelector('[data-search-category]')?.addEventListener('click',()=>{
    openSearchResultsPage(q);
  });
  box.querySelectorAll('[data-search-product]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const p=allProducts.find(x=>String(x.id)===String(btn.dataset.searchProduct));
      closeSearchSuggestions(true);
      if(p) showSingleSearchResult(p);
    });
  });
  box.querySelector('[data-search-all]')?.addEventListener('click',()=>openSearchResultsPage(q));
}

function activateStoreSearch(query){
  currentSearchQuery=String(query||'').trim();
  homeVisibleLimit=20;
  targetProductId=null;
  targetProductIds=[];
  isTargetingProduct=false;
  updateSearchResultsMode(!!currentSearchQuery);
  if($('#homePage')?.classList.contains('active-page')) renderHomeProducts();
}

function showSingleSearchResult(product){
  currentSearchQuery='';
  isSearchResultsMode=false;
  updateSearchResultsMode(false);
  currentCategory='all';
  currentPriceMin=null;
  currentPriceMax=null;
  currentSort='newest';
  homeVisibleLimit=20;
  targetProductId=product?.id || null;
  targetProductIds=product ? [product.id] : [];
  isTargetingProduct=false;
  syncCategoryControls('all');
  const ss=document.getElementById('sortSelect'); if(ss) ss.value='newest';
  const pm=document.getElementById('priceMin'),px=document.getElementById('priceMax');
  if(pm) pm.value=''; if(px) px.value='';
  const inp=document.getElementById('searchInput'),clr=document.getElementById('searchClear');
  if(inp) inp.value='';
  if(clr) clr.classList.remove('visible');
  closeSearchSuggestions(true);
  switchPage('home');
  if(document.getElementById('homePage')?.classList.contains('active-page')) renderHomeProducts();
  setTimeout(()=>{
    const el=document.getElementById(`product-${product?.id}`);
    if(el){
      const headerOffset=Math.max(72,document.querySelector('header')?.getBoundingClientRect().height||0)+12;
      const top=Math.max(0,window.scrollY+el.getBoundingClientRect().top-headerOffset);
      window.scrollTo({top,behavior:'smooth'});
      setHomeProductRestoreAnchor(product?.id, top);
      setTimeout(() => captureHomeRestoreState(), 850);
    }
  },260);
}

function openSearchResultsPage(query){
  const q=String(query||'').trim();
  if(!q) return;
  closeSearchSuggestions(true);

  const matches=getSearchMatches(q);
  const categoryFromSearch=findCategoryFromSearch(normalizeStoreSearchText(q));

  // البحث عن قسم (مثل "بقالة") يفتح صفحة القسم كاملة، بنفس ترتيب المتجر
  // وليس نتيجة واحدة أو شبكة معزولة.
  if(categoryFromSearch){
    currentSearchQuery='';
    currentCategory=categoryFromSearch;
  } else if(matches.length===1){
    // البحث عن منتج محدد فقط يبقي سلوك التمييز الحالي.
    showSingleSearchResult(matches[0]);
    return;
  } else {
    // البحث عن اسم/ماركة (مثل Samsung) يعرض جميع المنتجات المطابقة.
    currentSearchQuery=q;
    currentCategory='all';
    currentSort='relevance';
  }

  homeVisibleLimit=20;
  targetProductId=null;
  targetProductIds=[];
  isTargetingProduct=false;
  updateSearchResultsMode(false);
  populateSearchPageControls();
  switchPage('search');
  renderSearchPage();
}

function syncSearchPageControls(){
  const cat=document.getElementById('searchPageCategorySelect');
  const sort=document.getElementById('searchPageSortSelect');
  const mn=document.getElementById('searchPagePriceMin');
  const mx=document.getElementById('searchPagePriceMax');
  if(cat) cat.value=currentCategory;
  if(sort){
    sort.value=currentSort;
    const w=sort.closest('.pretty-select-wrap');
    if(w){
      const opts=[...w.querySelectorAll('.pretty-select-option')];
      const o=opts.find(x=>x.dataset.value===sort.value)||opts[0];
      const v=w.querySelector('.pretty-select-value');
      opts.forEach(x=>x.classList.toggle('active',x===o));
      if(o&&v) v.textContent=o.textContent.replace(/✓/g,'').trim();
    }
  }
  if(mn) mn.value=currentPriceMin ?? '';
  if(mx) mx.value=currentPriceMax ?? '';
}

function populateSearchPageControls(){
  // القوائم الأساسية موجودة كـ <select> HTML لتستفيد من CSS الأصلي
  // ولا يتم إنشاء قائمة بديلة من JavaScript.
  syncSearchPageControls();
}

function renderSearchChips(){
  const box=document.getElementById('searchPageChips');
  if(!box) return;
  const chips=[
    {k:'inStock',label:'متوفر فقط',on:storeFacets.inStock},
    {k:'discount',label:'عليه خصم',on:storeFacets.discount>0},
    {k:'rating',label:'تقييم ٤ فأكثر',on:storeFacets.rating>=4}
  ];
  box.innerHTML=chips.map(c=>`<button type="button" class="sp-chip${c.on?' active':''}" data-chip="${c.k}" aria-pressed="${c.on}">${c.label}</button>`).join('');
}

function renderSearchPage(){
  const container=document.getElementById('searchPageProductsContainer');
  if(!container) return;
  populateSearchPageControls();

  // صفحة نتائج البحث لا تحتاج اختيار قسم مرة أخرى؛ القسم/الاسم الذي بحث عنه العميل
  // هو بالفعل سبب فتح هذه الصفحة. نُبقي فقط الترتيب والسعر كأدوات إضافية.
  const filterBar=document.getElementById('searchPageFilterBar');
  const categoryGroup=filterBar?.querySelector('.filter-group:first-child');
  if(categoryGroup) categoryGroup.style.display='none';

  const title=document.getElementById('searchPageTitle');
  const subtitle=document.getElementById('searchPageSubtitle');
  const hint=document.getElementById('searchPageResultHint');
  const input=document.getElementById('searchPageInput');
  const matches=getFilteredAndSortedProducts();
  const total=matches.length;
  const visible=matches.slice(0,homeVisibleLimit);
  const searchLabel=currentSearchQuery || (currentCategory!=='all' ? getStoreCategoryLabel(currentCategory) : '');

  if(input && currentSearchQuery && input.value!==currentSearchQuery) input.value=currentSearchQuery;
  if(title) title.textContent=`نتائج البحث عن «${searchLabel}»`;
  if(subtitle) subtitle.textContent=`${total} منتج متاح — استخدم الترتيب والسعر للوصول لما تريد`;
  if(hint) hint.textContent=total?`${total} نتيجة`:'';
  const count=document.getElementById('searchPageResultsCount');
  if(count) count.textContent=`${total} منتج`;

  if(currentSearchQuery) logSearchQuery(currentSearchQuery, total);
  if(!total){
    container.innerHTML=`<div class="search-no-results search-page-empty"><span class="icon">🔍</span><h3>لم نجد منتجات مطابقة</h3><p>جرّب اسمًا آخر أو امسح التصفية.</p>${(()=>{const d=didYouMean(currentSearchQuery);return d?`<p>هل تقصد: <a href="#" id="searchPageDym" style="font-weight:900;color:var(--accent-dark)">${escapeStoreHtml(d)}</a>؟</p>`:'';})()}<button class="btn btn-outline" type="button" id="searchPageEmptyReset">إعادة ضبط التصفية</button></div>`;
    document.getElementById('searchPageEmptyReset')?.addEventListener('click',resetSearchPageFilters);
    document.getElementById('searchPageDym')?.addEventListener('click',(ev)=>{ev.preventDefault();openSearchResultsPage(ev.currentTarget.textContent);});
  }else{
    container.innerHTML=renderProductCardsHtml(visible);
    bindProductGridEvents(container);
  }

  renderSearchChips();
  renderSearchSimilar(matches);
  const wrap=document.getElementById('searchPageLoadMoreWrap');
  const btn=document.getElementById('searchPageLoadMoreBtn');
  const more=document.getElementById('searchPageLoadMoreCount');
  const hasMore=total>homeVisibleLimit;
  if(wrap) wrap.hidden=!hasMore;
  if(btn) btn.disabled=!hasMore;
  if(more) more.textContent=hasMore?`عرض ${visible.length} من ${total} منتج`:'';
}

function renderSearchSimilar(matches){
  const anchor=document.getElementById('searchPageLoadMoreWrap');
  if(!anchor) return;
  let wrap=document.getElementById('searchSimilarWrap');
  if(!wrap){
    wrap=document.createElement('div');
    wrap.id='searchSimilarWrap';
    wrap.className='sim-wrap search-sim-wrap';
    anchor.insertAdjacentElement('afterend',wrap);
  }
  let list=[], title='منتجات مشابهة لنتائج بحثك';
  try{
    const have=new Set(matches.map(m=>m.id));
    const seen=new Set();
    (matches.slice(0,3)).forEach(m=>{
      findSimilarProducts(m,allProducts,{catKey:x=>getStoreCategoryKey(x.category||''),price:x=>getEffectivePrice(x).finalPrice||0,max:12})
        .forEach(x=>{ if(!have.has(x.id)&&!seen.has(x.id)){seen.add(x.id);list.push(x);} });
    });
    if(!matches.length){
      title='قد يعجبك أيضاً';
      const cat=currentCategory!=='all'?currentCategory:null;
      list=allProducts.filter(x=>(x.quantity||0)>0&&(!cat||getStoreCategoryKey(x.category||'')===cat)).slice(0,12);
    }
  }catch(e){ list=[]; }
  list=list.slice(0,16);
  if(!list.length){ wrap.hidden=true; wrap.innerHTML=''; return; }
  wrap.innerHTML=`<div class="sim-title"><i class="fa-solid fa-layer-group"></i> ${title}</div><div class="sim-row">${list.map(x=>{
    const pi=getEffectivePrice(x), oos=(x.quantity||0)<=0;
    return `<div class="sim-card${oos?' out':''}" data-sim-id="${escapeStoreHtml(String(x.id))}"><div class="im">${x.image?`<img loading="lazy" decoding="async" src="${getThumbnailUrl(x.image,240)}" alt="">`:`<i class="fas ${x.icon||'fa-box'}"></i>`}</div><div class="nm">${escapeStoreHtml(x.name||'')}</div><div class="pr">${oos?'<small style="color:var(--discount);font-weight:800">نفد</small>':`${pi.hasDiscount?`<s>${pi.basePrice.toFixed(0)}</s> `:''}${pi.finalPrice.toFixed(2)} ج`}</div></div>`;
  }).join('')}</div>`;
  wrap.hidden=false;
  wrap.querySelectorAll('[data-sim-id]').forEach(el=>el.addEventListener('click',()=>openProductDetail(el.getAttribute('data-sim-id'))));
}

function renderProductCardsHtml(products){
  return products.map(p=>{
    const av=(p.quantity||0)>0;
    const img=getThumbnailUrl(p.image,400);
    const hi=!!p.image;
    const pi=getEffectivePrice(p);
    const cn=p.category||'أجهزة شخصية';
    const ci=CATEGORIES.find(c=>getStoreCategoryKey(c.id)===getStoreCategoryKey(cn))?.icon||'fa-box';
    const inWishlist=wishlist.includes(p.id);
    const rating=p.rating||{average:0,count:0};
    const stars='★'.repeat(Math.round(rating.average))+'☆'.repeat(5-Math.round(rating.average));
    const ph=pi.hasDiscount
      ? `<div class="price-container"><span class="original-price">${pi.basePrice.toFixed(2)} ج</span><span class="discounted-price">${pi.finalPrice.toFixed(2)} <small>ج</small></span><span class="discount-label">🏷️ ${escapeStoreHtml(pi.discountLabel)}</span></div>`
      : `<span class="price">${pi.basePrice.toFixed(2)} <small>ج</small></span>`;
    return `<div class="product-card" id="search-product-${escapeStoreHtml(String(p.id))}">
      <button class="wishlist-btn ${inWishlist?'active':''}" data-wishlist-id="${escapeStoreHtml(String(p.id))}"><i class="fa-${inWishlist?'solid':'regular'} fa-heart"></i></button>
      <div class="product-img-wrap" data-open-product="${escapeStoreHtml(String(p.id))}">
        ${hi?`<img src="${img}" alt="${escapeStoreHtml(p.name||'')}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">`:''}
        <i class="fas ${p.icon||'fa-box'} product-img-placeholder" style="${hi?'display:none;':''}"></i>
        ${pi.hasDiscount?`<span class="discount-badge"><i class="fa-solid fa-tag"></i> ${escapeStoreHtml(pi.discountLabel)}</span>`:''}
        <span class="category-badge"><i class="fa-solid ${ci}"></i> ${escapeStoreHtml(getStoreCategoryLabel(cn))}</span>
      </div>
      <div class="product-info">
        <div class="product-name">${escapeStoreHtml(p.name||'')}</div>
        <div class="product-meta"><div class="product-rating"><span class="stars">${stars}</span> (${rating.count})</div><button type="button" class="compare-btn-mini" title="مقارنة" aria-label="مقارنة" data-compare-id="${escapeStoreHtml(String(p.id))}"><i class="fa-solid fa-scale-balanced"></i><span>قارن</span></button></div>
        <div class="product-desc">${escapeStoreHtml(p.description||'')}</div>
        ${(()=>{const qty=Number(p.quantity??0);const st=qty<=0?{cls:'stock-out',text:'✗ نفذ'}:qty<=5?{cls:'stock-low',text:'🔥 متبقي '+qty+' فقط'}:{cls:'stock-available',text:'✓ متوفر'};return `<div class="stock-badge ${st.cls}">${st.text}</div>`;})()}
        <div class="price-row">${ph}<button class="add-btn" ${!av?'disabled':''} data-add-id="${escapeStoreHtml(String(p.id))}"><i class="fa-solid fa-cart-plus"></i> أضف للسلة</button></div>
      </div>
    </div>`;
  }).join('');
}

function bindProductGridEvents(container){
  container.querySelectorAll('[data-add-id]').forEach(b=>b.addEventListener('click',()=>addToCart(b.getAttribute('data-add-id'))));
  container.querySelectorAll('[data-wishlist-id]').forEach(b=>b.addEventListener('click',()=>toggleWishlist(b.getAttribute('data-wishlist-id'))));
  container.querySelectorAll('[data-compare-id]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();toggleCompare(b.getAttribute('data-compare-id'));}));
  container.querySelectorAll('[data-open-product]').forEach(el=>el.addEventListener('click',()=>openProductDetail(el.getAttribute('data-open-product'))));
}

function resetSearchPageFilters(){
  storeFacets.cats.clear(); storeFacets.rating = 0; storeFacets.inStock = false; storeFacets.discount = 0;
  currentCategory='all';
  currentSort='newest';
  currentPriceMin=null;
  currentPriceMax=null;
  currentSearchQuery='';
  homeVisibleLimit=20;
  targetProductId=null;
  targetProductIds=[];
  isTargetingProduct=false;
  const inp=document.getElementById('searchInput');
  const clr=document.getElementById('searchClear');
  if(inp) inp.value='';
  if(clr) clr.classList.remove('visible');
  syncCategoryControls('all');
  const ss=document.getElementById('sortSelect');
  if(ss) ss.value='newest';
  const pm=document.getElementById('priceMin'), px=document.getElementById('priceMax');
  if(pm) pm.value='';
  if(px) px.value='';
  updateSearchResultsMode(false);
  renderSearchSuggestions('');
  renderSearchSuggestions('','searchPageSuggestions');
  switchPage('home');
  renderHomeProducts();
}

function setupSearch() {
  const inp=$('#searchInput'), clr=$('#searchClear');
  if(!inp||!clr) return;
  let t;

  const handleTyping=(value, inputEl, clearEl, suggestionId)=>{
    const q=String(value||'').trim();
    clearEl?.classList.toggle('visible',q.length>0);
    clearTimeout(t);
    if(!q){
      renderSearchSuggestions('',suggestionId);
      return;
    }
    clearTimeout(sugDebounceT);
    sugDebounceT = setTimeout(() => renderSearchSuggestions(q,suggestionId), 200);

    // الباركود يُتعرف عليه من الكتابة أيضاً: أظهر المنتجات التي يبدأ باركودها بالأرقام المكتوبة.
    const normalizedBarcode = normalizeStoreBarcode(q);
    if (/^\d{1,13}$/.test(normalizedBarcode)) {
      currentSearchQuery = q;
      currentCategory = 'all';
      currentPriceMin = null;
      currentPriceMax = null;
      homeVisibleLimit = 20;
      targetProductId = null;
      targetProductIds = [];
      isTargetingProduct = false;
      updateSearchResultsMode(true);
      renderHomeProducts();
      return;
    }

    t=setTimeout(()=>{
      const exact=findProductByBarcode(normalizeStoreBarcode(q));
      if(exact) return;
      const matches=getSearchMatches(q);
      if(matches.length===1){
        // Keep the home page intact while the user is still typing.
        return;
      }
    },180);
  };

  inp.addEventListener('input',function(){handleTyping(this.value,inp,clr,'searchSuggestions');});
  inp.addEventListener('focus',()=>{ if(!inp.value.trim()) renderSearchSuggestions('', 'searchSuggestions'); });
  inp.addEventListener('keydown',e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      const q=inp.value.trim();
      if(!q) return;
      closeSearchSuggestions(true);
      saveSearchHistory(q);
      const normalizedBarcode = normalizeStoreBarcode(q);
      const exact=findProductByBarcode(normalizedBarcode);
      if(/^\d{13}$/.test(normalizedBarcode) && exact){
        // عند اكتمال 13 رقم: أظهر المنتج داخل باقي المنتجات وانتقل إليه.
        showSingleSearchResult(exact);
        return;
      }
      if(exact && /^\d+$/.test(normalizedBarcode)){
        showSingleSearchResult(exact);
        return;
      }
      const matches=getSearchMatches(q);
      if(matches.length===1){showSingleSearchResult(matches[0]);return;}
      openSearchResultsPage(q);
    }
  });

  clr.addEventListener('click',()=>{
    inp.value='';
    clr.classList.remove('visible');
    currentSearchQuery='';
    currentCategory='all';
    currentPriceMin=null;
    currentPriceMax=null;
    currentSort='newest';
    targetProductId=null;
    targetProductIds=[];
    isTargetingProduct=false;
    homeVisibleLimit=20;
    syncCategoryControls('all');
    const ss=document.getElementById('sortSelect');
    if(ss) ss.value='newest';
    const pm=document.getElementById('priceMin'), px=document.getElementById('priceMax');
    if(pm) pm.value='';
    if(px) px.value='';
    updateSearchResultsMode(false);
    setBarcodeSearchStatus('');
    renderSearchSuggestions('');
    if($('#homePage')?.classList.contains('active-page')) renderHomeProducts();
    inp.focus();
  });

  const pageInput=document.getElementById('searchPageInput');
  const pageClear=document.getElementById('searchPageClear');
  pageInput?.addEventListener('input',function(){
    const q=this.value.trim();
    pageClear?.classList.toggle('visible',!!q);
    renderSearchSuggestions(q,'searchPageSuggestions');
  });
  pageInput?.addEventListener('keydown',e=>{
    if(e.key!=='Enter') return;
    e.preventDefault();
    const q=pageInput.value.trim();
    if(!q) return;
    closeSearchSuggestions(true);
    const exact=findProductByBarcode(normalizeStoreBarcode(q));
    if(exact){searchStoreByBarcode(normalizeStoreBarcode(q),true);return;}
    const matches=getSearchMatches(q);
    if(matches.length===1){showSingleSearchResult(matches[0]);return;}
    currentSearchQuery=q;
    currentCategory='all';
    homeVisibleLimit=20;
    renderSearchPage();
  });
  pageClear?.addEventListener('click',()=>{
    pageInput.value='';
    pageClear.classList.remove('visible');
    currentSearchQuery='';
    currentCategory='all';
    currentPriceMin=null;
    currentPriceMax=null;
    currentSort='newest';
    homeVisibleLimit=20;
    targetProductId=null;
    targetProductIds=[];
    isTargetingProduct=false;
    renderSearchSuggestions('','searchPageSuggestions');
    switchPage('home');
  });

  document.getElementById('searchPageCategorySelect')?.addEventListener('change',e=>{
    currentCategory=e.target.value;
    homeVisibleLimit=20;
    renderSearchPage();
  });
  document.getElementById('searchPageSortSelect')?.addEventListener('change',e=>{
    currentSort=e.target.value;
    homeVisibleLimit=20;
    renderSearchPage();
  });
  document.getElementById('searchPageApplyPrice')?.addEventListener('click',()=>{
    const mn=document.getElementById('searchPagePriceMin')?.value;
    const mx=document.getElementById('searchPagePriceMax')?.value;
    currentPriceMin=mn!==''&&!isNaN(parseFloat(mn))?parseFloat(mn):null;
    currentPriceMax=mx!==''&&!isNaN(parseFloat(mx))?parseFloat(mx):null;
    if(currentPriceMin!==null&&currentPriceMax!==null&&currentPriceMin>currentPriceMax){
      NotificationSystem.warning('السعر الأدنى أكبر من الأعلى');return;
    }
    homeVisibleLimit=20;
    renderSearchPage();
  });
  document.getElementById('searchPageChips')?.addEventListener('click',e=>{
    const b=e.target.closest('[data-chip]'); if(!b) return;
    const k=b.dataset.chip;
    if(k==='inStock') storeFacets.inStock=!storeFacets.inStock;
    else if(k==='discount') storeFacets.discount=storeFacets.discount>0?0:1;
    else if(k==='rating') storeFacets.rating=storeFacets.rating>=4?0:4;
    homeVisibleLimit=20;
    renderSearchPage();
  });
  document.getElementById('searchPageResetFilters')?.addEventListener('click',resetSearchPageFilters);
  document.getElementById('searchPageLoadMoreBtn')?.addEventListener('click',()=>{
    homeVisibleLimit+=20;
    renderSearchPage();
  });

  // Camera barcode buttons share the existing scanner implementation.
  const cameraBtn=document.getElementById('barcodeSearchCameraBtn');
  const pageCameraBtn=document.getElementById('searchPageCameraBtn');
  const readerModal=document.getElementById('storeBarcodeReaderModal');
  const readerFile=document.getElementById('storeBarcodeImageInput');
  const startScanner=()=>startStoreBarcodeCamera();
  cameraBtn?.addEventListener('click',startScanner);
  pageCameraBtn?.addEventListener('click',startScanner);
  document.getElementById('restartStoreBarcodeReader')?.addEventListener('click',startScanner);
  document.getElementById('closeStoreBarcodeReader')?.addEventListener('click',closeStoreBarcodeReader);
  document.getElementById('uploadStoreBarcodeImage')?.addEventListener('click',()=>readerFile?.click());
  readerFile?.addEventListener('change',()=>{
    const f=readerFile.files?.[0];
    if(f) handleStoreBarcodeImage(f);
    readerFile.value='';
  });
  readerModal?.addEventListener('click',e=>{if(e.target===readerModal)closeStoreBarcodeReader();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeStoreBarcodeReader();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopStoreBarcodeCamera();});
}
