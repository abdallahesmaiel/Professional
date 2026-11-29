(function(){try{
var g=document.getElementById('paymentMethodsGrid');if(!g)return;
function sync(){g.querySelectorAll('.payment-method-option').forEach(function(o){var on=o.classList.contains('selected');o.setAttribute('aria-checked',on?'true':'false');o.tabIndex=on?0:-1});}
g.addEventListener('click',function(e){var o=e.target.closest('.payment-method-option');if(!o||!g.contains(o))return;setTimeout(function(){if(!o.classList.contains('selected')){g.querySelectorAll('.payment-method-option').forEach(function(x){x.classList.remove('selected')});o.classList.add('selected');}sync();},0)});
g.addEventListener('keydown',function(e){var k=e.key;if(k!=='ArrowRight'&&k!=='ArrowLeft'&&k!=='ArrowDown'&&k!=='ArrowUp')return;var all=[].slice.call(g.querySelectorAll('.payment-method-option'));var i=all.indexOf(document.activeElement);if(i<0)return;e.preventDefault();var d=(k==='ArrowLeft'||k==='ArrowDown')?1:-1;var n=all[(i+d+all.length)%all.length];n.focus();n.click();});
new MutationObserver(sync).observe(g,{attributes:true,subtree:true,attributeFilter:['class']});sync();
}catch(e){}})();
