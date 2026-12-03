/* SX 2026 Enhancement Layer — ميزات جديدة */
(function () {
  'use strict';

  /* الوضع الليلي: مفتاح واحد في القائمة الجانبية (mkThemeBtn) يبدّل كلاس sx-dark — الأزرار العائمة اتشالت بطلب المستخدم */

  /* ---------- 3) شريط تقدم القراءة + ظل الهيدر ---------- */
  function buildProgress() {
    if (document.getElementById('sxProgress')) return;
    var bar = document.createElement('div');
    bar.id = 'sxProgress';
    document.body.appendChild(bar);
    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var h = document.documentElement;
        var max = h.scrollHeight - h.clientHeight;
        var pct = max > 0 ? Math.min(100, (h.scrollTop || window.scrollY) / max * 100) : 0;
        bar.style.width = pct + '%';
        document.body.classList.toggle('sx-scrolled', (h.scrollTop || window.scrollY) > 12);
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 4) أنيميشن الظهور عند التمرير ---------- */
  var revealObserver = null;
  function setupReveal() {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia && window.matchMedia('(max-width:899px)').matches) return; /* موبايل: بلاش أنيميشن ظهور الكروت، أخف */
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('sx-in');
          revealObserver.unobserve(en.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });

    function tag(root) {
      var sel = '.product-card, .promo-carousel-wrapper > *, .section-title, .discovery-btn, .hero-banner, .contact-card, .return-request-card, .completed-return-card, .filter-bar';
      (root || document).querySelectorAll(sel).forEach(function (el, i) {
        if (el.classList.contains('sx-reveal') || el.classList.contains('sx-in')) return;
        el.classList.add('sx-reveal');
        el.style.transitionDelay = Math.min((i % 8) * 45, 320) + 'ms';
        revealObserver.observe(el);
      });
    }
    tag(document);

    // المنتجات بتترندر بشكل ديناميكي — راقب الإضافات الجديدة
    var mo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes && m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) {
            if (n.matches && n.matches('.product-card')) {
              n.classList.add('sx-reveal');
              revealObserver.observe(n);
            }
            if (n.querySelector) tag(n);
          }
        });
      });
    });
    if (!(window.matchMedia && window.matchMedia('(max-width:899px)').matches)) mo.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    buildProgress();
    setupReveal();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
