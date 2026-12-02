// ============================================================
// ===== Order Timer Manager =====
// ============================================================
const OrderTimerManager = {
  timers: new Map(),
  
  startDeliveredTimer(oid) {
    this.clearTimer(oid);

    const order = myOrders.find(o => o.orderId === oid);
    const deliveredAt = Number(order?.deliveredAt || Date.now());
    const elapsed = Math.max(0, Date.now() - deliveredAt);
    const TEN_MINUTES = 10 * 60 * 1000;
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

    // بعد 10 دقائق نخفي الطلب من واجهة السلة فقط، ولا نحذفه من myOrders.
    // صفحة المرتجعات تعتمد على myOrders وتحتاج الطلب طوال 24 ساعة.
    const cartRemaining = Math.max(0, TEN_MINUTES - elapsed);
    const cartTimer = setTimeout(() => {
      if (document.querySelector('#cartPage')?.classList.contains('active-page')) {
        renderCartPage();
      }
      console.log(`👁️ تم إخفاء الطلب ${oid} من السلة بعد 10 دقائق، مع إبقائه متاحاً للمرتجعات لمدة 24 ساعة`);
    }, cartRemaining);

    // الحذف الفعلي من Firebase بعد 24 ساعة من وقت التسليم نفسه.
    const dbRemaining = Math.max(0, TWENTY_FOUR_HOURS - elapsed);
    const dbTimer = setTimeout(async () => {
      if (database) {
        try { 
          await remove(ref(database, `orders/${oid}`)); 
        } catch (e) {}
      }
      const i = myOrders.findIndex(o => o.orderId === oid);
      if (i >= 0) { 
        myOrders.splice(i, 1); 
        saveOrders(); 
      }
      this.clearTimer(oid);
      if (document.querySelector('#cartPage')?.classList.contains('active-page')) {
        renderCartPage();
      }
      console.log(`🗑️ تم حذف الطلب ${oid} من قاعدة البيانات بعد 24 ساعة من التسليم`);
    }, dbRemaining);

    this.timers.set(oid, { timeout: dbTimer, cartTimer, type: 'delivered' });
  },
  
  startRejectedTimer(oid) {
    this.clearTimer(oid);
    const t = setTimeout(() => this.deleteOrderPermanently(oid), 24 * 60 * 60 * 1000);
    this.timers.set(oid, { timeout: t, type: 'rejected' });
  },
  
  clearTimer(oid) {
    const e = this.timers.get(oid);
    if (e) { 
      clearTimeout(e.timeout); 
      if (e.cartTimer) clearTimeout(e.cartTimer);
      if (e.countdownInterval) clearInterval(e.countdownInterval);
      this.timers.delete(oid); 
    }
  },
  
  async deleteOrderPermanently(oid) {
    if (database) {
      try { await remove(ref(database, `orders/${oid}`)); } catch (e) {}
    }
    const i = myOrders.findIndex(o => o.orderId === oid);
    if (i >= 0) { 
      myOrders.splice(i, 1); 
      saveOrders(); 
    }
    this.clearTimer(oid);
    if (document.querySelector('#cartPage')?.classList.contains('active-page')) {
      renderCartPage();
    }
  },
  
  startReturnedTimer(oid) {
    this.clearTimer(oid);
    const order = myOrders.find(o => o.orderId === oid);
    const returnedAt = Number(order?.returnedAt || Date.now());
    const deliveredAt = Number(order?.deliveredAt || returnedAt);
    const TEN_MINUTES = 10 * 60 * 1000;
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const cartRemaining = Math.max(0, TEN_MINUTES - (Date.now() - returnedAt));
    const cartTimer = setTimeout(() => {
      if (document.querySelector('#cartPage')?.classList.contains('active-page')) {
        renderCartPage();
      }
    }, cartRemaining);
    const countdownInterval = setInterval(() => {
      const remaining = Math.max(0, TEN_MINUTES - (Date.now() - returnedAt));
      const sec = Math.ceil(remaining / 1000);
      document.querySelectorAll('[data-returned-countdown]').forEach(el => {
        if (el.dataset.returnedCountdown === String(oid)) {
          el.textContent = `${String(Math.floor(sec / 60)).padStart(2,'0')}:${String(sec % 60).padStart(2,'0')}`;
        }
      });
      if (remaining <= 0) clearInterval(countdownInterval);
    }, 1000);
    const dbRemaining = Math.max(0, TWENTY_FOUR_HOURS - (Date.now() - deliveredAt));
    const dbTimer = setTimeout(async () => {
      if (database) {
        try { await remove(ref(database, `orders/${oid}`)); } catch (e) {}
      }
      const i = myOrders.findIndex(o => o.orderId === oid);
      if (i >= 0) { myOrders.splice(i, 1); saveOrders(); }
      this.clearTimer(oid);
      if (document.querySelector('#cartPage')?.classList.contains('active-page')) renderCartPage();
    }, dbRemaining);
    this.timers.set(oid, { timeout: dbTimer, cartTimer, countdownInterval, type: 'returned' });
  },

  checkExistingOrders() {
    const n = Date.now();
    myOrders.forEach(o => {
      if ((o.status === 'returned' || o.returnedAt) && o.deliveredAt) {
        const elapsed = n - Number(o.deliveredAt);
        if (elapsed > 24 * 60 * 60 * 1000) {
          this.deleteOrderPermanently(o.orderId);
        } else {
          this.startReturnedTimer(o.orderId);
        }
      } else if (o.status === 'delivered' && o.deliveredAt) {
        const elapsed = n - Number(o.deliveredAt);
        // لا نحذف الطلب محلياً بعد 10 دقائق؛ يظل متاحاً للمرتجعات حتى نهاية الـ24 ساعة.
        // الإخفاء من السلة فقط يتم داخل renderCartPage.
        if (elapsed > 24 * 60 * 60 * 1000) {
          this.deleteOrderPermanently(o.orderId);
        } else {
          this.startDeliveredTimer(o.orderId);
        }
      } else if (o.status === 'rejected' && o.rejectedAt) {
        const elapsed = n - o.rejectedAt;
        if (elapsed > 24 * 60 * 60 * 1000) {
          this.deleteOrderPermanently(o.orderId);
        } else {
          this.startRejectedTimer(o.orderId);
        }
      }
    });
  }
};

// ============================================================
// ===== ✅ Completed Returns Timer Manager (جديد) =====
// ============================================================
const CompletedReturnsTimerManager = {
  deleteTimers: new Map(),
  countdownIntervals: new Map(),
  
  // بدء عداد الحذف التلقائي (24 ساعة)
  startAutoDelete(returnId, completedAt, onDelete) {
    this.clear(returnId);
    
    const elapsed = Date.now() - completedAt;
    const remaining = Math.max(0, 24 * 60 * 60 * 1000 - elapsed);
    
    if (remaining <= 0) {
      onDelete(returnId);
      return;
    }
    
    const timer = setTimeout(() => {
      this.clear(returnId);
      onDelete(returnId);
    }, remaining);
    
    this.deleteTimers.set(returnId, timer);
    console.log(`⏰ بدأ عداد الحذف للمرتجع ${returnId} - ${Math.floor(remaining / 1000)} ثانية متبقية`);
  },
  
  // بدء عداد العرض التنازلي (يُحدّث كل ثانية)
  startCountdown(returnId, completedAt, updateCallback) {
    this.stopCountdown(returnId);
    
    const interval = setInterval(() => {
      const elapsed = Date.now() - completedAt;
      const remaining = Math.max(0, 24 * 60 * 60 * 1000 - elapsed);
      
      if (remaining <= 0) {
        this.stopCountdown(returnId);
        if (updateCallback) updateCallback('00:00:00');
        return;
      }
      
      const hours = Math.floor(remaining / 3600000);
      const minutes = Math.floor((remaining % 3600000) / 60000);
      const seconds = Math.floor((remaining % 60000) / 1000);
      
      const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      
      if (updateCallback) updateCallback(formatted);
    }, 1000);
    
    this.countdownIntervals.set(returnId, interval);
  },
  
  stopCountdown(returnId) {
    const interval = this.countdownIntervals.get(returnId);
    if (interval) {
      clearInterval(interval);
      this.countdownIntervals.delete(returnId);
    }
  },
  
  clear(returnId) {
    const timer = this.deleteTimers.get(returnId);
    if (timer) {
      clearTimeout(timer);
      this.deleteTimers.delete(returnId);
    }
    this.stopCountdown(returnId);
  },
  
  clearAll() {
    this.deleteTimers.forEach(timer => clearTimeout(timer));
    this.deleteTimers.clear();
    this.countdownIntervals.forEach(interval => clearInterval(interval));
    this.countdownIntervals.clear();
    console.log('🧹 تم إيقاف جميع عدادات المرتجعات المكتملة');
  }
};

