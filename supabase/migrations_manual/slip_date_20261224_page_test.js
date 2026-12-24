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
 partners:[{id:71,name:'LG전자 주식회사',type:'매출처',entity:'KOREA',currency:'KRW'},{id:10,name:'협력사A',type:'매출처',entity:'KOREA',currency:'KRW'},{id:20,name:'매입처A',type:'매입처',entity:'KOREA',currency:'KRW'},{id:30,name:'매입처B',type:'매입처',entity:'KOREA',currency:'KRW'},{id:40,name:'TEXAS INSTRUMENTS',type:'매입처',entity:'KOREA',currency:'USD'}],
 employees:[{name:'담당자A',dept:'구매영업2팀',emp_no:10,entity:'KOREA'},{name:'담당자B',dept:'구매영업1팀',emp_no:11,entity:'KOREA'}],item_warn_rule:[],trade_kind:KINDS,
 stock_zone_rule:[{warehouse:'국내',maker_scope:'S',valid_from:'2026-01-01'},{warehouse:'본사',maker_scope:'O',valid_from:'2026-01-01'},{warehouse:'제조팀',maker_scope:'O',valid_from:'2026-01-01'}],fx_month:[],
 item_lookup_mv:[{item_code:'3000-2046',description:'RES 10K',brand:'SMART',maker_pn:'RC-80TRJ10K0',lg_pn:'EAA1'},{item_code:'5000-1',description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2'},{item_code:'1000-200',description:'수입 물류비'},{item_code:'1000-01',description:'항공비/개발'},{item_code:'9001-9',description:'재작업'},{item_code:'959',description:'운임'},{item_code:'8000-1',description:'DIODE',brand:'ROHM',maker_pn:'RB751',lg_pn:'EAD1'},{item_code:'7000-1',description:'CAP A',brand:'samwha',maker_pn:'CAP-1',lg_pn:'EAC1'},{item_code:'7000-2',description:'CAP B',brand:'MURATA',maker_pn:'CAP-1',lg_pn:'EAC2'}],
 maker_alias:[{standard_name:'SMART',alias:'스마트전자'},{standard_name:'SAMWHA',alias:'samwha'}],
 stock_inventory:[{ym:'2026-11',item_code:'3000-2046',supply_type:'LG 사급'}]};
let RULE={'3000-2046':[2,'USD'],'5000-1':[700,'KRW']};const CALLS=[],posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(tb==='rpc/item_supply_kinds')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046').map(c=>({item_code:c,kind:'LG사급'}));
  else if(m==='POST'&&tb==='rpc/price_lookup'&&JSON.parse(o.body).p_partner_id===71)out=JSON.parse(o.body).p_items.filter(c=>RULE[c]).map(c=>({item_code:c,sell_price:RULE[c][0],currency:RULE[c][1],src:'매출처'}));
  else if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(tb==='rpc/lg_order_process'){CALLS.push(JSON.parse(o.body));out=501;}
  else if(tb==='rpc/sagup_direct_process'){CALLS.push(JSON.parse(o.body));out=601;}
  else if(tb==='rpc/change_slip_date'){CALLS.push(JSON.parse(o.body));out={slip_no:'SK-20270104-001',old_no:'SK-1'};}
  else if(tb==='rpc/cancel_trade_slip'){CALLS.push(['cancel',JSON.parse(o.body)]);out={};}
  else if(m==='POST'&&tb.startsWith('rpc/'))out=[];
  else if(m==='POST'){const b=JSON.parse(o.body);const arr=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:posts.length*100+i+1}));posts.push([tb,arr]);out=arr;}
  else if(m==='PATCH'||m==='DELETE'){posts.push(['PATCH '+u,[JSON.parse(o.body||'{}')]]);out=[];}
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('/home/claude/jt/node_modules/jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user',process.env.U||'담당자B');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+String(JSON.stringify(x)).slice(0,300)));};




const O=(line_id,slip_id,d,p,pn,c,q,lg,ret)=>({line_id,slip_id,slip_no:'SK-'+slip_id,slip_date:d,manager:'담당자B',partner_id:p,partner_name:pn,item_code:c,description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2',qty:q,lg_qty:lg,dt_qty:0,ret_qty:ret,left_qty:q-lg-ret});
(async()=>{await sleep(1500);const E=x=>w.eval(x),$=i=>w.document.getElementById(i);
 // 1. 자동 전표: 직거래는 전표일, LG사급은 출하일
 DB.ship_lot_item=[{id:1,ship_schedule_id:5,item_code:'5000-1',qty_required:10,qty_scanned:10,is_done:true,unit_price:700,supply_kind:'직거래'},{id:2,ship_schedule_id:5,item_code:'3000-2046',qty_required:7,qty_scanned:7,is_done:true,unit_price:9,supply_kind:'LG사급'}];
 DB.trade_slip=[];posts.length=0;await w.TradeAutoGen.createForShips([{id:5,customer:'협력사A',ship_date:'2026-12-24',slip_date:'2027-01-04',manager:'담당자B'}]);
 let hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);ok(hd.find(x=>x.supply_kind==='직거래').slip_date==='2027-01-04'&&hd.find(x=>x.supply_kind==='LG사급').slip_date==='2026-12-24','직거래 전표 = 전표일, 사급 전표 = 출하일',hd);
 posts.length=0;await w.TradeAutoGen.createForShips([{id:6,customer:'협력사A',ship_date:'2026-12-24',slip_date:null}]);DB.ship_lot_item.forEach(x=>x.ship_schedule_id=6);await w.TradeAutoGen.createForShips([{id:6,customer:'협력사A',ship_date:'2026-12-24',slip_date:null}]);
 hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);ok(hd.length===2&&hd.every(x=>x.slip_date==='2026-12-24'),'전표일을 안 고르면 출하일',hd);
 // 2. 확정 전표 창
 const SL=o=>Object.assign({id:7,slip_no:'SK-20261224-001',entity:'KOREA',slip_type:'매출',slip_date:'2026-12-24',partner_id:10,partner_name:'협력사A',currency:'KRW',fx_rate:1,vat_type:'과세',status:'확정',source_type:'출하',source_id:5,supply_kind:'직거래',supply_total:7000,trade_slip_line:[{count:1}]},o);
 DB.ship_schedule=[{id:5,ship_date:'2026-12-24',slip_date:null,ship_done:'완료',lot_status:'완료'}];DB.trade_slip=[SL({ecount_done:true})];DB.trade_slip_line=[{id:9,slip_id:7,line_no:1,item_code:'5000-1',qty:10,unit_price:700,supply_amt:7000,vat_amt:700,trade_kind:'일반'}];
 await E('openSlip(7)');ok(/전표일 변경/.test($('slipFoot').textContent)&&/출하일 2026-12-24/.test($('slipOv').textContent),'확정 직거래: 버튼·출하일 표시',$('slipFoot').textContent);
 E('sdOpen()');ok($('sdDate').min==='2026-12-24'&&$('sdDate').max==='2027-02-28'&&/이카운트에 반영한 전표/.test($('miniBody').textContent),'변경 창: 범위·이카운트 안내',[$('sdDate').min,$('sdDate').max]);
 $('sdDate').value='2027-01-04';alerts.length=0;await E('sdSave()');ok(/사유/.test(alerts[0]||'')&&!CALLS.length,'사유 필수');$('sdWhy').value='협의';await E('sdSave()');ok(CALLS[0].p_slip_id===7&&CALLS[0].p_date==='2027-01-04'&&CALLS[0].p_reason==='협의','저장 내용',CALLS);
 for(const [o,t] of [[{supply_kind:'LG사급'},'사급'],[{status:'작성중'},'작성중'],[{source_type:'직접',source_id:null},'직접 입력']]){DB.trade_slip=[SL(o)];await E('openSlip(7)');ok(!/전표일 변경/.test($('slipFoot').textContent),t+' 전표에는 버튼 없음');}
 // 3. 목록·엑셀
 DB.trade_slip=[SL({slip_date:'2027-01-04',slip_no:'SK-20270104-001'})];E("switchTab('list')");await sleep(400);ok(/출하일/.test($('listTbl').textContent)&&/2026-12-24/.test($('listTbl').textContent)&&!!$('listTbl').querySelector('td b[title*="출하한 달"]'),'목록: 출하일·달이 다르면 강조',$('listTbl').textContent.slice(0,300));
 w.XLSX.writeFile=(wb,fn)=>files.push({fn,wb});await E('downloadList(false)');await E('downloadList(true)');const a=w.XLSX.utils.sheet_to_json(files[0].wb.Sheets['전표목록'],{header:1}),b=w.XLSX.utils.sheet_to_json(files[1].wb.Sheets['전표품목'],{header:1});ok(a[0][11]==='출하일'&&a[1][11]==='2026-12-24'&&a[0][12]==='품목수'&&b[0][11]==='출하일'&&b[1][15]==='5000-1','엑셀 출하일 칸',[a,b]);
 // 4. 다음 달 전표분·현재고
 DB['rpc/ship_carry']=[{slip_id:7,slip_no:'SK-20270104-001',slip_date:'2027-01-04',ship_date:'2026-12-24',partner_name:'협력사A',manager:'담당자B',reason:'협의',item_code:'5000-1',description:'IC',brand:'TI',maker_pn:'TPS54',qty:10,supply_amt:7000,stk:true}];
 DB.stock_balance_v=[{entity:'KOREA',item_code:'5000-1',location_id:2,qty:90}];DB.stock_alloc_v=[{entity:'KOREA',item_code:'5000-1',partner_id:null,qty:90}];DB.stock_sample_v=[];
 E("switchTab('stock')");await sleep(200);E("setStockMode('carry')");await sleep(300);ok(/협의/.test($('crTbl').textContent)&&/수량 10 · 공급가 7,000/.test($('crSum').textContent)&&/-31$|-30$|-28$|-29$/.test($('crAsof').value)&&$('stkNowBox').style.display==='none','다음 달 전표분 목록',$('crSum').textContent);
 E("setStockMode('now')");await sleep(300);const k=E("STOCK.find(x=>x.item_code==='5000-1')");ok(k.total===90&&k.carry===10&&$('stkCarryBox').style.display==='none'&&/다음 달 전표분/.test($('stockTbl').textContent),'현재고 90 + 다음 달 전표분 10 따로 표시',k);
 E("setStockMode('flow')");await sleep(200);ok($('stkFlowBox').style.display===''&&$('stkCarryBox').style.display==='none','수불 화면 그대로');
 E("EC['매입']=EC['매출']=null;EC['재고']={items:{'5000-1':{qty:100,name:'IC'}}}");$('ecFrom').value='2026-12-01';$('ecTo').value='2026-12-31';await E('ecRun()');ok(E('EC.stk')&&E('EC.stk')[0].sq===100&&E('EC.stk')[0].st==='일치','이카운트 재고 100 = SMERP 90 + 10',E('EC.stk'));
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
