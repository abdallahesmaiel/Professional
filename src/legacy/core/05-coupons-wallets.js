// ===== Coupons =====
const defaultCoupons = {}; /* لا توجد أكواد ثابتة: الأكواد تأتي من لوحة التحكم (Firebase) فقط */

let activeCoupons = { ...defaultCoupons };
let couponListenerActive = false;

function loadCouponsFromFirebase() {
  if (!database) return;
  if (couponListenerActive) return;
  couponListenerActive = true;
  try {
    const couponsRef = ref(database, 'coupons');
    onValue(couponsRef, (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const loadedCoupons = {};
        for (const key in data) {
          if (data.hasOwnProperty(key) && key !== '_init') {
            const coupon = data[key];
            if (!coupon || !String(coupon.code || '').trim()) continue;
            loadedCoupons[String(coupon.code).toUpperCase().trim()] = {
              type: coupon.type || 'percent',
              value: coupon.value || 0,
              description: coupon.description || '',
              freeShipping: coupon.type === 'free_shipping',
              active: coupon.active !== false,
              maxUses: coupon.maxUses !== undefined ? coupon.maxUses : null,
              usedCount: coupon.usedCount || 0,
              expiryDate: coupon.expiryDate || null,
              id: key
            };
          }
        }
        if (Object.keys(loadedCoupons).length > 0) {
          activeCoupons = { ...defaultCoupons, ...loadedCoupons };
        } else {
          activeCoupons = { ...defaultCoupons };
        }
        checkAppliedCouponValidity();
      } else {
        activeCoupons = { ...defaultCoupons };
      }
    }, (error) => {
      console.warn('⚠️ فشل تحميل الكوبونات من Firebase:', error);
      activeCoupons = { ...defaultCoupons };
    });
  } catch (e) {
    console.warn('⚠️ خطأ في تحميل الكوبونات:', e);
    activeCoupons = { ...defaultCoupons };
  }
}

async function hasCustomerUsedCoupon(coupon, phone) {
  if (!coupon || !phone || !database || !coupon.id) return false;
  try {
    const phoneHash = await hashFirstOrderPhone(phone);
    if (!phoneHash) return false;
    const snap = await get(ref(database, `couponUses/${coupon.id}/${phoneHash}`));
    return snap.exists();
  } catch (e) {
    console.warn('Coupon customer usage check failed:', e);
    return false;
  }
}

function validateCoupon(couponCode) {
  const code = couponCode.toUpperCase().trim();
  const coupon = activeCoupons[code];
  if (!coupon) return { valid: false, message: '❌ كود غير صحيح' };
  if (coupon.active === false) return { valid: false, message: '❌ هذا الكوبون غير مفعل حالياً' };
  if (coupon.expiryDate) {
    const expiry = new Date(coupon.expiryDate);
    const now = new Date();
    if (expiry < now) return { valid: false, message: '❌ انتهت صلاحية الكوبون' };
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, message: `❌ تم استخدام الحد الأقصى للكوبون (${coupon.maxUses})` };
  }
  return { valid: true, coupon: coupon };
}

function checkAppliedCouponValidity() {
  if (!appliedCoupon) return;
  const validation = validateCoupon(appliedCoupon.code);
  if (!validation.valid) {
    const oldCoupon = appliedCoupon.code;
    removeCoupon();
    NotificationSystem.warning(`⚠️ تم إلغاء الكوبون ${oldCoupon}: ${validation.message}`);
  }
}

function applyCoupon(code) {
  const validation = validateCoupon(code);
  if (!validation.valid) return { success: false, message: validation.message };
  const coupon = validation.coupon;
  if (appliedCoupon && appliedCoupon.code === code.toUpperCase().trim()) {
    return { success: false, message: '⚠️ الكود مفعل بالفعل' };
  }
  appliedCoupon = { 
    code: code.toUpperCase().trim(), 
    ...coupon, 
    maxUses: coupon.maxUses, 
    usedCount: coupon.usedCount 
  };
  couponDiscount = 0;
  const statusEl = document.getElementById('couponStatus');
  if (statusEl) {
    statusEl.innerHTML = `<span class="coupon-applied"><i class="fa-solid fa-check"></i> تم تطبيق ${escapeStoreHtml(coupon.description)}</span>`;
  }
  updateTotalSummary();
  return { success: true, message: `✅ تم تطبيق ${coupon.description}` };
}

function removeCoupon() {
  appliedCoupon = null;
  couponDiscount = 0;
  updateTotalSummary();
  const st = $('#couponStatus');
  if (st) st.textContent = '';
}

function calculateCouponDiscount(subtotal) {
  if (!appliedCoupon) return 0;
  if (appliedCoupon.type === 'percent') return subtotal * (appliedCoupon.value / 100);
  if (appliedCoupon.type === 'free_shipping') return 0;
  if (appliedCoupon.type === 'fixed') return Math.min(appliedCoupon.value, subtotal);
  return 0;
}

function isFreeShipping() {
  return appliedCoupon && appliedCoupon.freeShipping === true;
}

function updateTotalSummary() {
  const se = document.getElementById('subtotalAmount');
  const de = document.getElementById('deliveryAmount');
  const ce = document.getElementById('codFeeAmount');
  const ge = document.getElementById('grandTotalAmount');
  const dr = document.getElementById('deliveryRow');
  const cr = document.getElementById('codFeeRow');
  const cdRow = document.getElementById('couponDiscountRow');
  const cdAmt = document.getElementById('couponDiscountAmount');
  if (!se || !de || !ce || !ge) return;

  const st = cartItems.reduce((s, i) => s + ((i.finalPrice || i.price || 0)) * (i.quantity || 0), 0);
  const fs = isFreeShipping();
  let df = fs ? 0 : getDeliveryFee();
  const cod = selectedPaymentMethod === 'cod' ? codFee : 0;
  const disc = calculateCouponDiscount(st);
  couponDiscount = disc;
  let gt = st + df + cod - disc;

  se.textContent = st.toFixed(2) + ' ج';
  de.textContent = df === 0 ? 'مجاناً 🎉' : df.toFixed(2) + ' ج';
  ce.textContent = cod.toFixed(2) + ' ج';

  if (cdRow) {
    if (disc > 0) {
      cdRow.style.display = 'flex';
      cdAmt.textContent = `-${disc.toFixed(2)} ج`;
    } else {
      cdRow.style.display = 'none';
    }
  }

  ge.textContent = Math.max(0, gt).toFixed(2) + ' ج';
  try {
    const sv = cartItems.reduce((a, i) => a + Math.max(0, Number(i.originalPrice || i.price || 0) - Number(i.finalPrice || i.price || 0)) * (i.quantity || 0), 0) + (disc || 0);
    let n = document.getElementById('savingsNote');
    if (!n) { n = document.createElement('div'); n.id = 'savingsNote'; (ge.closest('.breakdown-row, .summary-row, .total-row') || ge.parentElement).insertAdjacentElement('afterend', n); }
    n.style.display = sv > 0.009 ? 'block' : 'none';
    n.textContent = `🎉 وفّرت ${sv.toFixed(2)} ج في هذه الطلبية`;
  } catch (_) {}
  updateFreeShipHint();
  if (dr) { dr.classList.toggle('free', df === 0); dr.style.display = 'flex'; }
  if (cr) cr.style.display = (cod > 0) ? 'flex' : 'none';
  refreshZoneUI();
  updateDepositNotice(df, gt);
}

// قراءة إعدادات ثابتة: تظهر فوراً من الكاش ثم تتحدث مرة واحدة بـ get() (بدل مستمع دائم)
async function loadSettingCached(path, ttlMs, cb) {
  const key = 'store_setting_' + path.replace(/\W+/g, '_');
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
  if (cached && cached.v !== undefined) { try { cb(cached.v); } catch (e) { console.warn(e); } }
  if (cached && Date.now() - (cached.t || 0) < ttlMs) return;
  if (!database) return;
  try {
    const snap = await get(ref(database, path));
    const v = snap.exists() ? snap.val() : null;
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch (_) {}
    if (!cached || JSON.stringify(cached.v) !== JSON.stringify(v)) cb(v);
  } catch (e) { console.warn('settings', path, e); }
}

// ===== Wallets =====
let walletsLoaded = false;
function applyPaymentAvailability() {
  const g = document.getElementById('paymentMethodsGrid');
  if (!g) return;
  g.querySelectorAll('.payment-method-option').forEach(o => {
    const k = o.getAttribute('data-payment');
    const ok = k === 'cod' || (walletsLoaded && !!walletNumbers[k]);
    if (ok) o.style.removeProperty('display'); else o.style.setProperty('display', 'none', 'important');
    o.dataset.pmOff = ok ? '' : '1';
  });
  const sel = g.querySelector('.payment-method-option.selected');
  if (!sel || sel.dataset.pmOff === '1') { try { resetPaymentSelection(); } catch (_) {} }
}
function loadWalletNumbers() {
  if (!database) return;
  try {
    loadSettingCached('settings/wallets', 10 * 60 * 1000, v => {
      // الأرقام من Firebase فقط: أي طريقة بدون رقم تختفي من خطوة الدفع (لا نستخدم أرقام افتراضية)
      Object.keys(PAYMENT_METHODS).forEach(k => { if (k !== 'cod') walletNumbers[k] = String((v && v[k]) || '').trim(); });
      walletsLoaded = true;
      const u = document.getElementById('dnNumbers'); if (u) { delete u.dataset.ready; }
      applyPaymentAvailability();
      updateWalletInfoBox();
    });
  } catch (e) {}
}

function setupPaymentMethods() {
  const g = document.getElementById('paymentMethodsGrid');
  if (!g) return;
  g.querySelectorAll('.payment-method-option').forEach(o => {
    o.addEventListener('click', function() {
      g.querySelectorAll('.payment-method-option').forEach(x => x.classList.remove('selected'));
      this.classList.add('selected');
      selectedPaymentMethod = this.getAttribute('data-payment');
      updateWalletInfoBox();
      updateTotalSummary();
    });
  });
  document.getElementById('copyWalletBtn')?.addEventListener('click', () => {
    const n = document.getElementById('walletNumber')?.textContent;
    if (n && n !== '****') {
      navigator.clipboard.writeText(n)
        .then(() => NotificationSystem.success('تم نسخ الرقم'))
        .catch(() => NotificationSystem.info('انسخ يدوياً'));
    }
  });
  applyPaymentAvailability();
  updateWalletInfoBox();
  updateTotalSummary();
}

function updateWalletInfoBox() {
  const wb = document.getElementById('walletInfoBox');
  const wl = document.getElementById('walletLabel');
  const wn = document.getElementById('walletNumber');
  if (!wb || !wl || !wn) return;
  const paymentConfig = {
    cod: { show: false },
    vodafone: { show: true, label: '📱 رقم فودافون كاش', number: walletNumbers.vodafone },
    etisalat: { show: true, label: '📱 رقم اتصالات كاش', number: walletNumbers.etisalat },
    orange: { show: true, label: '📱 رقم أورنج كاش', number: walletNumbers.orange },
    we: { show: true, label: '🏦 رقم وي باي', number: walletNumbers.we },
    instapay: { show: true, label: '⚡ رقم إنستا باي', number: walletNumbers.instapay },
    bank: { show: true, label: '🏦 رقم الحساب البنكي', number: walletNumbers.bank },
    visa: { show: true, label: '💳 رقم الفيزا', number: walletNumbers.visa }
  };
  const config = paymentConfig[selectedPaymentMethod] || paymentConfig['cod'];
  if (config.show) {
    wb.classList.add('show');
    wl.textContent = config.label;
    wn.textContent = config.number || '****';
  } else {
    wb.classList.remove('show');
  }
}

function resetPaymentSelection() {
  selectedPaymentMethod = 'cod';
  const g = document.getElementById('paymentMethodsGrid');
  if (g) {
    g.querySelectorAll('.payment-method-option').forEach(o => o.classList.remove('selected'));
    const c = g.querySelector('[data-payment="cod"]');
    if (c) c.classList.add('selected');
  }
  updateWalletInfoBox();
  updateTotalSummary();
}

