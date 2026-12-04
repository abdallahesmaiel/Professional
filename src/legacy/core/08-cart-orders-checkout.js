// ============================================================
// ===== Render Cart Page =====
// ============================================================


// ============================================================
// ===== Order Actions =====
// ============================================================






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




// ============================================================
// ===== Checkout =====
// ============================================================




// إغلاق صفحة إتمام الطلب بعد الإرسال: يعيد الخطوات للأولى أولاً حتى لا يعتبر زر الرجوع
// الإغلاقَ رجوعاً من خطوة المراجعة، ثم يغلق الصفحة فوراً ويرتّب سجل المتصفح.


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

