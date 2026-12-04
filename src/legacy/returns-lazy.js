// Lazy chunk: returns page. Loaded only when the returns page is first needed.
// Shares the store-core helpers through ctx; code is otherwise unchanged.
export function init(__ctx) {
const { hashFirstOrderPhone, get, ref, push, update, CompletedReturnsTimerManager, NotificationSystem, escapeStoreHtml, showPhoneNotification, getSavedPhone } = __ctx;
// ============================================================
// ===== Returns System (COMPLETELY REWRITTEN - FIXED) =====
// ============================================================

let returnsPageState = {
  currentFilter: 'eligible',
  eligible: [],
  pending: [],
  approved: [],
  completed: [],
  allRequests: [],
  allOrders: []
};


const RETURN_REQUEST_CACHE_KEY = 'professional_return_requests_cache_v2';

function getCachedCustomerReturnRequests() {
  try {
    const cached = JSON.parse(localStorage.getItem(RETURN_REQUEST_CACHE_KEY) || 'null');
    return Array.isArray(cached?.requests) ? cached.requests : [];
  } catch (_) {
    return [];
  }
}

function cacheCustomerReturnRequests(requests) {
  try {
    localStorage.setItem(RETURN_REQUEST_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      requests: Array.isArray(requests) ? requests : []
    }));
  } catch (_) {}
}

async function loadCustomerReturnRequests(options = {}) {
  const fresh = options.fresh === true;
  const cached = getCachedCustomerReturnRequests();

  // الاستخدام العادي في الواجهة يعرض الكاش فوراً.
  if (!fresh) return cached;
  if (!__ctx.db()) return cached;

  const phone = getSavedPhone();
  if (!phone) return cached;

  try {
    const phoneHash = await hashFirstOrderPhone(phone);
    if (!phoneHash) return cached;

    // الفهرس والجذر يُقرآن بالتوازي بدلاً من الانتظار المتسلسل.
    const [indexSnap, rootSnap] = await Promise.all([
      get(ref(__ctx.db(), `returnRequestIndex/${phoneHash}`)),
      get(ref(__ctx.db(), 'returnRequests')).catch(() => null)
    ]);

    if (!indexSnap?.exists()) {
      cacheCustomerReturnRequests([]);
      return [];
    }

    const data = indexSnap.val() || {};
    const rootData = rootSnap?.exists() ? (rootSnap.val() || {}) : {};
    const requests = [];

    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        requests.push({
          id: key,
          ...(data[key] || {}),
          ...(rootData[key] || {}),
          phoneHash
        });
      }
    }

    requests.sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));
    cacheCustomerReturnRequests(requests);
    return requests;
  } catch (e) {
    console.warn('Return request index failed:', e);
    return cached;
  }
}

function getAlreadyReturnedQuantities(orderId, requests) {
  const map = {};
  const order = (__ctx.myOrders() || []).find(o => String(o.orderId) === String(orderId));

  // سجل دائم على الطلب نفسه: لا يتأثر بحذف سجل المرتجع من لوحة الإدارة.
  const ledger = order?.returnedQuantities || {};
  Object.keys(ledger || {}).forEach(k => {
    const q = Number(ledger[k] || 0);
    if (q > 0) map[String(k)] = q;
  });

  // الطلبات pending تُضاف فوق السجل الدائم لأنها لم تُرحّل للدفتر الدائم بعد.
  // approved/completed لا تُجمع مرة أخرى إذا كان لها سجل دائم، حتى لا تتضاعف الكمية.
  (requests || []).forEach(r => {
    if (String(r.orderId) !== String(orderId)) return;
    const status = String(r.status || '').toLowerCase();
    if (status !== 'pending' && status !== 'approved' && status !== 'completed') return;
    (r.items || []).forEach(i => {
      const k = String(i.productId || '');
      if (!k) return;
      const q = Number(i.quantity || 0);
      if (status === 'pending') {
        map[k] = (map[k] || 0) + q;
      } else if (!(k in ledger)) {
        // توافق مع السجلات القديمة التي لم يكن فيها returnedQuantities على الطلب.
        map[k] = (map[k] || 0) + q;
      }
    });
  });
  return map;
}

function isOrderFullyReturned(order, requests) {
  if (!order) return false;
  const returned = getAlreadyReturnedQuantities(order.orderId, requests);
  return (order.items || []).every(item => {
    const original = Number(item.quantity || 0);
    const done = Number(returned[String(item.productId || '')] || 0);
    return original > 0 ? done >= original : true;
  });
}

function hasActiveReturnRequest(orderId, requests) {
  return (requests || []).some(r => 
    String(r.orderId) === String(orderId) && 
    ['pending', 'approved'].includes(String(r.status || '').toLowerCase())
  );
}

async function submitReturnRequest(order, selections, reason, details) {
  if (!__ctx.db()) throw new Error('قاعدة البيانات غير متاحة');
  
  const phone = String(order.phone || getSavedPhone()).trim();
  if (!phone) throw new Error('رقم الهاتف غير متوفر');
  
  const phoneHash = await hashFirstOrderPhone(phone);
  if (!phoneHash) throw new Error('تعذر التحقق من العميل');
  
  const deliveredAt = Number(order.deliveredAt || 0);
  if (!deliveredAt) throw new Error('الطلب لم يتم تسليمه بعد');
  
  if (Date.now() - deliveredAt > 24 * 60 * 60 * 1000) {
    throw new Error('انتهت مدة الاسترجاع (24 ساعة من التسليم)');
  }
  
  const requests = await loadCustomerReturnRequests({fresh:true});
  
  if (hasActiveReturnRequest(order.orderId, requests)) {
    throw new Error('يوجد طلب استرجاع قيد المراجعة لهذه الفاتورة');
  }
  
  const alreadyReturned = getAlreadyReturnedQuantities(order.orderId, requests);
  
  const items = [];
  for (const sel of selections) {
    const item = order.items?.[sel.index];
    if (!item) throw new Error('منتج غير صالح');
    
    const original = Number(item.quantity || 0);
    const already = alreadyReturned[String(item.productId || '')] || 0;
    const maxAllowed = Math.max(0, original - already);
    const qty = Math.floor(Number(sel.quantity || 0));
    
    if (qty < 1) {
      throw new Error(`الكمية المطلوبة من "${item.name || 'المنتج'}" يجب أن تكون 1 على الأقل`);
    }
    if (qty > maxAllowed) {
      throw new Error(`الكمية المطلوبة من "${item.name || 'المنتج'}" لا يمكن أن تتجاوز ${maxAllowed}`);
    }
    
    items.push({
      productId: item.productId || '',
      name: item.name || '',
      quantity: qty,
      price: Number(item.price ?? item.finalPrice ?? item.unitPrice ?? 0)
    });
  }
  
  if (!items.length) throw new Error('اختر منتجاً واحداً على الأقل');
  
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const requestRef = push(ref(__ctx.db(), 'returnRequests'));
  
  const requestData = {
    orderId: order.orderId,
    invoiceCode: String(order.invoiceCode || order.invoiceNumber || order.orderId || '').slice(-8),
    customerName: order.recipientName || '',
    phone,
    phoneHash,
    items,
    total,
    deliveryRefund: 0,
    refundTotal: total,
    reason: reason + (details ? ` - ${details}` : ''),
    deliveredAt,
    status: 'pending',
    requestedAt: Date.now()
  };
  
  const updates = {};
  updates[`returnRequests/${requestRef.key}`] = requestData;
  updates[`returnRequestIndex/${phoneHash}/${requestRef.key}`] = {
    orderId: requestData.orderId,
    invoiceCode: requestData.invoiceCode,
    status: 'pending',
    total,
    refundTotal: requestData.refundTotal,
    items: requestData.items,
    requestedAt: requestData.requestedAt
  };
  
  await update(ref(__ctx.db()), updates);
  console.log('✅ تم إرسال طلب الاسترجاع بنجاح:', requestRef.key);
  return requestRef.key;
}

function showReturnSuccessOverlay() {
  const overlay = document.createElement('div');
  overlay.className = 'return-success-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(26,15,7,0.85);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(8px);';
  overlay.innerHTML = `
    <div class="return-success-card" style="background:white;border-radius:24px;padding:32px 24px;max-width:420px;width:100%;text-align:center;box-shadow:0 30px 80px rgba(0,0,0,0.3);">
      <div style="width:80px;height:80px;border-radius:50%;background:linear-gradient(135deg,#10b981,#059669);display:flex;align-items:center;justify-content:center;margin:0 auto 20px;font-size:40px;color:white;box-shadow:0 8px 24px rgba(16,185,129,0.4);">
        <i class="fa-solid fa-check"></i>
      </div>
      <h3 style="color:var(--primary-dark);font-size:22px;font-weight:900;margin-bottom:12px;">
        تم استلام المرتجع بنجاح!
      </h3>
      <p style="color:var(--gray-600);font-size:14px;line-height:1.9;margin-bottom:20px;">
        ستظل مهلة الاسترجاع مرتبطة بوقت تسليم الطلب الأصلي ولمدة <strong style="color:var(--accent-dark);">24 ساعة</strong>.<br>
        ستصلك رسالة عند الموافقة على الاسترجاع.
      </p>
      <button onclick="this.closest('.return-success-overlay').remove();" 
        style="padding:12px 32px;border-radius:99px;background:linear-gradient(135deg,var(--primary),var(--primary-medium));color:white;border:none;font-family:'Cairo',sans-serif;font-weight:800;font-size:15px;cursor:pointer;box-shadow:0 4px 14px rgba(74,44,23,0.25);">
        حسناً، شكراً
      </button>
    </div>
  `;
  document.body.appendChild(overlay);
  setTimeout(() => { 
    if (overlay.parentElement) overlay.remove(); 
  }, 5000);
}

function showRefundSuccessModal(amount) {
  const modal = document.getElementById('refundSuccessModal');
  const amountEl = document.getElementById('refundModalAmount');
  if (modal) {
    if (amountEl && amount) amountEl.textContent = `${Number(amount).toFixed(2)} ج`;
    modal.classList.add('show');
  }
}

document.getElementById('refundModalClose')?.addEventListener('click', () => {
  document.getElementById('refundSuccessModal')?.classList.remove('show');
});

document.getElementById('refundSuccessModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'refundSuccessModal') {
    e.target.classList.remove('show');
  }
});

// ============================================================
// ===== ✅ حذف مرتجع مكتمل واحد (جديد) =====
// ============================================================
async function deleteCompletedReturn(returnId, phoneHash) {
  try {
    if (!__ctx.db() || !returnId) return false;
    
    const updates = {};
    updates[`returnRequests/${returnId}`] = null;
    if (phoneHash) {
      updates[`returnRequestIndex/${phoneHash}/${returnId}`] = null;
    }
    
    await update(ref(__ctx.db()), updates);
    console.log(`🗑️ تم حذف المرتجع المكتمل ${returnId}`);
    return true;
  } catch (error) {
    console.error('فشل حذف المرتجع المكتمل:', error);
    return false;
  }
}

// حذف طلب مرتجع مرفوض فقط من سجل العميل وقاعدة البيانات.
// لا يغيّر الكميات المسترجعة ولا حالة الطلب الأصلي.
async function deleteRejectedReturn(returnId, phoneHash) {
  try {
    if (!__ctx.db() || !returnId) return false;
    const updates = {};
    updates[`returnRequests/${returnId}`] = null;
    if (phoneHash) updates[`returnRequestIndex/${phoneHash}/${returnId}`] = null;
    await update(ref(__ctx.db()), updates);
    console.log(`🗑️ تم حذف المرتجع المرفوض ${returnId}`);
    return true;
  } catch (error) {
    console.error('فشل حذف المرتجع المرفوض:', error);
    return false;
  }
}

// عداد مستقل للمرتجعات المرفوضة: تختفي من صفحة العميل بعد 10 دقائق فقط.
const RejectedReturnsTimerManager = {
  timers: new Map(),
  intervals: new Map(),
  clear(id) {
    const t = this.timers.get(id); if (t) clearTimeout(t);
    const i = this.intervals.get(id); if (i) clearInterval(i);
    this.timers.delete(id); this.intervals.delete(id);
  },
  clearAll() { [...this.timers.keys()].forEach(id => this.clear(id)); [...this.intervals.keys()].forEach(id => this.clear(id)); },
  start(id, rejectedAt, onExpire) {
    this.clear(id);
    const remaining = Math.max(0, 10 * 60 * 1000 - (Date.now() - Number(rejectedAt || Date.now())));
    if (remaining <= 0) { onExpire?.(id); return; }
    this.timers.set(id, setTimeout(() => { this.clear(id); onExpire?.(id); }, remaining));
  },
  countdown(id, rejectedAt, cb) {
    const tick = () => {
      const rem = Math.max(0, 10 * 60 * 1000 - (Date.now() - Number(rejectedAt || Date.now())));
      const sec = Math.ceil(rem / 1000);
      cb?.(`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`);
    };
    this.clearIntervalOnly(id);
    tick();
    this.intervals.set(id, setInterval(tick, 1000));
  },
  clearIntervalOnly(id) {
    const i = this.intervals.get(id); if (i) clearInterval(i);
    this.intervals.delete(id);
  }
};

function setupRejectedReturnsTimers(requests) {
  RejectedReturnsTimerManager.clearAll();
  (requests || []).forEach(req => {
    const rejectedAt = Number(req.rejectedAt || req.requestedAt || Date.now());
    RejectedReturnsTimerManager.start(req.id, rejectedAt, () => {
      if (document.querySelector('#returnsPage')?.classList.contains('active-page')) renderReturnsPage();
    });
    const el = document.querySelector(`[data-rejected-countdown="${req.id}"]`);
    if (el) RejectedReturnsTimerManager.countdown(req.id, rejectedAt, v => { if (el.isConnected) el.textContent = v; });
  });
}

// ============================================================
// ===== ✅ تفعيل العدادات والحذف التلقائي (جديد) =====
// ============================================================
function setupCompletedReturnsTimers(requests) {
  // إيقاف أي عدادات قديمة
  CompletedReturnsTimerManager.clearAll();
  
  if (!requests || !requests.length) return;
  
  requests.forEach(req => {
    const completedAt = Number(req.completedAt || req.approvedAt || req.requestedAt || Date.now());
    const phoneHash = req.phoneHash || getSavedPhone();
    
    // 1. بدء عداد الحذف التلقائي بعد 24 ساعة
    CompletedReturnsTimerManager.startAutoDelete(req.id, completedAt, async (returnId) => {
      console.log(`🗑️ حذف تلقائي للمرتجع ${returnId} بعد انتهاء 24 ساعة`);
      
      const phone = getSavedPhone();
      const hash = await hashFirstOrderPhone(phone);
      
      const success = await deleteCompletedReturn(returnId, hash);
      
      if (success) {
        NotificationSystem.info('🗑️ تم حذف مرتجع مكتمل تلقائياً بعد 24 ساعة');
        
        // إعادة تحميل الصفحة إذا كانت مفتوحة
        if (document.querySelector('#returnsPage')?.classList.contains('active-page')) {
          renderReturnsPage();
        }
      }
    });
    
    // 2. بدء عداد العرض التنازلي
    const digitsEl = document.querySelector(`[data-countdown-digits="${req.id}"]`);
    if (digitsEl) {
      CompletedReturnsTimerManager.startCountdown(req.id, completedAt, (formatted) => {
        if (digitsEl && digitsEl.parentNode) {
          digitsEl.textContent = formatted;
        }
      });
    }
  });
  
  console.log(`⏰ تم تفعيل ${requests.length} عداد حذف تلقائي`);
}

// ============================================================
// ===== ✅ Setup Completed Returns Events (زر الحذف) =====
// ============================================================
function setupCompletedReturnsEvents(container) {
  const clearBtn = container.querySelector('#clearCompletedReturnsBtn');
  if (!clearBtn) return;
  
  clearBtn.addEventListener('click', async () => {
    const requests = returnsPageState.completed || [];
    if (!requests.length) {
      NotificationSystem.info('لا توجد طلبات لمسحها');
      return;
    }
    
    if (!await window.proConfirm(`هل تريد مسح ${requests.length} طلب مرتجع مكتمل؟\n\n⚠️ سيتم حذفها نهائياً.`)) {
      return;
    }
    
    const originalHTML = clearBtn.innerHTML;
    clearBtn.disabled = true;
    clearBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري المسح...';
    
    try {
      if (!__ctx.db()) {
        NotificationSystem.warning('لا يوجد اتصال بقاعدة البيانات');
        clearBtn.disabled = false;
        clearBtn.innerHTML = originalHTML;
        return;
      }
      
      const phone = getSavedPhone();
      const phoneHash = await hashFirstOrderPhone(phone);
      
      if (!phoneHash) {
        throw new Error('تعذر التحقق من العميل');
      }
      
      // إيقاف العدادات المؤقتة
      CompletedReturnsTimerManager.clearAll();
      
      // تجهيز التحديثات (حذف جماعي)
      const updates = {};
      let deletedCount = 0;
      
      for (const req of requests) {
        if (req.id) {
          updates[`returnRequests/${req.id}`] = null;
          updates[`returnRequestIndex/${phoneHash}/${req.id}`] = null;
          deletedCount++;
        }
      }
      
      if (deletedCount === 0) {
        NotificationSystem.info('لا توجد طلبات صالحة للمسح');
        clearBtn.disabled = false;
        clearBtn.innerHTML = originalHTML;
        return;
      }
      
      await update(ref(__ctx.db()), updates);
      
      console.log(`✅ تم مسح ${deletedCount} مرتجع مكتمل`);
      NotificationSystem.success(`✅ تم مسح ${deletedCount} طلب بنجاح`);
      
      // إعادة تحميل الصفحة
      await renderReturnsPage();
      
    } catch (error) {
      console.error('فشل مسح الطلبات المكتملة:', error);
      NotificationSystem.error('❌ فشل مسح الطلبات. حاول مرة أخرى.');
      
      clearBtn.disabled = false;
      clearBtn.innerHTML = originalHTML;
      
      // إعادة المحاولة بعد 2 ثانية
      setTimeout(() => renderReturnsPage(), 2000);
    }
  });
}

// ============================================================
// ===== Render Returns Page (UPDATED - FIXED) =====
// ============================================================
async function renderReturnsPage(options = {}) {
  const container = document.getElementById('returnsPageContent');
  if (!container) return;
  
  // إيقاف أي عدادات قديمة قبل إعادة العرض
  CompletedReturnsTimerManager.clearAll();
  RejectedReturnsTimerManager.clearAll();
  
  container.innerHTML = `
    <div class="loading-spinner" style="padding:40px;">
      <i class="fa-solid fa-spinner fa-spin"></i> جاري تحميل طلبات الاسترجاع...
    </div>
  `;
  
  const allRequests = await loadCustomerReturnRequests();
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;
  
  const pendingRequests = allRequests.filter(r => String(r.status || '').toLowerCase() === 'pending');
  const approvedRequests = allRequests.filter(r => String(r.status || '').toLowerCase() === 'approved');
  const completedRequests = allRequests.filter(r => String(r.status || '').toLowerCase() === 'completed');
  const rejectedRequestsAll = allRequests.filter(r => String(r.status || '').toLowerCase() === 'rejected');
  const rejectedRequests = rejectedRequestsAll.filter(r => {
    const rejectedAt = Number(r.rejectedAt || r.requestedAt || 0);
    return !rejectedAt || (now - rejectedAt) < 10 * 60 * 1000;
  });
  
  const eligibleOrders = (__ctx.myOrders() || []).filter(o => {
    // returned = حالة الطلب أصبحت returned بعد إرجاع كل الكمية.
    if (!['delivered'].includes(String(o.status || '').toLowerCase()) || !o.deliveredAt) return false;
    if (now - Number(o.deliveredAt) > windowMs) return false;
    if (hasActiveReturnRequest(o.orderId, allRequests)) return false;
    // لا تمنعنا سجلات completed الجزئية؛ المنع فقط إذا استُنفدت كل الكمية.
    if (isOrderFullyReturned(o, allRequests)) return false;
    return true;
  });
  
  returnsPageState = {
    currentFilter: returnsPageState.currentFilter || 'eligible',
    eligible: eligibleOrders,
    pending: pendingRequests,
    approved: approvedRequests,
    completed: completedRequests,
    rejected: rejectedRequests,
    allRequests,
    allOrders: __ctx.myOrders()
  };
  
  let html = '';
  
  // Summary cards
  html += `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:20px;">
      <div style="background:linear-gradient(135deg,#FFFBF5,#FFF8ED);border:1px solid rgba(201,169,110,0.3);border-radius:16px;padding:14px;text-align:center;">
        <div style="font-size:24px;font-weight:900;color:var(--accent);">${eligibleOrders.length}</div>
        <div style="font-size:12px;font-weight:700;color:var(--gray-600);margin-top:4px;">متاح للاسترجاع</div>
      </div>
      <div style="background:linear-gradient(135deg,#FFF8E1,#FFF3CD);border:1px solid rgba(217,119,6,0.3);border-radius:16px;padding:14px;text-align:center;">
        <div style="font-size:24px;font-weight:900;color:var(--warning);">${pendingRequests.length}</div>
        <div style="font-size:12px;font-weight:700;color:var(--gray-600);margin-top:4px;">قيد المراجعة</div>
      </div>
      <div style="background:linear-gradient(135deg,#E8F5E9,#ECFDF5);border:1px solid rgba(5,150,105,0.3);border-radius:16px;padding:14px;text-align:center;">
        <div style="font-size:24px;font-weight:900;color:var(--success);">${approvedRequests.length + completedRequests.length}</div>
        <div style="font-size:12px;font-weight:700;color:var(--gray-600);margin-top:4px;">تم الاعتماد</div>
      </div>
    </div>
  `;
  
  // Tabs
  const tabs = [
    { id: 'eligible', label: 'متاح للاسترجاع', icon: 'fa-box-open', count: eligibleOrders.length },
    { id: 'pending', label: 'قيد المراجعة', icon: 'fa-clock', count: pendingRequests.length },
    { id: 'approved', label: 'تم الاعتماد', icon: 'fa-check-circle', count: approvedRequests.length },
    { id: 'completed', label: 'مكتمل', icon: 'fa-check-double', count: completedRequests.length },
    { id: 'rejected', label: 'مرفوض', icon: 'fa-circle-xmark', count: rejectedRequests.length }
  ];
  
  html += `<div class="returns-tabs">`;
  tabs.forEach(tab => {
    const isActive = returnsPageState.currentFilter === tab.id;
    html += `
      <button class="returns-tab ${isActive ? 'active' : ''}" data-tab="${tab.id}">
        <i class="fa-solid ${tab.icon}"></i>
        <span>${tab.label}</span>
        <span class="count-badge">${tab.count}</span>
      </button>
    `;
  });
  html += `</div>`;
  
  // Content based on filter
  html += `<div id="returnsTabContent">`;
  
  if (returnsPageState.currentFilter === 'eligible') {
    html += renderEligibleOrders(eligibleOrders, allRequests);
  } else if (returnsPageState.currentFilter === 'pending') {
    html += renderPendingRequests(pendingRequests);
  } else if (returnsPageState.currentFilter === 'approved') {
    html += renderApprovedRequests(approvedRequests);
  } else if (returnsPageState.currentFilter === 'completed') {
    html += renderCompletedRequests(completedRequests);
  } else if (returnsPageState.currentFilter === 'rejected') {
    html += renderRejectedRequests(rejectedRequests);
  }
  
  html += `</div>`;
  
  container.innerHTML = html;
  
  // Setup tab listeners
  container.querySelectorAll('.returns-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      returnsPageState.currentFilter = tab.dataset.tab;
      renderReturnsPage();
    });
  });
  
  // Setup events based on active tab
  if (returnsPageState.currentFilter === 'eligible') {
    setupEligibleOrderEvents(container);
  } else if (returnsPageState.currentFilter === 'completed') {
    setupCompletedReturnsTimers(completedRequests);
    setupCompletedReturnsEvents(container);
  } else if (returnsPageState.currentFilter === 'rejected') {
    setupRejectedReturnsTimers(rejectedRequests);
    setupRejectedReturnsEvents(container);
  }

  // عرض فوري من الذاكرة ثم مزامنة Firebase في الخلفية.
  if (options.fresh !== true && __ctx.db() && getSavedPhone()) {
    const cachedSnapshot = JSON.stringify(allRequests);
    loadCustomerReturnRequests({fresh:true}).then(freshRequests => {
      if (!document.querySelector('#returnsPage')?.classList.contains('active-page')) return;
      if (JSON.stringify(freshRequests) !== cachedSnapshot) {
        renderReturnsPage({fresh:true});
      }
    }).catch(() => {});
  }
}

// ===== Render Eligible Orders =====
function renderEligibleOrders(orders, allRequests) {
  if (!orders.length) {
    return `
      <div class="returns-empty-state">
        <div class="empty-icon">📦</div>
        <h3>لا توجد طلبات استرجاع متاحة</h3>
        <p>
          الاسترجاع متاح خلال <strong>24 ساعة</strong> من وقت التسليم فقط.<br>
          بعد موافقة الإدارة على طلبك، سيظهر في تبويب "قيد المراجعة".
        </p>
      </div>
    `;
  }
  
  let html = '';
  
  orders.forEach(order => {
    const invoiceCode = String(order.invoiceCode || order.invoiceNumber || order.orderId || '').slice(-8);
    const deliveredDate = order.deliveredAt ? new Date(order.deliveredAt).toLocaleString('ar-EG') : '';
    const remainingMs = Math.max(0, 24 * 60 * 60 * 1000 - (Date.now() - Number(order.deliveredAt || 0)));
    const remainingHours = Math.ceil(remainingMs / 3600000);
    
    const alreadyReturned = getAlreadyReturnedQuantities(order.orderId, allRequests);
    
    html += `
      <div class="return-request-card" data-order-id="${order.orderId}">
        <div class="return-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:44px;height:44px;border-radius:50%;background:rgba(201,169,110,0.15);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--accent);">
              <i class="fa-solid fa-receipt"></i>
            </div>
            <div>
              <div style="font-weight:900;color:var(--primary-dark);font-size:15px;">فاتورة #${invoiceCode}</div>
              <div style="font-size:12px;color:var(--gray-500);margin-top:2px;">
                <i class="fa-solid fa-check-circle" style="color:var(--success);"></i>
                تم التسليم: ${deliveredDate}
              </div>
            </div>
          </div>
          <span class="return-countdown">
            <i class="fa-solid fa-clock"></i> ${remainingHours} ساعة متبقية
          </span>
        </div>
        
        <div style="background:var(--gold-light);border:1px solid rgba(201,169,110,0.3);border-radius:12px;padding:12px;margin:14px 0;font-size:12px;color:var(--primary-medium);line-height:1.8;">
          <i class="fa-solid fa-hand-pointer" style="color:var(--accent);"></i>
          <strong> طريقة الاسترجاع:</strong>
          1) اختر المنتجات 2) اكتب الكمية 3) اختر السبب 4) اضغط "طلب الاسترجاع"
        </div>
        
        <div style="margin-bottom:10px;color:var(--gray-600);font-size:13px;font-weight:700;">
          <i class="fa-solid fa-boxes-stacked"></i> اختر المنتجات والكميات:
        </div>
        
        <div style="display:flex;flex-direction:column;gap:10px;">
    `;
    
    (order.items || []).forEach((item, index) => {
      const originalQty = Number(item.quantity || 0);
      const alreadyQty = alreadyReturned[String(item.productId || '')] || 0;
      const availableQty = Math.max(0, originalQty - alreadyQty);
      const isDisabled = availableQty < 1;
      const unitPrice = Number(item.price ?? item.finalPrice ?? item.unitPrice ?? 0);
      
      // ✅ الإصلاح 1: حقل الكمية فارغ مع placeholder "1"
      html += `
        <div class="return-item-row ${isDisabled ? 'disabled' : ''}" data-item-row="${order.orderId}-${index}">
          <input type="checkbox" 
            class="return-item-checkbox" 
            data-order-id="${order.orderId}" 
            data-item-index="${index}"
            data-unit-price="${unitPrice}"
            data-max-qty="${availableQty}"
            ${isDisabled ? 'disabled' : ''}>
          
          <div style="flex:1;min-width:150px;">
            <div style="font-weight:800;color:var(--primary-dark);font-size:13px;margin-bottom:2px;">
              ${escapeStoreHtml(item.name || 'منتج')}
            </div>
            <div style="font-size:11px;color:var(--gray-500);">
              الكمية المتاحة للإرجاع: <strong style="color:var(--accent);">${availableQty}</strong> من <strong>${originalQty}</strong>
            </div>
            ${isDisabled ? `
              <div style="font-size:10px;color:var(--danger);margin-top:2px;">
                <i class="fa-solid fa-info-circle"></i> تم إرجاع كل الكمية المتاحة
              </div>
            ` : ''}
          </div>
          
          <div style="display:flex;align-items:center;gap:8px;">
            <label style="font-size:11px;font-weight:700;color:var(--gray-600);">الكمية:</label>
            <input type="number" 
              class="return-qty-input" 
              data-order-id="${order.orderId}" 
              data-item-index="${index}"
              data-max-qty="${availableQty}"
              inputmode="numeric"
              min="1"
              max="${availableQty}"
              step="1"
              placeholder="1"
              ${isDisabled ? 'disabled' : ''}>
          </div>
          
          <div style="font-weight:800;color:var(--primary-medium);font-size:14px;min-width:80px;text-align:left;">
            ${(unitPrice * availableQty).toFixed(2)} ج
          </div>
        </div>
      `;
    });
    
    html += `
        </div>
        
        <div class="return-total-box">
          <span style="font-weight:800;color:var(--primary-dark);font-size:14px;">
            <i class="fa-solid fa-money-bill-wave" style="color:var(--success);"></i> إجمالي الاسترجاع:
          </span>
          <span class="return-total-amount" data-order-id="${order.orderId}" style="font-weight:900;color:var(--success);font-size:20px;">
            0.00 ج
          </span>
        </div>
        
        <div style="margin-top:14px;">
          <label style="display:block;font-weight:800;color:var(--primary-dark);font-size:13px;margin-bottom:8px;">
            <i class="fa-solid fa-clipboard-list" style="color:var(--accent);"></i> سبب الاسترجاع <span style="color:var(--danger);">*</span>
          </label>
          <select class="return-reason-select customer-return-reason" 
            data-order-id="${order.orderId}"
            style="width:100%;padding:12px 14px;border:2px solid rgba(201,169,110,0.25);border-radius:12px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:700;background:var(--white);color:var(--primary-dark);cursor:pointer;">
            <option value="">-- اختر سبب الاسترجاع --</option>
            <option value="المنتج تالف">🔴 المنتج تالف / مكسور</option>
            <option value="المنتج غير مطابق للوصف">⚠️ المنتج غير مطابق للوصف</option>
            <option value="المقاس غير مناسب">📏 المقاس غير مناسب</option>
            <option value="المنتج وصل متأخراً">⏰ المنتج وصل متأخراً</option>
            <option value="تغيير في الرأي">💭 تغيير في الرأي</option>
            <option value="المنتج بجودة رديئة">👎 المنتج بجودة رديئة</option>
            <option value="أخرى">📝 سبب آخر</option>
          </select>
        </div>
        
        <div style="margin-top:12px;">
          <label style="display:block;font-weight:800;color:var(--primary-dark);font-size:13px;margin-bottom:8px;">
            <i class="fa-solid fa-comment-dots" style="color:var(--accent);"></i> تفاصيل إضافية (اختياري)
          </label>
          <textarea class="customer-return-details" 
            data-order-id="${order.orderId}"
            placeholder="اذكر أي تفاصيل قد تساعدنا..."
            style="width:100%;min-height:70px;padding:12px 14px;border:2px solid rgba(201,169,110,0.25);border-radius:12px;font-family:'Cairo',sans-serif;font-size:13px;resize:vertical;"></textarea>
        </div>
        
        <div style="margin-top:14px;padding:12px;background:rgba(239,68,68,0.06);border:1px dashed rgba(239,68,68,0.3);border-radius:12px;font-size:12px;color:var(--danger);text-align:center;line-height:1.7;">
          <i class="fa-solid fa-exclamation-triangle"></i>
          <strong> تنبيه:</strong> لا يمكن استرداد أموال التوصيل. يتم استرداد قيمة المنتجات فقط.
        </div>
        
        <button type="button" 
          class="btn btn-primary customer-return-submit" 
          data-order-id="${order.orderId}"
          style="width:100%;margin-top:16px;padding:14px;font-size:15px;font-weight:900;justify-content:center;">
          <i class="fa-solid fa-paper-plane"></i> تأكيد طلب الاسترجاع
        </button>
      </div>
    `;
  });
  
  return html;
}

// ===== Render Pending Requests =====
function renderPendingRequests(requests) {
  if (!requests.length) {
    return `
      <div class="returns-empty-state">
        <div class="empty-icon">⏳</div>
        <h3>لا توجد طلبات قيد المراجعة</h3>
        <p>عندما ترسل طلب استرجاع، سيظهر هنا حتى تتم مراجعته.</p>
      </div>
    `;
  }
  
  let html = '';
  requests.forEach(req => {
    const invoiceCode = String(req.invoiceCode || req.orderId || '').slice(-8);
    const requestedDate = req.requestedAt ? new Date(req.requestedAt).toLocaleString('ar-EG') : '';
    
    html += `
      <div class="return-request-card" style="border-right-color:var(--warning);">
        <div class="return-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:44px;height:44px;border-radius:50%;background:var(--warning-light);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--warning);">
              <i class="fa-solid fa-clock"></i>
            </div>
            <div>
              <div style="font-weight:900;color:var(--primary-dark);font-size:15px;">فاتورة #${invoiceCode}</div>
              <div style="font-size:12px;color:var(--gray-500);margin-top:2px;">
                تم الإرسال: ${requestedDate}
              </div>
            </div>
          </div>
          <span class="return-success-badge pending">
            <i class="fa-solid fa-hourglass-half"></i> جاري استلام المرتجع
          </span>
        </div>
        
        <div style="background:rgba(217,119,6,0.06);border:1px solid rgba(217,119,6,0.2);border-radius:14px;padding:14px;margin:14px 0;">
          <div style="font-weight:800;color:var(--warning);margin-bottom:6px;">
            <i class="fa-solid fa-info-circle"></i> تم استلام طلبك
          </div>
          <div style="color:var(--gray-600);font-size:13px;line-height:1.8;">
            نحن نراجع طلب الاسترجاع حالياً. لا تحتاج لإرسال الطلب مرة أخرى.
            سيتم إشعارك عند الموافقة على المرتجع.
          </div>
        </div>
        
        <div style="background:var(--gray-50);border-radius:14px;padding:12px;margin-bottom:12px;">
          <div style="font-weight:700;color:var(--primary-dark);margin-bottom:8px;font-size:13px;">
            <i class="fa-solid fa-list"></i> المنتجات المطلوب إرجاعها:
          </div>
          ${(req.items || []).map(it => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px dashed rgba(201,169,110,0.2);">
              <span style="color:var(--primary-dark);">${escapeStoreHtml(it.name || 'منتج')} × ${it.quantity || 0}</span>
              <span style="font-weight:800;color:var(--primary-medium);">${(Number(it.price || 0) * Number(it.quantity || 0)).toFixed(2)} ج</span>
            </div>
          `).join('')}
        </div>
        
        <div class="return-refund-display">
          <span class="refund-label">💰 مبلغ الاسترداد:</span>
          <span class="refund-amount">${Number(req.refundTotal || req.total || 0).toFixed(2)} ج</span>
        </div>
      </div>
    `;
  });
  
  return html;
}

// ===== Render Approved Requests =====
function renderApprovedRequests(requests) {
  if (!requests.length) {
    return `
      <div class="returns-empty-state">
        <div class="empty-icon">✅</div>
        <h3>لا توجد طلبات معتمدة</h3>
        <p>بعد موافقة الإدارة على طلب الاسترجاع، سيظهر هنا.</p>
      </div>
    `;
  }
  
  let html = '';
  requests.forEach(req => {
    const invoiceCode = String(req.invoiceCode || req.orderId || '').slice(-8);
    const approvedDate = req.approvedAt ? new Date(req.approvedAt).toLocaleString('ar-EG') : '';
    
    html += `
      <div class="return-request-card" style="border-right-color:var(--success);">
        <div class="return-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:44px;height:44px;border-radius:50%;background:var(--success-light);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--success);">
              <i class="fa-solid fa-check-circle"></i>
            </div>
            <div>
              <div style="font-weight:900;color:var(--primary-dark);font-size:15px;">فاتورة #${invoiceCode}</div>
              ${approvedDate ? `<div style="font-size:12px;color:var(--gray-500);margin-top:2px;">تم الاعتماد: ${approvedDate}</div>` : ''}
            </div>
          </div>
          <span class="return-success-badge approved">
            <i class="fa-solid fa-check"></i> تم الاعتماد
          </span>
        </div>
        
        <div style="background:rgba(5,150,105,0.06);border:1px solid rgba(5,150,105,0.2);border-radius:14px;padding:14px;margin:14px 0;">
          <div style="font-weight:800;color:var(--success);margin-bottom:6px;">
            <i class="fa-solid fa-check-circle"></i> تم اعتماد طلب الاسترجاع
          </div>
          <div style="color:var(--gray-600);font-size:13px;line-height:1.8;">
            تمت الموافقة على طلبك. سيتم استرداد المبلغ في أقرب وقت.
          </div>
        </div>
        
        <div style="background:var(--gray-50);border-radius:14px;padding:12px;margin-bottom:12px;">
          <div style="font-weight:700;color:var(--primary-dark);margin-bottom:8px;font-size:13px;">
            <i class="fa-solid fa-list"></i> المنتجات:
          </div>
          ${(req.items || []).map(it => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px dashed rgba(201,169,110,0.2);">
              <span style="color:var(--primary-dark);">${escapeStoreHtml(it.name || 'منتج')} × ${it.quantity || 0}</span>
              <span style="font-weight:800;color:var(--primary-medium);">${(Number(it.price || 0) * Number(it.quantity || 0)).toFixed(2)} ج</span>
            </div>
          `).join('')}
        </div>
        
        <div class="return-refund-display">
          <span class="refund-label">💰 مبلغ الاسترداد:</span>
          <span class="refund-amount">${Number(req.refundTotal || req.total || 0).toFixed(2)} ج</span>
        </div>
      </div>
    `;
  });
  
  return html;
}

// ===== Render Rejected Requests =====
function renderRejectedRequests(requests) {
  if (!requests.length) {
    return `
      <div class="returns-empty-state">
        <div class="empty-icon">❌</div>
        <h3>لا توجد طلبات مرفوضة</h3>
        <p>إذا رفضت الإدارة طلب استرجاع سيظهر هنا سبب الرفض. وتختفي الطلبات المرفوضة تلقائياً بعد 10 دقائق.</p>
      </div>
    `;
  }

  let html = `
    <div style="background:rgba(220,38,38,.05);border:1px dashed rgba(220,38,38,.25);border-radius:12px;padding:12px;margin-bottom:16px;font-size:12px;color:var(--danger);line-height:1.7;text-align:center;">
      <i class="fa-solid fa-hourglass-half"></i>
      <strong>تنبيه:</strong> الطلب المرفوض يظل ظاهراً لمدة 10 دقائق فقط، ثم يختفي من صفحة المرتجعات.
    </div>`;

  html += requests.map(req => {
    const invoiceCode = String(req.invoiceCode || req.orderId || '').slice(-8);
    const rejectedDate = req.rejectedAt ? new Date(req.rejectedAt).toLocaleString('ar-EG') : '';
    return `
      <div class="return-request-card rejected" data-rejected-id="${req.id}" style="border-right-color:var(--danger);">
        <div class="return-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:44px;height:44px;border-radius:50%;background:rgba(220,38,38,.1);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--danger);">
              <i class="fa-solid fa-circle-xmark"></i>
            </div>
            <div>
              <div style="font-weight:900;color:var(--primary-dark);font-size:15px;">فاتورة #${invoiceCode}</div>
              ${rejectedDate ? `<div style="font-size:12px;color:var(--gray-500);margin-top:2px;">تم الرفض: ${rejectedDate}</div>` : ''}
            </div>
          </div>
          <span class="return-success-badge" style="background:#FDE8E8;color:#C1121F;"><i class="fa-solid fa-xmark"></i> مرفوض</span>
        </div>
        <div style="background:rgba(220,38,38,.05);border:1px solid rgba(220,38,38,.18);border-radius:14px;padding:14px;margin:14px 0;">
          <div style="font-weight:800;color:var(--danger);margin-bottom:6px;"><i class="fa-solid fa-info-circle"></i> سبب الرفض</div>
          <div style="color:var(--gray-600);font-size:13px;line-height:1.8;">${req.rejectionReason || 'لم يتم توضيح سبب الرفض'}</div>
        </div>
        <div style="background:var(--gray-50);border-radius:14px;padding:12px;margin-bottom:12px;">
          ${(req.items || []).map(it => `<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;"><span>${escapeStoreHtml(it.name || 'منتج')} × ${it.quantity || 0}</span><span>${(Number(it.price || 0)*Number(it.quantity || 0)).toFixed(2)} ج</span></div>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
          <div class="auto-delete-countdown" style="flex:1;min-width:190px;">
            <i class="fa-solid fa-hourglass-half"></i>
            <span>يختفي بعد:</span>
            <span class="countdown-digits" data-rejected-countdown="${req.id}">10:00</span>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-delete-rejected="${req.id}">
            <i class="fa-solid fa-trash-can"></i> حذف
          </button>
        </div>
      </div>`;
  }).join('');
  return html;
}

function setupRejectedReturnsEvents(container) {
  container.querySelectorAll('[data-delete-rejected]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteRejected;
      const req = (returnsPageState.rejected || []).find(r => String(r.id) === String(id));
      if (!req) return;
      if (!await window.proConfirm(`هل تريد حذف طلب المرتجع المرفوض #${req.invoiceCode || req.orderId || ''} نهائياً؟`)) return;
      btn.disabled = true;
      const old = btn.innerHTML;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحذف...';
      const phoneHash = req.phoneHash || await hashFirstOrderPhone(getSavedPhone());
      const ok = await deleteRejectedReturn(id, phoneHash);
      if (ok) {
        NotificationSystem.success('🗑️ تم حذف المرتجع المرفوض');
        await renderReturnsPage();
      } else {
        NotificationSystem.error('❌ فشل حذف المرتجع المرفوض');
        btn.disabled = false;
        btn.innerHTML = old;
      }
    });
  });
}

// ===== ✅ Render Completed Requests (مع العداد التنازلي) =====
function renderCompletedRequests(requests) {
  if (!requests.length) {
    return `
      <div class="returns-empty-state">
        <div class="empty-icon">🎉</div>
        <h3>لا توجد طلبات مكتملة</h3>
        <p>بعد استرداد المبلغ بنجاح، يظهر السجل هنا لمدة 10 دقائق فقط، بينما تظل الكمية المتبقية متاحة للاسترجاع حتى نهاية 24 ساعة من التسليم.</p>
      </div>
    `;
  }
  
  let html = `
    <div style="background:rgba(220,38,38,0.05);border:1px dashed rgba(220,38,38,0.25);border-radius:12px;padding:12px;margin-bottom:16px;font-size:12px;color:var(--danger);line-height:1.7;text-align:center;">
      <i class="fa-solid fa-info-circle"></i>
      <strong> تنبيه:</strong> تختفي الطلبات المكتملة من هذه الصفحة بعد 10 دقائق من اكتمال الاسترجاع، ولا تتأثر مهلة المرتجع الأصلية البالغة 24 ساعة من وقت التسليم.
    </div>
    <button type="button" class="btn-clear-returns" id="clearCompletedReturnsBtn">
      <i class="fa-solid fa-trash-can"></i> مسح كل الطلبات المكتملة الآن
    </button>
  `;
  
  requests.forEach(req => {
    const invoiceCode = String(req.invoiceCode || req.orderId || '').slice(-8);
    const completedAt = Number(req.completedAt || req.approvedAt || req.requestedAt || Date.now());
    const completedDate = new Date(completedAt).toLocaleString('ar-EG');
    
    html += `
      <div class="completed-return-card" data-completed-id="${req.id}">
        <div class="return-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:44px;height:44px;border-radius:50%;background:rgba(5,150,105,0.15);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--success);">
              <i class="fa-solid fa-check-double"></i>
            </div>
            <div>
              <div style="font-weight:900;color:var(--primary-dark);font-size:15px;">فاتورة #${invoiceCode}</div>
              <div style="font-size:12px;color:var(--gray-500);margin-top:2px;">تم الاسترداد: ${completedDate}</div>
            </div>
          </div>
          <span class="return-success-badge approved">
            <i class="fa-solid fa-check-double"></i> تم استعادة أموالك
          </span>
        </div>
        
        <div style="background:rgba(5,150,105,0.06);border:1px solid rgba(5,150,105,0.2);border-radius:14px;padding:14px;margin:12px 0;">
          <div style="font-weight:800;color:var(--success);margin-bottom:6px;">
            <i class="fa-solid fa-money-bill-wave"></i> تم استرداد المبلغ بنجاح
          </div>
          <div style="color:var(--gray-600);font-size:13px;line-height:1.8;">
            تم إرجاع الكميات إلى المخزون واسترداد المبلغ.
          </div>
        </div>
        
        <div style="background:rgba(255,255,255,0.6);border-radius:14px;padding:12px;margin-bottom:12px;">
          ${(req.items || []).map(it => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px dashed rgba(201,169,110,0.2);">
              <span style="color:var(--primary-dark);">${escapeStoreHtml(it.name || 'منتج')} × ${it.quantity || 0}</span>
              <span style="font-weight:800;color:var(--success);">${(Number(it.price || 0) * Number(it.quantity || 0)).toFixed(2)} ج</span>
            </div>
          `).join('')}
        </div>
        
        <div class="return-refund-display" style="background:linear-gradient(135deg,#d1fae5,#a7f3d0);">
          <span class="refund-label">💰 المبلغ المسترد:</span>
          <span class="refund-amount">${Number(req.refundTotal || req.total || 0).toFixed(2)} ج</span>
        </div>
        
        <!-- ✅ عداد الحذف التلقائي -->
        <div class="auto-delete-countdown" data-countdown-id="${req.id}">
          <i class="fa-solid fa-hourglass-half"></i>
          <span>سيُحذف تلقائياً بعد:</span>
          <span class="countdown-digits" data-countdown-digits="${req.id}">--:--:--</span>
        </div>
      </div>
    `;
  });
  
  return html;
}

// ============================================================
// ===== Setup Eligible Order Events (FIXED) =====
// ============================================================
function setupEligibleOrderEvents(container) {
  // حساب إجمالي الطلب
  const calculateOrderTotal = (orderId) => {
    let total = 0;
    container.querySelectorAll(`.return-item-checkbox[data-order-id="${orderId}"]:checked`).forEach(cb => {
      const itemIndex = cb.dataset.itemIndex;
      const qtyInput = container.querySelector(`.return-qty-input[data-order-id="${orderId}"][data-item-index="${itemIndex}"]`);
      const unitPrice = parseFloat(cb.dataset.unitPrice) || 0;
      const rawValue = qtyInput?.value?.trim() || '';
      const qty = rawValue === '' ? 1 : Math.max(1, Math.floor(Number(rawValue) || 1));
      total += unitPrice * qty;
    });
    
    const totalEl = container.querySelector(`.return-total-amount[data-order-id="${orderId}"]`);
    if (totalEl) {
      totalEl.textContent = total.toFixed(2) + ' ج';
    }
    return total;
  };
  
  // ✅ Checkbox change
  container.querySelectorAll('.return-item-checkbox').forEach(cb => {
    cb.addEventListener('change', () => {
      const orderId = cb.dataset.orderId;
      const itemIndex = cb.dataset.itemIndex;
      const qtyInput = container.querySelector(`.return-qty-input[data-order-id="${orderId}"][data-item-index="${itemIndex}"]`);
      const row = container.querySelector(`.return-item-row[data-item-row="${orderId}-${itemIndex}"]`);
      
      if (qtyInput) {
        qtyInput.disabled = !cb.checked;
        // ✅ عند التفعيل: نترك الحقل كما هو (فارغ = يعرض placeholder "1")
      }
      
      if (row) {
        row.classList.toggle('selected', cb.checked);
      }
      
      calculateOrderTotal(orderId);
    });
  });
  
  // ✅ Quantity input - الكتابة الحرة بدون فرض قيمة
  container.querySelectorAll('.return-qty-input').forEach(input => {
    // عند الكتابة: نسمح بأي رقم، لكن نزيل الحروف
    input.addEventListener('input', () => {
      const orderId = input.dataset.orderId;
      const itemIndex = input.dataset.itemIndex;
      const maxQty = parseInt(input.dataset.maxQty || input.max, 10) || 0;
      
      // إزالة أي حروف غير رقمية
      let rawValue = input.value.replace(/[^\d]/g, '');
      
      // إذا تجاوز الحد الأقصى
      if (rawValue !== '' && parseInt(rawValue) > maxQty) {
        rawValue = String(maxQty);
        NotificationSystem.warning(`⚠️ الحد الأقصى ${maxQty} قطعة`);
      }
      
      // حفظ القيمة (بدون فرض قيمة افتراضية)
      input.value = rawValue;
      
      // تفعيل الـ checkbox عند الكتابة
      const cb = container.querySelector(`.return-item-checkbox[data-order-id="${orderId}"][data-item-index="${itemIndex}"]`);
      if (cb && !cb.disabled && rawValue !== '') {
        cb.checked = true;
        const row = container.querySelector(`.return-item-row[data-item-row="${orderId}-${itemIndex}"]`);
        if (row) row.classList.add('selected');
      }
      
      calculateOrderTotal(orderId);
    });
    
    // ✅ عند فقد التركيز: إذا كان فارغاً، نضع "1" تلقائياً
    input.addEventListener('blur', () => {
      const orderId = input.dataset.orderId;
      const itemIndex = input.dataset.itemIndex;
      
      if (input.value.trim() === '') {
        input.value = '1';
        
        const cb = container.querySelector(`.return-item-checkbox[data-order-id="${orderId}"][data-item-index="${itemIndex}"]`);
        if (cb && !cb.disabled) {
          cb.checked = true;
          const row = container.querySelector(`.return-item-row[data-item-row="${orderId}-${itemIndex}"]`);
          if (row) row.classList.add('selected');
        }
        
        calculateOrderTotal(orderId);
      }
    });
  });
  
  // Submit buttons
  container.querySelectorAll('.customer-return-submit').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orderId = btn.dataset.orderId;
      const order = __ctx.myOrders().find(o => String(o.orderId) === String(orderId));
      
      if (!order) {
        NotificationSystem.error('الطلب غير موجود');
        return;
      }
      
      
// جمع التحديدات
      const selections = [];
      container.querySelectorAll(`.return-item-checkbox[data-order-id="${orderId}"]:checked`).forEach(cb => {
        const itemIndex = Number(cb.dataset.itemIndex);
        const qtyInput = container.querySelector(`.return-qty-input[data-order-id="${orderId}"][data-item-index="${itemIndex}"]`);
        const rawValue = qtyInput?.value?.trim() || '';
        
        // ✅ إذا فارغ → نعتبره 1
        let qty = rawValue === '' ? 1 : Math.floor(Number(rawValue) || 1);
        
        if (qty < 1) qty = 1;
        
        const maxQty = parseInt(qtyInput?.dataset.maxQty || qtyInput?.max, 10) || 0;
        if (maxQty < 1) {
          NotificationSystem.warning('⚠️ لا توجد كمية متاحة لهذا المنتج للاسترجاع');
          return;
        }
        if (qty > maxQty) {
          NotificationSystem.warning(`⚠️ الحد الأقصى لهذا المنتج ${maxQty} قطعة`);
          qty = maxQty;
        }
        
        selections.push({ index: itemIndex, quantity: qty });
      });
      
      if (!selections.length) {
        NotificationSystem.warning('⚠️ اختر منتجاً واحداً على الأقل وحدد الكمية');
        return;
      }
      
      const reason = container.querySelector(`.customer-return-reason[data-order-id="${orderId}"]`)?.value || '';
      const details = container.querySelector(`.customer-return-details[data-order-id="${orderId}"]`)?.value.trim() || '';
      
      if (!reason) {
        NotificationSystem.warning('⚠️ اختر سبب الاسترجاع');
        return;
      }
      
      if (!await window.proConfirm('هل أنت متأكد من إرسال طلب الاسترجاع؟\n\n⚠️ لا يتم استرداد رسوم التوصيل.')) return;
      
      const originalHTML = btn.innerHTML;
      btn.disabled = true;
      btn.style.opacity = '0.85';
      btn.style.cursor = 'wait';
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري استلام المرتجع...';
      
      container.querySelectorAll(`[data-order-id="${orderId}"]`).forEach(el => {
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
          el.disabled = true;
        }
      });
      
      try {
        await submitReturnRequest(order, selections, reason, details);
        
        showReturnSuccessOverlay();
        NotificationSystem.success('✅ تم استلام طلب الاسترجاع بنجاح!');
        showPhoneNotification({
          title:'↩️ تم إرسال طلب الاسترجاع',
          body:`تم استلام طلب الاسترجاع للطلب #${String(order?.orderId || '').slice(-8)} وهو قيد المراجعة.`,
          tag:`return-requested-${order?.orderId || Date.now()}`,
          data:{notificationType:'return_requested',returnId:String(order?.orderId || ''),notificationId:`return-requested-${order?.orderId || Date.now()}`}
        });
        
        returnsPageState.currentFilter = 'pending';
        setTimeout(async () => {
          await renderReturnsPage();
        }, 1000);
        
      } catch (error) {
        console.error('Return request error:', error);
        NotificationSystem.error(error.message || '❌ فشل إرسال طلب الاسترجاع');
        
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        btn.innerHTML = originalHTML;
        
        container.querySelectorAll(`[data-order-id="${orderId}"]`).forEach(el => {
          if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
            el.disabled = false;
          }
        });
        
        setTimeout(() => renderReturnsPage(), 1500);
      }
    });
  });
}


return { renderReturnsPage, submitReturnRequest };
}
