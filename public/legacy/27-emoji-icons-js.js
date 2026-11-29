/* أيقونات موحدة: يستبدل الإيموجي داخل نصوص الواجهة بأيقونات Font Awesome
   (الإيموجي بيتغير شكله من موبايل لموبايل وبيظهر مربعات فاضية على بعضها).
   لا يلمس: حقول الإدخال، الـ option، الـ script/style، روابط واتساب، ولا رسائل الإشعارات خارج الصفحة. */
(function(){
  'use strict';
  var M={'✅':'fa-solid fa-circle-check','⚠️':'fa-solid fa-triangle-exclamation','⚠':'fa-solid fa-triangle-exclamation','❌':'fa-solid fa-circle-xmark','🎉':'fa-solid fa-champagne-glasses','🚚':'fa-solid fa-truck-fast','🚀':'fa-solid fa-paper-plane','📦':'fa-solid fa-box','🔥':'fa-solid fa-fire','🏷️':'fa-solid fa-tag','💬':'fa-solid fa-comment-dots','🗑️':'fa-solid fa-trash-can','⭐':'fa-solid fa-star','↩️':'fa-solid fa-rotate-left','🛒':'fa-solid fa-cart-shopping','🔔':'fa-solid fa-bell','⏳':'fa-solid fa-hourglass-half','💰':'fa-solid fa-coins','📝':'fa-solid fa-pen-to-square','❤️':'fa-solid fa-heart','💳':'fa-solid fa-credit-card','🛍️':'fa-solid fa-bag-shopping','📱':'fa-solid fa-mobile-screen','📞':'fa-solid fa-phone','⏰':'fa-solid fa-clock','⚡':'fa-solid fa-bolt','🔍':'fa-solid fa-magnifying-glass','⚖️':'fa-solid fa-scale-balanced','👤':'fa-solid fa-user','📍':'fa-solid fa-location-dot','✍️':'fa-solid fa-pen','🛡️':'fa-solid fa-shield-halved','📲':'fa-solid fa-mobile-screen-button','🔖':'fa-solid fa-bookmark','🎟️':'fa-solid fa-ticket','🏦':'fa-solid fa-building-columns','🔄':'fa-solid fa-arrows-rotate','🏪':'fa-solid fa-store','📧':'fa-solid fa-envelope','✏️':'fa-solid fa-pencil','📋':'fa-solid fa-clipboard-list','📉':'fa-solid fa-arrow-trend-down','👑':'fa-solid fa-crown','🏅':'fa-solid fa-medal','🕘':'fa-solid fa-clock-rotate-left','😞':'fa-solid fa-face-frown','😐':'fa-solid fa-face-meh','🙂':'fa-solid fa-face-smile','😊':'fa-solid fa-face-grin','🤩':'fa-solid fa-face-grin-stars','🎤':'fa-solid fa-microphone','📒':'fa-solid fa-book','🔗':'fa-solid fa-link','⚙️':'fa-solid fa-gear','👁️':'fa-solid fa-eye','🧹':'fa-solid fa-broom','🎁':'fa-solid fa-gift','🔴':'fa-solid fa-circle','📏':'fa-solid fa-ruler','💭':'fa-solid fa-comment','💵':'fa-solid fa-hand-holding-dollar','💡':'fa-solid fa-lightbulb','✨':'fa-solid fa-wand-magic-sparkles','🆕':'fa-solid fa-certificate','✕':'fa-solid fa-xmark','✗':'fa-solid fa-xmark','✓':'fa-solid fa-check','♥':'fa-solid fa-heart','♡':'fa-regular fa-heart','💔':'fa-solid fa-heart-crack','🔒':'fa-solid fa-lock','📸':'fa-solid fa-camera','🎯':'fa-solid fa-bullseye','💎':'fa-solid fa-gem','🏃':'fa-solid fa-person-running','🔙':'fa-solid fa-arrow-right','⬆️':'fa-solid fa-arrow-up','⬇️':'fa-solid fa-arrow-down'};
  var keys=Object.keys(M).sort(function(a,b){return b.length-a.length}).map(function(k){return k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')});
  var RE=new RegExp('('+keys.join('|')+')','g');
  var QUICK=/[\u2600-\u27bf\u2b00-\u2bff\u2190-\u21ff\u231a-\u23ff\ud83c-\ud83e]/;
  var SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,INPUT:1,OPTION:1,SELECT:1,TITLE:1,NOSCRIPT:1,CODE:1,PRE:1};
  function ok(n){var p=n.parentNode;if(!p||p.nodeType!==1||SKIP[p.nodeName])return false;if(p.isContentEditable)return false;if(p.closest&&p.closest('[data-no-emoji],.fa-solid,.fa-regular,.fa-brands'))return false;return true}
  function fix(t){
    var s=t.nodeValue;if(!s||!QUICK.test(s)||!ok(t))return;
    RE.lastIndex=0;if(!RE.test(s))return;RE.lastIndex=0;
    var frag=document.createDocumentFragment(),last=0,m;
    while((m=RE.exec(s))){
      if(m.index>last)frag.appendChild(document.createTextNode(s.slice(last,m.index)));
      var i=document.createElement('i');i.className=M[m[0]]+' emo-i';i.setAttribute('aria-hidden','true');frag.appendChild(i);
      last=m.index+m[0].length;
    }
    if(last<s.length)frag.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(frag,t);
  }
  function walk(root){
    if(!root)return;
    if(root.nodeType===3){fix(root);return}
    if(root.nodeType!==1||SKIP[root.nodeName])return;
    var w=document.createTreeWalker(root,4,null),n,list=[];
    while((n=w.nextNode()))list.push(n);
    list.forEach(fix);
  }
  var q=[],sched=false;
  function flush(){sched=false;var items=q;q=[];items.forEach(walk)}
  function push(n){q.push(n);if(!sched){sched=true;(window.requestAnimationFrame||setTimeout)(flush)}}
  function start(){
    walk(document.body);
    new MutationObserver(function(ms){
      for(var k=0;k<ms.length;k++){var m=ms[k];
        if(m.type==='characterData')push(m.target);
        else for(var j=0;j<m.addedNodes.length;j++)push(m.addedNodes[j]);}
    }).observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();
