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
let RULE={'3000-2046':[2,'USD'],'5000-1':[700,'KRW']};const CALLS=[],posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(tb==='rpc/item_supply_kinds')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046').map(c=>({item_code:c,kind:'LG사급'}));
  else if(m==='POST'&&tb==='rpc/price_lookup'&&JSON.parse(o.body).p_partner_id===71)out=JSON.parse(o.body).p_items.filter(c=>RULE[c]).map(c=>({item_code:c,sell_price:RULE[c][0],currency:RULE[c][1],src:'매출처'}));
  else if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(tb==='rpc/lg_order_process'){CALLS.push(JSON.parse(o.body));out=501;}
  else if(tb==='rpc/sagup_direct_process'){CALLS.push(JSON.parse(o.body));out=601;}
  else if(tb==='rpc/cancel_trade_slip'){CALLS.push(['cancel',JSON.parse(o.body)]);out={};}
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




const O=(line_id,slip_id,d,p,pn,c,q,lg,ret)=>({line_id,slip_id,slip_no:'SK-'+slip_id,slip_date:d,manager:'김종길',partner_id:p,partner_name:pn,item_code:c,description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2',qty:q,lg_qty:lg,dt_qty:0,ret_qty:ret,left_qty:q-lg-ret});
(async()=>{await sleep(1500);const E=x=>w.eval(x),$=i=>w.document.getElementById(i);
 const A=O(1,1,'2026-12-24',10,'파라콤','3000-2046',1000,800,0);A.dt_qty=50;A.left_qty=150;DB['rpc/sagup_open']=[A,O(3,2,'2026-12-26',10,'파라콤','5000-1',100,0,0)];
 DB.fx_day=[{apply_date:'2026-12-28',currency:'USD',rate:1450.5,notice_date:'2026-12-27'}];
 const S=(k,o)=>Object.assign({id:1,slip_id:501,item_code:'3000-2046',created_by:'김종길',o:{slip_no:'SK-1',slip_date:'2026-12-24'}},k,o);
 DB.sagup_settle=[S({kind:'LG주문',qty:800,order_no:'PO-9',s:{slip_no:'SK-501',slip_date:'2026-12-28',status:'확정',partner_name:'LG전자 주식회사',deliver_partner_name:'파라콤',trade_slip_line:[{item_code:'3000-2046',unit_price:2901}]}}),S({kind:'직거래',qty:50,lg_price:2901,reason:'과잉 생산',s:{slip_no:'SK-600',slip_date:'2026-12-28',status:'확정',partner_name:'파라콤',trade_slip_line:[{item_code:'3000-2046',unit_price:2800}]}})];
 DB.trade_slip=[];DB.trade_slip_line=[];E("switchTab('lg')");await sleep(300);E("setLgView('hist')");await sleep(300);
 const x=E("SGB.find(r=>r.k==='10|3000-2046')");ok(x.sup===1000&&x.lg===800&&x.dt===50&&x.bal===150,'공급 1,000 = LG전자 800 + 직거래 50 + 잔량 150',x);
 const H=E('LGH');ok(H[1].kind==='직거래'&&H[1].price===2800&&H[1].lgp===2901&&H[1].diff===-5050&&H[1].partner_name==='파라콤'&&H[0].diff===''&&H[0].partner_name==='파라콤','이력: 합의 단가·LG 기준·차액',H);
 ok(/LG전자 800 · 직거래 50/.test($('lghSum').textContent),'이력 합계 구분');$('lghKd').value='직거래';E('renderLgh()');ok(!/PO-9/.test($('lghTbl').textContent)&&/과잉 생산/.test($('lghTbl').textContent),'이력 구분 선택');$('lghKd').value='';
 await E("openLgo('dt')");await E("lgoSet('date','2026-12-28')");const ths=[...w.document.querySelectorAll('#tLgo th')].length,tds=w.document.querySelector('#tLgo tbody tr').children.length;
 ok($('lgoTitle').textContent==='LG사급 직거래 마감'&&/합의 단가/.test($('lgoBody').textContent)&&!/주문번호|＋주문/.test($('lgoBody').textContent)&&ths===11&&tds===11,'직거래 창',[ths,tds]);
 E("lgoQty(0,'50')");alerts.length=0;await E('lgoSave()');ok(/합의 단가/.test(alerts[0]||'')&&!CALLS.length,'합의 단가 없으면 차단');
 const pin=[...w.document.querySelectorAll('#tLgo input')].find(e=>/^lgoAgree\(0/.test(e.getAttribute('onchange')||''));pin.value='2800';pin.onchange?pin.onchange():0;E("LGO.rows[0].price===2800||0");ok(E('LGO.rows[0].price')===2800&&/140,000/.test($('lgoA0').textContent)&&/-5,050/.test($('lgoA0').textContent)&&/-5,050/.test($('lgoSum').textContent),'금액·차액',$('lgoSum').textContent);
 alerts.length=0;await E('lgoSave()');ok(/사유/.test(alerts[0]||'')&&!CALLS.length,'사유 없으면 차단');
 DB.trade_slip=[{id:601,entity:'KOREA',slip_type:'매출',slip_date:'2026-12-28',partner_id:10,partner_name:'파라콤',currency:'KRW',fx_rate:1,vat_type:'과세',status:'작성중',source_type:'직거래마감',supply_kind:'LG사급',note:'직거래 사유: 협의',trade_slip_line:[{count:1}]}];
 DB.trade_slip_line=[{id:9,slip_id:601,line_no:1,item_code:'3000-2046',qty:50,unit_price:2800,supply_amt:140000,vat_amt:14000,trade_kind:'일반'}];DB.sagup_settle=[{item_code:'3000-2046',lg_price:2901}];
 E("LGO.why='협의'");await E('lgoSave()');await sleep(300);const c=CALLS[0];ok(c&&c.p_reason==='협의'&&c.p_items[0].unit_price===2800&&c.p_items[0].lg_price===2901&&c.p_items[0].qty===50,'저장 내용',c);
 const t=$('slipOv').textContent.replace(/\s+/g,' ');ok(/LG 기준 2,901/.test(t)&&/차액 -101/.test(t)&&/마감처 파라콤/.test(t)&&/사급 직거래|LG사급 직거래 마감/.test(t),'전표 창: LG 기준·차액·마감처',t.slice(0,300));
 ok([...$('slipOv').querySelectorAll('[data-f="qty"]')].every(e=>e.disabled)&&!$('slipOv').querySelector('[data-f="unit_price"]').disabled,'수량 잠금, 합의 단가는 수정 가능');
 posts.length=0;await E('saveSlip(false)');const hd=posts.find(p=>/^PATCH trade_slip\?/.test(p[0]));ok(hd&&hd[1][0].supply_total===140000&&hd[1][0].vat_total===14000&&hd[1][0].supply_kind==='LG사급','저장해도 금액·LG사급 유지',posts);
 ok(E("isDelivery(curSlip)")===false&&E("billName(curSlip)")==='파라콤'&&E("marginTarget(curSlip)")===true,'금액·마진 대상');
 await E('dropSlip()');ok(CALLS.some(z=>z[0]==='cancel'&&z[1].p_slip_id===601),'삭제 = 잔량 복원');
 E("switchTab('wait')");await sleep(400);ok(/직거래 마감/.test($('waitTbl').textContent)&&/사급 직거래/.test($('waitTbl').textContent),'확정 대기 표시');
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
