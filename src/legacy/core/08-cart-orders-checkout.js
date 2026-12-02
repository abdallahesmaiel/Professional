// ============================================================
// ===== Render Cart Page =====
// ============================================================
function renderCartPage() {
  const c = $('#cartPageContent');
  if (!c) return;
  let h = '';
  
  // الطلب المسلّم يظل داخل myOrders لمدة 24 ساعة حتى يكون متاحاً للمرتجعات،
  // ويختفي من واجهة السلة بعد 10 دقائق من التسليم.
  // أما الطلب الذي اكتمل استرجاعه فيظهر في السلة 10 دقائق من وقت اكتمال الاسترجاع فقط،
  // ثم يختفي من السلة مع بقاء سجل المرتجع في صفحة المرتجعات حتى نهاية الـ24 ساعة الأصلية.
  const visibleCartOrders = myOrders.filter(o => {
    const status = String(o.status || '').toLowerCase();
    if (status === 'returned' || o.returnedAt) {
      const returnedAt = Number(o.returnedAt || 0);
      if (!returnedAt) return false;
      return (Date.now() - returnedAt) <= 10 * 60 * 1000;
    }
    if (status === 'delivered' && o.deliveredAt) {
      return (Date.now() - Number(o.deliveredAt)) <= 10 * 60 * 1000;
    }
    return true;
  });
  
  if (visibleCartOrders.length > 0) {
    h += `<div class="cart-section">
      <div class="cart-section-title">
        <i class="fa-solid fa-list-check"></i> طلباتي (${visibleCartOrders.length})
      </div>`;
    
    visibleCartOrders.forEach(o => {
      const sm = {
        pending: { icon: '⏳', text: 'جاري قبول الطلب...', cls: 'badge-pending' },
        accepted: { icon: '✅', text: 'تم القبول', cls: 'badge-accepted' },
        delivering: { icon: '🚚', text: 'جاري التوصيل', cls: 'badge-delivering' },
        shipped: { icon: '📦', text: 'تم الشحن', cls: 'badge-shipped' },
        delivered: { icon: '✓', text: 'تم التوصيل ✓', cls: 'badge-delivered' },
        returned: { icon: '↩️', text: 'تم الاسترجاع', cls: 'badge-returned' },
        rejected: { icon: '❌', text: 'تم الرفض', cls: 'badge-rejected' },
        cancelled: { icon: '✕', text: 'ملغي', cls: 'badge-cancelled' }
      };
      
      const displayStatus = (String(o.status || '').toLowerCase() === 'returned' || o.returnedAt) ? 'returned' : String(o.status || '').toLowerCase();
      const st = sm[displayStatus] || sm['pending'];
      const date = o.createdAt ? new Date(o.createdAt).toLocaleString('ar-EG') : '';
      const pm = PAYMENT_METHODS[o.paymentMethod] || PAYMENT_METHODS['cod'];
      const it = (o.items || []).reduce((s, i) => s + (i.price * i.quantity), 0);
      const df = o.deliveryFee || 0;
      const cf = o.codFee || 0;
      const gt = o.total || 0;
      
      let th = '';
      if ((o.status === 'returned' || o.returnedAt) && o.returnedAt) {
        const r = Math.max(0, (10 * 60 * 1000) - (Date.now() - Number(o.returnedAt)));
        const sec = Math.ceil(r / 1000);
        th = r > 0
          ? `<div class="timer-badge"><i class="fa-solid fa-clock"></i> يختفي من السلة خلال <span data-returned-countdown="${String(o.orderId || '')}">${String(Math.floor(sec / 60)).padStart(2,'0')}:${String(sec % 60).padStart(2,'0')}</span></div>`
          : `<div class="timer-badge danger"><i class="fa-solid fa-trash"></i> جاري الإخفاء...</div>`;
      } else if (o.status === 'delivered' && o.deliveredAt) {
        const r = Math.max(0, (24 * 60 * 60 * 1000) - (Date.now() - o.deliveredAt));
        th = r > 0 
          ? `<div class="timer-badge"><i class="fa-solid fa-clock"></i> حذف سجل الطلب خلال ${Math.ceil(r / 3600000)} س</div>` 
          : `<div class="timer-badge danger"><i class="fa-solid fa-trash"></i> جاري الحذف...</div>`;
      } else if (o.status === 'rejected' && o.rejectedAt) {
        const r = Math.max(0, (24 * 60 * 60 * 1000) - (Date.now() - o.rejectedAt));
        const hr = Math.ceil(r / 3600000);
        th = r > 0 
          ? `<div class="timer-badge danger"><i class="fa-solid fa-clock"></i> حذف خلال ${hr >= 1 ? hr + ' س' : Math.ceil(r / 60000) + ' د'}</div>` 
          : `<div class="timer-badge danger"><i class="fa-solid fa-trash"></i> جاري الحذف...</div>`;
      }
      
      h += `
        <div class="current-order-block" data-oid="${o.orderId}">
          <div style="font-size:40px;">${st.icon}</div>
          <div class="status-badge-lg ${st.cls}">${st.text}</div>
          <p><strong>#${(o.orderId || '').slice(-8)}</strong> | ${date}</p>
          <p><strong>الدفع:</strong> <i class="fa-solid ${pm.icon}" style="color:${pm.color || 'inherit'}"></i> ${pm.name}</p>
          
          <div class="order-detail-breakdown">
            <div class="breakdown-row"><span>🛒 المنتجات:</span><span>${it.toFixed(2)} ج</span></div>
            <div class="breakdown-row"><span>🚚 التوصيل${o.shippingZoneName ? ' (' + o.shippingZoneName + ')' : ''}:</span><span>${df === 0 ? 'مجاناً 🎉' : df.toFixed(2) + ' ج'}</span></div>
            ${cf > 0 ? `<div class="breakdown-row"><span>💳 رسوم الدفع:</span><span>${cf.toFixed(2)} ج</span></div>` : ''}
            <div class="breakdown-row total"><span>💰 الإجمالي:</span><span>${gt.toFixed(2)} ج</span></div>
            ${o.requiresDeposit && o.depositPaid ? `<div class="breakdown-row"><span>✅ المدفوع (إثبات الجدية):</span><span>${Number(o.depositPaidAmount ?? o.depositAmount ?? 0).toFixed(2)} ج</span></div><div class="breakdown-row total"><span>🧾 المتبقي عند الاستلام:</span><span>${Math.max(0, gt - Number(o.depositPaidAmount ?? o.depositAmount ?? 0)).toFixed(2)} ج</span></div>` : ''}
            ${o.requiresDeposit && !o.depositPaid ? `<div class="breakdown-row"><span>⏳ إثبات الجدية:</span><span>بانتظار تحويل ${Number(o.depositAmount || 0).toFixed(2)} ج</span></div>` : ''}
          </div>
          
          ${o.recipientName ? `<p><strong>المستلم:</strong> ${escapeStoreHtml(o.recipientName)}</p>` : ''}
          ${o.shippingZoneName ? `<p><strong>المنطقة:</strong> ${o.shippingZoneName}</p>` : ''}
          ${o.address ? `<p><strong>العنوان:</strong> ${escapeStoreHtml(o.address)}</p>` : ''}
          ${o.phone ? `<p><strong>الهاتف:</strong> ${o.phone}</p>` : ''}
          
          ${th}
          
          <div class="order-items-preview">
            <small>المنتجات:</small>
            ${(o.items || []).map(i => `
              <div class="order-item-mini">
                <span>${i.name} × ${i.quantity}${i.customNote ? `<br><small style="color:var(--accent-dark);font-weight:700;">✍️ ${escapeStoreHtml(i.customNote)}</small>` : ''}</span>
                <span>${(i.price * i.quantity).toFixed(2)} ج</span>
              </div>
            `).join('')}
          </div>
          
          ${o.rejectionReason ? `<div class="rejection-reason">❌ ${o.rejectionReason}</div>` : ''}
          
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            ${o.status === 'pending' && ((o.paymentMethod && o.paymentMethod !== 'cod') || (o.requiresDeposit && !o.depositPaid))
              ? `<button class="btn btn-gold" style="font-size:12px;padding:8px 16px;" data-pay-order="${o.orderId}"><i class="fa-solid fa-credit-card"></i> بيانات الدفع / إرسال الإيصال</button>`
              : ''
            }
            ${o.status === 'pending' 
              ? `<button class="btn btn-danger" style="font-size:12px;padding:8px 16px;" data-cancel-order="${o.orderId}">
                  <i class="fa-solid fa-xmark"></i> إلغاء الطلب
                </button>` 
              : ''
            }
            
            ${o.status === 'delivered' && o.deliveredAt && !o.returnedAt && Date.now() - Number(o.deliveredAt) <= 24 * 60 * 60 * 1000
              ? `<button class="btn btn-gold" style="font-size:12px;padding:8px 16px;" onclick="window.switchPage('returns')">
                  <i class="fa-solid fa-rotate-left"></i> الانتقال للمرتجعات
                </button>` 
              : ''
            }
            
            ${['delivered', 'returned', 'rejected'].includes(o.status)
              ? `<button class="btn btn-primary" style="font-size:12px;padding:8px 16px;" data-reorder-order="${o.orderId}"><i class="fa-solid fa-rotate-right"></i> اطلب مرة أخرى</button>`
              : ''
            }
            <button class="btn btn-outline" style="font-size:12px;padding:8px 16px;" data-track-order="${o.orderId}"><i class="fa-solid fa-location-dot"></i> تتبع الطلب</button>
            <button class="btn btn-outline" style="font-size:12px;padding:8px 16px;" data-invoice-order="${o.orderId}"><i class="fa-solid fa-file-invoice"></i> الفاتورة</button>
            <button class="btn btn-outline" style="font-size:12px;padding:8px 16px;" data-remove-order="${o.orderId}">
              <i class="fa-solid fa-xmark"></i> إخفاء
            </button>
          </div>
        </div>
      `;
    });
    
    h += `</div>`;
  }
  

  const cxQty = cartItems.reduce((s, i) => s + (i.quantity || 0), 0);
  if (cartItems.length === 0) {
    h += `
      <div class="cx-wrap"><div class="cx-empty">
        <span class="ic">🛒</span>
        <h3>سلتك فارغة</h3>
        <p>ابدأ بإضافة منتجاتك المفضلة وسنجهّزها لك بسرعة</p>
        <button class="cx-go" id="continueShoppingBtn"><i class="fa-solid fa-store"></i> تصفح المنتجات</button>
      </div></div>`;
  } else {
    let total = 0, savings = 0;
    let items = '';
    cartItems.forEach((item, idx) => {
      const ep = item.finalPrice || item.price || 0;
      const q = item.quantity || 0;
      const it = ep * q;
      total += it;
      if (item.hasDiscount) savings += Math.max(0, ((item.originalPrice || item.price || 0) - ep) * q);
      const img = getThumbnailUrl(item.image, 200);
      items += `
        <div class="cx-card" style="animation-delay:${Math.min(idx, 6) * 40}ms">
          <img class="cx-img" src="${img}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
          <div class="cx-info">
            <div class="cx-name">${escapeStoreHtml(item.name || '')}</div>
            ${(() => { const pp = allProducts.find(x => x.id === item.productId); const left = pp ? (pp.quantity || 0) : 99; return left > 0 && left <= 5 ? `<span class="cx-low">🔥 متبقي ${left} فقط</span>` : ''; })()}
            ${item.note ? `<span class="cx-note"><i class="fa-solid fa-pen"></i> ${escapeStoreHtml(item.note)} <button type="button" data-edit-note="${idx}">تعديل</button></span>` : ''}
            <div class="cx-price">
              ${item.hasDiscount ? `<s>${(item.originalPrice || item.price).toFixed(2)}</s>` : ''}
              <span>${ep.toFixed(2)} ج</span>
              ${item.hasDiscount && item.discountLabel ? `<span class="cx-off">🏷️ ${escapeStoreHtml(item.discountLabel)}</span>` : ''}
            </div>
            <div class="cx-row">
              <div class="cx-qty">
                <button type="button" data-qty-idx="${idx}" data-qty-delta="-1" ${q <= 1 ? 'disabled' : ''} aria-label="إنقاص">−</button>
                <b>${q}</b>
                <button type="button" data-qty-idx="${idx}" data-qty-delta="1" ${q >= (item.maxQty || 99) ? 'disabled' : ''} aria-label="زيادة">+</button>
              </div>
              <div class="cx-line">${it.toFixed(2)} <small>ج</small></div>
            </div>
          </div>
          <button type="button" class="cx-del" data-remove-idx="${idx}" aria-label="حذف"><svg class="mk-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg></button>
          <button type="button" class="cx-fav ${wishlist.includes(item.productId) ? 'on' : ''}" data-save-idx="${idx}" aria-label="نقل للمفضلة"><i class="fa-${wishlist.includes(item.productId) ? 'solid' : 'regular'} fa-heart"></i> ${wishlist.includes(item.productId) ? 'في المفضلة' : 'احفظ للمفضلة'}</button>
        </div>`;
    });
    h += `
      <div class="cx-wrap">
        <div class="cx-head">
          <h3><svg class="mk-ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20.2" r="1.6"/><circle cx="18" cy="20.2" r="1.6"/><path d="M2 3h3l2.7 11.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 7H6"/></svg> سلتك <span class="cx-chip">${cxQty} قطعة</span></h3>
          <button type="button" class="cx-clear" id="clearCartBtn"><i class="fa-solid fa-trash"></i> تفريغ السلة</button>
        </div>
        <div class="free-ship-hint" style="display:none;"></div>
        <div class="cx-list">${items}</div>
        <div class="cx-sum">
          <h4>ملخص الطلب</h4>
          <div class="r"><span>المنتجات (${cxQty})</span><span>${total.toFixed(2)} ج</span></div>
          ${savings > 0 ? `<div class="r" style="color:var(--success)"><span>🏷️ وفّرت</span><span>${savings.toFixed(2)} ج</span></div>` : ''}
          <div class="r"><span>التوصيل</span><span class="muted">يُحسب حسب منطقتك</span></div>
          <div class="r t"><span>الإجمالي</span><span>${total.toFixed(2)} ج</span></div>
        </div>
        <div class="cx-trust">
          <div><span>🔒</span>بياناتك آمنة</div>
          <div><span>🚚</span>توصيل سريع</div>
          <div><span>↩️</span>استرجاع 24 ساعة</div>
        </div>
        ${(() => {
          const inCart = new Set(cartItems.map(i => i.productId));
          const sug = allProducts.filter(p => wishlist.includes(p.id) && !inCart.has(p.id) && (p.quantity || 0) > 0).slice(0, 8);
          if (!sug.length) return '';
          return `<div class="cx-sug"><h4>❤️ من مفضلتك</h4><div class="cx-sug-row">${sug.map(p => {
            const pr = getEffectivePrice(p);
            return `<div class="cx-sug-card"><img src="${getThumbnailUrl(p.image, 200)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><div class="n">${escapeStoreHtml(p.name || '')}</div><div class="p">${pr.finalPrice.toFixed(2)} ج</div><button type="button" data-sug-add="${escapeStoreHtml(String(p.id))}">+ أضف</button></div>`;
          }).join('')}</div></div>`;
        })()}
        <div class="cx-more"><button type="button" id="continueShoppingBtn2"><i class="fa-solid fa-plus"></i> متابعة التسوق</button></div>
        <div class="cx-bar">
          <div class="tot"><small>الإجمالي</small><b>${total.toFixed(2)} ج</b></div>
          <button type="button" class="cx-go" id="openCheckoutBtn">متابعة لإتمام الطلب <i class="fa-solid fa-arrow-left"></i></button>
        </div>
      </div>`;
  }
  if (c.__cartHtml === h && c.childElementCount > 0) { updateFreeShipHint(); return; }
  const keepY = window.scrollY;
  c.classList.toggle('cx-static', c.childElementCount > 0);
  c.__cartHtml = h;
  c.innerHTML = h;
  if (c.classList.contains('cx-static') && Math.abs(window.scrollY - keepY) > 1) window.scrollTo(0, keepY);
  updateFreeShipHint();
  
  c.querySelectorAll('[data-remove-order]').forEach(b => 
    b.addEventListener('click', () => removeOrderManually(b.getAttribute('data-remove-order')))
  );
  c.querySelectorAll('[data-cancel-order]').forEach(b => 
    b.addEventListener('click', () => cancelOrder(b.getAttribute('data-cancel-order')))
  );
  c.querySelectorAll('[data-reorder-order]').forEach(b => 
    b.addEventListener('click', () => reorderOrder(b.getAttribute('data-reorder-order')))
  );
  c.querySelectorAll('[data-edit-note]').forEach(b => b.addEventListener('click', async () => {
    const idx = parseInt(b.getAttribute('data-edit-note'));
    const item = cartItems[idx]; if (!item) return;
    const p = allProducts.find(x => x.id === item.productId) || {};
    const note = await askProductDetails({ name: item.name, detailsLabel: p.detailsLabel || item.detailsLabel, detailsOptions: p.detailsOptions || item.detailsOptions }, item.note || '');
    if (note === null) return;
    const dup = cartItems.findIndex((x, k) => k !== idx && x.productId === item.productId && String(x.note || '') === note);
    if (dup >= 0) { cartItems[dup].quantity += item.quantity; cartItems.splice(idx, 1); }
    else item.note = note;
    saveCart(); renderCartPage();
  }));
  c.querySelectorAll('[data-qty-idx]').forEach(b => 
    b.addEventListener('click', () => changeQty(parseInt(b.getAttribute('data-qty-idx')), parseInt(b.getAttribute('data-qty-delta'))))
  );
  c.querySelectorAll('[data-remove-idx]').forEach(b => 
    b.addEventListener('click', () => removeItem(parseInt(b.getAttribute('data-remove-idx'))))
  );
  c.querySelectorAll('[data-save-idx]').forEach(b => b.addEventListener('click', () => {
    const idx = parseInt(b.getAttribute('data-save-idx')); const it = cartItems[idx]; if (!it) return;
    if (!wishlist.includes(it.productId)) wishlist.push(it.productId);
    const removed = { ...it };
    cartItems.splice(idx, 1);
    saveWishlist(); saveCart(); renderCartPage();
    window.__cxUndo('نُقل المنتج إلى المفضلة', () => { cartItems.splice(Math.min(idx, cartItems.length), 0, removed); saveCart(); renderCartPage(); });
  }));
  c.querySelectorAll('[data-sug-add]').forEach(b => b.addEventListener('click', () => addToCart(b.getAttribute('data-sug-add'))));
  $('#continueShoppingBtn')?.addEventListener('click', () => switchPage('home'));
  $('#continueShoppingBtn2')?.addEventListener('click', () => switchPage('home'));
  $('#openCheckoutBtn')?.addEventListener('click', openCheckoutModal);
  $('#clearCartBtn')?.addEventListener('click', clearCart);
}

// ============================================================
// ===== Order Actions =====
// ============================================================
async function removeOrderManually(oid) {
  if (!await window.proConfirm('حذف الطلب؟')) return;
  if (database) {
    try { await remove(ref(database, `orders/${oid}`)); } catch (e) {}
  }
  myOrders = myOrders.filter(o => o.orderId !== oid);
  OrderTimerManager.clearTimer(oid);
  saveOrders();
  renderCartPage();
}

async function cancelOrder(oid) {
  if (!await window.proConfirm('هل تريد إلغاء هذا الطلب؟ سيتم حذفه نهائياً')) return;
  const order = myOrders.find(o => o.orderId === oid);
  if (!order) return;
  if (order.status !== 'pending') { 
    NotificationSystem.warning('لا يمكن إلغاء طلب غير معلق'); 
    return; 
  }
  try {
    if (database) {
      const rm = { ['orders/' + oid]: null };
      [...new Set((order.items || []).map(i => i.vendorId).filter(Boolean))].forEach(v => { rm['vendorOrders/' + v + '/' + oid] = null; });
      await update(ref(database), rm);
    }
    myOrders = myOrders.filter(o => o.orderId !== oid);
    OrderTimerManager.clearTimer(oid);
    saveOrders();
    NotificationSystem.success('✅ تم إلغاء الطلب وحذفه بنجاح');
    renderCartPage();
  } catch (e) { 
    NotificationSystem.error('فشل الإلغاء'); 
  }
}

function changeQty(idx, d) {
  if (idx < 0 || idx >= cartItems.length) return;
  const item = cartItems[idx];
  const nq = (item.quantity || 0) + d;
  if (nq < 1) { 
    removeItem(idx); 
    return; 
  }
  const p = allProducts.find(x => x.id === item.productId);
  const ms = (p?.quantity || item.maxQty || 99) - productQtyInCart(item.productId, idx);
  if (nq > ms && d > 0) { 
    NotificationSystem.warning(`الحد الأقصى ${ms}`); 
    return; 
  }
  item.quantity = nq;
  saveCart();
  renderCartPage();
}

window.__cxUndo = function (msg, undo) {
  document.getElementById('cxSnack')?.remove();
  const el = document.createElement('div'); el.id = 'cxSnack';
  el.innerHTML = `<span>${msg}</span><button type="button">تراجع</button>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const kill = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); };
  el.querySelector('button').onclick = () => { undo(); kill(); };
  setTimeout(kill, 5000);
};
function removeItem(idx) {
  if (idx < 0 || idx >= cartItems.length) return;
  const removed = { ...cartItems[idx] };
  cartItems.splice(idx, 1);
  saveCart();
  renderCartPage();
  window.__cxUndo('تم حذف المنتج من السلة', () => { cartItems.splice(Math.min(idx, cartItems.length), 0, removed); saveCart(); renderCartPage(); });
}

async function clearCart() {
  if (cartItems.length === 0) { 
    NotificationSystem.info('السلة فارغة'); 
    return; 
  }
  if (!await window.proConfirm('⚠️ هل أنت متأكد من تفريغ السلة بالكامل؟')) return;
  cartItems = [];
  saveCart();
  NotificationSystem.success('✅ تم تفريغ السلة بنجاح');
  renderCartPage();
}

// ============================================================
// ===== Checkout =====
// ============================================================
function openCheckoutModal(options = {}) {
  if (cartItems.length === 0) { 
    NotificationSystem.warning('السلة فارغة'); 
    return; 
  }
  if (!options.skipAuth && !isAuthTermsAccepted()) {
    openAuthModal({ resume: { type: 'checkout' } });
    return;
  }
  resetPaymentSelection();
  removeCoupon();
  if (!$('#checkoutModalOverlay')?.classList.contains('show')) pushStoreLayerHistory('checkout');
  $('#checkoutModalOverlay')?.classList.add('show');
  $('#checkoutForm')?.reset();
  fillCheckoutProfile();
  const existingPhone = $('#custPhone')?.value.trim();
  if (existingPhone) checkFirstOrderEligibility(existingPhone, true);
  const fb = $('#checkoutFeedback');
  if (fb) { 
    fb.style.display = 'none'; 
    fb.textContent = ''; 
  }
  updateTotalSummary();
  if (window.__ckReset) window.__ckReset();
}

function closeCheckoutModal(fromHistory = false) {
  const modal = $('#checkoutModalOverlay');
  if (!modal) return;
  if (!fromHistory && modal.classList.contains('show')) {
    closeStoreLayerFromButton('checkout', () => modal.classList.remove('show'));
    return;
  }
  modal.classList.remove('show');
}

// إغلاق صفحة إتمام الطلب بعد الإرسال: يعيد الخطوات للأولى أولاً حتى لا يعتبر زر الرجوع
// الإغلاقَ رجوعاً من خطوة المراجعة، ثم يغلق الصفحة فوراً ويرتّب سجل المتصفح.
function closeCheckoutAfterOrder() {
  return new Promise(resolve => {
    const modal = $('#checkoutModalOverlay');
    try { window.__ckReset && window.__ckReset(); } catch (e) {}
    if (!modal || !modal.classList.contains('show')) { resolve(); return; }
    modal.classList.remove('show');
    const st = history.state;
    if (st && st[STORE_HISTORY_KEY] === true && st.layer === 'checkout') {
      let done = false;
      const fin = () => { if (done) return; done = true; window.removeEventListener('popstate', fin); resolve(); };
      window.addEventListener('popstate', fin);
      setTimeout(fin, 400);
      try { history.back(); } catch (e) { fin(); }
    } else {
      resolve();
    }
  });
}

$('#cancelCheckout')?.addEventListener('click', closeCheckoutModal);
document.getElementById('clearSavedCheckout')?.addEventListener('click', clearCheckoutProfile);
// تغيير المنطقة أو طريقة الدفع يعيد حساب التوصيل والإجمالي فوراً
document.getElementById('custZone')?.addEventListener('change', () => updateTotalSummary());
document.getElementById('custName')?.addEventListener('input', () => updateTotalSummary());

$('#checkoutModalOverlay')?.addEventListener('click', function(e) { 
  if (e.target === this) closeCheckoutModal(); 
});

$('#applyCouponBtn')?.addEventListener('click', function() {
  const input = document.getElementById('couponInput');
  if (!input) return;
  const code = input.value.trim();
  if (!code) { 
    NotificationSystem.warning('⚠️ أدخل كود الخصم'); 
    return; 
  }
  const result = applyCoupon(code);
  if (result.success) { 
    NotificationSystem.success(result.message); 
    updateTotalSummary(); 
  } else { 
    NotificationSystem.error(result.message); 
    const statusEl = document.getElementById('couponStatus');
    if (statusEl) { 
      statusEl.innerHTML = `<span style="color:var(--danger);font-weight:700;">${result.message}</span>`; 
      setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 4000); 
    }
  }
});

document.getElementById('custPhone')?.addEventListener('blur', function() {
  localStorage.setItem('professional_checkout_phone', this.value.trim());
  checkFirstOrderEligibility(this.value.trim(), false);
});

async function submitOrderImpl(e) {
  e.preventDefault();
  const name = $('#custName')?.value.trim();
  const address = $('#custAddress')?.value.trim();
  const phone = $('#custPhone')?.value.trim();
  const zoneKey = getSelectedZoneKey();
  const fb = $('#checkoutFeedback');
  
  if (!zoneKey) {
    if (fb) {
      fb.style.display = 'block';
      fb.style.background = 'var(--danger-light)';
      fb.style.color = 'var(--danger)';
      fb.textContent = '⚠️ اختر منطقة التوصيل أولاً';
    }
    $('#custZone')?.focus();
    return;
  }
  
  if (!name || !address || !phone) { 
    if (fb) { 
      fb.style.display = 'block'; 
      fb.style.background = 'var(--danger-light)'; 
      fb.style.color = 'var(--danger)'; 
      fb.textContent = '⚠️ املأ جميع الحقول'; 
    } 
    return; 
  }
  
  if (!/^01[0-9]{9}$/.test(phone)) { 
    if (fb) { 
      fb.style.display = 'block'; 
      fb.style.background = 'var(--danger-light)'; 
      fb.style.color = 'var(--danger)'; 
      fb.textContent = '⚠️ رقم هاتف غير صحيح'; 
    } 
    return; 
  }
  
  if (cartItems.length === 0) { 
    closeCheckoutModal(); 
    return; 
  }
  
  // منتجات تتطلب تفاصيل (مثلاً أضيفت قبل تفعيل الخيار) لا بد أن تكتمل قبل الإرسال
  const missingDetails = cartItems.find(i => !i.note && allProducts.find(x => x.id === i.productId)?.needsDetails === true);
  if (missingDetails) {
    await closeCheckoutAfterOrder();
    switchPage('cart');
    NotificationSystem.warning(`"${missingDetails.name}" يحتاج تفاصيل — احذفه وأضفه من جديد لتحديدها`);
    return;
  }
  
  saveCheckoutProfile(name, address, phone, zoneKey);
  
  if (appliedCoupon) {
    const validation = validateCoupon(appliedCoupon.code);
    if (!validation.valid) { 
      NotificationSystem.error(`⚠️ ${validation.message}`); 
      removeCoupon(); 
      return; 
    }
    const alreadyUsed = await hasCustomerUsedCoupon(validation.coupon, phone);
    if (alreadyUsed) {
      NotificationSystem.error('❌ لقد استخدمت هذا الكوبون من قبل. كل عميل يمكنه استخدام الكوبون مرة واحدة فقط.');
      removeCoupon();
      return;
    }
  }
  
  await checkFirstOrderEligibility(phone, false);
  
  const subtotal = cartItems.reduce((s, i) => s + ((i.finalPrice || i.price || 0)) * (i.quantity || 0), 0);
  const fs = isFreeShipping();
  let df = (fs || isFirstOrderFreeShipping()) ? 0 : getDeliveryFee();
  const cf = (selectedPaymentMethod === 'cod' ? codFee : 0);
  const disc = calculateCouponDiscount(subtotal);
  const gt = subtotal + df + cf - disc;
  
  const orderData = {
    items: cartItems.map(i => ({ 
      productId: i.productId, 
      name: i.name, 
      price: i.finalPrice || i.price || 0, 
      quantity: i.quantity, 
      image: i.image || '',
      ...(i.note ? { customNote: String(i.note).slice(0, 120) } : {}),
      ...(allProducts.find(x => x.id === i.productId)?.vendorId ? { vendorId: allProducts.find(x => x.id === i.productId).vendorId } : {})
    })),
    subtotal,
    deliveryFee: df,
    shippingZone: zoneKey,
    shippingZoneName: getZoneName(zoneKey),
    ...(isDepositRequired(df) ? { requiresDeposit: true, depositAmount: Math.min(getDepositAmount(), Math.max(0, gt)), depositPaid: false } : {}),
    codFee: cf,
    total: Math.max(0, gt),
    recipientName: name,
    address,
    phone,
    paymentMethod: selectedPaymentMethod,
    coupon: appliedCoupon ? { code: appliedCoupon.code, discount: disc } : null,
    status: 'pending',
    createdAt: Date.now()
  };
  
  const btn = $('#confirmOrder');
  if (btn) { 
    btn.disabled = true; 
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الإرسال...'; 
  }
  
  if (database) {
    try {
      // الخادم يعيد حساب الأسعار والشحن والكوبون من قاعدة البيانات (api/place-order)
      let serverRes = null, serverJson = null;
      try {
        serverRes = await fetch('/api/place-order', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            items: cartItems.map(i => ({ productId: i.productId, quantity: i.quantity, note: i.note || '' })),
            recipientName: name, address, phone, zone: zoneKey, zoneName: getZoneName(zoneKey),
            paymentMethod: selectedPaymentMethod, couponCode: appliedCoupon ? appliedCoupon.code : ''
          })
        });
        serverJson = await serverRes.json().catch(() => null);
      } catch (netErr) { serverRes = null; }
      const serverOk = !!(serverRes && serverRes.ok && serverJson && serverJson.ok);
      if (serverRes && !serverOk && ![404, 405, 503].includes(serverRes.status) && serverRes.status < 500) {
        const sErr = new Error(serverJson?.error === 'coupon_used' ? 'COUPON_ALREADY_USED' : 'SERVER_REJECTED');
        sErr.userMessage = serverJson?.message || '';
        throw sErr;
      }
      if (serverOk) {
        Object.keys(orderData).forEach(k => delete orderData[k]);
        Object.assign(orderData, serverJson.order);
      }
      const nr = serverOk ? { key: serverJson.orderId } : push(ref(database, 'orders'));
      if (!serverOk) {
      const phoneHash = await hashFirstOrderPhone(phone);
      if (!phoneHash) throw new Error('PHONE_HASH_FAILED');

      const updates = {};
      updates['orders/' + nr.key] = orderData;
      // تقسيم الطلب على التجار: كل تاجر يرى منتجاته فقط (بدون بيانات العميل)
      const partsByVendor = {};
      orderData.items.forEach(it => {
        if (!it.vendorId) return;
        const { vendorId, ...clean } = it;
        (partsByVendor[vendorId] = partsByVendor[vendorId] || []).push(clean);
      });
      Object.entries(partsByVendor).forEach(([vid, items]) => {
        updates['vendorOrders/' + vid + '/' + nr.key] = {
          orderId: nr.key, shortId: String(nr.key).slice(-8), createdAt: orderData.createdAt, status: 'pending',
          items, subtotal: items.reduce((t, x) => t + Number(x.price || 0) * Number(x.quantity || 0), 0)
        };
      });
      updates['orderPhoneIndex/' + phoneHash] = {
        hasOrder: true,
        createdAt: Date.now()
      };
      await update(ref(database), updates);

      if (appliedCoupon) {
        const phoneHashForCoupon = await hashFirstOrderPhone(phone);
        const couponId = activeCoupons[appliedCoupon.code]?.id;
        if (couponId && phoneHashForCoupon) {
          try {
            const usedRef = ref(database, `couponUses/${couponId}/${phoneHashForCoupon}`);
            const usedSnap = await get(usedRef);
            if (!usedSnap.exists()) {
              await set(usedRef, { usedAt: Date.now() });
              try {
                await update(ref(database, `coupons/${couponId}`), {
                  usedCount: increment(1),
                  lastUsedAt: Date.now()
                });
              } catch (couponCounterError) {
                console.warn('تعذر تحديث عداد الكوبون، لكن الطلب تم حفظه:', couponCounterError);
              }
            }
          } catch (couponSyncError) {
            console.warn('تعذر مزامنة استخدام الكوبون، لكن الطلب تم حفظه:', couponSyncError);
          }
        }
      }
      
      }
      myOrders.unshift({ orderId: nr.key, ...orderData, rejectionReason: '' });
      cartItems = [];
      saveCart();
      saveOrders();
      removeCoupon();
      await closeCheckoutAfterOrder();
      NotificationSystem.success('تم إرسال الطلب!', '🎉 تم!');
      if (orderData.requiresDeposit) NotificationSystem.warning('لتأكيد طلبك: حوّل ' + fmtMoney(orderData.depositAmount) + ' ج (إثبات جدية بقيمة الشحن) وأرسل لقطة الشاشة على واتساب. سيتم خصمها من الفاتورة.');
      renderCartPage();
      switchPage('cart');
      try { window.__orderDone && window.__orderDone({ orderId: nr.key, ...orderData }); } catch (_) {}
      if (btn) { 
        btn.disabled = false; 
        btn.innerHTML = '🚀 إرسال الطلب'; 
      }
      return;
    } catch (err) {
      console.error('❌ خطأ في إرسال الطلب:', err);
      if (err?.message === 'COUPON_ALREADY_USED') {
        NotificationSystem.error('❌ لقد استخدمت هذا الكوبون من قبل. كل عميل يمكنه استخدامه مرة واحدة فقط.');
        removeCoupon();
        if (btn) { 
          btn.disabled = false; 
          btn.innerHTML = '🚀 إرسال الطلب'; 
        }
        return;
      }
      if (err?.message === 'SERVER_REJECTED') {
        NotificationSystem.error(err.userMessage || 'تعذر إرسال الطلب، راجع السلة وحاول مرة أخرى.');
        if (btn) { btn.disabled = false; btn.innerHTML = '🚀 إرسال الطلب'; }
        return;
      }
      const serverCode = err?.code || err?.message || 'UNKNOWN_ERROR';
      console.error('تفاصيل خطأ Firebase:', serverCode, err);
      if (serverCode === 'PERMISSION_DENIED' || serverCode === 'permission-denied') {
        NotificationSystem.error('تم تسجيل الدخول، لكن قواعد Firebase تمنع حفظ الطلب. يجب تحديث صلاحيات العملاء في Realtime Database.');
      } else {
        NotificationSystem.error('تعذر إرسال الطلب إلى الخادم. سلتك محفوظة، تأكد من اتصالك وحاول مرة أخرى.');
      }
      // لا نفرّغ السلة ولا نعرض نجاحًا كاذبًا: الطلب لم يصل للخادم
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '🚀 إرسال الطلب';
      }
      return;
    }
  }
  
  // Local fallback (فقط عند عدم توفر قاعدة البيانات أصلًا)
  const lid = 'LOCAL-' + Date.now().toString(36).toUpperCase().slice(-6);
  myOrders.unshift({ orderId: lid, ...orderData, rejectionReason: '' });
  cartItems = [];
  saveCart();
  saveOrders();
  removeCoupon();
  await closeCheckoutAfterOrder();
  NotificationSystem.success('تم الحفظ محلياً', '🎉 تم!');
  renderCartPage();
  switchPage('cart');
  if (btn) { 
    btn.disabled = false; 
    btn.innerHTML = '🚀 إرسال الطلب'; 
  }
}

let orderSubmitInFlight = false;
$('#confirmOrder')?.addEventListener('click', async function(e) {
  e.preventDefault();
  if (orderSubmitInFlight) return;          // منع الإرسال المتكرر
  orderSubmitInFlight = true;
  const b = this;
  b.disabled = true;
  b.setAttribute('aria-busy', 'true');
  b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الإرسال...';
  try {
    await submitOrderImpl(e);
  } catch (err) {
    console.error('خطأ غير متوقع أثناء إرسال الطلب:', err);
    NotificationSystem.error('حدث خطأ غير متوقع، حاول مرة أخرى.');
  } finally {
    orderSubmitInFlight = false;
    b.disabled = false;
    b.removeAttribute('aria-busy');
    b.innerHTML = '🚀 إرسال الطلب';
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#checkoutModalOverlay')?.classList.contains('show')) closeCheckoutModal();
  if (e.key === 'Escape' && $('#productDetailModal')?.classList.contains('show')) closeProductDetail();
});

