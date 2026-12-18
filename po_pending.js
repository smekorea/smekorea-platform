/* po_pending.js v4 (V20261218-20) — 법인 PO 「미입고 현황」 탭 (po_gsmein·po_smecn·po_smeth 공용)
   메이커·품번당 한 줄: 합계(요청·운송중·미출하) | ETD월별(요청·운송중·미출하) | 입고예정(예상 입고월별 운송중). 수량만.
     요청 = 그 ETD월에 요청한 전체 수량(모두 입고된 달은 비움) → 요청 − 운송중 − 미출하 = 이미 입고된 물량
     ETD월 칸 = 이번 달 기준 4개월 전 ~ 3개월 뒤, 그 밖은 「이전」·「이후」로 묶음
   운송중 상세 = 출하를 ETD 순으로 채운 요청분별로 나눔(요청 ETD·주문일·희망일 대비·PO), 요청을 넘은 수량은 「초과출하」(합계·ETD월의 운송중에는 포함)
   최대 지연일 = 운송중(예상 입고일 − 입고희망일)·미출하(오늘 − 입고희망일) 중 가장 큰 값
   금액 보기(원화, DB 함수 po_pending_prices — 해외법인은 자기 법인만, 본사는 po_amt 권한. 매입단가는 주지 않음)
     요청·미출하 = 코스트테이블 법인 판매가 → 최근 정상 출하단가 → 「단가 없음」 / 운송중 = 그 출하의 판매단가. PO 마스터 「금액 현황」(po_amount.js)과 같은 기준
   기준(상무님 확정 2026-12-18)
     입고완료 = 예상 입고일(본사 출하일 + 법인 운송일수 entities.vsl_days·air_days)이 지난 물량 → 표시하지 않음
     운송중   = 출하했고 예상 입고일이 오늘 이후인 물량
     미출하   = PO 조회의 잔량과 같은 계산(품번별 ETD 순 차감, 같은 PO·품번·ETD·수량 줄은 1건 = 「미완료만」 보기) → searchPO 계산을 바꾸면 여기도 맞출 것
   화면 쪽 준비물: ENTITY, sb, getPoCache(force), showToast, SmerpPager, XLSX */
(function(){
  var ROWS=[],VIEW=[],ETAM=[],ETDM=[],LO='',HI='',PR=null,AMT=false,UNIT=1000,DAYS=null,page=1,SK='maker',SA=true,built=false,tm=null;
  var N=function(v){return (v||0).toLocaleString();};
  var E=function(v){return String(v==null?'':v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
  var $=function(i){return document.getElementById(i);};
  var T=function(s){try{return typeof t==='function'?t(s):s;}catch(e){return s;}};
  function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function addDays(s,n){var a=s.split('-').map(Number);return ymd(new Date(a[0],a[1]-1,a[2]+n));}
  async function loadDays(){
    if(DAYS)return;var r=await sb.from('entities').select('entity_code,vsl_days,air_days').eq('entity_code',ENTITY);
    if(r.error)throw r.error;var d=(r.data||[])[0]||{};DAYS={VSL:d.vsl_days||50,AIR:d.air_days||3};
  }
  async function loadPrice(force){
    if(PR&&!force)return;PR=null;
    try{var r=await sb.rpc('po_pending_prices',{p_entity:ENTITY});if(r.error||!r.data||!r.data.allowed)return;
      var k={};(r.data.rules||[]).forEach(function(x){(k[x[0]]=k[x[0]]||[]).push({v:Number(x[1]),f:x[2],t:x[3]});});PR={rules:k,last:r.data.last||{}};
    }catch(e){console.warn('단가 조회',e);}
  }
  function priceOf(pn,d){
    if(!PR)return null;pn=String(pn||'').trim();var rs=PR.rules[pn];
    if(rs){var on=rs.find(function(r){return r.f<=d&&(!r.t||r.t>=d);})||rs.reduce(function(a,b){return a.f>b.f?a:b;});return on.v;}
    return PR.last[pn]!=null?Number(PR.last[pn]):null;
  }
  function dd(a,b){return a&&b?Math.round((Date.parse(a)-Date.parse(b))/864e5):null;}
  function monAdd(m,n){var a=m.split('-').map(Number),d=new Date(a[0],a[1]-1+n,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
  function bucket(etd){var m=(etd||'').slice(0,7);return !m||m<LO?'이전':m>HI?'이후':m;}
  /* 계산 */
  function calc(c,today){
    LO=monAdd(today,-4);HI=monAdd(today,3);var byPn={},raw={};
    c.po.forEach(function(p){var k=p.maker_pn||'';(byPn[k]=byPn[k]||[]).push(p);});
    c.ship.forEach(function(s){(raw[s.po_id]=raw[s.po_id]||[]).push(s);});
    var out=[];
    Object.keys(byPn).forEach(function(pn){
      var list=byPn[pn],sorted=list.slice().sort(function(a,b){var x=a.etd_request||'',y=b.etd_request||'';return x!==y?(x<y?-1:1):(b.qty||0)-(a.qty||0);});
      var remain={},shipped={},trans={},transA={},ovr={},dg={},ships=[];
      sorted.forEach(function(p){remain[p.id]=p.qty||0;(raw[p.id]||[]).forEach(function(s){var d=s.ship_date||'',air=String(s.transport||p.transport||'').toUpperCase()==='AIR',eta=d?addDays(d,air?DAYS.AIR:DAYS.VSL):'',x={s:s,p:p,air:air,eta:eta,on:!!eta&&eta>today,ps:[]};ships.push(x);(dg[d]=dg[d]||[]).push(x);});});
      Object.keys(dg).sort().forEach(function(d){dg[d].forEach(function(x){var left=x.s.ship_qty||0;
        var put=function(p,u,ov){shipped[p.id]=(shipped[p.id]||0)+u;if(x.on){trans[p.id]=(trans[p.id]||0)+u;transA[p.id]=(transA[p.id]||0)+u*(Number(x.s.sales_price_krw)||0);if(ov)ovr[p.id]=(ovr[p.id]||0)+u;x.ps.push({p:p,u:u,ov:ov});}};
        sorted.forEach(function(p){if(left<=0||(p.order_date||'')>d||remain[p.id]<=0)return;var u=Math.min(left,remain[p.id]);put(p,u);remain[p.id]-=u;left-=u;});
        if(left>0){var part=sorted.filter(function(p){return shipped[p.id]>0;}),q=part.length?part[part.length-1]:sorted[sorted.length-1];put(q,left,true);}
      });});
      var g={};list.forEach(function(p){var k=[p.po_no,p.etd_request,p.qty].join('||');(g[k]=g[k]||[]).push(p);});
      var last=list[list.length-1],o={maker:String(last.maker||'').toUpperCase(),pn:pn,lg:[],total:0,tr:0,un:0,late:0,rq:0,dly:0,np:false,rqA:0,trA:0,unA:0,m:{},mA:{},me:{},dTr:[],dPo:[]};
      list.forEach(function(p){if(p.lg_pn&&o.lg.indexOf(p.lg_pn)<0)o.lg.push(p.lg_pn);});
      Object.keys(g).forEach(function(k){var ps=g[k],p=ps[ps.length-1],f=function(m){return ps.reduce(function(a,x){return a+(m[x.id]||0);},0);},sh=f(shipped),t=f(trans),r=Math.max(0,(p.qty||0)-sh),late=r>0&&(!p.etd_request||p.etd_request<today),b=bucket(p.etd_request);
        var e=o.me[b]=o.me[b]||{q:0,t:0,u:0,l:0,qA:0,tA:0,uA:0};var pr=priceOf(p.maker_pn,p.order_date||'');e.q+=p.qty||0;e.t+=t;e.u+=r;e.qA+=(pr||0)*(p.qty||0);e.tA+=f(transA);e.uA+=(pr||0)*r;o.unA+=(pr||0)*r;if(r>0&&!pr)o.np=true;if(late){e.l+=r;o.late+=r;}o.un+=r;
        if(t>0||r>0){var dy=r>0?dd(today,p.eta_hope):null;if(dy>o.dly)o.dly=dy;o.dPo.push({b:b,po:p.po_no,od:p.order_date,etd:p.etd_request,hope:p.eta_hope,qty:p.qty,t:t-f(ovr),r:r,pr:pr,dy:dy>0?dy:null});}});
      Object.keys(o.me).forEach(function(b){var e=o.me[b];if(!e.t&&!e.u)delete o.me[b];else{o.rq+=e.q;o.rqA+=e.qA;}});
      ships.forEach(function(x){if(!x.on||!(x.s.ship_qty>0))return;var key='A'+x.eta.slice(0,7);var sp=Number(x.s.sales_price_krw)||null;if(!sp)o.np=true;o.trA+=(sp||0)*x.s.ship_qty;o.mA[key]=(o.mA[key]||0)+(sp||0)*x.s.ship_qty;o.tr+=x.s.ship_qty;o.m[key]=(o.m[key]||0)+x.s.ship_qty;x.ps.forEach(function(y){var q=y.p,dy=y.ov?null:dd(x.eta,q.eta_hope);if(dy>o.dly)o.dly=dy;
          o.dTr.push({key:key,b:bucket(q.etd_request),ov:!!y.ov,etd:y.ov?'':q.etd_request,od:y.ov?'':q.order_date,hope:y.ov?'':q.eta_hope,dy:dy,po:y.ov?x.p.po_no:q.po_no,inv:x.s.invoice_no,sd:x.s.ship_date,eta:x.eta,md:x.air?'AIR':'VSL',q:y.u,pr:sp});});});
      var mg={};o.dTr=o.dTr.filter(function(x){var k=[x.sd,x.eta,x.ov,x.etd,x.od,x.hope,x.md,x.inv,x.po,x.b,x.pr].join('|');if(mg[k]){mg[k].q+=x.q;return false;}mg[k]=x;return true;});
      o.total=o.tr+o.un;if(o.total>0)out.push(o);
    });
    return out;
  }
  /* 화면 틀 */
  function build(){
    if(built)return;built=true;
    var st=document.createElement('style');st.textContent=
      '#pdTable{border-collapse:separate;border-spacing:0;table-layout:fixed;white-space:nowrap;}'
     +'#pdTable th{position:sticky;z-index:6;height:30px;padding:0 8px;text-align:center;vertical-align:middle;border-right:1px solid var(--border);border-bottom:1px solid var(--border);background:var(--bg-sub);}'
     +'#pdTable thead tr.g th{top:0;font-weight:700;}#pdTable thead tr.c th{top:30px;cursor:pointer;border-bottom:2px solid var(--line-dk);}'
     +'#pdTable thead tr.s td{position:sticky;top:60px;z-index:6;height:34px;background:#fff;font-weight:700;border-right:1px solid var(--border);border-bottom:2px solid var(--line-dk);}'
     +'#pdTable th.s{background:#DDE5F0;}#pdTable th.e1{background:#F6EFE2;}#pdTable th.e2{background:#EFE5D2;}#pdTable th.a{background:#E6EEF8;}#pdTable td.e2{background:#FCFAF5;}#pdTable td.s{background:#F6F9FD;font-weight:700;}#pdTable .end{border-right:1px solid var(--line-dk);}'
     +'#pdTable td{padding:7px 8px;font-size:13px;color:#111827;border-bottom:1px solid var(--line-lt);}#pdTable td.n{text-align:right;font-variant-numeric:tabular-nums;}#pdTable td.n.v{cursor:pointer;}#pdTable td.n.v:hover{text-decoration:underline;}'
     +'#pdTable td.u{font-weight:700;}#pdTable td.l{color:var(--accent);}#pdTable td.pn{font-weight:700;cursor:pointer;}'
     +'@media(min-width:1000px){#pdTable .fx0,#pdTable .fx1,#pdTable .fx2,#pdTable .fx3{position:sticky;left:0;z-index:3;}#pdTable td.fx0,#pdTable td.fx1,#pdTable td.fx2,#pdTable td.fx3{background:#fff;}#pdTable .fx1{left:var(--f1);}#pdTable .fx2{left:var(--f2);}#pdTable .fx3{left:var(--f3);border-right:1px solid var(--line-dk);}#pdTable thead .fx0,#pdTable thead .fx1,#pdTable thead .fx2,#pdTable thead .fx3{z-index:8;}}'
     +'.pd-seg{display:flex;border:1.5px solid var(--point);border-radius:2px;height:36px;}.pd-seg button{border:none;background:#fff;color:var(--point);padding:0 16px;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;}.pd-seg button.on{background:var(--point);color:#fff;}#pdTable td.np{color:var(--muted);font-size:11px;font-weight:400;}'
     +'#pdDet table{width:100%;font-size:12px;}#pdDet th{position:static;padding:7px 8px;text-align:center;}#pdDet td{padding:7px 8px;font-size:12px;}#pdDet h4{margin:14px 0 6px;font-size:13px;}';
    document.head.appendChild(st);
    var fs='height:36px;background:var(--bg-sub);border:1.5px solid var(--border);border-radius:2px;color:var(--text);font-size:13px;padding:0 10px;';
    $('tab-pending').innerHTML=
      '<div class="search-bar" style="padding:12px 28px;border-bottom:1px solid var(--border);"><div class="search-row">'
     +'<div class="s-group"><div class="s-label">Maker</div><input id="pd-maker" list="pd-dl" autocomplete="off" style="width:150px"><datalist id="pd-dl"></datalist></div>'
     +'<div class="s-group"><div class="s-label">Maker P/N · LG P/N</div><input id="pd-pn" autocomplete="off" style="width:200px"></div>'
     +'<div class="s-group"><div class="s-label"><span>구분</span></div><select id="pd-kind" style="'+fs+'width:130px"><option value="">전체</option><option value="late">ETD 지남</option><option value="un">미출하</option><option value="tr">운송중</option></select></div>'
     +'<div class="s-group" id="pd-amtbox" style="display:none"><div class="s-label"><span>표시</span></div><div style="display:flex;gap:6px"><div class="pd-seg"><button id="pd-q" class="on"><span>수량</span></button><button id="pd-a"><span>금액</span></button></div><select id="pd-unit" style="'+fs+'width:90px;display:none"><option value="1">원</option><option value="1000">천원</option><option value="1000000">백만원</option></select></div></div>'
     +'<button class="btn-search" id="pd-go"><span>새로고침</span></button><button class="btn-reset" id="pd-rs"><span>초기화</span></button></div></div>'
     +'<div class="content" style="padding-top:14px"><div style="background:var(--point-bg);border-left:3px solid var(--point);padding:9px 14px;margin-bottom:12px;font-size:12px;line-height:1.7"><span>예상 입고일(본사 출하일 + 운송일수)이 지난 물량은 입고된 것으로 보고 표시하지 않습니다.</span> <span class="no-i18n" id="pd-days"></span><br><span id="pd-n1">요청 − 운송중 − 미출하 = 이미 입고된 물량입니다. 빨간 숫자는 ETD가 지났는데 아직 출하되지 않은 물량입니다.</span><span id="pd-n2" style="display:none">원화 금액입니다. 요청·미출하는 법인 판매단가(없으면 최근 출하단가), 운송중은 실제 출하단가로 계산합니다. 단가가 없는 품번은 합계에서 빠집니다.</span></div>'
     +'<div class="table-header"><div style="font-size:13px;font-weight:700;"><span>미입고 현황</span> <span id="pdCount" class="no-i18n" style="font-size:12px;color:var(--muted)"></span><span id="pdRows"></span> <span id="pdNp" style="font-size:12px;color:var(--accent);margin-left:10px;display:none"><span>단가 없음</span> <b class="no-i18n" id="pdNpN"></b></span></div><button class="btn-excel" id="pd-xl">⬇ <span>엑셀 다운로드</span></button></div>'
     +'<div class="table-wrap" id="pdWrap"><table id="pdTable"></table></div><div id="pdPager"></div></div>';
    var m=document.createElement('div');m.className='po-modal';m.id='pdModal';m.innerHTML='<div class="po-modal-box" style="max-width:1080px"><h3 class="no-i18n" id="pdTitle"></h3><div id="pdDet"></div><div class="pm-actions"><button class="pm-btn pm-btn-sec" id="pd-close"><span>닫기</span></button></div></div>';
    document.body.appendChild(m);m.onclick=function(e){if(e.target===m)m.classList.remove('show');};$('pd-close').onclick=function(){m.classList.remove('show');};
    ['pd-maker','pd-pn'].forEach(function(i){$(i).oninput=function(){clearTimeout(tm);tm=setTimeout(function(){page=1;render();},200);};});
    $('pd-kind').onchange=function(){page=1;render();};
    try{UNIT=+localStorage.getItem('po_pending_unit')||1000;}catch(e){}$('pd-unit').value=String(UNIT);
    $('pd-unit').onchange=function(){UNIT=+this.value;try{localStorage.setItem('po_pending_unit',UNIT);}catch(e){}render();};
    $('pd-q').onclick=function(){mode(false);};$('pd-a').onclick=function(){mode(true);};
$('pd-go').onclick=function(){open(true);};
    $('pd-rs').onclick=function(){['pd-maker','pd-pn','pd-kind'].forEach(function(i){$(i).value='';});page=1;render();};$('pd-xl').onclick=excel;
  }
  function mode(a){AMT=!!(a&&PR);$('pd-q').classList.toggle('on',!AMT);$('pd-a').classList.toggle('on',AMT);$('pd-unit').style.display=AMT?'':'none';$('pd-n1').style.display=AMT?'none':'';$('pd-n2').style.display=AMT?'':'none';page=1;render();}
  function NU(v){return AMT?Math.round(v/UNIT).toLocaleString():N(v);}
  function cols(){
    var c=[{k:'maker',t:'Maker',w:115},{k:'pn',t:'Maker P/N',w:165},{k:'lg',t:'LG P/N',w:120},{k:'dly',t:'최대 지연일',w:84,n:1}],tri=function(b,g,w){
      [['q','요청'],['t','운송중'],['u','미출하']].forEach(function(x,i){c.push({k:b+'|'+x[0],t:x[1],w:w,n:1,g:g,b:b,f:x[0],end:i===2});});};
    tri('T','s',96);ETDM.forEach(function(m,i){tri(m,i%2?'e2':'e1',86);});
    ETAM.forEach(function(m,i){c.push({k:'A'+m,t:m,w:92,n:1,g:'a',end:i===ETAM.length-1});});return c;
  }
  function val(r,k){
    if(k==='dly')return r.dly;if(k==='maker')return r.maker;if(k==='pn')return r.pn;if(k==='lg')return r.lg.join(' / ');
    var i=k.indexOf('|');if(i<0)return (AMT?r.mA:r.m)[k]||0;var b=k.slice(0,i),f=k.slice(i+1),z=AMT?'A':'';
    if(b==='T')return r[(f==='q'?'rq':f==='t'?'tr':'un')+z];var e=r.me[b];return e?e[f+z]:0;
  }
  function qty(r,k){if(!AMT)return val(r,k);AMT=false;try{return val(r,k);}finally{AMT=true;}}
  function filter(){
    var mk=$('pd-maker').value.trim().toUpperCase(),pn=$('pd-pn').value.trim().toUpperCase(),kd=$('pd-kind').value;
    VIEW=ROWS.filter(function(r){return (!mk||r.maker.indexOf(mk)>=0)&&(!pn||r.pn.toUpperCase().indexOf(pn)>=0||r.lg.join(' ').toUpperCase().indexOf(pn)>=0)&&(!kd||r[kd]>0);});
    VIEW.sort(function(a,b){var x=val(a,SK),y=val(b,SK),d=typeof x==='number'?x-y:String(x).localeCompare(String(y));return (SA?d:-d)||a.maker.localeCompare(b.maker)||a.pn.localeCompare(b.pn);});
  }
  function widths(){try{return JSON.parse(localStorage.getItem('po_pending_cw_v2')||'{}');}catch(e){return {};}}
  function wk(k){var i=k.indexOf('|');return i>=0?(k.charAt(0)==='T'?'T':'E')+k.slice(i+1):/^A\d/.test(k)?'A':k;}
  function render(){
    filter();var C=cols(),W=widths(),sum={},key='po_pending_'+ENTITY.toLowerCase();
    var wide=AMT&&UNIT===1;C.forEach(function(c){var kk=wk(c.k)+(wide&&c.n&&c.k!=='dly'?'W':'');c.kk=kk;c.w=W[kk]||(kk!==wk(c.k)?118:c.w);if(c.n)sum[c.k]=VIEW.reduce(function(a,r){var v=val(r,c.k);return c.k==='dly'?Math.max(a,v):a+v;},0);});
    var gh='<th colspan="4" class="fx0 end"><span>품목 정보</span></th><th class="s end" colspan="3"><span>합계</span></th>'+ETDM.map(function(m,i){return '<th class="'+(i%2?'e2':'e1')+' end" colspan="3"><span>ETD</span> <span>'+m+'</span></th>';}).join('')+(ETAM.length?'<th class="a end" colspan="'+ETAM.length+'"><span>운송중</span> · <span>예상 입고월</span></th>':'');
    var cl=function(c,i){return (i<4?'fx'+i:(c.g||''))+(c.end?' end':'')+(c.f==='u'?' u':'');};
    var size=SmerpPager.size(key,VIEW.length),pages=Math.max(1,Math.ceil(VIEW.length/size));if(page>pages)page=pages;
    var h='<colgroup>'+C.map(function(c){return '<col style="width:'+c.w+'px">';}).join('')+'</colgroup><thead><tr class="g">'+gh+'</tr><tr class="c">'
      +C.map(function(c,i){return '<th class="'+cl(c,i)+'" data-i="'+i+'"><span>'+c.t+'</span>'+(SK===c.k?(SA?' ↑':' ↓'):'')+'<div class="col-resizer"></div></th>';}).join('')+'</tr><tr class="s"><td colspan="3" class="fx0" style="text-align:center"><span>합계</span></td>'
      +C.slice(3).map(function(c,i){return '<td class="n '+cl(c,i+3)+'">'+(c.k==='dly'?N(sum[c.k]):NU(sum[c.k]))+'</td>';}).join('')+'</tr></thead><tbody>';
    var pg=VIEW.slice((page-1)*size,page*size);
    h+=pg.map(function(r,i){return '<tr data-r="'+((page-1)*size+i)+'">'+C.map(function(c,j){var v=val(r,c.k);
      if(c.n){var q0=c.k==='dly'?0:qty(r,c.k);if(AMT&&!v&&q0>0)return '<td class="n np v '+cl(c,j)+'" data-k="'+c.k+'"><span>단가 없음</span></td>';var late=c.f==='u'&&v&&(c.b==='T'?r.late>0:r.me[c.b].l>0);return '<td class="n '+cl(c,j)+(v?' v':'')+(late?' l':'')+'" data-k="'+(c.k==='dly'?'T|q':c.k)+'"'+(v&&(c.g==='a'||c.f==='t')?' title="'+E(tip(r,c.k))+'"':'')+'>'+(v?(c.k==='dly'?N(v):NU(v)):'')+'</td>';}
      return '<td class="no-i18n '+cl(c,j)+(c.k==='pn'?' pn" data-k="T|q':'')+'" title="'+E(v)+'">'+E(v)+'</td>';}).join('')+'</tr>';}).join('');
    if(!pg.length)h+='<tr><td colspan="'+C.length+'" style="text-align:center;padding:40px;color:var(--muted)"><span>'+(ROWS.length?'조건에 맞는 품번이 없습니다':'미입고 품번이 없습니다')+'</span></td></tr>';
    var tb=$('pdTable');tb.innerHTML=h+'</tbody>';
    var fitW=function(){tb.style.width=C.reduce(function(a,c){return a+c.w;},0)+'px';tb.style.setProperty('--f1',C[0].w+'px');tb.style.setProperty('--f2',(C[0].w+C[1].w)+'px');tb.style.setProperty('--f3',(C[0].w+C[1].w+C[2].w)+'px');};fitW();
    $('pdCount').textContent=VIEW.length.toLocaleString();var npn=AMT?VIEW.filter(function(r){return r.np;}).length:0;$('pdNp').style.display=npn?'':'none';$('pdNpN').textContent=npn;
    tb.querySelectorAll('tr.c th').forEach(function(th){var c=C[+th.dataset.i];
      th.onclick=function(e){if(e.target.className==='col-resizer')return;if(SK===c.k)SA=!SA;else{SK=c.k;SA=!c.n;}page=1;render();};
      th.querySelector('.col-resizer').onmousedown=function(e){e.preventDefault();e.stopPropagation();var x=e.clientX,w=c.w,col=tb.querySelectorAll('col')[+th.dataset.i];
        var mv=function(v){c.w=Math.max(50,w+v.clientX-x);col.style.width=c.w+'px';fitW();},up=function(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);var s=widths();s[c.kk]=c.w;try{localStorage.setItem('po_pending_cw_v2',JSON.stringify(s));}catch(er){}};
        document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);};});
    tb.tBodies[0].onclick=function(e){var td=e.target.closest('td[data-k]');if(td&&td.textContent)detail(VIEW[+td.parentNode.dataset.r],td.dataset.k);};
    SmerpPager.render({key:key,total:VIEW.length,page:page,go:function(p){page=p;render();},box:'pdPager',slot:'pdRows',wrap:'#pdWrap',fit:true});
  }
  function tbl(hd,rows){return '<table><thead><tr>'+hd.map(function(x){return '<th><span>'+x+'</span></th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(v){var ob=v&&typeof v==='object';return '<td class="no-i18n" style="text-align:'+(typeof v==='number'?'right':'center')+(ob&&v.red?';color:var(--accent);font-weight:700':'')+'">'+(typeof v==='number'?N(v):E(ob?v.v:(v||'—')))+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';}
  function trOf(r,k){var i=k.indexOf('|'),b=i<0?'':k.slice(0,i);return r.dTr.filter(function(x){return i<0?x.key===k:(b==='T'||x.b===b);}).sort(function(x,y){return x.eta.localeCompare(y.eta)||(x.ov?1:0)-(y.ov?1:0)||(x.etd||'').localeCompare(y.etd||'');});}
  /* 마우스를 올리면: 운송중이 어느 요청분인지(입고월 칸·합계) / 언제 들어오는지(ETD월 칸) */
  function tip(r,k){
    var m={},etaBy=k.indexOf('|')>0&&k.charAt(0)!=='T',ov=0;trOf(r,k).forEach(function(x){var w=AMT?x.q*(x.pr||0):x.q;if(x.ov)ov+=w;else{var g=etaBy?x.eta.slice(0,7):(x.etd||'').slice(0,7);m[g]=(m[g]||0)+w;}});
    return Object.keys(m).sort().map(function(g){return (etaBy?T('예상 입고월'):'ETD')+' '+g+' : '+NU(m[g]);}).concat(ov?[T('초과출하')+' : '+NU(ov)]:[]).join('\n');
  }
  function dly(v){return v==null?'':{v:(v>0?'+':'')+v,red:v>0};}
  function won(v){return v==null||!v?{v:T('단가 없음')}:Number(v).toLocaleString('ko-KR',{maximumFractionDigits:3});}
  function amt(p,q){return p?Math.round(p*q):{v:'—'};}
  function detail(r,k){
    var i=k.indexOf('|'),b=i<0?'':k.slice(0,i),f=i<0?'':k.slice(i+1);
    var a=f==='u'?[]:trOf(r,k);
    var d=i<0?[]:r.dPo.filter(function(x){return (b==='T'||x.b===b)&&(f==='q'||(f==='t'?x.t>0:x.r>0));}).sort(function(x,y){return (x.etd||'').localeCompare(y.etd||'');});
    $('pdTitle').textContent=r.maker+' · '+r.pn;
    $('pdDet').innerHTML=(d.length?'<h4><span>'+(f==='u'?'미출하':'요청')+'</span></h4>'+tbl(['ETD요청','주문일자','입고희망일','PO No.','주문수량','운송중','미출하','미출하 지연일'].concat(AMT?['단가(원)','미출하 금액(원)']:[]),d.map(function(x){return [x.etd,x.od,x.hope,x.po,x.qty||0,x.t,x.r,dly(x.dy)].concat(AMT?[won(x.pr),amt(x.pr,x.r)]:[]);})):'')
      +(a.length?'<h4><span>운송중</span></h4>'+tbl(['본사출하일','예상 입고일','ETD요청','주문일자','입고희망일','희망일 대비','운송','인보이스 No.','PO No.','출하수량'].concat(AMT?['단가(원)','금액(원)']:[]),a.map(function(x){return [x.sd,x.eta,x.ov?{v:T('초과출하'),red:true}:x.etd,x.od,x.hope,dly(x.dy),x.md,x.inv,x.po,x.q].concat(AMT?[won(x.pr),amt(x.pr,x.q)]:[]);})):'');
    $('pdModal').classList.add('show');
  }
  function excel(){
    if(!VIEW.length)return;var C=cols(),nm=function(c){return c.f?(c.b==='T'?T('합계'):'ETD '+T(c.b))+' '+T(c.t)+(AMT?'(원)':''):c.g==='a'?T('예상 입고월')+' '+c.t+(AMT?'(원)':''):T(c.t);};
    var aoa=[C.map(nm),[T('합계'),'','',null].concat(C.slice(4).map(function(c){return Math.round(VIEW.reduce(function(a,r){return a+val(r,c.k);},0));}))].concat(VIEW.map(function(r){return C.map(function(c){var v=val(r,c.k);if(AMT&&c.n&&c.k!=='dly'){if(!v&&qty(r,c.k)>0)return T('단가 없음');v=Math.round(v);}return c.n&&!v?null:v;});}));
    var ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=C.map(function(c){return {wch:c.n?16:20};});
    Object.keys(ws).forEach(function(a){if(a[0]!=='!'&&ws[a].t==='n')ws[a].z='#,##0';});
    var wb=XLSX.utils.book_new(),hd=function(r){return [r.maker,r.pn,r.lg.join(' / ')];},add=function(n,h,rows){var w=XLSX.utils.aoa_to_sheet([h.map(T)].concat(rows));w['!cols']=h.map(function(x,j){return {wch:j<3?20:14};});
      Object.keys(w).forEach(function(a){if(a[0]!=='!'&&w[a].t==='n')w[a].z=w[a].v%1?'#,##0.###':'#,##0';});w['!autofilter']={ref:w['!ref']};XLSX.utils.book_append_sheet(wb,w,T(n));};
    XLSX.utils.book_append_sheet(wb,ws,T('미입고 현황'));
    var tr=[],un=[];VIEW.forEach(function(r){trOf(r,'T|t').forEach(function(x){tr.push(hd(r).concat([x.sd,x.eta,x.etd,x.od,x.hope,x.dy,x.md,x.inv,x.po,x.q,x.ov?T('초과출하'):''].concat(AMT?[x.pr,x.pr?Math.round(x.pr*x.q):null]:[])));});
      r.dPo.filter(function(x){return x.r>0;}).sort(function(x,y){return (x.etd||'').localeCompare(y.etd||'');}).forEach(function(x){un.push(hd(r).concat([x.etd,x.od,x.hope,x.dy,x.po,x.qty||0,x.r].concat(AMT?[x.pr,x.pr?Math.round(x.pr*x.r):null]:[])));});});
    add('운송중 상세',['Maker','Maker P/N','LG P/N','본사출하일','예상 입고일','ETD요청','주문일자','입고희망일','희망일 대비','운송','인보이스 No.','PO No.','출하수량','비고'].concat(AMT?['단가(원)','금액(원)']:[]),tr);
    add('미출하 상세',['Maker','Maker P/N','LG P/N','ETD요청','주문일자','입고희망일','미출하 지연일','PO No.','주문수량','미출하'].concat(AMT?['단가(원)','미출하 금액(원)']:[]),un);
    XLSX.writeFile(wb,ENTITY+'_미입고현황_'+(AMT?'금액_':'')+ymd(new Date())+'.xlsx');
  }
  async function open(force){
    build();
    try{
      if(!ROWS.length||force)$('pdTable').innerHTML='<tbody><tr><td style="padding:40px"><span>조회 중...</span></td></tr></tbody>';
      var r=await Promise.all([getPoCache(force),loadDays(),loadPrice(force)]),a={},d={};ROWS=calc(r[0],ymd(new Date()));
      ROWS.forEach(function(x){Object.keys(x.m).forEach(function(k){a[k.slice(1)]=1;});Object.keys(x.me).forEach(function(k){d[k]=1;});});
      var od=function(k){return k==='이전'?'0':k==='이후'?'9':k;};ETAM=Object.keys(a).sort();ETDM=Object.keys(d).sort(function(x,y){return od(x).localeCompare(od(y));});
      $('pd-days').textContent='VSL +'+DAYS.VSL+' · AIR +'+DAYS.AIR;
      $('pd-dl').innerHTML=Array.from(new Set(ROWS.map(function(x){return x.maker;}))).sort().map(function(m){return '<option value="'+E(m)+'">';}).join('');
      $('pd-amtbox').style.display=PR?'':'none';if(AMT&&!PR)mode(false);else render();
    }catch(e){showToast(T('⚠ 조회 실패: ')+e.message,'error');$('pdTable').innerHTML='';}
  }
  window.PoPending={open:open,_calc:calc,_rows:function(){return ROWS;}};
})();
