/* po_amount.js v1 (2026-12-18) — 본사 PO 마스터 「금액 현황」 탭
   월별 주문금액 · 출하금액 · 월말 잔량금액 (원화), 법인별
   ── 단가 기준 (상무님 확정 2026-12-18)
      · 출하금액 = 그 출하 건에 등록된 판매단가(shipment_po.sales_price_krw) 그대로
      · 주문·잔량 = ① 코스트테이블의 해당 법인 판매가(price_rule.partner_id = 법인 거래처, 원화)
                  → ② 그 법인의 최근 정상 출하단가 → ③ 「단가 없음」(금액 0으로 숨기지 않고 건수·목록으로 표시)
      · 정상 단가 = 같은 품번 출하단가 중간값의 1/3 ~ 3배. 벗어나면 「단가 확인」 목록에 표시
   ── 잔량 = PO 조회와 같은 출하 차감(법인+메이커품번, ETD 순서, 출하일보다 늦은 PO 제외)
   ── 월말 잔량 = 전월 잔량 + 주문 − 출하 + 조정. 조정 = 주문 단가와 실제 출하 단가의 차이·초과출하·단가 없는 품목
   ── 권한: app_screen 「po_amt」 조회(v) — 본사 책임 이상. 해외법인은 안 보임 */
(function(){
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ENTS=['GSMEIN','SMECN','SMETH'], SRC={cost:'코스트테이블',ship:'최근 출하단가',none:'단가 없음'};
  let D=null, VIEW=null, SORT={}, PG={}, MKSEL='';
  const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const today=()=>ymd(new Date());
  const monEnd=m=>m+'-31';
  const nextM=(m,n)=>{let y=+m.slice(0,4),k=+m.slice(5,7)-1+n;y+=Math.floor(k/12);k=((k%12)+12)%12;return y+'-'+String(k+1).padStart(2,'0');};

  function allowed(){const a=window.SMERP_AUTH;return !!(a&&a.personal&&a.can('v','po_amt'))&&(localStorage.getItem('sme_entity')||'KOREA')==='KOREA';}
  function showBtn(){const b=$('tab-amount-btn');if(b)b.style.display=allowed()?'':'none';}

  async function all(q){const out=[];for(let i=0;;i++){const {data,error}=await q().range(i*1000,i*1000+999);if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)return out;}}

  async function load(force){
    const c=await pmGetCache(!!force);
    const ship=await all(()=>sb.from('shipment_po').select('id,po_id,po_no,ship_date,ship_qty,sales_price_krw,invoice_no').order('id'));
    // 코스트테이블의 법인 판매가 (등록되면 자동으로 우선)
    const {data:ps}=await sb.from('partners').select('id,name,alias1,alias2').eq('entity','KOREA')
      .or(ENTS.flatMap(e=>['name','alias1','alias2'].map(k=>k+'.eq.'+e)).join(','));
    const p2e={};(ps||[]).forEach(p=>{const e=ENTS.find(x=>[p.name,p.alias1,p.alias2].includes(x));if(e)p2e[p.id]=e;});
    let rules=[];
    if(Object.keys(p2e).length)rules=await all(()=>sb.from('price_rule').select('id,partner_id,maker_pn,sell_price,currency,sell_currency,valid_from,valid_to').in('partner_id',Object.keys(p2e)).is('promo_name',null).gt('sell_price',0).order('id'));
    D=calc(c.po,ship,rules,p2e);D.src=PM_CACHE;
  }

  function median(a){const s=a.slice().sort((x,y)=>x-y),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null;}

  function calc(poAll,shipAll,rules,p2e){
    const poById={};poAll.forEach(p=>poById[p.id]=p);
    const pns=p=>String(p.maker_pn||'').trim(), mks=p=>String(p.maker||'').trim().toUpperCase()||'(메이커 없음)';
    // 출하 줄
    const ships=[];
    shipAll.forEach(s=>{const p=poById[s.po_id];if(!p)return;
      ships.push({id:s.id,ent:p.entity,mk:mks(p),pn:pns(p),lg:p.lg_pn||'',po:p.po_no,date:s.ship_date||'',qty:s.ship_qty||0,price:s.sales_price_krw==null?null:Number(s.sales_price_krw),inv:s.invoice_no||''});});
    // 품번별 중간 단가(전 법인) → 정상 범위 판단
    const byPn={};ships.forEach(s=>{if(s.price>0)(byPn[s.pn]||(byPn[s.pn]=[])).push(s.price);});
    const med={};Object.keys(byPn).forEach(k=>med[k]=median(byPn[k]));
    const last={};
    ships.forEach(s=>{s.med=med[s.pn]||null;s.bad=s.price>0?(s.price>s.med*3||s.price<s.med/3||(s.ent==='SMETH'&&s.price===1)):false;   // SMETH 1원 = 첫 등록 때 넣은 임시 단가
      s.amt=s.price>0?s.price*s.qty:0;
      if(s.price>0&&!s.bad){const k=s.ent+'|'+s.pn;if(!last[k]||s.date>=last[k].date)last[k]=s;}});
    const rk={};rules.forEach(r=>{const cur=r.sell_currency||r.currency||'KRW';if(cur!=='KRW')return;const k=p2e[r.partner_id]+'|'+String(r.maker_pn||'').trim();(rk[k]||(rk[k]=[])).push(r);});
    const priceOf=(ent,pn,date)=>{const k=ent+'|'+pn,rs=rk[k];
      if(rs){const on=rs.find(r=>r.valid_from<=date&&(!r.valid_to||r.valid_to>=date))||rs.reduce((a,b)=>a.valid_from>b.valid_from?a:b);return {v:Number(on.sell_price),src:'cost'};}
      return last[k]?{v:last[k].price,src:'ship'}:{v:null,src:'none'};};
    // 주문 줄
    const pos=poAll.filter(p=>p.action_type!=='취소').map(p=>{const pn=pns(p),pr=priceOf(p.entity,pn,p.order_date||'');
      return {id:p.id,ent:p.entity,mk:mks(p),pn,lg:p.lg_pn||'',po:p.po_no,date:p.order_date||'',etd:p.etd_request||'',qty:p.qty||0,price:pr.v,src:pr.src,amt:pr.v?pr.v*(p.qty||0):0,uses:[]};});
    // 출하 차감 — PO 조회(loadPO)와 같은 규칙
    const g={};pos.forEach(p=>{const k=p.ent+'||'+p.pn;(g[k]||(g[k]={po:[],d:{}})).po.push(p);});
    ships.forEach(s=>{const x=g[s.ent+'||'+s.pn];if(x)x.d[s.date]=(x.d[s.date]||0)+s.qty;});
    Object.values(g).forEach(x=>{
      x.po.sort((a,b)=>a.etd!==b.etd?(a.etd<b.etd?-1:1):b.qty-a.qty);
      const rem=new Map(x.po.map(p=>[p,p.qty]));
      Object.keys(x.d).sort().forEach(dt=>{let left=x.d[dt];
        for(const p of x.po){if(left<=0)break;if(p.date>dt)continue;const r=rem.get(p);if(r<=0)continue;const u=Math.min(left,r);p.uses.push([dt,u]);rem.set(p,r-u);left-=u;}});
    });
    const ms=pos.map(p=>p.date.slice(0,7)).concat(ships.map(s=>s.date.slice(0,7))).filter(Boolean).sort();
    const months=[];if(ms.length){const now=today().slice(0,7);for(let m=ms[0];m<=now;m=nextM(m,1))months.push(m);}
    return {pos,ships,months};
  }
  // 기준일 현재 잔량 줄
  function balAt(dt,rows){const out=[];rows.forEach(p=>{if(p.date>dt)return;let q=p.qty;p.uses.forEach(u=>{if(u[0]<=dt)q-=u[1];});if(q>0)out.push(Object.assign({},p,{qty:q,amt:p.price?p.price*q:0}));});return out;}

  /* ── 조건 ── */
  const fEnt=()=>$('am-ent').value, fMk=()=>{const v=$('am-mk').value.trim().toUpperCase();return /^스마트(전자)?$/.test(v)?'SMART':v;};
  const pass=r=>(!fEnt()||r.ent===fEnt())&&(!fMk()||r.mk.includes(fMk()));
  const entsOn=()=>fEnt()?[fEnt()]:ENTS;
  const won=v=>{if($('am-unit').value==='won')return Math.round(v).toLocaleString();return (v/1e6).toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:1});};
  const n0=v=>Math.round(v||0).toLocaleString();
  const unitTxt=()=>$('am-unit').value==='won'?'원':'백만원';
  const sum=a=>a.reduce((s,r)=>s+r.amt,0), noP=a=>a.filter(r=>!(r.price>0)&&r.qty>0).length;

  /* ── 표 공통: 제목 고정·정렬·칸 너비 조절 ── */
  function table(id,cols,rows,o){
    o=o||{};const st=SORT[id];
    if(st){const c=cols[st.i],v=c&&(c.v||(r=>r[c.k]));if(v)rows=rows.slice().sort((a,b)=>{let x=v(a),y=v(b);if(x==null)x='';if(y==null)y='';const r=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'ko',{numeric:true});return st.asc?r:-r;});}
    let W=null;const wk='po_amt_cw_'+id+'_'+cols.length;try{W=JSON.parse(localStorage.getItem(wk)||'null');}catch(e){}
    const ws=cols.map((c,i)=>W&&W[i]||c.w||100);
    let total=rows.length,body=rows;
    if(o.pg){const sz=SmerpPager.size(o.pg,total),pages=Math.max(1,Math.ceil(total/sz));PG[id]=Math.min(Math.max(1,PG[id]||1),pages);body=rows.slice((PG[id]-1)*sz,PG[id]*sz);}
    let gh='';if(o.groups)gh='<tr class="am-g">'+o.groups.map(x=>`<th colspan="${x[1]}">${esc(x[0])}</th>`).join('')+'</tr>';
    $(id).innerHTML=`<table class="am-t" style="width:${ws.reduce((a,b)=>a+b,0)}px"><colgroup>${ws.map(w=>`<col style="width:${w}px">`).join('')}</colgroup><thead>${gh}<tr class="${gh?'am-h2':''}">${cols.map((c,i)=>`<th data-i="${i}" class="${o.nosort?'':'s'}${c.gl?' gl':''}" title="${esc(c.tip||'')}">${esc(c.t)}${st&&st.i===i?`<i>${st.asc?'↑':'↓'}</i>`:''}<b class="rz"></b></th>`).join('')}</tr></thead><tbody>${
      body.map(r=>`<tr${o.tr?' '+o.tr(r):''}>${cols.map(c=>`<td class="${(c.r?'r':'')+(c.gl?' gl':'')}">${c.f?c.f(r):esc(r[c.k])}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cols.length}" style="text-align:center;padding:26px;color:var(--muted)">자료가 없습니다</td></tr>`}${o.foot||''}</tbody></table>`;
    const t=$(id).querySelector('table'),cg=[...t.querySelectorAll('col')];
    t.querySelectorAll('thead tr:last-child th').forEach((th,i)=>{
      if(!o.nosort)th.onclick=()=>{const s=SORT[id];if(!s||s.i!==i)SORT[id]={i,asc:true};else if(s.asc)s.asc=false;else delete SORT[id];PG[id]=1;o.re();};
      const rz=th.querySelector('.rz');rz.onclick=e=>e.stopPropagation();
      rz.onmousedown=e=>{e.preventDefault();e.stopPropagation();const x=e.clientX,w=ws[i];
        const mv=ev=>{ws[i]=Math.max(40,w+ev.clientX-x);cg[i].style.width=ws[i]+'px';t.style.width=ws.reduce((a,b)=>a+b,0)+'px';};
        const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);try{localStorage.setItem(wk,JSON.stringify(ws));}catch(er){}};
        document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);};});
    if(o.pg)SmerpPager.render({key:o.pg,total,page:PG[id],go:p=>{PG[id]=p;o.re();},box:o.box,slot:o.slot,wrap:'#'+id});
    return rows;
  }

  /* ── 월별 흐름 ── */
  let FLOW=[];
  function flow(){
    const pos=D.pos.filter(pass),ships=D.ships.filter(pass),es=entsOn();
    const n=+$('am-per').value,ms=n?D.months.slice(-n):D.months;
    const keys=es.length>1?['ALL'].concat(es):es;
    const inE=(r,e)=>e==='ALL'||r.ent===e;
    const balM={};const bal=m=>balM[m]||(balM[m]=balAt(monEnd(m),pos));
    FLOW=ms.map(m=>{const o={m,c:{}};keys.forEach(e=>{
      const a=pos.filter(r=>inE(r,e)&&r.date.slice(0,7)===m),s=ships.filter(r=>inE(r,e)&&r.date.slice(0,7)===m),b=bal(m).filter(r=>inE(r,e)),p=bal(nextM(m,-1)).filter(r=>inE(r,e));
      const x={open:sum(p),ord:sum(a),shp:sum(s),end:sum(b),nO:noP(a),nS:noP(s),nE:noP(b)};x.adj=x.end-(x.open+x.ord-x.shp);o.c[e]=x;});return o;}).reverse();
    const cell=(kind,e,fld,nf)=>r=>{const x=r.c[e],nn=nf?x[nf]:0;const v=x[fld];
      return `<a class="am-lk" onclick="POAMT.detail('${kind}','${e}','${r.m}')">${v>0||!nn?won(v):'—'}</a>${nn?`<span class="am-no" title="단가 없는 품목 ${nn}건은 금액에서 빠져 있습니다">+${nn}</span>`:''}`;};
    const cols=[{t:'월',k:'m',w:80,f:r=>`<b>${r.m}</b>`}],groups=[['',1]];
    keys.forEach((e,i)=>{const full=i===0;
      if(full)cols.push({t:'전월 잔량',w:105,r:1,gl:1,f:r=>won(r.c[e].open),v:r=>r.c[e].open});
      cols.push({t:'주문',w:100,r:1,gl:!full,f:cell('ord',e,'ord','nO'),v:r=>r.c[e].ord},{t:'출하',w:100,r:1,f:cell('shp',e,'shp','nS'),v:r=>r.c[e].shp});
      if(full)cols.push({t:'조정',w:85,r:1,tip:'주문 단가와 실제 출하 단가의 차이, 초과출하, 단가 없는 품목',f:r=>`<span style="color:var(--muted)">${won(r.c[e].adj)}</span>`,v:r=>r.c[e].adj});
      cols.push({t:'월말 잔량',w:110,r:1,f:cell('bal',e,'end','nE'),v:r=>r.c[e].end});
      groups.push([e==='ALL'?'합계':e,full?5:3]);});
    const tot=f=>(e)=>FLOW.reduce((s,r)=>s+r.c[e][f],0);
    const foot='<tr class="am-f"><td>기간 합계</td>'+keys.map((e,i)=>(i===0?'<td class="gl"></td>':'')+`<td class="r${i?' gl':''}">${won(tot('ord')(e))}</td><td class="r">${won(tot('shp')(e))}</td>`+(i===0?'<td></td>':'')+'<td></td>').join('')+'</tr>';
    table('am-flow',cols,FLOW,{groups,foot,re:flow});
    // 카드
    const now=balAt(today(),pos),late=now.filter(r=>r.etd&&r.etd<today()),cm=FLOW[0],k=keys[0];
    const card=(l,v,s,c)=>`<div class="am-card"><div>${l}</div><b style="color:${c||'var(--point)'}">${v}</b><small>${s}</small></div>`;
    $('am-cards').innerHTML=card('현재 잔량금액',won(sum(now)),unitTxt()+` · PO ${n0(now.length)}건`)+card('납기 지난 잔량',won(sum(late)),unitTxt()+` · PO ${n0(late.length)}건`,'var(--accent)')
      +(cm?card('이번 달 주문',won(cm.c[k].ord),unitTxt())+card('이번 달 출하',won(cm.c[k].shp),unitTxt()):'')+card('단가 없는 잔량',n0(noP(now))+'건','금액에서 빠져 있음','var(--amber)');
    $('am-unit-lb').textContent='단위 '+unitTxt()+' · +숫자 = 단가가 없어 금액에서 빠진 품목 수 · 금액을 누르면 아래에 상세';
    aging(now);
  }
  const BK=[['late','납기 지남'],['m0','이번 달'],['m1','다음 달'],['m2','그 이후']];
  const bkOf=r=>{const t=today(),m=t.slice(0,7);if(!r.etd||r.etd<t)return 'late';const e=r.etd.slice(0,7);return e===m?'m0':e===nextM(m,1)?'m1':'m2';};
  function aging(now){
    const es=entsOn(),rows=es.concat(es.length>1?['ALL']:[]).map(e=>{const a=now.filter(r=>e==='ALL'||r.ent===e),o={e,tot:sum(a),n:noP(a)};BK.forEach(b=>{const x=a.filter(r=>bkOf(r)===b[0]);o[b[0]]=sum(x);o[b[0]+'n']=noP(x);});return o;});
    const c=(b,e)=>r=>`<a class="am-lk" onclick="POAMT.detail('age','${r.e}','${b}')">${r[b]||!r[b+'n']?won(r[b]):'—'}</a>${r[b+'n']?`<span class="am-no" title="단가 없는 품목 ${r[b+'n']}건은 금액에서 빠져 있습니다">+${r[b+'n']}</span>`:''}`;
    table('am-age',[{t:'법인',w:90,f:r=>`<b>${r.e==='ALL'?'합계':r.e}</b>`}].concat(BK.map(b=>({t:b[1],w:120,r:1,f:c(b[0])})),[{t:'현재 잔량',w:120,r:1,f:r=>`<b>${won(r.tot)}</b>`}]),rows,{nosort:true});
  }

  /* ── 상세: 메이커별 → 품번별 ── */
  function detail(kind,e,key){
    const pos=D.pos.filter(pass),inE=r=>e==='ALL'||r.ent===e;let rows,t;
    if(kind==='ord'){rows=pos.filter(r=>r.date.slice(0,7)===key);t=key+' 주문';}
    else if(kind==='shp'){rows=D.ships.filter(pass).filter(r=>r.date.slice(0,7)===key);t=key+' 출하';}
    else if(kind==='bal'){rows=balAt(monEnd(key),pos);t=key+' 월말 잔량';}
    else{rows=balAt(today(),pos).filter(r=>bkOf(r)===key);t='현재 잔량 · '+BK.find(b=>b[0]===key)[1];}
    VIEW={kind,t:(e==='ALL'?'전체':e)+' · '+t,rows:rows.filter(inE)};MKSEL='';PG['am-pn']=1;drawDetail();
    const tb=$('tab-amount');tb.scrollTo({top:tb.scrollTop+$('am-dt').getBoundingClientRect().top-tb.getBoundingClientRect().top-4,behavior:'smooth'});
  }
  function drawDetail(){
    const box=$('am-dt');if(!VIEW){box.style.display='none';return;}box.style.display='';
    $('am-dt-t').textContent=VIEW.t;
    const mk={};VIEW.rows.forEach(r=>{const o=mk[r.mk]||(mk[r.mk]={mk:r.mk,amt:0,qty:0,n:0,no:0});o.amt+=r.amt;o.qty+=r.qty;o.n++;if(!(r.price>0))o.no++;});
    const tot=sum(VIEW.rows),ml=Object.values(mk).sort((a,b)=>b.amt-a.amt||b.qty-a.qty);
    table('am-mkt',[{t:'메이커',k:'mk',w:130,f:r=>`<b>${esc(r.mk)}</b>`},{t:'금액',k:'amt',w:105,r:1,f:r=>won(r.amt)},{t:'비중',w:60,r:1,f:r=>tot?(r.amt/tot*100).toFixed(1)+'%':'',v:r=>r.amt},{t:'수량',k:'qty',w:100,r:1,f:r=>n0(r.qty)},{t:'단가 없음',k:'no',w:75,r:1,f:r=>r.no?`<span class="am-no">${r.no}건</span>`:''}],
      ml,{re:drawDetail,tr:r=>`class="ck${MKSEL===r.mk?' on':''}" onclick="POAMT.mk(this.dataset.m)" data-m="${esc(r.mk)}"`});
    const pl=pnRows();
    const ship=VIEW.kind==='shp';
    table('am-pn',[{t:'법인',k:'ent',w:80},{t:'메이커',k:'mk',w:100},{t:'Maker P/N',k:'pn',w:165,f:r=>`<b>${esc(r.pn)}</b>`},{t:'LG P/N',k:'lg',w:125},{t:'건수',k:'n',w:55,r:1},{t:'수량',k:'qty',w:100,r:1,f:r=>n0(r.qty)},
      {t:ship?'평균 단가(원)':'단가(원)',k:'up',w:100,r:1,f:r=>r.up?r.up.toLocaleString(undefined,{maximumFractionDigits:3}):'',v:r=>r.up||0},{t:'금액',k:'amt',w:115,r:1,f:r=>r.up?won(r.amt):'<span class="am-no">단가 없음</span>'},
      ship?{t:'최근 출하일',k:'dt',w:95}:{t:'단가 기준',k:'src',w:105,f:r=>esc(SRC[r.src]),v:r=>SRC[r.src]}].concat(ship?[]:[{t:'가장 빠른 ETD',k:'dt',w:100}]),pl,{re:drawDetail,pg:'po_amt_pn',box:'am-pn-pg',slot:'am-pn-slot'});
    $('am-pn-t').textContent=(MKSEL||'전체 메이커')+' · 품번 '+n0(pl.length)+'개 · '+won(sum(pl))+' '+unitTxt();
  }
  function pnRows(){
    const ship=VIEW.kind==='shp',o={};VIEW.rows.filter(r=>!MKSEL||r.mk===MKSEL).forEach(r=>{const k=r.ent+'|'+r.pn,x=o[k]||(o[k]={ent:r.ent,mk:r.mk,pn:r.pn,lg:r.lg,n:0,qty:0,amt:0,pq:0,src:r.src,dt:''});
      x.n++;x.qty+=r.qty;x.amt+=r.amt;if(r.price>0)x.pq+=r.qty;const d=ship?r.date:r.etd;if(d&&(!x.dt||(ship?d>x.dt:d<x.dt)))x.dt=d;});
    return Object.values(o).map(x=>Object.assign(x,{up:x.pq?x.amt/x.pq:null})).sort((a,b)=>b.amt-a.amt||b.qty-a.qty);
  }

  /* ── 단가 확인 ── */
  let CHK=[];
  function check(){
    CHK=[];const g={};
    balAt(today(),D.pos.filter(pass)).forEach(r=>{if(r.price>0)return;const k=r.ent+'|'+r.pn,x=g[k]||(g[k]={ty:'잔량 단가 없음',ent:r.ent,mk:r.mk,pn:r.pn,lg:r.lg,po:r.po,dt:'',qty:0,price:null,med:null});x.qty+=r.qty;});
    CHK=Object.values(g);
    D.ships.filter(pass).forEach(s=>{if(s.bad||!(s.price>0))CHK.push({ty:s.bad?'평소 단가와 3배 이상 차이':'출하 단가 없음',ent:s.ent,mk:s.mk,pn:s.pn,lg:s.lg,po:s.po,dt:s.date,qty:s.qty,price:s.price,med:s.med});});
    const f=$('am-ck-ty').value,rows=CHK.filter(r=>!f||r.ty===f);
    const c=t=>CHK.filter(r=>r.ty===t).length;
    $('am-ck-n').textContent=`잔량 단가 없음 ${c('잔량 단가 없음')}품번 · 3배 이상 차이 ${c('평소 단가와 3배 이상 차이')}건 · 출하 단가 없음 ${c('출하 단가 없음')}건`;
    const p=v=>v==null?'':Number(v).toLocaleString(undefined,{maximumFractionDigits:3});
    table('am-ck',[{t:'확인 내용',k:'ty',w:175,f:r=>`<b style="color:${r.ty==='잔량 단가 없음'?'var(--amber)':'var(--accent)'}">${esc(r.ty)}</b>`},{t:'법인',k:'ent',w:80},{t:'메이커',k:'mk',w:105},{t:'Maker P/N',k:'pn',w:165},{t:'LG P/N',k:'lg',w:125},{t:'PO No.',k:'po',w:155},{t:'출하일',k:'dt',w:90},{t:'수량',k:'qty',w:95,r:1,f:r=>n0(r.qty)},
      {t:'등록 단가(원)',k:'price',w:105,r:1,f:r=>p(r.price)},{t:'평소 단가(원)',k:'med',w:105,r:1,f:r=>p(r.med)}],rows,{re:check,pg:'po_amt_chk',box:'am-ck-pg',slot:'am-ck-slot'});
  }

  function render(){flow();VIEW=null;drawDetail();check();}
  async function open(force){
    if(!allowed()){return;}
    if(D&&!force&&D.src===PM_CACHE){return;}   // 출하 등록·조회로 자료가 새로 바뀌었으면 다시 계산
    $('am-msg').style.display='';$('am-msg').textContent='자료를 불러오는 중입니다...';
    try{await load(force);
      $('am-dl').innerHTML=[...new Set(D.pos.map(r=>r.mk))].sort().map(m=>`<option value="${esc(m)}"></option>`).join('');
      $('am-msg').style.display='none';$('am-body').style.display='';render();
    }catch(e){$('am-msg').textContent='불러오기 실패: '+e.message;}
  }
  function excel(){
    if(!D||!window.XLSX)return;const wb=XLSX.utils.book_new(),ks=FLOW.length?Object.keys(FLOW[0].c):[];
    const r=v=>Math.round(v),head=['월'].concat(ks.flatMap(k=>['전월 잔량','주문','출하','조정','월말 잔량'].map(x=>(k==='ALL'?'합계':k)+' '+x)));
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([head].concat(FLOW.map(f=>[f.m].concat(ks.flatMap(k=>{const c=f.c[k];return [r(c.open),r(c.ord),r(c.shp),r(c.adj),r(c.end)];}))))),'월별 흐름(원)');
    const now=balAt(today(),D.pos.filter(pass)),bn=Object.fromEntries(BK);
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['법인','PO No.','주문일자','메이커','Maker P/N','LG P/N','ETD요청','납기 구분','잔량','단가(원)','잔량금액(원)','단가 기준']].concat(now.map(x=>[x.ent,x.po,x.date,x.mk,x.pn,x.lg,x.etd,bn[bkOf(x)],x.qty,x.price,x.price?r(x.amt):null,SRC[x.src]]))),'현재 잔량');
    if(VIEW)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([[VIEW.t+(MKSEL?' · '+MKSEL:'')],['법인','메이커','Maker P/N','LG P/N','건수','수량','단가(원)','금액(원)']].concat(pnRows().map(x=>[x.ent,x.mk,x.pn,x.lg,x.n,x.qty,x.up,x.up?r(x.amt):null]))),'상세');
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['확인 내용','법인','메이커','Maker P/N','LG P/N','PO No.','출하일','수량','등록 단가(원)','평소 단가(원)']].concat(CHK.map(x=>[x.ty,x.ent,x.mk,x.pn,x.lg,x.po,x.dt,x.qty,x.price,x.med]))),'단가 확인');
    XLSX.writeFile(wb,'PO_금액현황_'+(fEnt()||'전체')+'_'+today()+'.xlsx');
  }
  window.POAMT={open,detail,render:()=>{if(D){PG={};render();}},mk:m=>{MKSEL=MKSEL===m?'':m;PG['am-pn']=1;drawDetail();},check:()=>{PG['am-ck']=1;check();},excel,allowed,
    reset:()=>{$('am-ent').value='';$('am-mk').value='';$('am-per').value='12';POAMT.render();},_d:()=>D,_flow:()=>FLOW};
  showBtn();[1500,4000,9000].forEach(t=>setTimeout(showBtn,t));   // 권한이 새로 내려오면 버튼 표시
})();
