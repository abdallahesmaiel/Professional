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



function cleanStoreSocialUrl(u){const v=String(u||'').trim().replace(/[?&]mibextid=[^&]*/g,'').replace(/[?&]+$/,'');return /^https?:\/\//i.test(v)?v:'';}

function storeIntlPhone(raw){const d=String(raw||'').replace(/[^0-9]/g,'');if(!d)return '';if(d.length===12&&d.startsWith('20'))return '+'+d;if(d.length===11&&d.startsWith('0'))return '+20'+d.slice(1);if(d.length===10)return '+20'+d;return '+'+d;}
function setupStoreSocialLinks(){
  const box=document.getElementById('storeSocialLinks');
  if(!box||!database) return;
  get(ref(database,'settings/contact')).then(snap=>{
    if(!snap.exists()) return;
    const d=snap.val()||{};
    const phoneRaw=String(d.phone||'').trim();
    const phoneDigits=phoneRaw.replace(/[^0-9+]/g,'');
    const phoneIntl=storeIntlPhone(phoneRaw);
    storeWhatsappNumber=String(d.whatsapp||'').replace(/[^0-9]/g,'');window.__waNum=storeWhatsappNumber;
    const links={
      phone:phoneIntl?`tel:${phoneIntl}`:'',
      whatsapp:d.whatsapp?`https://wa.me/${String(d.whatsapp).replace(/[^0-9]/g,'')}`:'',
      facebook:cleanStoreSocialUrl(d.facebook),
      instagram:cleanStoreSocialUrl(d.instagram),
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


// ============================================================
// ===== Contact Page =====
// ============================================================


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


