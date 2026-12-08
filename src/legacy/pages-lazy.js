// Lazy chunk "pages": moved verbatim from core; shared names come through ctx (see 00-lazy-pages.js).
export function init(__ctx) {
const { CATEGORIES, NotificationSystem, addToCart, bindProductGridEvents, dealPct, dealsCountdownText, escapeStoreHtml, get, getEffectivePrice, getThumbnailUrl, ref, renderProductCardsHtml, saveWishlist, toggleWishlist } = __ctx;
function startDealsTimer() {
  window.__untick(__ctx.dealsTimer);
  const tick = () => {
    const el = document.getElementById('dealsCd');
    if (!el || !document.getElementById('dealsPage')?.classList.contains('active-page')) { window.__untick(__ctx.dealsTimer); return; }
    const t = dealsCountdownText();
    el.textContent = t || '';
    const box = el.closest('.dl-cd'); if (box) box.style.display = t ? '' : 'none';
  };
  tick(); __ctx.dealsTimer = window.__tick(tick, 1000);
}

function renderDealsPage() {
  const root = document.getElementById('dealsPageContent');
  if (!root) return;
  const all = __ctx.allProducts.filter(p => dealPct(p) > 0);
  const cnt = m => all.filter(p => dealPct(p) >= m).length;
  let list = all.filter(p => dealPct(p) >= __ctx.dealsMin);
  const price = p => getEffectivePrice(p).finalPrice;
  if (__ctx.dealsSort === 'disc') list.sort((a, b) => dealPct(b) - dealPct(a));
  else if (__ctx.dealsSort === 'low') list.sort((a, b) => price(a) - price(b));
  else if (__ctx.dealsSort === 'high') list.sort((a, b) => price(b) - price(a));
  else list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const tabs = [[0, 'كل العروض'], [10, '10% فأكثر'], [25, '25% فأكثر'], [50, '50% فأكثر']];
  const save = list.reduce((t, p) => t + (getEffectivePrice(p).basePrice - price(p)), 0);
  root.innerHTML = `
    <div class="dl-hero">
      <div><div class="dl-eyebrow">⚡ عروض اليوم</div><h2>خصومات حصرية على منتجاتك المفضلة</h2>
      <p>${all.length} منتج مخفّض${all.length ? ` — وفّر حتى ${Math.max(0, ...all.map(dealPct))}%` : ''}</p></div>
      <div class="dl-cd"><small>ينتهي العرض خلال</small><b id="dealsCd">--:--:--</b></div>
    </div>
    <div class="dl-bar">
      <div class="dl-tabs">${tabs.map(t => `<button type="button" class="${__ctx.dealsMin === t[0] ? 'on' : ''}" data-min="${t[0]}">${t[1]} <em>${cnt(t[0])}</em></button>`).join('')}</div>
      <select id="dealsSortSel" aria-label="ترتيب العروض">
        <option value="disc">الأعلى خصماً</option><option value="low">الأقل سعراً</option><option value="high">الأعلى سعراً</option><option value="new">الأحدث</option>
      </select>
    </div>
    ${list.length ? `<div class="dl-note">🏷️ ${list.length} عرض ظاهر — إجمالي التوفير لو اشتريت الكل ${save.toFixed(2)} ج</div>` : ''}
    <div class="products-grid" id="dealsGrid">${list.length ? renderProductCardsHtml(list) : `<div class="search-no-results"><span class="icon">🏷️</span><h3>لا توجد عروض في هذا النطاق حالياً</h3><button type="button" class="btn btn-outline" id="dealsResetBtn">عرض كل العروض</button></div>`}</div>`;
  root.querySelector('#dealsSortSel').value = __ctx.dealsSort;
  root.querySelector('#dealsSortSel').addEventListener('change', e => { __ctx.dealsSort = e.target.value; renderDealsPage(); });
  root.querySelectorAll('[data-min]').forEach(b => b.addEventListener('click', () => { __ctx.dealsMin = Number(b.dataset.min); renderDealsPage(); }));
  root.querySelector('#dealsResetBtn')?.addEventListener('click', () => { __ctx.dealsMin = 0; renderDealsPage(); });
  bindProductGridEvents(root.querySelector('#dealsGrid'));
  startDealsTimer();
}

function renderAboutPage() {
  const container = document.getElementById('aboutContent');
  if (!container) return;
  if (__ctx.database) {
    get(ref(__ctx.database, 'settings/about')).then((snap) => {
      if (snap.exists()) {
        const data = snap.val();
        container.innerHTML = `
          <h2>${data.title || 'من نحن'}</h2>
          <p>${data.content || 'نحن سوق بروفيشنال نقدم لكم أفضل المنتجات الفاخرة والعصرية بجودة عالية وأسعار تنافسية.'}</p>
          ${data.extra ? `<p>${data.extra}</p>` : ''}
        `;
      } else {
        container.innerHTML = `
          <h2>من نحن</h2>
          <p>نحن سوق بروفيشنال نقدم لكم أفضل المنتجات الفاخرة والعصرية بجودة عالية وأسعار تنافسية. نسعى دائماً لتوفير تجربة تسوق مميزة لعملائنا الكرام.</p>
          <p>نؤمن بأن الجودة هي أساس الثقة، ولذلك نختار بعناية كل منتج نضيفه إلى متجرنا.</p>
        `;
      }
    }).catch(() => {
      container.innerHTML = `
        <h2>من نحن</h2>
        <p>نحن سوق بروفيشنال نقدم لكم أفضل المنتجات الفاخرة والعصرية بجودة عالية وأسعار تنافسية. نسعى دائماً لتوفير تجربة تسوق مميزة لعملائنا الكرام.</p>
      `;
    });
  } else {
    container.innerHTML = `
      <h2>من نحن</h2>
      <p>نحن سوق بروفيشنال نقدم لكم أفضل المنتجات الفاخرة والعصرية بجودة عالية وأسعار تنافسية.</p>
    `;
  }
}

function renderContactPage() {
  const grid = document.getElementById('contactInfoGrid');
  if (!grid) return;
  if (__ctx.database) {
    get(ref(__ctx.database, 'settings/contact')).then((snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const cleanUrl = (u) => String(u || '').trim().replace(/[?&]mibextid=[^&]*/g, '').replace(/[?&]+$/, '');
        const phoneDigits = String(data.phone || '').replace(/[^0-9+]/g, '');
        const phoneRaw = String(data.phone || '').replace(/[^0-9]/g, '');
        const phoneIntl = !phoneRaw ? '' : (phoneRaw.length === 12 && phoneRaw.startsWith('20')) ? '+' + phoneRaw
          : (phoneRaw.length === 11 && phoneRaw.startsWith('0')) ? '+20' + phoneRaw.slice(1)
          : phoneRaw.length === 10 ? '+20' + phoneRaw : '+' + phoneRaw;
        const phoneLabel = phoneIntl.replace(/^\+20(\d{3})(\d{3})(\d{4})$/, '+20 $1 $2 $3');
        const waDigits = String(data.whatsapp || '').replace(/[^0-9]/g, '');
        const fbUrl = /^https?:\/\//i.test(cleanUrl(data.facebook)) ? cleanUrl(data.facebook) : '';
        const igUrl = /^https?:\/\//i.test(cleanUrl(data.instagram)) ? cleanUrl(data.instagram) : '';
        const mailTo = String(data.email || '').trim();
        const rows = [
          { href: phoneIntl ? 'tel:' + phoneIntl : '', icon: 'fa-solid fa-phone', style: '', label: '📞 هاتف', value: phoneLabel, blank: false },
          { href: waDigits ? 'https://wa.me/' + waDigits : '', icon: 'fa-brands fa-whatsapp', style: 'color:#25D366;', label: '💬 واتساب', value: data.whatsapp || '', blank: true },
          { href: fbUrl, icon: 'fa-brands fa-facebook-f', style: 'color:#1877F2;', label: '📘 فيسبوك', value: fbUrl ? 'صفحتنا على فيسبوك' : '', blank: true },
          { href: igUrl, icon: 'fa-brands fa-instagram', style: 'color:#E1306C;', label: '📷 إنستجرام', value: igUrl ? 'صفحتنا على إنستجرام' : '', blank: true, optional: true },
          { href: mailTo ? 'mailto:' + mailTo : '', icon: 'fa-solid fa-envelope', style: '', label: '✉️ بريد إلكتروني', value: mailTo, blank: false }
        ];
        grid.innerHTML = rows.filter(r => r.href || !r.optional).map(r => {
          const inner = '<i class="' + r.icon + '"' + (r.style ? ' style="' + r.style + '"' : '') + '></i><div class="contact-text"><div class="info-label">' + r.label + '</div><div class="info-value">' + (r.value || 'غير متوفر') + '</div></div>';
          if (!r.href) return '<div class="contact-info-item" style="opacity:.6;cursor:default;">' + inner + '</div>';
          return '<a href="' + r.href + '"' + (r.blank ? ' target="_blank" rel="noopener noreferrer"' : '') + ' class="contact-info-item">' + inner + '</a>';
        }).join('');
      } else {
        grid.innerHTML = `
          <div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--primary-light);">
            <i class="fa-solid fa-info-circle" style="font-size:40px;display:block;margin-bottom:10px;"></i>
            <p>لا توجد بيانات تواصل حالياً</p>
          </div>
        `;
      }
    }).catch(() => {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--primary-light);">
          <p>لا توجد بيانات تواصل حالياً</p>
        </div>
      `;
    });
  } else {
    grid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--primary-light);">
        <p>لا توجد بيانات تواصل حالياً</p>
      </div>
    `;
  }
}

function renderWishlistPage() {
  const container = document.getElementById('wishlistContainer');
  if (!container) return;
  
  if (__ctx.wishlist.length === 0) {
    const t1 = document.getElementById('wlTools'); if (t1) t1.style.display = 'none';
    const c1 = document.getElementById('wlCount'); if (c1) c1.textContent = '';
    container.innerHTML = `
      <div style="grid-column:1/-1;">
        <div class="wishlist-empty">
          <span class="empty-icon">💔</span>
          <h3>لا توجد منتجات في المفضلة</h3>
          <p>استعرض المنتجات وأضف ما يعجبك إلى المفضلة ❤️</p>
          <button class="btn btn-primary" onclick="window.switchPage('home')">🛍️ تسوق الآن</button>
        </div>
      </div>
    `;
    return;
  }
  
  let wishlistProducts = __ctx.allProducts.filter(p => __ctx.wishlist.includes(p.id));
  {
    const mode = window.__wlSort || 'new';
    const price = p => getEffectivePrice(p).finalPrice;
    if (mode === 'new') wishlistProducts.sort((a, b) => __ctx.wishlist.indexOf(b.id) - __ctx.wishlist.indexOf(a.id));
    else if (mode === 'low') wishlistProducts.sort((a, b) => price(a) - price(b));
    else if (mode === 'high') wishlistProducts.sort((a, b) => price(b) - price(a));
    else if (mode === 'avail') wishlistProducts.sort((a, b) => ((b.quantity || 0) > 0) - ((a.quantity || 0) > 0));
    const tools = document.getElementById('wlTools'), cnt = document.getElementById('wlCount');
    if (tools) tools.style.display = wishlistProducts.length ? 'flex' : 'none';
    if (cnt) cnt.textContent = wishlistProducts.length ? wishlistProducts.length + ' منتج' : '';
    const sortEl = document.getElementById('wlSort');
    if (sortEl && !sortEl.__b) {
      sortEl.__b = 1;
      sortEl.addEventListener('change', () => { window.__wlSort = sortEl.value; renderWishlistPage(); });
      document.getElementById('wlAddAll')?.addEventListener('click', () => {
        const list = __ctx.allProducts.filter(p => __ctx.wishlist.includes(p.id) && (p.quantity || 0) > 0 && !p.needsDetails);
        const skipped = __ctx.allProducts.filter(p => __ctx.wishlist.includes(p.id) && (p.quantity || 0) > 0 && p.needsDetails).length;
        if (!list.length) { NotificationSystem.warning('لا توجد منتجات متاحة للإضافة مباشرة'); return; }
        list.forEach(p => { try { addToCart(p.id); } catch (e) {} });
        if (skipped) NotificationSystem.info(`${skipped} منتج يحتاج اختيار تفاصيل، أضفه بشكل منفصل`);
      });
      document.getElementById('wlClear')?.addEventListener('click', async () => {
        if (!await window.proConfirm('مسح كل المنتجات من المفضلة؟')) return;
        __ctx.wishlist = []; saveWishlist();
        NotificationSystem.success('تم مسح المفضلة');
      });
    }
    if (sortEl) sortEl.value = mode;
  }
  if (wishlistProducts.length === 0) {
    const t0 = document.getElementById('wlTools'); if (t0) t0.style.display = 'none';
    container.innerHTML = `
      <div style="grid-column:1/-1;">
        <div class="wishlist-empty">
          <span class="empty-icon">🔍</span>
          <h3>المنتجات غير متوفرة</h3>
          <p>بعض المنتجات التي أضفتها قد تكون غير متوفرة حالياً</p>
          <button class="btn btn-primary" onclick="window.switchPage('home')">🛍️ تصفح المنتجات</button>
        </div>
      </div>
    `;
    return;
  }
  
  container.innerHTML = wishlistProducts.map(p => {
    const av = (p.quantity || 0) > 0;
    const img = getThumbnailUrl(p.image, 400);
    const hi = p.image && p.image.length > 0;
    const pi = getEffectivePrice(p);
    const cn = p.category || 'أجهزة شخصية';
    const ci = CATEGORIES.find(c => c.id === cn)?.icon || 'fa-box';
    const rating = p.rating || { average: 0, count: 0 };
    const stars = '★'.repeat(Math.round(rating.average)) + '☆'.repeat(5 - Math.round(rating.average));
    
    let ph = pi.hasDiscount 
      ? `<div class="price-container">
          <span class="original-price">${pi.basePrice.toFixed(2)} ج</span>
          <span class="discounted-price">${pi.finalPrice.toFixed(2)} <small>ج</small></span>
          <span class="discount-label">🏷️ ${pi.discountLabel}</span>
        </div>` 
      : `<span class="price">${pi.basePrice.toFixed(2)} <small>ج</small></span>`;
    
    return `<div class="product-card">
      <button class="wishlist-btn active" data-wishlist-id="${p.id}">
        <i class="fa-solid fa-heart"></i>
      </button>
      <div class="product-img-wrap" onclick="window.openProductDetail('${p.id}')">
        ${hi ? `<img src="${img}" alt="${escapeStoreHtml(p.name || '')}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">` : ''}
        <i class="fas ${p.icon || 'fa-box'} product-img-placeholder" style="${hi ? 'display:none;' : ''}"></i>
        ${pi.hasDiscount ? `<span class="discount-badge"><i class="fa-solid fa-tag"></i> ${pi.discountLabel}</span>` : ''}
        <span class="category-badge"><i class="fa-solid ${ci}"></i> ${cn}</span>
        <span class="stock-badge ${av ? 'stock-available' : 'stock-out'}">${av ? '✓ متوفر' : '✗ نفذ'}</span>
      </div>
      <div class="product-info">
        <div class="product-name" role="button" tabindex="0" onclick="window.openProductDetail('${p.id}')">${escapeStoreHtml(p.name || '')}</div>
        <div class="product-rating"><span class="stars">${stars}</span> (${rating.count})</div>
        <div class="product-desc">${escapeStoreHtml(p.description || '')}</div>
        <div class="price-row">
          ${ph}
          <button class="add-btn" ${!av ? 'disabled' : ''} data-add-id="${p.id}"><i class="fa-solid fa-cart-plus"></i> أضف للسلة</button>
        </div>
      </div>
    </div>`;
  }).join('');
  
  container.querySelectorAll('[data-add-id]').forEach(b => b.addEventListener('click', () => addToCart(b.getAttribute('data-add-id'))));
  container.querySelectorAll('[data-wishlist-id]').forEach(b => b.addEventListener('click', () => toggleWishlist(b.getAttribute('data-wishlist-id'))));
}

return { renderWishlistPage, renderDealsPage, renderAboutPage, renderContactPage };
}
