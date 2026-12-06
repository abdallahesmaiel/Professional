// ===== مساعد الاختيار: ٣ أسئلة ثم ٣ ترشيحات من منتجات المتجر الحقيقية =====
(function () {
  'use strict';
  if (window.__souqFinderReady) return;
  window.__souqFinderReady = true;

  const $f = (s, r) => (r || document).querySelector(s);
  const txt = (p) => `${p.name || ''} ${p.description || ''}`;
  const nameOf = (p) => String(p.name || '');
  const priceOf = (p) => {
    const fp = Number(p.finalPrice);
    if (fp > 0) return fp;
    const base = Number(p.price) || 0;
    const dv = Number(p.discountValue) || 0;
    if (p.discountType === 'percent') return Math.max(0, base - (base * dv) / 100);
    if (p.discountType === 'amount') return Math.max(0, base - dv);
    return base;
  };
  const money = (n) => {
    try { if (typeof fmtMoney === 'function') { const v = String(fmtMoney(n)); return /ج/.test(v) ? v : v + ' ج.م'; } } catch (e) {}
    const v = Math.round(Number(n) || 0);
    return `${v.toLocaleString('en-US')} ج.م`;
  };
  const imgOf = (p) => {
    let u = String(p.image || p.imageUrl || '');
    if (!u) return '';
    if (u.includes('/upload/')) u = u.replace('/upload/', '/upload/w_400,q_auto,f_auto/');
    return u;
  };
  const stockOf = (p) => (p.quantity === undefined || p.quantity === null ? 1 : Number(p.quantity));

  const BANDS = {
    b1: { max: 500, label: 'أقل من ٥٠٠ ج' },
    b2: { min: 500, max: 1200, label: '٥٠٠ – ١٢٠٠ ج' },
    b3: { min: 1200, label: 'أكثر من ١٢٠٠ ج' }
  };

  // كل مجموعة بتختار منتجاتها من نفس بيانات المتجر، والكلمات بتقراها من الاسم والوصف
  const GROUPS = [
    {
      key: 'perfume', label: 'عطور', icon: 'fa-spray-can-sparkles',
      pick: (p) => /عطر|بخور|معطر|مسك|عود/.test(txt(p)),
      qs: [
        { t: 'العطر لإيه؟', o: [
          { l: 'للدوام واليوم العادي', k: ['نجدية', 'إعجازي', 'أنا أبيض', 'سر الخلود', 'فاسيو', 'خالص المسك', 'رغبة', 'نجد'] },
          { l: 'مناسبات وسهرات', k: ['خمرة', 'أسد', 'هاواس', 'توباكو', 'وايلد كولت', 'بوم بلو', 'هوك بلو', 'دارج', 'هيرش'] },
          { l: 'هدية لحد غالي', k: ['مجموعة', 'إصدار خاص', 'روز جولد', 'دخون', 'ميار', 'توباكو'] },
          { l: 'عود وبخور', k: ['عود', 'بخور', 'مسك إبراق', 'عساف', 'خالص عودي'] }
        ] },
        { t: 'ميزانيتك تقريبًا؟', o: [{ l: BANDS.b1.label, b: 'b1' }, { l: BANDS.b2.label, b: 'b2' }, { l: BANDS.b3.label, b: 'b3' }] }
      ]
    },
    {
      key: 'care', label: 'عناية وتجميل', icon: 'fa-spa',
      pick: (p) => /كريم|صابون|صابونة|لوشن|زيت|ماسك|قناع|كحل|آيلاينر|عدسات|شفاه|مرطب|شرابات|جل /.test(txt(p)) && !/عطر/.test(nameOf(p)),
      qs: [
        { t: 'محتاجه لإيه؟', o: [
          { l: 'تفتيح وتبييض', k: ['تبييض', 'تفتيح', 'كوجي', 'سمارت ليدي', 'كوكوديرم', 'أكينو', 'عجوبة', 'كعب الغزال'] },
          { l: 'ترطيب وعناية بالبشرة', k: ['مرطب', 'ترطيب', 'لوشن', 'كريم', 'قناع', 'ماسك', 'بابايا'] },
          { l: 'شعر', k: ['شعر', 'زيت الحشيش', 'جل تصفيف', 'فرشاة فرد'] },
          { l: 'مكياج وعيون', k: ['آيلاينر', 'كحل', 'شفاه', 'عدسات', 'أقلام'] }
        ] },
        { t: 'ميزانيتك تقريبًا؟', o: [{ l: BANDS.b1.label, b: 'b1' }, { l: BANDS.b2.label, b: 'b2' }, { l: BANDS.b3.label, b: 'b3' }] }
      ]
    },
    {
      key: 'devices', label: 'أجهزة', icon: 'fa-plug-circle-bolt',
      pick: (p) => /أجهزة/.test(String(p.category || '')) || /ماكينة|فرشاة فرد|سماعة|شاحن|مكواة|خلاط/.test(txt(p)),
      qs: [
        { t: 'محتاج الجهاز لإيه؟', o: [
          { l: 'حلاقة وتشذيب', k: ['حلاقة', 'تشذيب', 'VGR'] },
          { l: 'عناية بالشعر', k: ['فرد', 'شعر', 'استشوار'] },
          { l: 'سماعات وصوت', k: ['سماعة', 'لاسلكية', 'KIN'] },
          { l: 'أجهزة منزلية', k: ['خلاط', 'قهوة', 'مكواة'] }
        ] },
        { t: 'ميزانيتك تقريبًا؟', o: [{ l: 'أقل من ٥٠٠ ج', b: 'b1' }, { l: '٥٠٠ – ١٢٠٠ ج', b: 'b2' }, { l: 'أكثر من ١٢٠٠ ج', b: 'b3' }] }
      ]
    },
    {
      key: 'toys', label: 'ألعاب وأطفال', icon: 'fa-shapes',
      pick: (p) => /ألعاب|أطفال|درون|بالون/.test(`${p.category || ''} ${txt(p)}`),
      qs: [
        { t: 'الهدية لمين؟', o: [
          { l: 'بنت صغيرة', k: ['عروسة', 'دمية', 'lovely', 'بيبى'] },
          { l: 'ولد بيحب الحركة', k: ['درون', 'طائرة', 'قنديل', 'أخطبوط'] },
          { l: 'عيد ميلاد وحفلة', k: ['بالون', 'اعياد', 'حفلة'] },
          { l: 'أي طفل وهيوصله', k: ['لعبة', 'أطفال', 'دمية'] }
        ] },
        { t: 'ميزانيتك تقريبًا؟', o: [{ l: 'أقل من ٢٠٠ ج', b: 'b1' }, { l: '٢٠٠ – ٦٠٠ ج', b: 'b2' }, { l: 'أكثر من ٦٠٠ ج', b: 'b3' }] }
      ]
    }
  ];

  const all = () => (Array.isArray(window.allProducts) ? window.allProducts : (typeof allProducts !== 'undefined' ? allProducts : [])).filter((p) => p && stockOf(p) > 0);
  const inBand = (p, b) => {
    if (!b) return true;
    const v = priceOf(p);
    const band = BANDS[b];
    if (!band) return true;
    if (band.min !== undefined && v < band.min) return false;
    if (band.max !== undefined && v > band.max) return false;
    return true;
  };

  function recommend(group, answers) {
    const pool = all().filter(group.pick);
    const picked = group.qs.map((q, i) => q.o[answers[i]]).filter(Boolean);
    const keywords = [];
    let band = null;
    picked.forEach((o) => {
      if (o.k) keywords.push(...o.k);
      if (o.b) band = o.b;
    });
    const scored = pool.map((p) => {
      const n = nameOf(p);
      const t = String(p.description || '');
      let s = 0;
      keywords.forEach((k) => {
        if (!k) return;
        if (n.includes(k)) s += 3;
        else if (t.includes(k)) s += 1;
      });
      if (inBand(p, band)) s += 2;
      return { p, s };
    });
    scored.sort((a, b) => b.s - a.s || priceOf(a.p) - priceOf(b.p));
    let out = scored.filter((x) => x.s >= 3).slice(0, 3).map((x) => x.p);
    if (out.length < 3) {
      const extra = scored.filter((x) => !out.includes(x.p) && inBand(x.p, band)).map((x) => x.p);
      out = out.concat(extra.slice(0, 3 - out.length));
    }
    return out;
  }

  function reason(p, group) {
    const v = priceOf(p);
    const bits = [];
    if (stockOf(p) > 0 && stockOf(p) <= 5) bits.push('باقي منه كمية قليلة');
    if (p.category) bits.push(String(p.category));
    return bits.join(' · ');
  }

  // ---------- الواجهة ----------
  let state = { group: null, step: 0, answers: [] };
  let modal = null;

  function entryCard() {
    const el = document.createElement('div');
    el.className = 'finder-entry';
    el.id = 'storeFinderEntry';
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.innerHTML = `<div class="fe-ico"><i class="fa-solid fa-wand-magic-sparkles"></i></div>
      <div class="fe-txt"><div class="fe-t">محتار تختار إيه؟</div>
      <div class="fe-s">جاوب ٣ أسئلة ونجهزلك ٣ اختيارات من منتجاتنا بأسعارها</div></div>
      <div class="fe-go">يلا بينا</div>`;
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    return el;
  }

  function mountEntry() {
    if (document.getElementById('storeFinderEntry')) return;
    const anchor = document.getElementById('storeFilterBar');
    const home = document.getElementById('homePage');
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(entryCard(), anchor);
    else if (home) home.insertBefore(entryCard(), home.firstChild);
  }

  function open() {
    state = { group: null, step: 0, answers: [] };
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay finder-modal';
      modal.id = 'storeFinderModal';
      modal.innerHTML = '<div class="modal-card"><div class="finder-head"><div class="fh-t">مساعد الاختيار</div>' +
        '<div class="fh-s">٣ أسئلة ونجهزلك اختيارات من منتجات المتجر</div>' +
        '<div class="finder-progress"><i style="width:0%"></i></div></div><div class="finder-body"></div></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    }
    render();
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    if (modal) modal.classList.remove('show');
    document.body.style.overflow = '';
  }

  function bodyEl() { return modal ? modal.querySelector('.finder-body') : null; }

  function setProgress(pct) {
    const i = modal && modal.querySelector('.finder-progress i');
    if (i) i.style.width = pct + '%';
  }

  function render() {
    const body = bodyEl();
    if (!body) return;
    const g = state.group;
    if (!g) {
      setProgress(12);
      body.innerHTML = `<div class="finder-q">بتدور على إيه النهارده؟</div>` +
        GROUPS.map((gr, i) => `<div class="finder-opt" data-g="${i}"><i class="fa-solid ${gr.icon}"></i>${gr.label}</div>`).join('');
      body.querySelectorAll('[data-g]').forEach((el) => el.addEventListener('click', () => {
        state.group = GROUPS[Number(el.dataset.g)];
        state.step = 0; state.answers = [];
        render();
      }));
      return;
    }
    if (state.step < g.qs.length) {
      const q = g.qs[state.step];
      setProgress(12 + ((state.step + 1) / (g.qs.length + 1)) * 70);
      body.innerHTML = `<div class="finder-q">${q.t}</div>` +
        q.o.map((o, i) => `<div class="finder-opt${state.answers[state.step] === i ? ' sel' : ''}" data-o="${i}"><i class="fa-solid fa-check"></i>${o.l}</div>`).join('') +
        `<div class="finder-nav"><button class="finder-btn ghost" data-back>رجوع</button></div>`;
      body.querySelectorAll('[data-o]').forEach((el) => el.addEventListener('click', () => {
        state.answers[state.step] = Number(el.dataset.o);
        state.step += 1;
        render();
      }));
      body.querySelector('[data-back]').addEventListener('click', () => {
        if (state.step === 0) { state.group = null; } else { state.step -= 1; }
        render();
      });
      return;
    }
    // النتيجة
    setProgress(100);
    const picks = recommend(g, state.answers);
    const answersTxt = g.qs.map((q, i) => q.o[state.answers[i]] && q.o[state.answers[i]].l).filter(Boolean).join(' · ');
    if (!picks.length) {
      body.innerHTML = `<div class="finder-q">ملقناش اختيار مطابق</div><div class="finder-empty">جرّب تغيّر الميزانية أو ترجع خطوة لورا.</div>
        <div class="finder-nav"><button class="finder-btn ghost" data-again>جرّب تاني</button></div>`;
      body.querySelector('[data-again]').addEventListener('click', () => { state = { group: null, step: 0, answers: [] }; render(); });
      return;
    }
    body.innerHTML = `<div class="finder-q">٣ اختيارات تناسبك</div><div class="finder-empty" style="text-align:right;padding:0 0 10px">${answersTxt}</div>` +
      picks.map((p) => `<div class="finder-res" data-p="${p.id}">
        ${imgOf(p) ? `<img src="${imgOf(p)}" alt="" loading="lazy" decoding="async">` : '<img alt="">'}
        <div class="fr-i"><div class="fr-n">${String(p.name || '')}</div>
        <div class="fr-p">${money(priceOf(p))}</div>
        <div class="fr-r">${reason(p, g)}</div></div></div>`).join('') +
      `<div class="finder-nav"><button class="finder-btn ghost" data-again>جرّب تاني</button></div>`;
    body.querySelectorAll('[data-p]').forEach((el) => el.addEventListener('click', () => {
      const id = el.dataset.p;
      close();
      if (typeof window.openProductDetail === 'function') window.openProductDetail(id);
    }));
    body.querySelector('[data-again]').addEventListener('click', () => { state = { group: null, step: 0, answers: [] }; render(); });
  }

  // تثبيت الكارت في الصفحة الرئيسية أول ما الصفحة تبقى موجودة
  function boot() {
    mountEntry();
    if (!document.getElementById('storeFinderEntry')) setTimeout(boot, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__souqFinder = { open, close };
})();
