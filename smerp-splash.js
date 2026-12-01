// SMERP 앱 시작 화면 (V20261126-03 / V20261201-09 실제 지도 회전 지구로 교체) — 휴대폰 홈 화면 아이콘으로 앱을 켤 때만 한 번
// 검은 지구 + 고리를 따라 도는 빨간 SMERP · SMEKOREA · 법인 줄 · 빨간 진행선, 3초 후 사라짐 (누르면 바로 넘어감)
(function(){
  try{
    var app=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;
    var phone=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches;
    if(!app||!phone)return;
    if(sessionStorage.getItem('sme_splash'))return;   // 앱을 닫지 않고 다시 띄우거나 ⌂홈으로 돌아올 때는 안 나옴
    sessionStorage.setItem('sme_splash','1');
  }catch(e){return;}

  var css=document.createElement('style');
  css.textContent=
    '#smeSplash{position:fixed;inset:0;z-index:2147483000;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:opacity .45s;-webkit-tap-highlight-color:transparent}'+
    '#smeSplash .sg{width:200px;height:200px;margin-top:-40px;opacity:0;transform:scale(.92);transition:opacity .7s,transform 1s cubic-bezier(.2,.8,.2,1)}'+
    '#smeSplash .wm{margin-top:22px;font-family:\'Noto Sans KR\',sans-serif;font-weight:700;font-size:14px;letter-spacing:6px;padding-left:6px;color:#0B0C0E;opacity:0;transition:opacity .7s .45s}'+
    '#smeSplash .ent{margin-top:7px;font-family:\'Noto Sans KR\',sans-serif;font-size:10.5px;letter-spacing:1.6px;padding-left:1.6px;color:#7d838c;white-space:nowrap;opacity:0;transition:opacity .7s .6s}'+
    '#smeSplash .ent b{font-weight:400;color:#6B7280}#smeSplash .ent i{font-style:normal;margin:0 4px;color:#D1D5DB}'+
    '#smeSplash .bar{margin-top:16px;width:72px;height:2px;background:#F1D5D5;border-radius:2px;overflow:hidden;opacity:0;transition:opacity .5s .55s}'+
    '#smeSplash .bar i{display:block;height:100%;width:0;background:#D32F2F}'+
    '#smeSplash.on .sg{opacity:1;transform:none}#smeSplash.on .wm,#smeSplash.on .ent,#smeSplash.on .bar{opacity:1}';
  document.head.appendChild(css);

  // (V20261201-09) 지구는 공용 smerp-globe.js(실제 세계지도 캔버스)로 그림 — PC 시작 화면과 동일

  var sp=document.createElement('div');
  sp.id='smeSplash';sp.className='no-i18n';sp.setAttribute('translate','no');
  sp.innerHTML='<div class="sg"></div><div class="wm">SMEKOREA</div>'+
    '<div class="ent">SME ENTERPRISE RESOURCE PLATFORM</div><div class="bar"><i></i></div>';
  (document.body||document.documentElement).appendChild(sp);

  var globe=window.SMERP_GLOBE?window.SMERP_GLOBE.mount(sp.querySelector('.sg')):null;
  if(globe) globe.start();
  requestAnimationFrame(function(){requestAnimationFrame(function(){
    sp.classList.add('on');var b=sp.querySelector('.bar i');b.style.transition='width 2.4s linear .5s';b.style.width='100%';
  });});

  var t0=Date.now(),loaded=document.readyState==='complete',done=false;
  function close(){
    if(done)return;done=true;sp.style.opacity='0';sp.style.pointerEvents='none';
    setTimeout(function(){if(globe)globe.stop();if(sp.parentNode)sp.parentNode.removeChild(sp);},500);
  }
  function tryClose(){if(loaded&&Date.now()-t0>=3000)close();}
  window.addEventListener('load',function(){loaded=true;tryClose();});
  setTimeout(tryClose,3000);
  setTimeout(close,6000);          // 느린 망에서도 6초 넘게 붙잡지 않음
  sp.addEventListener('click',close);
})();
