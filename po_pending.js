/* po_pending.js v1 (V20261218-17) — 법인 PO 「미입고 현황」 탭 (po_gsmein·po_smecn·po_smeth 공용)
   메이커·품번당 한 줄: 미입고 합계 | 운송중(예상 입고월별) | 미출하(ETD 지남 · ETD월별). 수량만.
   기준(상무님 확정 2026-12-18)
     입고완료 = 예상 입고일(본사 출하일 + 법인 운송일수 entities.vsl_days·air_days)이 지난 물량 → 표시하지 않음
     운송중   = 출하했고 예상 입고일이 오늘 이후인 물량
     미출하   = PO 조회의 잔량과 같은 계산(품번별 ETD 순 차감, 같은 PO·품번·ETD·수량 줄은 1건 = 「미완료만」 보기) → searchPO 계산을 바꾸면 여기도 맞출 것
   화면 쪽 준비물: ENTITY, sb, getPoCache(force), showToast, SmerpPager, XLSX */
(function(){
  var ROWS=[],VIEW=[],ETAM=[],ETDM=[],DAYS=null,page=1,SK='maker',SA=true,built=false,tm=null;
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
  /* 계산 */
  function calc(c,today){
    var byPn={},raw={},poOf={};
    c.po.forEach(function(p){var k=p.maker_pn||'';(byPn[k]=byPn[k]||[]).push(p);poOf[p.id]=p;});
    c.ship.forEach(function(s){(raw[s.po_id]=raw[s.po_id]||[]).push(s);});
    var out=[];
    Object.keys(byPn).forEach(function(pn){
      var list=byPn[pn],sorted=list.slice().sort(function(a,b){var x=a.etd_request||'',y=b.etd_request||'';return x!==y?(x<y?-1:1):(b.qty||0)-(a.qty||0);});
      var remain={},shipped={},dg={},ships=[];
      sorted.forEach(function(p){remain[p.id]=p.qty||0;(raw[p.id]||[]).forEach(function(s){ships.push({s:s,p:p});var d=s.ship_date||'';dg[d]=(dg[d]||0)+(s.ship_qty||0);});});
      Object.keys(dg).sort().forEach(function(d){var left=dg[d];
        sorted.forEach(function(p){if(left<=0||(p.order_date||'')>d||remain[p.id]<=0)return;var u=Math.min(left,remain[p.id]);shipped[p.id]=(shipped[p.id]||0)+u;remain[p.id]-=u;left-=u;});
        if(left>0){var part=sorted.filter(function(p){return shipped[p.id]>0;}),q=part.length?part[part.length-1]:sorted[sorted.length-1];shipped[q.id]=(shipped[q.id]||0)+left;}
      });
      var g={};list.forEach(function(p){var k=[p.po_no,p.etd_request,p.qty].join('||');(g[k]=g[k]||[]).push(p);});
      var last=list[list.length-1],o={maker:String(last.maker||'').toUpperCase(),pn:pn,lg:[],total:0,tr:0,un:0,late:0,m:{},dTr:[],dUn:[]};
      list.forEach(function(p){if(p.lg_pn&&o.lg.indexOf(p.lg_pn)<0)o.lg.push(p.lg_pn);});
      Object.keys(g).forEach(function(k){var ps=g[k],p=ps[ps.length-1],sh=ps.reduce(function(a,x){return a+(shipped[x.id]||0);},0),r=(p.qty||0)-sh;if(r<=0)return;
        var late=!p.etd_request||p.etd_request<today,key=late?'late':'D'+p.etd_request.slice(0,7);
        o.un+=r;if(late)o.late+=r;o.m[key]=(o.m[key]||0)+r;o.dUn.push({key:key,po:p.po_no,od:p.order_date,etd:p.etd_request,hope:p.eta_hope,qty:p.qty,sh:sh,r:r});});
      ships.forEach(function(x){var s=x.s;if(!s.ship_date||!(s.ship_qty>0))return;var air=String(s.transport||x.p.transport||'').toUpperCase()==='AIR',eta=addDays(s.ship_date,air?DAYS.AIR:DAYS.VSL);if(eta<=today)return;
        var key='A'+eta.slice(0,7);o.tr+=s.ship_qty;o.m[key]=(o.m[key]||0)+s.ship_qty;o.dTr.push({key:key,po:x.p.po_no,inv:s.invoice_no,sd:s.ship_date,eta:eta,md:air?'AIR':'VSL',q:s.ship_qty});});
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
     +'#pdTable th.a{background:#E6EEF8;}#pdTable th.d{background:#F6EFE2;}'
     +'#pdTable td{padding:7px 8px;font-size:13px;color:#111827;border-bottom:1px solid var(--line-lt);}#pdTable td.n{text-align:right;font-variant-numeric:tabular-nums;}#pdTable td.n.v{cursor:pointer;}#pdTable td.n.v:hover{text-decoration:underline;}'
     +'#pdTable td.tt{font-weight:700;}#pdTable td.l{color:var(--accent);font-weight:700;}#pdTable td.pn{font-weight:700;cursor:pointer;}'
     +'#pdDet table{width:100%;font-size:12px;}#pdDet th{position:static;padding:7px 8px;text-align:center;}#pdDet td{padding:7px 8px;font-size:12px;}#pdDet h4{margin:14px 0 6px;font-size:13px;}';
    document.head.appendChild(st);
    var fs='height:36px;background:var(--bg-sub);border:1.5px solid var(--border);border-radius:2px;color:var(--text);font-size:13px;padding:0 10px;';
    $('tab-pending').innerHTML=
      '<div class="search-bar" style="padding:12px 28px;border-bottom:1px solid var(--border);"><div class="search-row">'
     +'<div class="s-group"><div class="s-label">Maker</div><input id="pd-maker" list="pd-dl" autocomplete="off" style="width:150px"><datalist id="pd-dl"></datalist></div>'
     +'<div class="s-group"><div class="s-label">Maker P/N · LG P/N</div><input id="pd-pn" autocomplete="off" style="width:200px"></div>'
     +'<div class="s-group"><div class="s-label"><span>구분</span></div><select id="pd-kind" style="'+fs+'width:130px"><option value="">전체</option><option value="late">ETD 지남</option><option value="un">미출하</option><option value="tr">운송중</option></select></div>'
     +'<button class="btn-search" id="pd-go"><span>새로고침</span></button><button class="btn-reset" id="pd-rs"><span>초기화</span></button></div></div>'
     +'<div class="content" style="padding-top:14px"><div style="background:var(--point-bg);border-left:3px solid var(--point);padding:9px 14px;margin-bottom:12px;font-size:12px;line-height:1.7"><span>예상 입고일(본사 출하일 + 운송일수)이 지난 물량은 입고된 것으로 보고 표시하지 않습니다.</span> <span class="no-i18n" id="pd-days"></span></div>'
     +'<div class="table-header"><div style="font-size:13px;font-weight:700;"><span>미입고 현황</span> <span id="pdCount" class="no-i18n" style="font-size:12px;color:var(--muted)"></span><span id="pdRows"></span></div><button class="btn-excel" id="pd-xl">⬇ <span>엑셀 다운로드</span></button></div>'
     +'<div class="table-wrap" id="pdWrap"><table id="pdTable"></table></div><div id="pdPager"></div></div>';
    var m=document.createElement('div');m.className='po-modal';m.id='pdModal';m.innerHTML='<div class="po-modal-box" style="max-width:860px"><h3 class="no-i18n" id="pdTitle"></h3><div id="pdDet"></div><div class="pm-actions"><button class="pm-btn pm-btn-sec" id="pd-close"><span>닫기</span></button></div></div>';
    document.body.appendChild(m);m.onclick=function(e){if(e.target===m)m.classList.remove('show');};$('pd-close').onclick=function(){m.classList.remove('show');};
    ['pd-maker','pd-pn'].forEach(function(i){$(i).oninput=function(){clearTimeout(tm);tm=setTimeout(function(){page=1;render();},200);};});
    $('pd-kind').onchange=function(){page=1;render();};$('pd-go').onclick=function(){open(true);};
    $('pd-rs').onclick=function(){['pd-maker','pd-pn','pd-kind'].forEach(function(i){$(i).value='';});page=1;render();};$('pd-xl').onclick=excel;
  }
  function cols(){
    var c=[{k:'maker',t:'Maker',w:130},{k:'pn',t:'Maker P/N',w:190},{k:'lg',t:'LG P/N',w:140},{k:'total',t:'미입고 합계',w:120,n:1}];
    ETAM.forEach(function(m){c.push({k:'A'+m,t:m,w:110,n:1,g:'a'});});
    if(ETDM.late)c.push({k:'late',t:'ETD 지남',w:110,n:1,g:'d'});
    ETDM.forEach(function(m){c.push({k:'D'+m,t:m,w:110,n:1,g:'d'});});return c;
  }
  function val(r,k){return k==='total'?r.total:k==='maker'?r.maker:k==='pn'?r.pn:k==='lg'?r.lg.join(' / '):(r.m[k]||0);}
  function filter(){
    var mk=$('pd-maker').value.trim().toUpperCase(),pn=$('pd-pn').value.trim().toUpperCase(),kd=$('pd-kind').value;
    VIEW=ROWS.filter(function(r){return (!mk||r.maker.indexOf(mk)>=0)&&(!pn||r.pn.toUpperCase().indexOf(pn)>=0||r.lg.join(' ').toUpperCase().indexOf(pn)>=0)&&(!kd||r[kd]>0);});
    VIEW.sort(function(a,b){var x=val(a,SK),y=val(b,SK),d=typeof x==='number'?x-y:String(x).localeCompare(String(y));return (SA?d:-d)||a.maker.localeCompare(b.maker)||a.pn.localeCompare(b.pn);});
  }
  function widths(){try{return JSON.parse(localStorage.getItem('po_pending_cw_v1')||'{}');}catch(e){return {};}}
  function wk(k){return /^[AD]\d/.test(k)?k.charAt(0):k;}
  function render(){
    filter();var C=cols(),W=widths(),sum={},key='po_pending_'+ENTITY.toLowerCase();
    C.forEach(function(c){c.w=W[wk(c.k)]||c.w;if(c.n)sum[c.k]=VIEW.reduce(function(a,r){return a+val(r,c.k);},0);});
    var na=C.filter(function(c){return c.g==='a';}).length,nd=C.filter(function(c){return c.g==='d';}).length;
    var size=SmerpPager.size(key,VIEW.length),pages=Math.max(1,Math.ceil(VIEW.length/size));if(page>pages)page=pages;
    var h='<colgroup>'+C.map(function(c){return '<col style="width:'+c.w+'px">';}).join('')+'</colgroup><thead><tr class="g"><th colspan="4"><span>품목 정보</span></th>'+(na?'<th class="a" colspan="'+na+'"><span>운송중</span> · <span>예상 입고월</span></th>':'')+(nd?'<th class="d" colspan="'+nd+'"><span>미출하</span> · <span>ETD월</span></th>':'')+'</tr><tr class="c">'
      +C.map(function(c,i){return '<th class="'+(c.g||'')+'" data-i="'+i+'"><span>'+c.t+'</span> '+(SK===c.k?(SA?'↑':'↓'):'')+'<div class="col-resizer"></div></th>';}).join('')+'</tr><tr class="s"><td colspan="3" style="text-align:center"><span>합계</span></td>'
      +C.slice(3).map(function(c){return '<td class="n'+(c.k==='late'?' l':'')+'">'+N(sum[c.k])+'</td>';}).join('')+'</tr></thead><tbody>';
    var pg=VIEW.slice((page-1)*size,page*size);
    h+=pg.map(function(r,i){return '<tr data-r="'+((page-1)*size+i)+'">'+C.map(function(c){var v=val(r,c.k);
      if(c.n)return '<td class="n'+(c.k==='total'?' tt':'')+(v?' v'+(c.k==='late'?' l':''):'')+'" data-k="'+c.k+'">'+(v?N(v):'')+'</td>';
      return '<td class="no-i18n'+(c.k==='pn'?' pn" data-k="total':'')+'" title="'+E(v)+'">'+E(v)+'</td>';}).join('')+'</tr>';}).join('');
    if(!pg.length)h+='<tr><td colspan="'+C.length+'" style="text-align:center;padding:40px;color:var(--muted)"><span>'+(ROWS.length?'조건에 맞는 품번이 없습니다':'미입고 품번이 없습니다')+'</span></td></tr>';
    var tb=$('pdTable');tb.innerHTML=h+'</tbody>';
    var fitW=function(){tb.style.width=C.reduce(function(a,c){return a+c.w;},0)+'px';};fitW();
    $('pdCount').textContent=VIEW.length.toLocaleString();
    tb.querySelectorAll('tr.c th').forEach(function(th){var c=C[+th.dataset.i];
      th.onclick=function(e){if(e.target.className==='col-resizer')return;if(SK===c.k)SA=!SA;else{SK=c.k;SA=!c.n;}page=1;render();};
      th.querySelector('.col-resizer').onmousedown=function(e){e.preventDefault();e.stopPropagation();var x=e.clientX,w=c.w,col=tb.querySelectorAll('col')[+th.dataset.i];
        var mv=function(v){c.w=Math.max(50,w+v.clientX-x);col.style.width=c.w+'px';fitW();},up=function(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);var s=widths();s[wk(c.k)]=c.w;try{localStorage.setItem('po_pending_cw_v1',JSON.stringify(s));}catch(er){}};
        document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);};});
    tb.tBodies[0].onclick=function(e){var td=e.target.closest('td[data-k]');if(td&&td.textContent)detail(VIEW[+td.parentNode.dataset.r],td.dataset.k);};
    SmerpPager.render({key:key,total:VIEW.length,page:page,go:function(p){page=p;render();},box:'pdPager',slot:'pdRows',wrap:'#pdWrap',fit:true});
  }
  function tbl(hd,rows){return '<table><thead><tr>'+hd.map(function(x){return '<th><span>'+x+'</span></th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(v){return '<td class="no-i18n" style="text-align:'+(typeof v==='number'?'right':'center')+'">'+(typeof v==='number'?N(v):E(v||'—'))+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';}
  function detail(r,k){
    var f=function(x){return k==='total'||x.key===k;},a=r.dTr.filter(f).sort(function(x,y){return x.eta.localeCompare(y.eta);}),d=r.dUn.filter(f).sort(function(x,y){return (x.etd||'').localeCompare(y.etd||'');});
    $('pdTitle').textContent=r.maker+' · '+r.pn;
    $('pdDet').innerHTML=(a.length?'<h4><span>운송중</span></h4>'+tbl(['본사출하일','예상 입고일','운송','인보이스 No.','PO No.','출하수량'],a.map(function(x){return [x.sd,x.eta,x.md,x.inv,x.po,x.q];})):'')
      +(d.length?'<h4><span>미출하</span></h4>'+tbl(['ETD요청','주문일자','PO No.','주문수량','출하수량','잔량'],d.map(function(x){return [x.etd,x.od,x.po,x.qty||0,x.sh,x.r];})):'');
    $('pdModal').classList.add('show');
  }
  function excel(){
    if(!VIEW.length)return;var C=cols(),nm=function(c){return c.g==='a'?T('운송중')+' '+c.t:c.g==='d'&&c.k!=='late'?T('미출하')+' '+c.t:c.k==='late'?T('미출하')+' '+T(c.t):T(c.t);};
    var aoa=[C.map(nm),[T('합계'),'',''].concat(C.slice(3).map(function(c){return VIEW.reduce(function(a,r){return a+val(r,c.k);},0);}))].concat(VIEW.map(function(r){return C.map(function(c){var v=val(r,c.k);return c.n&&!v?null:v;});}));
    var ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=C.map(function(c){return {wch:c.n?16:20};});
    Object.keys(ws).forEach(function(a){if(a[0]!=='!'&&ws[a].t==='n')ws[a].z='#,##0';});
    var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,T('미입고 현황'));XLSX.writeFile(wb,ENTITY+'_미입고현황_'+ymd(new Date())+'.xlsx');
  }
  async function open(force){
    build();
    try{
      if(!ROWS.length||force)$('pdTable').innerHTML='<tbody><tr><td style="padding:40px"><span>조회 중...</span></td></tr></tbody>';
      var r=await Promise.all([getPoCache(force),loadDays()]),a={},d={};ROWS=calc(r[0],ymd(new Date()));
      ROWS.forEach(function(x){Object.keys(x.m).forEach(function(k){if(k[0]==='A')a[k.slice(1)]=1;else if(k[0]==='D')d[k.slice(1)]=1;});});
      ETAM=Object.keys(a).sort();ETDM=Object.keys(d).sort();ETDM.late=ROWS.some(function(x){return x.late>0;});
      $('pd-days').textContent='VSL +'+DAYS.VSL+' · AIR +'+DAYS.AIR;
      $('pd-dl').innerHTML=Array.from(new Set(ROWS.map(function(x){return x.maker;}))).sort().map(function(m){return '<option value="'+E(m)+'">';}).join('');
      render();
    }catch(e){showToast(T('⚠ 조회 실패: ')+e.message,'error');$('pdTable').innerHTML='';}
  }
  window.PoPending={open:open,_calc:calc,_rows:function(){return ROWS;}};
})();
