(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return [].slice.call((r||document).querySelectorAll(s))};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}},set:function(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
function safe(f){try{f()}catch(e){console.warn('[rx6]',e)}}

/* 1) موضع قائمة الاقتراحات الفعلي تحت خانة البحث (يعمل مع أي ارتفاع هيدر) */
safe(function(){
  function pos(){
    var w=$('#searchPage.active-page .search-wrapper')||$('.top-bar .search-wrapper');
    if(!w)return;var r=w.getBoundingClientRect();
    document.documentElement.style.setProperty('--sg-top',Math.max(0,Math.round(r.bottom+6))+'px');
  }
  ['searchSuggestions','searchPageSuggestions'].forEach(function(id){
    var b=document.getElementById(id);if(b)new MutationObserver(pos).observe(b,{attributes:true,attributeFilter:['hidden']});
  });
  ['searchInput','searchPageInput'].forEach(function(id){var i=document.getElementById(id);if(i){i.addEventListener('focus',pos);i.addEventListener('input',pos)}});
  addEventListener('resize',pos);
  /* السكرول: حدّث الموضع مرة في الفريم، وبس لما قائمة الاقتراحات مفتوحة (كان بيقيس الصفحة في كل حدث سكرول) */
  var pt=false;
  addEventListener('scroll',function(){
    if(pt)return;
    var a=document.getElementById('searchSuggestions'),b=document.getElementById('searchPageSuggestions');
    if((!a||a.hidden)&&(!b||b.hidden))return;
    pt=true;requestAnimationFrame(function(){pt=false;pos()});
  },{passive:true});pos();
});

/* 2) أدوات العرض: كثافة الشبكة + طي التصفية */
safe(function(){
  var fb=$('#storeFilterBar'),grid=$('#productsContainer');if(!fb||!grid||$('#rxTools'))return;
  var t=document.createElement('div');t.id='rxTools';
  t.innerHTML='<button type="button" class="rx-b rx-fold" aria-expanded="true"><i class="fa-solid fa-sliders"></i><span>التصفية</span></button><span class="rx-sp"></span>'+
    '<button type="button" class="rx-b rx-view" data-v="grid" aria-label="شبكة"><i class="fa-solid fa-table-cells-large"></i></button>'+
    '<button type="button" class="rx-b rx-view" data-v="list" aria-label="قائمة"><i class="fa-solid fa-list"></i></button>';
  fb.parentNode.insertBefore(t,fb);
  var fold=$('.rx-fold',t);
  function setFold(c){fb.classList.toggle('rx-collapsed',c);fold.setAttribute('aria-expanded',c?'false':'true');fold.classList.toggle('on',!c);LS.set('rx_fold',c?'1':'0')}
  setFold(LS.get('rx_fold','1')==='1'&&innerWidth<=600);
  fold.addEventListener('click',function(){setFold(!fb.classList.contains('rx-collapsed'))});
  var views=$$('.rx-view',t);
  function setView(v){document.body.classList.toggle('rx-list',v==='list');views.forEach(function(b){b.classList.toggle('on',b.dataset.v===v)});LS.set('rx_view',v)}
  setView(LS.get('rx_view','grid'));
  views.forEach(function(b){b.addEventListener('click',function(){setView(b.dataset.v)})});
});

/* 3) التحكم في حجم الخط (إتاحة) */
safe(function(){
  var menu=$('#sideMenu');if(!menu||$('.rx-font',menu))return;
  var f=parseFloat(LS.get('rx_font','1'))||1;
  function apply(v){f=Math.max(.9,Math.min(1.3,Math.round(v*100)/100));document.documentElement.style.setProperty('--rx-font',f);LS.set('rx_font',String(f))}
  apply(f);
  var d=document.createElement('div');d.className='rx-font';
  d.innerHTML='<span><i class="fa-solid fa-text-height"></i> حجم الخط</span><button type="button" aria-label="تصغير الخط">أ-</button><button type="button" aria-label="تكبير الخط">أ+</button>';
  menu.appendChild(d);
  var b=d.querySelectorAll('button');
  b[0].onclick=function(){apply(f-.05)};b[1].onclick=function(){apply(f+.05)};
});

/* 4) سحب لأسفل لإغلاق معاينة المنتج على الهاتف */
safe(function(){
  var m=$('#productDetailModal'),card=m&&$('.modal-card',m);if(!card)return;
  if(!$('.rx-handle',card)){var h=document.createElement('div');h.className='rx-handle';card.insertBefore(h,card.firstChild)}
  var y0=null,dy=0;
  card.addEventListener('touchstart',function(e){if(card.scrollTop>0||innerWidth>768){y0=null;return}y0=e.touches[0].clientY;dy=0},{passive:true});
  card.addEventListener('touchmove',function(e){
    if(y0==null)return;dy=e.touches[0].clientY-y0;
    if(dy>0&&card.scrollTop<=0){card.classList.add('rx-drag');card.style.transform='translateY('+Math.min(dy,260)+'px)'}else{card.style.transform='';}
  },{passive:true});
  card.addEventListener('touchend',function(){
    card.classList.remove('rx-drag');
    if(y0!=null&&dy>110&&typeof window.closeProductDetail==='function'){card.style.transform='';window.closeProductDetail()}
    else card.style.transform='';
    y0=null;dy=0;
  },{passive:true});
});

/* 5) شريط تقدّم التمرير */
safe(function(){
  if($('#rxProg'))return;
  var p=document.createElement('div');p.id='rxProg';p.innerHTML='<i></i>';document.body.appendChild(p);
  var bar=p.firstChild,t=false;
  addEventListener('scroll',function(){if(t)return;t=true;requestAnimationFrame(function(){
    var h=document.documentElement.scrollHeight-innerHeight;bar.style.width=(h>0?Math.min(100,scrollY/h*100):0)+'%';t=false})},{passive:true});
});

/* 6) منع التمرير الأفقي العرضي: اكتشاف العنصر المتجاوز وتقييده */
safe(function(){
  var done=false;
  function scan(){
    if(done)return;
    var w=document.documentElement.clientWidth;
    if(document.documentElement.scrollWidth<=w+1)return;
    $$('body *').forEach(function(el){
      var r=el.getBoundingClientRect();
      if(r.width>w+2&&!el.closest('.promo-carousel-wrapper,.mk-row,.sim-row,.recent-grid,.discovery-tools,.returns-tabs,.mk-tiles,.categories-scroll,.cx-sug-row,.mk-cats,.mk-annc,table,.compare-modal-table')&&getComputedStyle(el).position!=='fixed'){el.style.maxWidth='100%'}
    });
  }
  setTimeout(scan,2500);addEventListener('resize',function(){done=false;setTimeout(scan,400)});
});
})();
