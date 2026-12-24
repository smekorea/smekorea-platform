/* SMERP 매출전표 자동 생성 공통 모듈 (2026-11-03)
   - 출하LOT관리(ship_lot.html) 「출고검수 완료 확정」과 매입매출관리(trade.html) 자동 생성이 같이 쓴다.
   - 출하 1건(ship_schedule) → 매출 전표 초안(작성중). 직거래·LG사급이 섞이면 전표 2장(사급 = 수량만, 금액 0).
   - 중복은 DB 고유키(trade_slip_source_uq: source_type+source_id+supply_kind)로 막힌다(409 → 건너뜀).
   - 본사(KOREA) 출하 기준.
   V20261124-08 / -09: 전표 수량 = 출하팀 확인 수량(qty_confirmed) → 검수 완료 품목은 스캔 수량 → 검수 안 된 품목은 출하지시 수량(비고 「검수 미확인」).
     syncAndConfirm: 출고검수 완료 확정 때 작성중 전표 수량을 다시 맞추고, 출하지시 수량과 모두 같으면 바로 확정(회의 결정 2026-11-24). */
(function(){
  const SB_URL='https://muxuhrbsbrstmrrvlupw.supabase.co';
  const SB_KEY='sb_publishable_RYvQTDoDvwTuVPezpIeotg_EDSd9Wbb';
  const H={apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'};
  const ENTITY='KOREA';
  // (V20261223-19) LG전자 직납: LG사급품이어도 납품처 = LG전자면 금액을 계산하고 마감대기로 보내지 않는다. 단가 = LG전자 최근 매출단가(추정)
  const LG_NAME='LG전자 주식회사',LG_EST='추정단가(코스트테이블 단가 없음, LG전자 최근 매출단가)';
  // (V20261223-24) LG전자 직납 금액 = 코스트테이블 단가(원화 그대로 / 달러 × 전표일 적용환율 fx_day). 과세/영세는 전표에서 고르므로 비워 두고(vat_type null) 확정대기로 남긴다
  const krw4=(fc,fx)=>{const x=num(fc)*num(fx)*1e4;return Math.sign(x)*Math.round(Number(Math.abs(x).toPrecision(13)))/1e4;};
  async function lgPrices(codes,date){
    const rule={},fx={};codes=[...new Set((codes||[]).filter(Boolean))];if(!codes.length)return {rule,fx};
    const lg=M.partners.find(p=>p.name===LG_NAME);
    for(let i=0;i<codes.length;i+=200)(await api('rpc/price_lookup',{method:'POST',body:JSON.stringify({p_entity:ENTITY,p_partner_id:lg.id,p_items:codes.slice(i,i+200),p_date:date,p_kind:null})})||[]).forEach(r=>{if(num(r.sell_price)>0&&r.src!=='기본')rule[r.item_code]={price:num(r.sell_price),cur:r.currency||'KRW'};});
    (await api('fx_day?select=currency,rate&apply_date=eq.'+date)||[]).forEach(r=>fx[r.currency]=num(r.rate));
    return {rule,fx};
  }
  // 1줄 단가: {pr,fc_currency,fc_price,fx_rate,est}
  function lgLine(L,code,fallback){const r=L.rule[code];if(!r)return {pr:num(fallback),fc_currency:null,fc_price:null,fx_rate:null,est:true};
    if(r.cur==='KRW')return {pr:r.price,fc_currency:null,fc_price:null,fx_rate:null,est:false};
    const fx=L.fx[r.cur]||null;return {pr:fx?krw4(r.price,fx):0,fc_currency:r.cur,fc_price:r.price,fx_rate:fx,est:false};}

  const isLG=pid=>{const p=pid&&M.partners.find(x=>x.id===pid);return !!p&&p.name===LG_NAME;};
  const P_SEL='partners?select=id,name,alias1,alias2,currency,fx_rule,fx_fixed&entity=eq.';

  async function api(path,opt){
    opt=opt||{};
    const r=await fetch(SB_URL+'/rest/v1/'+path,Object.assign({},opt,{headers:Object.assign({},H,opt.headers||{})}));
    const tx=await r.text();
    if(!r.ok){let m='';try{const j=JSON.parse(tx);m=j.message||j.hint||'';}catch(e){m=tx;}const err=new Error(m||('HTTP '+r.status));err.status=r.status;throw err;}
    return tx?JSON.parse(tx):null;
  }
  async function getAll(path){
    const out=[];const size=1000;
    for(let from=0;;from+=size){
      const r=await fetch(SB_URL+'/rest/v1/'+path,{headers:Object.assign({},H,{'Range-Unit':'items','Range':from+'-'+(from+size-1)})});
      if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.message||('HTTP '+r.status));}
      const d=await r.json();out.push(...d);if(d.length<size)break;
    }
    return out;
  }
  const post=(tb,body)=>api(tb,{method:'POST',body:JSON.stringify(body),headers:{Prefer:'return=representation'}});
  const patch=(tb,q,body)=>api(tb+'?'+q,{method:'PATCH',body:JSON.stringify(body),headers:{Prefer:'return=minimal'}});
  const num=v=>{const n=Number(String(v==null?'':v).replace(/,/g,''));return isFinite(n)?n:0;};
  const inCodes=arr=>'in.('+arr.map(v=>'"'+String(v).replace(/"/g,'\\"')+'"').map(encodeURIComponent).join(',')+')';

  // 기준정보 (화면당 1회 로드)
  let M=null;
  async function master(){
    if(M)return M;
    const [st,locs,maps,pts,emps]=await Promise.all([
      api('trade_setting?entity=eq.'+ENTITY),
      api('stock_location?entity=eq.'+ENTITY+'&is_active=eq.true&order=sort_no,id'),
      getAll('stock_location_partner?select=location_id,partner_id'),
      getAll(P_SEL+ENTITY+'&order=name,id'),
      getAll('employees?select=name,dept,emp_no&active=eq.true&entity=eq.'+ENTITY+'&order=emp_no')
    ]);
    const locIds=(locs||[]).map(l=>l.id);
    M={setting:(st&&st[0])||{default_vat_pct:10,default_currency:'KRW'},locs:locs||[],
       locmap:maps.filter(m=>locIds.includes(m.location_id)),partners:pts,emps:emps,supplyYm:null};
    try{const lt=await api('stock_inventory?select=ym&order=ym.desc&limit=1');M.supplyYm=lt&&lt[0]?lt[0].ym:null;}catch(e){}
    M.fx={};try{(await getAll('fx_month?select=ym,currency,rate')).forEach(x=>M.fx[x.ym+'|'+x.currency]=num(x.rate));}catch(e){}
    return M;
  }
  function findPartner(name){
    if(!name)return null;const n=String(name).trim();
    return M.partners.find(p=>p.name===n)||M.partners.find(p=>p.alias1===n||p.alias2===n)||null;
  }
  function partnerLocation(pid){const m=M.locmap.find(x=>x.partner_id===pid);return m?m.location_id:(M.locs[0]&&M.locs[0].id)||null;}
  function emp(name){return M.emps.find(e=>e.name===name)||{};}
  // 거래처 통화·환율 기준 (V20261124-09): 전월평균 = 전표일자 전월 평균, 계약고정 = 거래처 고정환율, 그 외는 비움(전표에서 입력)
  function partnerFx(p,d){
    const cur=(p&&p.currency)||M.setting.default_currency||'KRW';if(cur==='KRW')return {currency:'KRW',fx_rate:1};
    const rule=p.fx_rule||'전월평균';
    if(rule==='계약고정')return {currency:cur,fx_rate:num(p.fx_fixed)||null};
    if(rule==='전월평균'){const x=new Date((d||'')+'T00:00:00');x.setDate(1);x.setMonth(x.getMonth()-1);
      const ym=x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0');return {currency:cur,fx_rate:M.fx[ym+'|'+cur]||null};}
    return {currency:cur,fx_rate:null};
  }

  async function itemInfo(codes){
    const info={},supply={};if(!codes.length)return {info,supply};
    for(let i=0;i<codes.length;i+=100){
      const part=codes.slice(i,i+100);
      try{(await getAll('item_lookup_mv?select=item_code,description,spec,brand&item_code='+inCodes(part))).forEach(x=>info[x.item_code]=x);}catch(e){}
      // (V20261223-25) 공급구분 기준 = DB item_supply_kinds (최근 재고조사 → 이전 출하지시 선택 → 제조 제품)
      // 조회에 실패하면 전표를 만들지 않는다 (LG사급이 직거래 금액 전표로 잘못 만들어지는 것 방지)
      (await api('rpc/item_supply_kinds',{method:'POST',body:JSON.stringify({p_items:part})})||[]).forEach(x=>{supply[x.item_code]=x.kind;});
    }
    return {info,supply};
  }

  // 품목 1줄의 전표 수량과 비고
  function lineQty(x){
    const req=num(x.qty_required);
    if(x.qty_confirmed!=null&&x.qty_confirmed!=='')return {q:num(x.qty_confirmed),note:num(x.qty_confirmed)!==req?('요구 '+req):null};
    if(x.is_done){const q=num(x.qty_scanned);return {q,note:q!==req?('요구 '+req):null};}
    return {q:req,note:'검수 미확인'};
  }
  const ITEM_SEL='ship_lot_item?select=id,ship_schedule_id,item_code,description,qty_required,qty_scanned,qty_confirmed,is_done,unit_price,maker,supply_kind';

  async function createKind(s,its,kind,info,by){
    const p=findPartner(s.customer);
    const vp=num(M.setting.default_vat_pct);const lgD=!!p&&isLG(p.id),dl=kind==='LG사급'&&!lgD;
    const LP=lgD?await lgPrices(its.map(x=>x.item_code),s.ship_date):null;let est=false;
    const lines=its.map((x,i)=>{
      const lq=lineQty(x);const q=lq.q;const g=LP?lgLine(LP,x.item_code,x.unit_price):null;if(g&&g.est)est=true;const pr=g?g.pr:num(x.unit_price);const sup=dl?0:Math.round(q*pr);
      const it=info[x.item_code]||{};
      return {line_no:i+1,item_code:x.item_code,description:x.description||it.description||'',spec:it.spec||null,brand:x.maker||it.brand||null,
        qty:q,unit_price:pr,supply_amt:sup,vat_amt:dl||lgD?0:Math.round(sup*vp/100),source_line_id:x.id,note:lq.note,
        fc_currency:g?g.fc_currency:null,fc_price:g?g.fc_price:null,fx_rate:g?g.fx_rate:null};
    });
    const sup=lines.reduce((a,b)=>a+b.supply_amt,0),vat=lines.reduce((a,b)=>a+b.vat_amt,0);
    const e=emp(s.manager);const sd=kind==='직거래'&&s.slip_date?s.slip_date:s.ship_date; // 전표일 (V20261224-05): 직거래만 출하일과 다르게 고를 수 있음
    const fx=partnerFx(p,sd);
    const head={entity:ENTITY,slip_type:'매출',slip_date:sd,partner_id:p?p.id:null,partner_name:p?p.name:s.customer,
      dept:e.dept||s.recv_dept||null,manager:s.manager||null,emp_no:e.emp_no||null,ship_manager:s.lot_completed_by||s.recv_manager||null,
      location_id:p?partnerLocation(p.id):(M.locs[0]&&M.locs[0].id)||null,currency:fx.currency,fx_rate:fx.fx_rate,vat_type:lgD?null:'과세',
      status:'작성중',source_type:'출하',source_id:s.id,supply_kind:kind,supply_total:sup,vat_total:vat,total:sup+vat,note:est?LG_EST:null,created_by:by};
    try{
      const r=await post('trade_slip',head);
      await post('trade_slip_line',lines.map(l=>Object.assign({slip_id:r[0].id},l)));
      return true;
    }catch(err){if(err.status===409)return false;throw err;}
  }

  // ships: [{id,customer,ship_date,manager,recv_dept,ship_done}] → 새로 만든 전표 수
  async function createForShips(ships,by){
    if(!ships||!ships.length)return 0;
    await master();
    const start=M.setting.auto_start_date||'2026-11-01';
    ships=ships.filter(s=>(s.ship_date||'')>=start);if(!ships.length)return 0;
    const ids=ships.map(s=>s.id);const done=new Set();
    for(let i=0;i<ids.length;i+=150){
      (await getAll('trade_slip?select=source_id&source_type=eq.출하&source_id=in.('+ids.slice(i,i+150).join(',')+')')).forEach(x=>done.add(x.source_id));
    }
    const todo=ships.filter(s=>!done.has(s.id));
    let made=0;
    for(let i=0;i<todo.length;i+=40){
      const chunk=todo.slice(i,i+40);
      const items=await getAll(ITEM_SEL+'&ship_schedule_id=in.('+chunk.map(s=>s.id).join(',')+')&order=id');
      const {info,supply}=await itemInfo([...new Set(items.map(x=>x.item_code).filter(Boolean))]);
      for(const s of chunk){
        const its=items.filter(x=>x.ship_schedule_id===s.id);if(!its.length)continue;
        const g={};its.forEach(x=>{const k=x.supply_kind||supply[x.item_code]||'직거래';(g[k]=g[k]||[]).push(x);});
        const who=by||(s.ship_done==='완료'?'자동(출하완료)':'자동(검수완료)');
        let any=false;for(const k of Object.keys(g)){if(await createKind(s,g[k],k,info,who))any=true;}
        if(any)made++;
      }
    }
    return made;
  }

  // 출하 1건의 전표 상태 → [{slip_no,status,supply_kind}]
  async function slipsForShip(shipId){
    return await api('trade_slip?select=id,slip_no,status,supply_kind&source_type=eq.출하&source_id=eq.'+shipId+'&order=id')||[];
  }

  // 출고검수 완료 확정 → 작성중 전표 수량을 확인 수량으로 다시 맞추고, 차이가 없으면 확정
  // 반환: {confirmed:[slip_no], pending:[{slip_id,supply_kind,reason,diffs:[{item_code,req,qty,unchk}]}]}
  async function syncAndConfirm(ship,user){
    await master();
    const out={confirmed:[],pending:[]};
    const slips=await api('trade_slip?select=id,slip_no,status,supply_kind,partner_id,slip_date,vat_type,source_type,currency,fx_rate,ship_manager&source_type=eq.출하&source_id=eq.'+ship.id+'&status=eq.작성중&order=id')||[];
    if(!slips.length)return out;
    const items=await getAll(ITEM_SEL+'&ship_schedule_id=eq.'+ship.id);const IB={};items.forEach(x=>IB[x.id]=x);
    const vp=num(M.setting.default_vat_pct);
    for(const sl of slips){
      const lgD=isLG(sl.partner_id),dl=sl.supply_kind==='LG사급'&&!lgD;
      const lines=await getAll('trade_slip_line?select=id,item_code,qty,unit_price,supply_amt,vat_amt,note,source_line_id,fc_currency,fx_rate&slip_id=eq.'+sl.id+'&order=line_no');
      const diffs=[];
      for(const l of lines){
        const x=IB[l.source_line_id];if(!x)continue;
        const lq=lineQty(x);const sup=dl?0:Math.round(lq.q*num(l.unit_price));const vat=dl?0:Math.round(sup*(lgD&&sl.vat_type!=='과세'?0:vp)/100);
        if(num(l.qty)!==lq.q||(l.note||null)!==(lq.note||null)||num(l.supply_amt)!==sup){
          await patch('trade_slip_line','id=eq.'+l.id,{qty:lq.q,supply_amt:sup,vat_amt:vat,note:lq.note});
          l.qty=lq.q;l.supply_amt=sup;l.vat_amt=vat;l.note=lq.note;
        }
        if(lq.note)diffs.push({item_code:l.item_code,req:num(x.qty_required),qty:lq.q,unchk:lq.note==='검수 미확인'});
      }
      const su=lines.reduce((a,b)=>a+num(b.supply_amt),0),va=lines.reduce((a,b)=>a+num(b.vat_amt),0);
      const hp={supply_total:su,vat_total:va,total:su+va,updated_at:new Date().toISOString()};
      if(!sl.ship_manager&&(ship.lot_completed_by||user))hp.ship_manager=ship.lot_completed_by||user;
      await patch('trade_slip','id=eq.'+sl.id,hp);
      if(diffs.length){out.pending.push({slip_id:sl.id,supply_kind:sl.supply_kind,reason:'qty',diffs});continue;}
      if(!sl.partner_id){out.pending.push({slip_id:sl.id,supply_kind:sl.supply_kind,reason:'partner',diffs:[]});continue;}
      if(lgD){const ql=lines.filter(l=>num(l.qty)),LP=await lgPrices(ql.map(l=>l.item_code),sl.slip_date);
        const fx=ql.some(l=>l.fc_currency&&!(num(l.fx_rate)>0)),np=ql.filter(l=>!num(l.unit_price)&&!l.fc_currency).map(l=>l.item_code),es=ql.filter(l=>num(l.unit_price)&&!LP.rule[l.item_code]).map(l=>l.item_code);
        if(!sl.vat_type||fx||np.length||es.length){out.pending.push({slip_id:sl.id,supply_kind:sl.supply_kind,reason:'lg',vat:!sl.vat_type,fx,items:np,est:es,diffs:[]});continue;}}
      if(sl.currency&&sl.currency!=='KRW'&&!(num(sl.fx_rate)>0)){out.pending.push({slip_id:sl.id,supply_kind:sl.supply_kind,reason:'fx',diffs:[]});continue;}
      try{const r=await api('rpc/confirm_trade_slip',{method:'POST',body:JSON.stringify({p_slip_id:sl.id,p_user:(user||'출하팀')+' (출고검수)',p_warnings:[]})});
        out.confirmed.push((r&&r.slip_no)||'');}
      catch(e){out.pending.push({slip_id:sl.id,supply_kind:sl.supply_kind,reason:'error',msg:e.message,diffs:[]});}
    }
    return out;
  }

  window.TradeAutoGen={createForShips,slipsForShip,syncAndConfirm};
})();
