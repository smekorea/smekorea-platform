const fs=require('fs'),{JSDOM}=require('/home/claude/jt/node_modules/jsdom');const R='/home/claude/smekorea-platform/';
let html=fs.readFileSync(R+'trade.html','utf8');
const XL=fs.readFileSync('/home/claude/jt/node_modules/xlsx/dist/xlsx.full.min.js','utf8');
html=html.replace(/<script src="[^"]*"[^>]*><\/script>/g,m=>/trade_autogen|smerp-pager/.test(m)?'<script src="file://'+R+m.match(/src="([^"?]+)/)[1]+'"></script>':'');
html=html.replace('<head>',()=>'<head><script src="file:///home/claude/jt/node_modules/xlsx/dist/xlsx.full.min.js"></script>');
const KINDS=[[1,'매입','일반','부품','정',false,'포함',false,10,[]],[2,'매입','샘플(무상)','기타','없음',false,'기타',true,20,[]],[3,'매입','샘플(유상)','기타','없음',false,'기타',false,30,[]],
 [11,'매입','물류비','기타','없음',false,'기타',false,40,['1000-01','1000-200','959']],[12,'매입','소모품','기타','없음',false,'기타',false,42,[]],[4,'매입','반품','부품','역',false,'포함',false,90,[]],
 [5,'매출','일반','부품','정',false,'포함',false,10,[]],[6,'매출','샘플출고(무상)','부품','정',true,'샘플',true,20,[]],[8,'매출','재작업비','기타','없음',false,'기타',false,40,[]],
 [21,'매출','개발비','기타','없음',false,'기타',false,60,['1000-01']],[10,'매출','반품','부품','역',false,'포함',false,90,[]]]
 .map(([id,slip_type,name,grp,stock_dir,is_sample,margin_mode,price_zero,sort_no,item_codes])=>({id,slip_type,name,grp,stock_dir,is_sample,margin_mode,price_zero,sort_no,item_codes,is_active:true}));
const DB={org_entity:[{entity:'KOREA',code:'SMEKR',name:'본사',sort_no:1}],trade_setting:[{entity:'KOREA',default_vat_pct:10,default_currency:'KRW',auto_start_date:'2026-11-01'}],
 stock_location:[{id:1,name:'국내',entity:'KOREA'},{id:2,name:'본사',entity:'KOREA'},{id:3,name:'제조팀',entity:'KOREA'}],stock_location_partner:[],
 partners:[{id:71,name:'LG전자 주식회사',type:'매출처',entity:'KOREA',currency:'KRW'},{id:10,name:'파라콤',type:'매출처',entity:'KOREA',currency:'KRW'},{id:20,name:'스마트전자(주)',type:'매입처',entity:'KOREA',currency:'KRW'},{id:30,name:'(주)스카이로드',type:'매입처',entity:'KOREA',currency:'KRW'},{id:40,name:'TEXAS INSTRUMENTS',type:'매입처',entity:'KOREA',currency:'USD'}],
 employees:[{name:'배병대',dept:'구매영업2팀',emp_no:10,entity:'KOREA'},{name:'김종길',dept:'구매영업1팀',emp_no:11,entity:'KOREA'}],item_warn_rule:[],trade_kind:KINDS,
 stock_zone_rule:[{warehouse:'국내',maker_scope:'S',valid_from:'2026-01-01'},{warehouse:'본사',maker_scope:'O',valid_from:'2026-01-01'},{warehouse:'제조팀',maker_scope:'O',valid_from:'2026-01-01'}],fx_month:[],
 item_lookup_mv:[{item_code:'3000-2046',description:'RES 10K',brand:'SMART',maker_pn:'RC-80TRJ10K0',lg_pn:'EAA1'},{item_code:'5000-1',description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2'},{item_code:'1000-200',description:'수입 물류비'},{item_code:'1000-01',description:'항공비/개발'},{item_code:'9001-9',description:'재작업'},{item_code:'959',description:'운임'},{item_code:'8000-1',description:'DIODE',brand:'ROHM',maker_pn:'RB751',lg_pn:'EAD1'},{item_code:'7000-1',description:'CAP A',brand:'samwha',maker_pn:'CAP-1',lg_pn:'EAC1'},{item_code:'7000-2',description:'CAP B',brand:'MURATA',maker_pn:'CAP-1',lg_pn:'EAC2'}],
 maker_alias:[{standard_name:'SMART',alias:'스마트전자'},{standard_name:'SAMWHA',alias:'samwha'}],
 stock_inventory:[{ym:'2026-11',item_code:'3000-2046',supply_type:'LG 사급'}]};
let RULE={'3000-2046':[2,'USD'],'5000-1':[700,'KRW']};const posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(tb==='rpc/item_supply_kinds')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046').map(c=>({item_code:c,kind:'LG사급'}));
  else if(m==='POST'&&tb==='rpc/price_lookup'&&JSON.parse(o.body).p_partner_id===71)out=JSON.parse(o.body).p_items.filter(c=>RULE[c]).map(c=>({item_code:c,sell_price:RULE[c][0],currency:RULE[c][1],src:'매출처'}));
  else if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(m==='POST'&&tb.startsWith('rpc/'))out=[];
  else if(m==='POST'){const b=JSON.parse(o.body);const arr=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:posts.length*100+i+1}));posts.push([tb,arr]);out=arr;}
  else if(m==='PATCH'||m==='DELETE'){posts.push(['PATCH '+u,[JSON.parse(o.body||'{}')]]);out=[];}
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('/home/claude/jt/node_modules/jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user',process.env.U||'김종길');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+String(JSON.stringify(x)).slice(0,300)));};


(async()=>{await sleep(1500);const E=x=>w.eval(x);const D='2026-12-24';
 const mk=(o)=>E(`curSlip=Object.assign({id:null,entity:'KOREA',slip_type:'매출',slip_date:'${D}',partner_id:71,partner_name:'LG전자 주식회사',currency:'KRW',fx_rate:1,vat_type:null,status:'작성중',source_type:'직접',supply_kind:'LG사급'},${JSON.stringify(o||{})});curLines=[{line_no:1,item_code:'3000-2046',description:'RES',qty:100,unit_price:0,supply_amt:0,vat_amt:0,trade_kind:'일반',_kind:'LG사급'},{line_no:2,item_code:'5000-1',description:'IC',qty:10,unit_price:0,supply_amt:0,vat_amt:0,trade_kind:'일반',_kind:'LG사급'}];document.getElementById('slipOv').classList.add('on');renderSlip();`);
 const L=i=>E(`curLines[${i}]`);
 mk();await E("lgReprice('fill')");E('renderSlip()');
 ok(L(0).fc_price===2&&L(0).unit_price===0&&L(1).unit_price===700&&L(1).supply_amt===7000,'환율 없음: 달러 줄 0원, 원화 줄 700원',[L(0),L(1)]);
 ok(/환율 없음/.test(w.document.getElementById('tLines').textContent)&&/적용환율 입력/.test(w.document.getElementById('slipBody')?.textContent||w.document.body.textContent),'환율 없음 표시·입력 칸');
 ok(w.document.getElementById('fVat').value===''&&w.document.getElementById('fFx').type==='hidden','과세/영세 미선택, 환율 칸 숨김');
 alerts.length=0;posts.length=0;await E('startConfirm()');ok(alerts.length===1&&/과세\/영세/.test(alerts[0])&&/전일 환율/.test(alerts[0])&&!posts.some(p=>/confirm/.test(p[0])),'확정 차단: 과세·환율 안내',alerts);
 // 환율 저장
 w.document.getElementById('lgFxSlipR').value='1450.5';w.document.getElementById('lgFxSlipN').value='2026-12-24';alerts.length=0;await E(`lgFxSave('lgFxSlip','${D}')`);ok(/앞선 날/.test(alerts[0]||''),'고시일이 전표일과 같으면 거부',alerts);
 w.document.getElementById('lgFxSlipN').value='2026-12-23';await E(`lgFxSave('lgFxSlip','${D}')`);
 ok(L(0).unit_price===2901&&L(0).supply_amt===290100&&L(0).fx_rate===1450.5,'환율 저장 → 2 × 1450.5 × 100 = 290,100',L(0));
 const fv=w.document.getElementById('fVat');fv.value='영세';fv.dispatchEvent(new w.Event('change'));ok(E('curSlip.vat_type')==='영세'&&L(0).vat_amt===0,'영세 선택 → 부가세 0');
 const f2=w.document.getElementById('fVat');f2.selectedIndex=[...f2.options].findIndex(o=>/과세 \(/.test(o.textContent));f2.dispatchEvent(new w.Event('change'));ok(E('curSlip.vat_type')==='과세'&&L(0).vat_amt===29010,'과세 선택 → 부가세 10%',[E('curSlip.vat_type'),L(0)]);
 posts.length=0;await E('saveSlip(false,true)');const sl=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1]);ok(sl[0].fc_currency==='USD'&&sl[0].fc_price===2&&sl[0].fx_rate===1450.5&&sl[1].fc_currency===null,'저장: 달러 단가·환율 기록',sl);
 let W=await E('computeWarnings()');ok(!W.some(x=>/추정|단가차이/.test(x.warn_type)),'코스트테이블 단가면 단가 경고 없음',W);
 E("curLines[1].unit_price=650;recalcLine(curLines[1])");W=await E('computeWarnings()');ok(W.some(x=>x.warn_type==='단가차이'&&x.detail.rule),'손으로 바꾸면 코스트테이블과 다름 경고',W);
 RULE={'5000-1':[700,'KRW']};mk({vat_type:'과세'});E("curLines[0].unit_price=2900");await E("lgReprice('fill')");await E('saveSlip(false,true)');W=await E('computeWarnings()');ok(W.filter(x=>x.warn_type==='추정단가').length===1&&/최근 단가/.test(E('warnText')(W.find(x=>x.warn_type==='추정단가'))),'코스트테이블에 없으면 추정단가 경고(사유 입력)',W);
 RULE={'3000-2046':[2,'USD'],'5000-1':[700,'KRW']};
 // 거래처 바꾸기
 mk({partner_id:10,partner_name:'파라콤',vat_type:'과세'});E('pickPartner(PBYID[71])');await sleep(120);ok(E('curSlip.vat_type')===null&&L(0).unit_price===2901,'협력사→LG전자: 과세구분 비움, 달러 단가 적용',[E('curSlip.vat_type'),L(0)]);
 E('pickPartner(PBYID[10])');await sleep(120);ok(E('curSlip.vat_type')==='과세'&&L(0).fc_currency===null&&L(0).supply_amt===0,'LG전자→협력사: 수량만, 달러 단가 지움',L(0));
 // 업로드
 const H=E('SALE_HEAD'),row=o=>H.map(h=>o[h]==null?'':o[h]);
 posts.length=0;await E('bulkProcess')([H,row({'일자':D,'거래처':'LG전자 주식회사','품목코드':'3000-2046','수량':100})],'file');await sleep(80);ok(!posts.length&&/LG전자는 과세구분/.test(w.document.getElementById('errBody').textContent),'업로드: 과세구분 비우면 오류');
 await E('bulkProcess')([H,row({'일자':D,'거래처':'LG전자 주식회사','품목코드':'3000-2046','수량':100,'과세구분':'영세'})],'file');await sleep(80);const u=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1])[0];ok(u&&u.supply_amt===290100&&u.vat_amt===0&&u.fc_price===2,'업로드: 달러 단가 × 환율',u);
 posts.length=0;await E('bulkProcess')([H,row({'일자':D,'거래처':'파라콤','품목코드':'5000-1','수량':10})],'file');await sleep(80);const u2=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1])[0];ok(u2&&u2.supply_amt===7000&&u2.vat_amt===700,'업로드: 다른 거래처는 그대로',u2);
 // 자동 전표
 DB.ship_lot_item=[{id:1,ship_schedule_id:5,item_code:'3000-2046',qty_required:100,qty_scanned:100,is_done:true,unit_price:9,maker:'SMART'},{id:2,ship_schedule_id:5,item_code:'5000-1',qty_required:10,qty_scanned:10,is_done:true,unit_price:650}];
 DB.fx_day=[{currency:'USD',rate:1450.5}];DB.trade_slip=[];posts.length=0;await w.TradeAutoGen.createForShips([{id:5,customer:'LG전자 주식회사',ship_date:D,manager:'김종길'}]);
 let hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);ok(hd.length===2&&hd.every(x=>x.vat_type===null&&x.vat_total===0&&x.note===null)&&hd.find(x=>x.supply_kind==='LG사급').supply_total===290100,'자동 전표 LG전자: 달러 × 환율, 과세 미선택',hd);
 posts.length=0;await w.TradeAutoGen.createForShips([{id:5,customer:'파라콤',ship_date:D,manager:'김종길'}]);hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);ok(hd.every(x=>x.vat_type==='과세')&&hd.find(x=>x.supply_kind==='LG사급').supply_total===0&&hd.find(x=>x.supply_kind==='직거래').supply_total===6500,'자동 전표 협력사: 기존과 같음',hd);
 const sync=async(pid,ln,vt)=>{DB.trade_slip=[{id:9,status:'작성중',supply_kind:'LG사급',partner_id:pid,slip_date:D,vat_type:vt,source_type:'출하',currency:'KRW',fx_rate:1}];DB.trade_slip_line=[Object.assign({id:91,qty:100,note:null,source_line_id:1,supply_amt:0,vat_amt:0,item_code:'3000-2046'},ln)];return w.TradeAutoGen.syncAndConfirm({id:5},'박형호');};
 let r=await sync(71,{unit_price:2901,fc_currency:'USD',fx_rate:1450.5},null);ok(!r.confirmed.length&&r.pending[0].reason==='lg'&&r.pending[0].vat&&!r.pending[0].fx,'검수 확정: 과세 미선택 → 확정대기',r);
 r=await sync(71,{unit_price:0,fc_currency:'USD',fx_rate:null},'영세');ok(r.pending[0].fx===true,'검수 확정: 환율 없음 → 확정대기',r);
 r=await sync(71,{unit_price:2901,fc_currency:'USD',fx_rate:1450.5},'영세');ok(r.confirmed.length===1,'모두 갖추면 확정',r);
 r=await sync(10,{unit_price:0},'과세');ok(r.confirmed.length===1,'협력사: 수량만 확정(기존과 같음)',r);
 // 권한
 ok(E('lgFxCan()')===true,'구매영업1팀 입력 가능');
 // 매입 외화 전표 열기 그대로
 DB.trade_slip=[{id:7,entity:'KOREA',slip_type:'매입',slip_date:D,partner_id:20,partner_name:'스마트전자(주)',currency:'KRW',fx_rate:1,vat_type:'영세',status:'작성중',source_type:'직접',supply_kind:'직거래'}];DB.trade_slip_line=[{id:71,line_no:1,item_code:'5000-1',qty:1,unit_price:1450,supply_amt:1450,vat_amt:0,fc_currency:'USD',fc_price:1,fx_rate:1450,trade_kind:'일반'}];
 await E('openSlip(7)');ok(E('curSlip._fc')==='USD'&&E('fcOn()'),'매입 외화 전표는 그대로');
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
