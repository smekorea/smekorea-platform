/* smerp-pager.js v1 (2026-12-18) — 목록 공용 페이지 번호 + 줄수 선택
   기준(상무님 확정): 「10개 단위」 = 하단 페이지 번호를 1~10개씩 표시. 한 페이지 줄 수가 아님.
     하단  « 처음 ‹ 1 2 … 10 › 마지막 »   (11쪽부터 11~20 …)
     줄수  30 / 50 / 100 / 200 / 전체, 기본 50 — 화면별로 그 PC에 저장(localStorage smerp_rows_<key>)
   사용:
     const size = SmerpPager.size('po_master', total);          // 한 페이지 줄 수(전체 = total)
     SmerpPager.render({ key, total, page, go, box, slot, wrap, fit, jump });
       page 1부터 · go(p) 페이지 이동 함수 · box 번호 칸 id · slot 줄수 선택 칸 id
       wrap 표 스크롤 칸(선택자, 이동하면 맨 위로) · fit:true 번호가 화면 아래에 항상 보이게 표 높이 맞춤 · jump:true 페이지 직접 입력 */
(function(){
  var OPTS=['30','50','100','200','all'], DEF='50', WIN=10, WARN=2000;
  var mem={}, fits={};
  function lsKey(k){ return 'smerp_rows_'+k; }
  function choice(k){
    var v=mem[k];
    if(!v){ try{ v=localStorage.getItem(lsKey(k)); }catch(e){} }
    return OPTS.indexOf(v)>=0?v:DEF;
  }
  function size(k,total){ var v=choice(k); return v==='all'?Math.max(1,total||0):+v; }
  function css(){
    if(document.getElementById('spg-css')) return;
    var s=document.createElement('style'); s.id='spg-css';
    s.textContent=
      '.spg{display:flex;align-items:center;justify-content:center;gap:4px;padding:10px 8px;flex-wrap:wrap;flex-shrink:0;}'
     +'.spg:empty{display:none;}'
     +'.spg button{min-width:30px;height:30px;padding:0 8px;border:1px solid #cbd3df;border-radius:2px;background:#fff;color:#111827;font-family:"Noto Sans KR",sans-serif;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;}'
     +'.spg button:hover:not(:disabled):not(.on){border-color:#1B3A6B;color:#1B3A6B;}'
     +'.spg button.on{background:#1B3A6B;border-color:#1B3A6B;color:#fff;cursor:default;}'
     +'.spg button:disabled{opacity:.35;cursor:default;}'
     +'.spg .spg-info{margin:0 4px 0 8px;font-size:12px;color:#4b5568;}'
     +'.spg input{width:60px;height:30px;border:1px solid #cbd3df;border-radius:2px;text-align:center;font-family:"Noto Sans KR",sans-serif;font-size:12px;}'
     +'.spg-rows{display:inline-flex;align-items:center;gap:5px;margin-left:12px;font-family:"Noto Sans KR",sans-serif;font-size:12px;font-weight:500;color:#111827;white-space:nowrap;vertical-align:middle;}'
     +'.spg-rows select{width:auto;min-width:0;height:26px;padding:0 4px;border:1px solid #cbd3df;border-radius:2px;background:#fff;color:#111827;font-family:"Noto Sans KR",sans-serif;font-size:12px;cursor:pointer;}'
     +'@media(max-width:768px){.spg button{min-width:28px;padding:0 5px;}}';
    document.head.appendChild(s);
  }
  function rowsSel(o){
    var slot=document.getElementById(o.slot); if(!slot) return;
    var w=slot.querySelector('.spg-rows');
    if(!w){
      w=document.createElement('label'); w.className='spg-rows';
      w.innerHTML='<span>줄수</span><select>'+OPTS.map(function(v){return '<option value="'+v+'">'+(v==='all'?'전체':v)+'</option>';}).join('')+'</select>';
      slot.appendChild(w);
    }
    var sel=w.querySelector('select'); sel.value=choice(o.key);
    sel.onchange=function(){
      if(sel.value==='all'&&o.total>WARN&&!confirm(o.total.toLocaleString()+'건을 한 번에 표시하면 화면이 느려질 수 있습니다. 전체로 볼까요?')){ sel.value=choice(o.key); return; }
      mem[o.key]=sel.value; try{ localStorage.setItem(lsKey(o.key),sel.value); }catch(e){}
      move(o,1);
    };
  }
  function wrapOf(o){ return o.wrap?document.querySelector(o.wrap):null; }
  function move(o,p){ o.go(p); var w=wrapOf(o); if(w) w.scrollTop=0; }
  function render(o){
    css(); rowsSel(o);
    var box=document.getElementById(o.box); if(!box) return;
    box.className='spg'; box.innerHTML='';
    var pages=Math.max(1,Math.ceil(o.total/size(o.key,o.total))), cur=Math.min(Math.max(1,o.page),pages);
    if(pages>1){
      var add=function(html,p,off,tip){
        var b=document.createElement('button'); b.type='button'; b.innerHTML=html; b.disabled=!!off; if(tip) b.title=tip;
        if(p===cur&&!tip) b.className='on'; else b.onclick=function(){ move(o,p); };
        box.appendChild(b);
      };
      var s=Math.floor((cur-1)/WIN)*WIN+1, e=Math.min(pages,s+WIN-1);
      add('«<span>처음</span>',1,cur===1,'처음');
      add('‹',cur-1,cur===1,'이전 페이지');
      for(var i=s;i<=e;i++) add(String(i),i);
      add('›',cur+1,cur===pages,'다음 페이지');
      add('<span>마지막</span>»',pages,cur===pages,'마지막');
      var inf=document.createElement('span'); inf.className='spg-info'; inf.textContent=cur.toLocaleString()+' / '+pages.toLocaleString(); box.appendChild(inf);
      if(o.jump){
        var inp=document.createElement('input'); inp.type='number'; inp.min=1; inp.max=pages; inp.placeholder='페이지';
        var goIn=function(){ var p=parseInt(inp.value,10); if(p) move(o,Math.min(pages,Math.max(1,p))); };
        inp.onkeydown=function(ev){ if(ev.key==='Enter'){ ev.preventDefault(); goIn(); } };
        box.appendChild(inp);
        var b=document.createElement('button'); b.type='button'; b.innerHTML='<span>이동</span>'; b.onclick=goIn; box.appendChild(b);
      }
    }
    if(o.fit){ fits[o.key]=o; fit(o); }
  }
  /* 표 높이 = 화면 아래까지 남은 높이 − 번호 줄. 휴대폰은 화면 기존 높이 그대로 */
  function fit(o){
    var w=wrapOf(o), box=document.getElementById(o.box); if(!w||!w.offsetParent) return;
    if(window.innerWidth<=768){ w.style.maxHeight=''; return; }
    var below=box?box.getBoundingClientRect().bottom-w.getBoundingClientRect().bottom:0;
    var h=window.innerHeight-(w.getBoundingClientRect().top+window.scrollY)-Math.max(0,below)-12;
    w.style.maxHeight=Math.max(260,Math.floor(h))+'px';
  }
  window.addEventListener('resize',function(){ Object.keys(fits).forEach(function(k){ fit(fits[k]); }); });
  window.SmerpPager={ size:size, render:render };
})();
