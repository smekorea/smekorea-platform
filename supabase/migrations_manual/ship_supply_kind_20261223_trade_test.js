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



(async()=>{await sleep(1500);const E=x=>w.eval(x);
 DB.ship_lot_item=[{id:1,ship_schedule_id:5,item_code:'3000-2046',qty_required:100,qty_scanned:100,is_done:true,unit_price:9,supply_kind:'직거래'},{id:2,ship_schedule_id:5,item_code:'5000-1',qty_required:10,qty_scanned:10,is_done:true,unit_price:650,supply_kind:'LG사급'},{id:3,ship_schedule_id:5,item_code:'3000-2046',qty_required:7,qty_scanned:7,is_done:true,unit_price:9}];
 DB.trade_slip=[];posts.length=0;await w.TradeAutoGen.createForShips([{id:5,customer:'파라콤',ship_date:'2026-12-24',manager:'김종길'}]);
 const hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]),ln=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1]);
 ok(hd.length===2&&hd.find(x=>x.supply_kind==='직거래').supply_total===900&&hd.find(x=>x.supply_kind==='LG사급').supply_total===0,'전표: 출하지시에서 고른 구분이 우선, 없으면 자동 기준',hd);
 ok(ln.filter(l=>l.supply_amt===0).map(l=>l.item_code).sort().join()==='3000-2046,5000-1','LG사급 전표에 선택 품목 + 자동 품목',ln);
 const S=(p,k,sr)=>({slip_type:'매출',partner_name:p,supply_kind:k,source_type:sr||'출하'});w.S=S;
 ok(E("billName(S('파라콤','LG사급'))")==='LG전자 주식회사'&&E("billName(S('파라콤','직거래'))")==='파라콤'&&E("billName(S('LG전자 주식회사','LG사급'))")==='LG전자 주식회사','마감처 표시');
 const L=(id,d,q,p,c)=>({item_code:c||'5000-1',qty:q,trade_slip:{id,slip_no:'SK-'+id,slip_date:d,partner_id:p||10,partner_name:p===71?'LG전자 주식회사':'파라콤'}});
 DB.trade_slip_line=[L(1,'2026-12-24',1000),L(2,'2026-12-26',500),L(3,'2026-12-28',-1200),L(4,'2026-12-24',30,71)];
 E("switchTab('lg')");await sleep(200);await E('loadSgb()');const x=E('SGB');ok(x.length===1&&x[0].sup===1500&&x[0].ret===1200&&x[0].bal===300&&x[0].first==='2026-12-26','잔량: 공급 1,500 − 반납 1,200 = 300, 먼저 나간 건부터 줄임, LG 직납 제외',x);
 E('sgbOpen(0)');ok(/SK-2/.test(w.document.getElementById('sgbDet').textContent)&&/300/.test(w.document.getElementById('sgbSum').textContent),'출하 내역 펼치기');
 w.document.getElementById('sgbQ').value='없는품번';E('renderSgb()');ok(/자료가 없습니다/.test(w.document.getElementById('sgbTbl').textContent),'검색');w.document.getElementById('sgbQ').value='';
 E("curSlip={id:null,entity:'KOREA',slip_type:'매출',slip_date:'2026-12-24',partner_id:10,partner_name:'파라콤',currency:'KRW',fx_rate:1,vat_type:'과세',status:'작성중',source_type:'직접',supply_kind:'LG사급'};curLines=[];renderSlip()");ok(/납품처/.test(w.document.getElementById('slipOv').textContent)&&/마감처 LG전자/.test(w.document.getElementById('slipOv').textContent),'전표 창: 납품처·마감처');
 E("LIST_VIEW=[Object.assign(S('파라콤','LG사급'),{id:1,slip_no:'SK-1'})]");w.XLSX.writeFile=(wb,fn)=>files.push({fn,wb});await E('downloadList(false)');const a=w.XLSX.utils.sheet_to_json(files[0].wb.Sheets['전표목록'],{header:1});ok(a[0][7]==='마감처'&&a[1][7]==='LG전자 주식회사'&&a[0].length===a[0].filter(Boolean).length,'엑셀 마감처 칸',a);
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
