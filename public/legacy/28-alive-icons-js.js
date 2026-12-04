/* أيقونات بتتحرك بخفة: كل الحركات transform/opacity بس، والحركة الدايمة على كام أيقونة رئيسية وبس
   وبتقف لما العنصر يخرج من الشاشة أو التاب يتخبى، وبتتلغي مع "تقليل الحركة". */
(function(){
  'use strict';
  var root=document.documentElement;
  var mq=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)');
  if(mq&&mq.matches)return;
  root.classList.add('sx-alive');
  document.addEventListener('visibilitychange',function(){root.classList.toggle('sx-alive',!document.hidden)});
  /* حركة دايمة: عنصر واحد أو اتنين من كل نوع، وبس وهو ظاهر في الشاشة */
  var IDLE=['.mk-wa','.mk-hot i','#wishlistBtn i','.hero li i.fa-truck-fast','.flash-sale-title i.fa-bolt'];
  var io=('IntersectionObserver' in window)?new IntersectionObserver(function(es){
    es.forEach(function(e){e.target.classList.toggle('sx-idle',e.isIntersecting)});
  },{threshold:.2}):null;
  var seen=new WeakSet();
  function scan(){
    if(!io)return;
    IDLE.forEach(function(sel){
      var n=document.querySelectorAll(sel);
      for(var i=0;i<Math.min(n.length,2);i++){if(!seen.has(n[i])){seen.add(n[i]);io.observe(n[i])}}
    });
  }
  setTimeout(scan,1500);setTimeout(scan,5000);
  var t=0;document.addEventListener('click',function(){clearTimeout(t);t=setTimeout(scan,700)},true);
  /* نبضة لما تضيف للسلة: أيقونة السلة فوق وفي الشريط السفلي */
  function bump(){
    var els=[document.querySelector('.cart-count-badge-top'),document.querySelector('#cartCountTop'),document.querySelector('.bottom-nav .nav-item:nth-child(3) i')];
    document.querySelectorAll('.top-action-btn').forEach(function(b){if(b.querySelector('#cartCountTop,.cart-count-badge-top'))els.push(b)});
    els.forEach(function(e){
      if(!e)return;e.classList.remove('sx-bump');void e.offsetWidth;e.classList.add('sx-bump');
      e.addEventListener('animationend',function f(){e.classList.remove('sx-bump');e.removeEventListener('animationend',f)});
    });
  }
  var orig=window.addToCart;
  if(typeof orig==='function'&&!orig.__sxAlive){
    var w=function(){var r=orig.apply(this,arguments);try{bump()}catch(e){}return r};w.__sxAlive=1;window.addToCart=w;
  }
  /* ضغطة القلب: نبضة مرة واحدة */
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.wishlist-btn,#wishlistBtn,[data-wish]');if(!b)return;
    var i=b.querySelector('i');if(!i)return;
    i.classList.remove('sx-pop');void i.offsetWidth;i.classList.add('sx-pop');
    i.addEventListener('animationend',function f(){i.classList.remove('sx-pop');i.removeEventListener('animationend',f)});
  },true);
})();

/* توفير: الحركات الزخرفية (لمعة اسم المتجر ودوران الهيرو) بتقف أثناء التمرير ولما الهيرو يخرج من الشاشة ولما التاب يتخبى.
   الشكل وهو ساكن ما بيتغيرش، ومحدش بيحس بيها وهو بيسحب بصباعه. */
(function(){
  'use strict';
  var root=document.documentElement,t=0;
  function calm(){root.classList.add('sx-calm');clearTimeout(t);t=setTimeout(function(){root.classList.remove('sx-calm')},220)}
  window.addEventListener('scroll',calm,{passive:true});
  window.addEventListener('touchmove',calm,{passive:true});
  document.addEventListener('visibilitychange',function(){root.classList.toggle('sx-calm',document.hidden)});
  if('IntersectionObserver' in window){
    var hero=document.querySelector('.hero-banner');
    if(hero)new IntersectionObserver(function(es){root.classList.toggle('sx-hero-off',!es[0].isIntersecting)}).observe(hero);
  }
})();
