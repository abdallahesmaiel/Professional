// ===== Utils =====
function calculateFinalPrice(bp, dt, dv) {
  if (!dt || dt === 'none' || !dv) return bp;
  const p = parseFloat(bp) || 0, v = parseFloat(dv) || 0;
  if (dt === 'amount') return Math.max(0, p - v);
  if (dt === 'percent') return Math.max(0, p - p * (Math.min(v, 100) / 100));
  return p;
}

function getDiscountLabel(dt, dv) {
  if (!dt || dt === 'none' || !dv) return '';
  return dt === 'amount' ? `خصم ${parseFloat(dv).toFixed(2)} ج` : `خصم ${parseFloat(dv)}%`;
}

function getEffectivePrice(p) {
  const bp = Number(p.price || 0), dt = p.discountType || 'none', dv = parseFloat(p.discountValue) || 0;
  const fp = calculateFinalPrice(bp, dt, dv);
  const hd = dt !== 'none' && dv > 0 && fp < bp;
  return { 
    basePrice: bp, 
    finalPrice: hd ? fp : bp, 
    hasDiscount: hd, 
    discountType: dt, 
    discountValue: dv, 
    discountLabel: hd ? getDiscountLabel(dt, dv) : '' 
  };
}

const CLOUDINARY_CLOUD_NAME = 'dzprjrvu7';

function optimizeCloudinaryUrl(u) {
  if (!u) return '';
  return u.includes('cloudinary.com') && u.includes('/upload/') && !u.includes('q_auto') ? u.replace('/upload/', '/upload/q_auto:good,f_auto/') : u;
}

function getThumbnailUrl(u, w = 400) {
  if (!u) return '';
  return u.includes('cloudinary.com') && u.includes('/upload/') ? u.replace('/upload/', `/upload/q_auto:good,f_auto,w_${w},c_limit/`) : u;
}

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ===== Notification System =====
const NotificationSystem = {
  icons: { 
    success: 'fa-circle-check', 
    error: 'fa-circle-xmark', 
    warning: 'fa-triangle-exclamation', 
    info: 'fa-circle-info' 
  },
  titles: { 
    success: 'تم بنجاح', 
    error: 'خطأ', 
    warning: 'تنبيه', 
    info: 'معلومة' 
  },
  show(msg, type = 'info', title = null, dur = 3500) {
    const c = document.getElementById('notificationCenter');
    if (!c) return;
    const n = document.createElement('div');
    n.className = `notification ${type}`;
    const safe = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])).replace(/&lt;(\/?)(b|strong|br)&gt;/gi, '<$1$2>');
    n.innerHTML = `
      <div class="notification-icon"><i class="fa-solid ${this.icons[type]}"></i></div>
      <div class="notification-content">
        <div class="notification-title">${safe(title || this.titles[type])}</div>
        <div class="notification-message">${safe(msg)}</div>
      </div>
      <button class="notification-close"><i class="fa-solid fa-xmark"></i></button>
    `;
    c.appendChild(n);
    const t = setTimeout(() => {
      if (n.parentNode) { 
        n.style.animation = 'notifOut 0.35s ease forwards'; 
        setTimeout(() => n.remove(), 350); 
      }
    }, dur);
    n.querySelector('.notification-close').addEventListener('click', () => { 
      clearTimeout(t); 
      n.remove(); 
    });
    while (c.children.length > 2) c.firstChild.remove();
  },
  success(m, t) { this.show(m, 'success', t); },
  error(m, t) { this.show(m, 'error', t); },
  warning(m, t) { this.show(m, 'warning', t); },
  info(m, t) { this.show(m, 'info', t); }
};

// ============================================================
// ===== Phone Notifications — additive, no DB structure changes =====
// ============================================================
const PHONE_NOTIFICATION_PERMISSION_KEY = 'professional_phone_notifications_permission_v1';
const PHONE_NOTIFICATION_STATUS_KEY = 'professional_phone_notification_status_v1';
const PHONE_NOTIFICATION_RETURN_KEY = 'professional_phone_notification_returns_v1';
let phoneNotificationRegistration = null;
let phoneNotificationOrderUnsubscribers = new Map();
let phoneNotificationReturnUnsubscribe = null;
let phoneNotificationReady = false;
let phoneNotificationStatusMemory = {};
let phoneNotificationReturnMemory = {};

function phoneNotificationStorageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) { return fallback; }
}
function phoneNotificationStorageSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

function getOrderNotificationInfo(status, order) {
  const s = String(status || 'pending').toLowerCase();
  const id = String(order?.orderId || '').slice(-8);
  const map = {
    pending:   { title:'⏳ جاري قبول الطلب', body:`طلبك #${id} قيد المراجعة وسيتم تحديثك عند قبوله.` },
    accepted:  { title:'✅ تم قبول الطلب', body:`تم قبول طلبك #${id} وجاري تجهيزه.` },
    processing:{ title:'⚙️ جاري تجهيز الطلب', body:`جاري تجهيز طلبك #${id}.` },
    delivering:{ title:'🚚 جاري توصيل الطلب', body:`طلبك #${id} في الطريق إليك.` },
    shipped:   { title:'📦 تم شحن الطلب', body:`تم شحن طلبك #${id} وجاري توصيله.` },
    delivered: { title:'✅ تم توصيل الطلب', body:`تم توصيل طلبك #${id} بنجاح.` },
    returned:  { title:'↩️ تم تسجيل المرتجع', body:`تم تسجيل إرجاع طلبك #${id}.` },
    rejected:  { title:'❌ تم رفض الطلب', body:`تم رفض طلبك #${id}. افتح التطبيق لمعرفة التفاصيل.` },
    cancelled: { title:'✕ تم إلغاء الطلب', body:`تم إلغاء طلبك #${id}.` }
  };
  return map[s] || null;
}

async function ensurePhoneNotificationPermission() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    NotificationSystem.warning('هذا المتصفح لا يدعم إشعارات الهاتف.');
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') {
    NotificationSystem.warning('الإشعارات مرفوضة من إعدادات المتصفح. اسمح بها للموقع ثم حاول مرة أخرى.');
    updatePhoneNotificationButton();
    return false;
  }
  try {
    const permission = await Notification.requestPermission();
    phoneNotificationStorageSet(PHONE_NOTIFICATION_PERMISSION_KEY, permission);
    updatePhoneNotificationButton();
    if (permission !== 'granted') {
      NotificationSystem.info('لم يتم السماح بإشعارات الهاتف.');
      return false;
    }
    await navigator.serviceWorker.ready;
    phoneNotificationReady = true;
    // FCM is initialized after permission is granted; failure here must not break local notifications.
    await activateFirebaseWebPush(false);
    NotificationSystem.success('🔔 تم تفعيل إشعارات الهاتف بنجاح');
    return true;
  } catch (e) {
    console.warn('Phone notification permission:', e);
    NotificationSystem.error('تعذر تفعيل إشعارات الهاتف.');
    return false;
  }
}

async function showPhoneNotification({title, body, tag, data={}}={}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const registration = phoneNotificationRegistration || await navigator.serviceWorker.ready;
    phoneNotificationRegistration = registration;
    const payload = {
      type:'SHOW_NOTIFICATION', title, body,
      tag: tag || `professional-${Date.now()}`,
      url:'./index.html',
      ...data
    };
    if (registration.active) {
      registration.active.postMessage(payload);
      return true;
    }
  } catch (e) { console.warn('showPhoneNotification:', e); }
  return false;
}

function updatePhoneNotificationButton() {
  const btn = document.getElementById('phoneNotificationBtn');
  const state = document.getElementById('phoneNotificationState');
  if (!btn || !state) return;
  const supported = 'Notification' in window && 'serviceWorker' in navigator;
  btn.classList.remove('enabled','denied');
  if (!supported) { state.textContent = 'غير مدعومة'; return; }
  if (Notification.permission === 'granted') {
    btn.classList.add('enabled'); state.textContent = 'مفعلة ✓';
  } else if (Notification.permission === 'denied') {
    btn.classList.add('denied'); state.textContent = 'مرفوضة';
  } else { state.textContent = 'غير مفعلة'; }
}

// مزامنة محتوى وأسعار الطلب مع Firebase (عند تعديل المدير للطلب قبل القبول)
function syncOrderContents(o, d) {
  if (!o || !d || typeof d !== 'object') return false;
  const snap = () => JSON.stringify([o.items, o.subtotal, o.deliveryFee, o.total, o.coupon || null, o.requiresDeposit, o.depositAmount, o.depositPaid, o.depositPaidAmount, o.shippingZoneName]);
  const before = snap();
  if (d.items) {
    const arr = Array.isArray(d.items) ? d.items : Object.values(d.items);
    o.items = arr.filter(Boolean).map(i => ({ ...i }));
  }
  if (d.subtotal != null) o.subtotal = Number(d.subtotal);
  if (d.deliveryFee != null) o.deliveryFee = Number(d.deliveryFee);
  if (d.total != null) o.total = Number(d.total);
  if (d.coupon) o.coupon = d.coupon;
  // إثبات الجدية (الشحن): يتزامن فوراً مع ما يسجله المدير
  o.requiresDeposit = d.requiresDeposit === true;
  o.depositAmount = d.depositAmount != null ? Number(d.depositAmount) : undefined;
  o.depositPaid = d.depositPaid === true;
  o.depositPaidAmount = d.depositPaidAmount != null ? Number(d.depositPaidAmount) : undefined;
  if (d.shippingZoneName) o.shippingZoneName = d.shippingZoneName;
  return before !== snap();
}

function markInitialOrderNotificationStatus(orderId, status) {
  const key = String(orderId || '');
  if (!key) return;
  phoneNotificationStatusMemory[key] = String(status || '');
  phoneNotificationStorageSet(PHONE_NOTIFICATION_STATUS_KEY, phoneNotificationStatusMemory);
}

async function notifyOrderStatusChange(order, previousStatus, nextStatus) {
  const id = String(order?.orderId || '');
  if (!id || String(previousStatus || '') === String(nextStatus || '')) return;
  const info = getOrderNotificationInfo(nextStatus, order);
  if (!info) return;
  await showPhoneNotification({
    title: info.title,
    body: info.body,
    tag: `order-status-${id}-${nextStatus}`,
    data: { notificationType:`order_${nextStatus}`, orderId:id, notificationId:`order-${id}-${nextStatus}` }
  });
}

function setupOrderPhoneNotificationListeners() {
  if (!database) return;

  // لا نلغي المستمعين الحاليين كل مرة؛ نضيف فقط الطلبات التي لم يتم ربطها.
  // هذا يمنع فقدان المستمع عند إضافة طلب جديد أو تحديث الطلبات.
  phoneNotificationStatusMemory =
    phoneNotificationStorageGet(PHONE_NOTIFICATION_STATUS_KEY, {}) || {};

  const currentIds = new Set();

  (myOrders || []).forEach(order => {
    const id = String(order?.orderId || '');
    if (!id || id.startsWith('LOCAL-')) return;

    currentIds.add(id);
    if (phoneNotificationOrderUnsubscribers.has(id)) return;

    const orderRef = ref(database, `orders/${id}`);
    const unsub = onValue(orderRef, async snap => {
      if (!snap.exists()) return;

      const data = snap.val() || {};
      const next = String(data.status || order.status || 'pending').toLowerCase();
      const wasDepositPaid = order.depositPaid === true;
      if (syncOrderContents(order, data)) {
        if (!wasDepositPaid && order.depositPaid) NotificationSystem.success('✅ تم تأكيد استلام تحويل إثبات الجدية. تم خصمه من إجمالي طلبك.');
        saveOrders();
        if (document.querySelector('#cartPage')?.classList.contains('active-page')) renderCartPage();
      }

      // في أول قراءة:
      // - إن كانت هناك حالة محفوظة من قبل نستخدمها.
      // - وإلا نستخدم الحالة المحلية للطلب.
      // لذلك إذا كان الطلب محليًا pending ثم أصبح accepted أثناء غياب المستخدم،
      // سيتم إرسال إشعار القبول فور عودة/فتح المتجر بدل تجاهل أول تغيير.
      const storedStatus = phoneNotificationStatusMemory[id];
      const localStatus = String(order.status || 'pending').toLowerCase();
      const previous = storedStatus == null
        ? localStatus
        : String(storedStatus).toLowerCase();

      if (previous !== next) {
        markInitialOrderNotificationStatus(id, next);

        order.status = next;
        if (data.acceptedAt) order.acceptedAt = Number(data.acceptedAt);
        if (data.deliveredAt) order.deliveredAt = Number(data.deliveredAt);
        if (data.returnedAt) order.returnedAt = Number(data.returnedAt);
        if (next === 'returned' && order.deliveredAt) OrderTimerManager.startDeliveredTimer(order.orderId);
        if (data.returnedQuantities) order.returnedQuantities = data.returnedQuantities;

        await notifyOrderStatusChange(order, previous, next);

        if (document.querySelector('#cartPage')?.classList.contains('active-page')) {
          renderCartPage();
        }
      } else {
        // أول قراءة متطابقة: ثبت الحالة حتى لا يتكرر الإشعار عند إعادة الربط.
        if (storedStatus == null) {
          markInitialOrderNotificationStatus(id, next);
        }
      }
    }, () => {});

    phoneNotificationOrderUnsubscribers.set(id, unsub);
  });

  // تنظيف المستمعين الخاصة بطلبات لم تعد موجودة محليًا.
  for (const [id, unsub] of phoneNotificationOrderUnsubscribers.entries()) {
    if (currentIds.has(id)) continue;
    try { unsub(); } catch (_) {}
    phoneNotificationOrderUnsubscribers.delete(id);
  }
}

async function setupReturnPhoneNotificationListener() {
  if (phoneNotificationReturnUnsubscribe) {
    try { phoneNotificationReturnUnsubscribe(); } catch (_) {}
    phoneNotificationReturnUnsubscribe = null;
  }
  if (!database) return;
  const phone = getSavedPhone();
  if (!phone) return;
  const phoneHash = await hashFirstOrderPhone(phone);
  if (!phoneHash) return;
  phoneNotificationReturnMemory = phoneNotificationStorageGet(PHONE_NOTIFICATION_RETURN_KEY, {}) || {};
  const returnRef = ref(database, `returnRequestIndex/${phoneHash}`);
  phoneNotificationReturnUnsubscribe = onValue(returnRef, async snap => {
    if (!snap.exists()) return;
    const data = snap.val() || {};
    for (const [id, item] of Object.entries(data)) {
      const status = String(item?.status || 'pending').toLowerCase();
      const previous = phoneNotificationReturnMemory[id];
      if (previous == null) {
        phoneNotificationReturnMemory[id] = status;
        continue;
      }
      if (previous === status) continue;
      phoneNotificationReturnMemory[id] = status;
      phoneNotificationStorageSet(PHONE_NOTIFICATION_RETURN_KEY, phoneNotificationReturnMemory);
      const invoice = String(item?.invoiceCode || item?.orderId || id).slice(-12);
      const info = {
        pending: {title:'⏳ طلب الاسترجاع قيد المراجعة', body:`تم استلام طلب الاسترجاع #${invoice} وجاري مراجعته.`},
        approved: {title:'✅ تمت الموافقة على المرتجع', body:`تمت الموافقة على طلب الاسترجاع #${invoice}.`},
        completed:{title:'💰 اكتملت عملية الاسترجاع', body:`اكتملت عملية الاسترجاع #${invoice}.`},
        rejected:{title:'❌ تم رفض طلب الاسترجاع', body:`تم رفض طلب الاسترجاع #${invoice}. افتح التطبيق لمعرفة التفاصيل.`}
      }[status];
      if (info) await showPhoneNotification({
        title:info.title, body:info.body,
        tag:`return-status-${id}-${status}`,
        data:{notificationType:`return_${status}`,returnId:id,notificationId:`return-${id}-${status}`}
      });
    }
    phoneNotificationStorageSet(PHONE_NOTIFICATION_RETURN_KEY, phoneNotificationReturnMemory);
  }, () => {});
}

function bindPhoneNotificationButton() {
  const btn = document.getElementById('phoneNotificationBtn');
  if (!btn || btn.dataset.bound === '1') return;
  btn.dataset.bound = '1';
  btn.addEventListener('click', async () => {
    // تأكيد واضح من المستخدم قبل ظهور نافذة سماح المتصفح.
    if ('Notification' in window && Notification.permission === 'default') {
      const wantsNotifications = await window.proConfirm(
        '🔔 هل تريد تفعيل إشعارات الهاتف؟\\n\\nاضغط «موافق» للسماح بإشعارات الطلبات والمرتجعات، أو «إلغاء» للمتابعة بدون تفعيل.'
      );
      if (!wantsNotifications) return;
    }
    const ok = await ensurePhoneNotificationPermission();
    if (ok) {
      await setupReturnPhoneNotificationListener();
      setupOrderPhoneNotificationListeners();
      await activateFirebaseWebPush(false);
      // اشتراك Web Push لتنبيهات الطلبات على تليفون صاحب المتجر (18-order-push.js)
      try {
        if (typeof window.enableOrderAlerts === 'function') {
          const res = await window.enableOrderAlerts();
          if (res && !res.ok && res.reason && res.reason !== 'denied') console.warn('order push:', res.reason);
        }
      } catch (e) { console.warn('order push:', e && e.message); }
      updatePhoneNotificationButton();
    }
  });
  updatePhoneNotificationButton();
}

