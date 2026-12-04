// Lazy chunk: product reviews. Loaded the first time a product page opens.
export function init(__ctx) {
const { $, starsText, escReview, loadFromStorage, onValue, ref, get, update, remove, push, NotificationSystem, getCustomerIdentity, getCheckoutProfile, isCustomerVerifiedBuyer } = __ctx;
let selectedReviewRating = 5;
let currentProductReviews = [];
// ============================================================
// ===== Product Reviews =====
// ============================================================
function renderReviewSummary(a) {
  const c = [0, 0, 0, 0, 0];
  a.forEach(r => {
    const n = Math.max(1, Math.min(5, Number(r.rating) || 0));
    c[n - 1]++;
  });
  const total = a.length;
  const avg = total ? a.reduce((s, r) => s + (Number(r.rating) || 0), 0) / total : 0;
  
  const reviewAverage = $('#reviewAverage');
  const reviewAverageStars = $('#reviewAverageStars');
  const reviewCount = $('#reviewCount');
  const ratingBars = $('#ratingBars');
  
  if (reviewAverage) reviewAverage.textContent = avg.toFixed(1);
  if (reviewAverageStars) reviewAverageStars.textContent = starsText(avg);
  if (reviewCount) reviewCount.textContent = `${total} تقييم`;
  
  if (ratingBars) {
    ratingBars.innerHTML = [5, 4, 3, 2, 1].map(n => {
      const x = c[n - 1];
      const p = total ? Math.round(x / total * 100) : 0;
      return `<div class="rating-bar-row">
        <b>${n}★</b>
        <div class="rating-bar"><span style="width:${p}%"></span></div>
        <span>${x}</span>
      </div>`;
    }).join('');
  }
  
  const r = $('#detailRating');
  if (r) r.innerHTML = `<span class="stars">${starsText(avg)}</span> <span class="rating-text">(${total} تقييم)</span>`;
  if (__ctx.detail()) __ctx.detail().rating = { average: avg, count: total };
}

function renderReviewList(a) {
  const b = $('#reviewList');
  if (!b) return;
  if (!a.length) {
    b.innerHTML = '<div class="review-empty">⭐ لا توجد تقييمات بعد. كن أول من يقيّم هذا المنتج.</div>';
    return;
  }
  b.innerHTML = [...a].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).map(r => `
    <div class="review-item">
      <div class="review-head">
        <div>
          <span class="reviewer-name">${escReview(r.name || 'عميل')}</span>
          ${r.verifiedPurchase ? '<span class="verified-review"><i class="fa-solid fa-circle-check"></i> شراء موثّق</span>' : ''}
        </div>
        <span class="review-date">${r.createdAt ? new Date(r.createdAt).toLocaleDateString('ar-EG') : ''}</span>
      </div>
      <div class="review-stars" style="font-size:14px">${starsText(r.rating)}</div>
      <div class="review-body">${escReview(r.text)}</div>
      ${(r.id && getReviewKeys()[r.id]) ? `<div class="review-actions" style="display:flex;gap:14px;margin-top:8px;font-size:13px"><button type="button" data-rv-edit="${escReview(r.id)}" style="background:none;border:0;color:var(--primary,#b8860b);font-weight:700;cursor:pointer;padding:6px 2px;min-height:36px">تعديل</button><button type="button" data-rv-del="${escReview(r.id)}" style="background:none;border:0;color:#c0392b;font-weight:700;cursor:pointer;padding:6px 2px;min-height:36px">حذف</button></div>` : ''}
    </div>
  `).join('');
}

function loadProductReviews(pid) {
  const b = $('#reviewList');
  if (b) {
    b.innerHTML = '<div class="review-loading"><i class="fa-solid fa-spinner fa-spin"></i> جاري تحميل التقييمات...</div>';
  }
  if (!__ctx.db()) {
    currentProductReviews = loadFromStorage('reviews_' + pid, []);
    renderReviewSummary(currentProductReviews);
    renderReviewList(currentProductReviews);
    return;
  }
  try {
    onValue(ref(__ctx.db(), 'reviews/' + pid), s => {
      const a = [];
      if (s.exists()) {
        const d = s.val();
        Object.keys(d).forEach(k => a.push({ id: k, ...d[k] }));
      }
      currentProductReviews = a;
      renderReviewSummary(a);
      renderReviewList(a);
    });
  } catch (e) {
    renderReviewList([]);
  }
}

function selectReviewRating(n) {
  selectedReviewRating = Number(n) || 5;
  document.querySelectorAll('#starPicker button').forEach(b => 
    b.classList.toggle('active', Number(b.dataset.rating) <= selectedReviewRating)
  );
}

// ===== Edit / delete own review (author proof = secret kept in this browser, checked by the __ctx.db() rules) =====
const REVIEW_KEYS_STORAGE = 'professional_review_keys_v1';
let editingReviewId = null;
function getReviewKeys() { return loadFromStorage(REVIEW_KEYS_STORAGE, {}) || {}; }
function saveReviewKey(id, secret) {
  try { const k = getReviewKeys(); k[id] = secret; localStorage.setItem(REVIEW_KEYS_STORAGE, JSON.stringify(k)); } catch (e) {}
}
function dropReviewKey(id) {
  try { const k = getReviewKeys(); delete k[id]; localStorage.setItem(REVIEW_KEYS_STORAGE, JSON.stringify(k)); } catch (e) {}
}
function newReviewSecret() {
  const a = new Uint8Array(24); crypto.getRandomValues(a);
  return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function refreshProductRating(pid) {
  try {
    const s = await get(ref(__ctx.db(), 'reviews/' + pid));
    const d = s.exists() ? s.val() : {};
    const a = Object.values(d);
    const avg = a.length ? a.reduce((z, r) => z + (Number(r.rating) || 0), 0) / a.length : 0;
    await update(ref(__ctx.db(), 'products/' + pid), { rating: { average: Number(avg.toFixed(2)), count: a.length } });
  } catch (e) { console.warn('ملخص المنتج لم يحدث، التقييم محفوظ', e); }
}
// proof node: cleared before and after each edit/delete so it only exists inside the one write
async function clearReviewProof(rid) { try { await remove(ref(__ctx.db(), 'reviewProof/' + rid)); } catch (e) {} }
function setReviewFormMode(editing) {
  const btn = $('#submitReviewBtn');
  if (btn) btn.innerHTML = editing ? '<i class="fa-solid fa-floppy-disk"></i> حفظ التعديل' : '<i class="fa-solid fa-paper-plane"></i> إرسال التقييم';
  let c = $('#cancelReviewEdit');
  if (editing && !c && btn) {
    c = document.createElement('button');
    c.type = 'button'; c.id = 'cancelReviewEdit'; c.className = btn.className; c.style.marginInlineStart = '8px'; c.textContent = 'إلغاء';
    c.onclick = () => cancelReviewEdit();
    btn.insertAdjacentElement('afterend', c);
  } else if (!editing && c) c.remove();
}
function startReviewEdit(rid) {
  const r = currentProductReviews.find(x => x.id === rid); if (!r) return;
  editingReviewId = rid;
  $('#reviewText').value = r.text || '';
  selectReviewRating(r.rating);
  setReviewFormMode(true);
  $('#reviewText').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#reviewText').focus();
}
function cancelReviewEdit() {
  editingReviewId = null; $('#reviewText').value = ''; selectReviewRating(5); setReviewFormMode(false);
}
async function deleteMyReview(rid) {
  if (!__ctx.detail() || !__ctx.db()) return;
  const secret = getReviewKeys()[rid]; if (!secret) return;
  if (!await window.proConfirm('حذف تقييمك؟')) return;
  const pid = String(__ctx.detail().id);
  try {
    await clearReviewProof(rid);
    await update(ref(__ctx.db()), { ['reviews/' + pid + '/' + rid]: null, ['reviewProof/' + rid]: secret });
    await clearReviewProof(rid);
    dropReviewKey(rid);
    if (editingReviewId === rid) cancelReviewEdit();
    await refreshProductRating(pid);
    NotificationSystem.success('تم حذف تقييمك');
  } catch (e) { NotificationSystem.error('تعذر حذف التقييم، حاول مرة أخرى'); }
}
document.addEventListener('click', (e) => {
  const eb = e.target.closest && e.target.closest('[data-rv-edit]');
  if (eb) { startReviewEdit(eb.getAttribute('data-rv-edit')); return; }
  const db = e.target.closest && e.target.closest('[data-rv-del]');
  if (db) deleteMyReview(db.getAttribute('data-rv-del'));
});

async function submitProductReview() {
  if (!__ctx.detail()) return;
  const pid = String(__ctx.detail().id);
  const text = $('#reviewText').value.trim();
  const id = getCustomerIdentity();
  
  if (!text || text.length < 3) {
    NotificationSystem.warning('اكتب تعليقاً قصيراً عن تجربتك');
    return;
  }
  
  if (!editingReviewId && currentProductReviews.some(r => r.customerId === id.customerId)) {
    NotificationSystem.warning('لقد قيّمت هذا المنتج من قبل');
    return;
  }
  
  const p = getCheckoutProfile();
  const review = {
    customerId: id.customerId,
    name: p.name || 'عميل',
    rating: selectedReviewRating,
    text: text.slice(0, 500),
    verifiedPurchase: isCustomerVerifiedBuyer(pid),
    createdAt: Date.now()
  };
  
  const btn = $('#submitReviewBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
  
  try {
    if (__ctx.db()) {
      if (editingReviewId) {
        const rid = editingReviewId, secret = getReviewKeys()[rid];
        const prev = currentProductReviews.find(x => x.id === rid) || {};
        if (!secret) throw new Error('NO_REVIEW_KEY');
        const edited = { customerId: prev.customerId || review.customerId, name: prev.name || review.name, rating: review.rating, text: review.text, verifiedPurchase: !!prev.verifiedPurchase, createdAt: prev.createdAt || review.createdAt, editedAt: Date.now() };
        await clearReviewProof(rid);
        await update(ref(__ctx.db()), { ['reviews/' + pid + '/' + rid]: edited, ['reviewProof/' + rid]: secret });
        await clearReviewProof(rid);
        editingReviewId = null; setReviewFormMode(false);
      } else {
        const nr = push(ref(__ctx.db(), 'reviews/' + pid));
        const secret = newReviewSecret();
        saveReviewKey(nr.key, secret); // before the write, so the list that redraws on the live update already shows the buttons
        try { await update(ref(__ctx.db()), { ['reviews/' + pid + '/' + nr.key]: review, ['reviewOwners/' + nr.key]: secret }); }
        catch (err) { dropReviewKey(nr.key); throw err; }
      }
      await refreshProductRating(pid);
    } else {
      const a = loadFromStorage('reviews_' + pid, []);
      a.push(review);
      localStorage.setItem('reviews_' + pid, JSON.stringify(a));
      currentProductReviews = a;
      renderReviewSummary(a);
      renderReviewList(a);
    }
    $('#reviewText').value = '';
    selectReviewRating(5);
    NotificationSystem.success('تم نشر تقييمك، شكراً لتجربتك ❤️');
  } catch (e) {
    NotificationSystem.error('تعذر حفظ التقييم حالياً');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> إرسال التقييم';
  }
}


return { selectReviewRating, loadProductReviews, submitProductReview };
}
