// SMERP PC 시작 화면 (V20261126-12 / V20261201-09 실제 지도 회전 지구로 교체) — PC에서 로그아웃 상태로 메인을 열면 회전 지구 화면, 누르면 로그인 창, 로그인하면 사라짐
// 디자인은 휴대폰 앱 시작 화면(smerp-splash.js)과 같음. 휴대폰(768px 이하)에는 나오지 않음
(function(){
  try{ if(!(window.matchMedia&&window.matchMedia('(min-width:769px)').matches)) return; }catch(e){ return; }
  // (V20261127-03) 로그인 후 12시간이 지났거나 로그인 정보(sme_token)가 없으면 로그아웃으로 보고 정리 → 지구 화면
  var LIFE=12*3600*1000;
  function authed(){
    try{
      if(localStorage.getItem('sme_auth')!=='1') return false;
      var at=parseInt(localStorage.getItem('sme_login_at')||'0',10);
      if(!localStorage.getItem('sme_token')||(at&&Date.now()-at>LIFE)){
        if(typeof window.clearLogin==='function') window.clearLogin();
        else ['sme_user','sme_auth','sme_hq_auth','sme_entity','sme_token','sme_emp_no','sme_perms','sme_private','sme_must_change','sme_login_at','wf_session'].forEach(function(k){localStorage.removeItem(k);});
        var u=document.getElementById('tbUser'); if(u) u.style.display='none';
        return false;
      }
      return true;
    }catch(e){ return false; }
  }

  var css=document.createElement('style');
  css.textContent=
    '#smeIntro{position:fixed;inset:0;z-index:190;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:opacity .5s;user-select:none}'+
    '#smeIntro.off{opacity:0;pointer-events:none}'+
    '#smeIntro .sg{width:312px;height:312px;margin-top:-52px;opacity:0;transform:scale(.92);transition:opacity .7s,transform 1s cubic-bezier(.2,.8,.2,1)}'+
    '#smeIntro .wm{margin-top:30px;font-family:\'Noto Sans KR\',sans-serif;font-weight:900;font-size:25px;letter-spacing:6px;padding-left:6px;color:#000;opacity:0;transition:opacity .7s .45s}'+
    '#smeIntro .ent{margin-top:10px;font-family:\'Noto Sans KR\',sans-serif;font-size:15px;letter-spacing:2.6px;padding-left:2.6px;color:#7d838c;white-space:nowrap;opacity:0;transition:opacity .7s .6s}'+
    '#smeIntro .ent b{font-weight:400;color:#6B7280}#smeIntro .ent i{font-style:normal;margin:0 4px;color:#D1D5DB}'+
    '#smeIntro .go{margin-top:36px;font-family:\'Noto Sans KR\',sans-serif;font-size:20px;font-weight:700;color:#1565C0;letter-spacing:2px;padding-left:2px;opacity:0;transition:opacity .7s .8s}'+
    '#smeIntro.on .sg{opacity:1;transform:none}#smeIntro.on .wm,#smeIntro.on .ent{opacity:1}#smeIntro.on .go{opacity:1;animation:siBlink 2.2s ease-in-out 1.6s infinite}'+
    '@keyframes siBlink{0%,100%{opacity:1}50%{opacity:.35}}'+
    'body.sme-intro-on .overlay{background:rgba(0,0,0,.28)}';
  document.head.appendChild(css);

  // (V20261201-09) 지구는 공용 smerp-globe.js(실제 세계지도 캔버스)로 그림 — 60초 1회전, 고리 글자 앞 적색/뒤 검정

  var sp=null,globe=null,alive=false;
  function build(){
    sp=document.createElement('div');
    sp.id='smeIntro';
    sp.innerHTML='<div class="sg no-i18n" translate="no"></div><div class="wm no-i18n" translate="no">SMEKOREA</div>'+
      '<div class="ent no-i18n" translate="no">SME ENTERPRISE RESOURCE PLATFORM</div><div class="go no-i18n" translate="no">Login</div>';
    document.body.appendChild(sp);
    sp.addEventListener('click',function(){ if(typeof window.openWithPW==='function') window.openWithPW(''); });
    if(window.SMERP_GLOBE) globe=window.SMERP_GLOBE.mount(sp.querySelector('.sg'));
  }
  function show(){
    if(!sp) build();
    document.body.classList.add('sme-intro-on');
    sp.classList.remove('off'); sp.style.display='flex';
    if(!alive){ alive=true; if(globe) globe.start(); }
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ sp.classList.add('on'); }); });
  }
  function hide(){
    if(!sp||sp.classList.contains('off')) return;
    document.body.classList.remove('sme-intro-on');
    sp.classList.add('off');
    setTimeout(function(){ if(sp.classList.contains('off')){ sp.style.display='none'; sp.classList.remove('on'); alive=false; if(globe) globe.stop(); } },550);
  }
  function sync(){ if(authed()) hide(); else show(); }
  function init(){ sync(); setInterval(sync,500); window.addEventListener('storage',sync); }
  window.SME_INTRO={show:show,hide:hide};
  if(document.body) init(); else document.addEventListener('DOMContentLoaded',init);
})();
