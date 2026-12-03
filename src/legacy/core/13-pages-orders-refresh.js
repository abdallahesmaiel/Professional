// ============================================================
// ===== Logo =====
// ============================================================
// ============================================================
// ===== صفحة العروض والخصومات =====
// ============================================================
let dealsMin = 0, dealsSort = 'disc', dealsTimer = null;
function dealPct(p) {
  const pi = getEffectivePrice(p);
  return pi.hasDiscount && pi.basePrice > 0 ? Math.round((1 - pi.finalPrice / pi.basePrice) * 100) : 0;
}
function dealsCountdownText() {
  const end = window.__store && window.__store.flashEnd;
  if (!end) return null;
  const d = Math.max(0, end - flashNow()), z = v => String(v).padStart(2, '0');
  const days = Math.floor(d / 86400000);
  return `${days ? days + 'ي ' : ''}${z(Math.floor(d % 86400000 / 3600000))}:${z(Math.floor(d % 3600000 / 60000))}:${z(Math.floor(d % 60000 / 1000))}`;
}
function startDealsTimer() {
  window.__untick(dealsTimer);
  const tick = () => {
    const el = document.getElementById('dealsCd');
    if (!el || !document.getElementById('dealsPage')?.classList.contains('active-page')) { window.__untick(dealsTimer); return; }
    const t = dealsCountdownText();
    el.textContent = t || '';
    const box = el.closest('.dl-cd'); if (box) box.style.display = t ? '' : 'none';
  };
  tick(); dealsTimer = window.__tick(tick, 1000);
}
function renderDealsPage() {
  const root = document.getElementById('dealsPageContent');
  if (!root) return;
  const all = allProducts.filter(p => dealPct(p) > 0);
  const cnt = m => all.filter(p => dealPct(p) >= m).length;
  let list = all.filter(p => dealPct(p) >= dealsMin);
  const price = p => getEffectivePrice(p).finalPrice;
  if (dealsSort === 'disc') list.sort((a, b) => dealPct(b) - dealPct(a));
  else if (dealsSort === 'low') list.sort((a, b) => price(a) - price(b));
  else if (dealsSort === 'high') list.sort((a, b) => price(b) - price(a));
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
      <div class="dl-tabs">${tabs.map(t => `<button type="button" class="${dealsMin === t[0] ? 'on' : ''}" data-min="${t[0]}">${t[1]} <em>${cnt(t[0])}</em></button>`).join('')}</div>
      <select id="dealsSortSel" aria-label="ترتيب العروض">
        <option value="disc">الأعلى خصماً</option><option value="low">الأقل سعراً</option><option value="high">الأعلى سعراً</option><option value="new">الأحدث</option>
      </select>
    </div>
    ${list.length ? `<div class="dl-note">🏷️ ${list.length} عرض ظاهر — إجمالي التوفير لو اشتريت الكل ${save.toFixed(2)} ج</div>` : ''}
    <div class="products-grid" id="dealsGrid">${list.length ? renderProductCardsHtml(list) : `<div class="search-no-results"><span class="icon">🏷️</span><h3>لا توجد عروض في هذا النطاق حالياً</h3><button type="button" class="btn btn-outline" id="dealsResetBtn">عرض كل العروض</button></div>`}</div>`;
  root.querySelector('#dealsSortSel').value = dealsSort;
  root.querySelector('#dealsSortSel').addEventListener('change', e => { dealsSort = e.target.value; renderDealsPage(); });
  root.querySelectorAll('[data-min]').forEach(b => b.addEventListener('click', () => { dealsMin = Number(b.dataset.min); renderDealsPage(); }));
  root.querySelector('#dealsResetBtn')?.addEventListener('click', () => { dealsMin = 0; renderDealsPage(); });
  bindProductGridEvents(root.querySelector('#dealsGrid'));
  startDealsTimer();
}

function setupStoreSocialLinks(){
  const box=document.getElementById('storeSocialLinks');
  if(!box||!database) return;
  get(ref(database,'settings/contact')).then(snap=>{
    if(!snap.exists()) return;
    const d=snap.val()||{};
    const phoneRaw=String(d.phone||'').trim();
    const phoneDigits=phoneRaw.replace(/[^0-9+]/g,'');
    storeWhatsappNumber=String(d.whatsapp||'').replace(/[^0-9]/g,'');window.__waNum=storeWhatsappNumber;
    const links={
      phone:phoneDigits?`tel:${phoneDigits}`:'',
      whatsapp:d.whatsapp?`https://wa.me/${String(d.whatsapp).replace(/[^0-9]/g,'')}`:'',
      facebook:/^https?:\/\//i.test(d.facebook||'')?d.facebook:'',
      instagram:/^https?:\/\//i.test(d.instagram||'')?d.instagram:'',
      email:d.email?`mailto:${d.email}`:''
    };
    box.querySelectorAll('[data-social]').forEach(a=>{
      const url=links[a.dataset.social]||'';
      if(url){a.href=url;if(!url.startsWith('mailto:')){a.target='_blank';a.rel='noopener noreferrer';}}
      else a.style.display='none';
    });
  }).catch(()=>{});
}

function loadLogo() {
  if (!database) return;
  try {
    loadSettingCached('settings/logo', 60 * 60 * 1000, d => {
      const l = $('#logoDisplay');
      // الهيدر بيستخدم اللوجو الجديد من المشروع دايما، فمفيش استبدال من إعدادات الأدمن
      if (false && d && l) {
        let u = d.url ? getThumbnailUrl(d.url, 100) : (d.base64 || '');
        if (u) {
          l.innerHTML = `<img src="${u}" alt="Logo" style="width:100%;height:auto;object-fit:contain;" loading="lazy">`;
        }
      }
    });
  } catch (e) {}
}

// ============================================================
// ===== Language =====
// ============================================================
function setupLanguage() {
  $$('.lang-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      $$('.lang-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      const lang = this.dataset.lang;
      if (lang === 'en') {
        document.documentElement.dir = 'ltr';
        document.documentElement.lang = 'en';
        const mainEl = document.querySelector('.brand-name .main');
        const subEl = document.querySelector('.brand-name .sub');
        const subEnEl = document.querySelector('.brand-name .sub-en');
        if (mainEl) mainEl.innerHTML = '<span class="bn-pro">Professional</span> <span class="bn-souq">Souq</span> <span class="highlight">✦</span>';
        if (subEl) subEl.textContent = 'Premium Store';
        if (subEnEl) subEnEl.textContent = 'سوق بروفيشنال • تنوع • جودة';
      } else {
        document.documentElement.dir = 'rtl';
        document.documentElement.lang = 'ar';
        const mainEl = document.querySelector('.brand-name .main');
        const subEl = document.querySelector('.brand-name .sub');
        const subEnEl = document.querySelector('.brand-name .sub-en');
        if (mainEl) mainEl.innerHTML = '<span class="bn-souq">سوق</span> <span class="bn-pro">بروفيشنال</span> <span class="highlight">✦</span>';
        if (subEl) subEl.textContent = 'Professional Souq';
        if (subEnEl) subEnEl.textContent = 'Premium • Quality • Luxury';
      }
    });
  });
}

// ============================================================
// ===== About Page =====
// ============================================================
function renderAboutPage() {
  const container = document.getElementById('aboutContent');
  if (!container) return;
  if (database) {
    get(ref(database, 'settings/about')).then((snap) => {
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

// ============================================================
// ===== Contact Page =====
// ============================================================
function renderContactPage() {
  const grid = document.getElementById('contactInfoGrid');
  if (!grid) return;
  if (database) {
    get(ref(database, 'settings/contact')).then((snap) => {
      if (snap.exists()) {
        const data = snap.val();
        grid.innerHTML = `
          <a href="tel:${data.phone || ''}" class="contact-info-item">
            <i class="fa-solid fa-phone"></i>
            <div class="contact-text">
              <div class="info-label">📞 هاتف</div>
              <div class="info-value">${data.phone || 'غير متوفر'}</div>
            </div>
          </a>
          <a href="https://wa.me/${(data.whatsapp || '').replace(/[^0-9]/g, '')}" target="_blank" rel="noopener noreferrer" class="contact-info-item">
            <i class="fa-brands fa-whatsapp" style="color:#25D366;"></i>
            <div class="contact-text">
              <div class="info-label">💬 واتساب</div>
              <div class="info-value">${data.whatsapp || 'غير متوفر'}</div>
            </div>
          </a>
          <a href="${/^https?:\/\//i.test(data.facebook||'')?data.facebook:'#'}" target="_blank" rel="noopener noreferrer" class="contact-info-item">
            <i class="fa-brands fa-facebook" style="color:#1877F2;"></i>
            <div class="contact-text">
              <div class="info-label">📘 فيسبوك</div>
              <div class="info-value">${data.facebook ? 'صفحتنا على فيسبوك' : 'غير متوفر'}</div>
            </div>
          </a>
          <a href="mailto:${data.email || ''}" class="contact-info-item">
            <i class="fa-solid fa-envelope"></i>
            <div class="contact-text">
              <div class="info-label">✉️ بريد إلكتروني</div>
              <div class="info-value">${data.email || 'غير متوفر'}</div>
            </div>
          </a>
        `;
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

// ===== Contact Form Submit =====
document.getElementById('sendContactBtn')?.addEventListener('click', async function() {
  const email = document.getElementById('contactEmail')?.value.trim();
  const subject = document.getElementById('contactSubject')?.value.trim();
  const message = document.getElementById('contactMessage')?.value.trim();
  
  if (!email || !subject || !message) { 
    NotificationSystem.warning('⚠️ يرجى ملء جميع الحقول'); 
    return; 
  }
  if (!email.includes('@') || !email.includes('.')) { 
    NotificationSystem.warning('⚠️ بريد إلكتروني غير صحيح'); 
    return; 
  }
  
  const btn = this;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الإرسال...';
  
  try {
    if (database) {
      const contactRef = push(ref(database, 'contactMessages'));
      await set(contactRef, { 
        email, 
        subject, 
        message, 
        createdAt: Date.now(), 
        read: false 
      });
      NotificationSystem.success('✅ تم إرسال رسالتك بنجاح!');
      document.getElementById('contactEmail').value = '';
      document.getElementById('contactSubject').value = '';
      document.getElementById('contactMessage').value = '';
    } else {
      const messages = JSON.parse(localStorage.getItem('contact_messages') || '[]');
      messages.push({ email, subject, message, createdAt: Date.now() });
      localStorage.setItem('contact_messages', JSON.stringify(messages));
      NotificationSystem.success('✅ تم حفظ رسالتك محلياً!');
    }
  } catch (e) { 
    NotificationSystem.error('❌ فشل إرسال الرسالة'); 
  }
  
  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> إرسال';
});

// ============================================================
// ===== Refresh Orders Status =====
// ============================================================
async function refreshOrdersStatus() {
  if (!database || myOrders.length === 0) return;
  const ordersSnapshot = [...myOrders];

  const results = await Promise.all(ordersSnapshot.map(async (o) => {
    try {
      const snap = await get(ref(database, `orders/${o.orderId}`));
      return { order: o, snap };
    } catch (_) {
      return { order: o, snap: null };
    }
  }));

  let changed = false;
  for (const {order:o, snap} of results) {
    try {
      if (snap?.exists()) {
        const d = snap.val() || {};
        const os = o.status;
        const oldLedger = JSON.stringify(o.returnedQuantities || {});

        if (syncOrderContents(o, d)) changed = true;
        o.status = d.status || o.status || 'pending';
        o.rejectionReason = d.rejectionReason || '';
        if (d.deliveredAt) o.deliveredAt = Number(d.deliveredAt);
        if (d.returnedAt) o.returnedAt = Number(d.returnedAt);
        if (d.returnedAt) o.status = 'returned';
        if (d.returnedQuantities) o.returnedQuantities = d.returnedQuantities;

        if (o.status === 'delivered' && os !== 'delivered') {
          o.deliveredAt = Number(d.deliveredAt || o.deliveredAt || Date.now());
          OrderTimerManager.startDeliveredTimer(o.orderId);
        }
        if (o.status === 'rejected' && os !== 'rejected') {
          o.rejectedAt = Number(d.rejectedAt || Date.now());
          OrderTimerManager.startRejectedTimer(o.orderId);
        }

        if (os !== o.status) {
          const stored = phoneNotificationStatusMemory[String(o.orderId || '')];
          if (stored == null) markInitialOrderNotificationStatus(o.orderId, o.status);
          else if (stored !== o.status) {
            markInitialOrderNotificationStatus(o.orderId, o.status);
            notifyOrderStatusChange(o, stored, o.status).catch(() => {});
          }
        }
        if (os !== o.status || oldLedger !== JSON.stringify(o.returnedQuantities || {})) changed = true;
      } else if (snap) {
        OrderTimerManager.clearTimer(o.orderId);
        myOrders = myOrders.filter(x => x.orderId !== o.orderId);
        changed = true;
      }
    } catch (_) {}
  }

  if (changed) {
    saveOrders();
    if ($('#cartPage')?.classList.contains('active-page')) renderCartPage();
    if ($('#returnsPage')?.classList.contains('active-page')) renderReturnsPage();
  }

  // لو اكتملت/تغيرت قائمة الطلبات، اربط أي طلب جديد بالمستمع فورًا.
  if ('Notification' in window && Notification.permission === 'granted' && database) {
    setupOrderPhoneNotificationListeners();
  }
}

// ============================================================
// ===== Render Wishlist =====
// ============================================================
function renderWishlistPage() {
  const container = document.getElementById('wishlistContainer');
  if (!container) return;
  
  if (wishlist.length === 0) {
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
  
  let wishlistProducts = allProducts.filter(p => wishlist.includes(p.id));
  {
    const mode = window.__wlSort || 'new';
    const price = p => getEffectivePrice(p).finalPrice;
    if (mode === 'new') wishlistProducts.sort((a, b) => wishlist.indexOf(b.id) - wishlist.indexOf(a.id));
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
        const list = allProducts.filter(p => wishlist.includes(p.id) && (p.quantity || 0) > 0 && !p.needsDetails);
        const skipped = allProducts.filter(p => wishlist.includes(p.id) && (p.quantity || 0) > 0 && p.needsDetails).length;
        if (!list.length) { NotificationSystem.warning('لا توجد منتجات متاحة للإضافة مباشرة'); return; }
        list.forEach(p => { try { addToCart(p.id); } catch (e) {} });
        if (skipped) NotificationSystem.info(`${skipped} منتج يحتاج اختيار تفاصيل، أضفه بشكل منفصل`);
      });
      document.getElementById('wlClear')?.addEventListener('click', async () => {
        if (!await window.proConfirm('مسح كل المنتجات من المفضلة؟')) return;
        wishlist = []; saveWishlist();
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

