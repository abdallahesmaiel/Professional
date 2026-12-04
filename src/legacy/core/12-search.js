// ============================================================
// ===== Search =====
// ============================================================



window.closeSearchSuggestions=closeSearchSuggestions;



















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




