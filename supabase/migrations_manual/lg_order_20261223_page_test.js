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
 DB['rpc/sagup_open']=[O(1,1,'2026-12-24',10,'파라콤','3000-2046',600,100,0),O(2,2,'2026-12-26',10,'파라콤','3000-2046',400,0,50),O(3,2,'2026-12-26',10,'파라콤','5000-1',100,0,0),O(4,3,'2026-12-25',20,'세영','8000-1',70,0,0),O(5,3,'2026-12-25',20,'세영','5000-1',50,50,0)];
 DB.fx_day=[{apply_date:'2026-12-28',currency:'USD',rate:1450.5,notice_date:'2026-12-27'}];
 DB.sagup_settle=[{id:1,kind:'LG주문',slip_id:501,item_code:'3000-2046',qty:100,order_no:'PO-9',created_by:'김종길',s:{slip_no:'SK-501',slip_date:'2026-12-28',status:'확정',deliver_partner_name:'파라콤'},o:{slip_no:'SK-1',slip_date:'2026-12-24'}},{id:2,kind:'LG주문',slip_id:502,item_code:'5000-1',qty:5,order_no:'PO-8',canceled_at:'2026-12-28T01:00:00Z',canceled_by:'김종길',cancel_reason:'오입력',s:{slip_no:null,slip_date:'2026-12-28',status:'취소',deliver_partner_name:'세영'},o:{slip_no:'SK-3',slip_date:'2026-12-25'}}];
 DB.trade_slip=[];DB.trade_slip_line=[];
 E("switchTab('lg')");await sleep(300);E("setLgView('hist')");await sleep(300);
 const x=E("SGB.find(r=>r.k==='10|3000-2046')");ok(x.sup===1000&&x.lg===100&&x.ret===50&&x.bal===850&&x.first==='2026-12-24','잔량 = 공급 1,000 − 처리 100 − 반납 50',x);
 ok($('cnt-lg').textContent==='3','탭 숫자 = 잔량 있는 품목',$('cnt-lg').textContent);ok(!$('lgMake'),'예전 「LG 마감 전표 만들기」 없음');
 ok(/PO-9/.test($('lghTbl').textContent)&&!/PO-8/.test($('lghTbl').textContent),'이력: 취소건은 기본 숨김');$('lghCx').checked=true;E('renderLgh()');ok(/PO-8/.test($('lghTbl').textContent)&&/오입력/.test($('lghTbl').textContent),'이력: 취소 포함');
 await E('openLgo()');E("LGO.pid=10");await E('lgoLoad()');await E("lgoSet('date','2026-12-28')");
 ok(E('LGO.rows.length')===2&&/USD 2 × 1,450\.5/.test($('lgoBody').textContent),'처리 창: 협력사 품목·달러 단가 환율',$('lgoBody').textContent.slice(-400));
 const ix=E("LGO.rows.findIndex(r=>r.x.item_code==='3000-2046')");alerts.length=0;E(`lgoQty(${ix},'851')`);ok(/잔량보다 많습니다/.test(alerts[0]||'')&&E(`LGO.rows[${ix}].qty`)===0,'잔량 초과 차단');
 E(`lgoQty(${ix},'500');LGO.rows[${ix}].order='PO1';lgoAdd(${ix})`);alerts.length=0;E(`lgoQty(${ix+1},'400')`);ok(alerts.length===1,'같은 품목 두 주문 합계도 잔량 초과 차단');
 E(`lgoPick(${ix+1});lgoPickQty(${ix+1},2,'300');LGO.rows[${ix+1}].order='PO2'`);ok(E(`LGO.rows[${ix+1}].qty`)===300&&/수량 800/.test($('lgoSum').textContent)&&/2,320,800/.test($('lgoSum').textContent),'직접 선택 + 합계',$('lgoSum').textContent);
 DB.trade_slip=[{id:501,entity:'KOREA',slip_type:'매출',slip_date:'2026-12-28',partner_id:71,partner_name:'LG전자 주식회사',deliver_partner_id:10,deliver_partner_name:'파라콤',currency:'KRW',fx_rate:1,vat_type:null,status:'작성중',source_type:'LG주문',supply_kind:'LG사급',trade_slip_line:[{count:1}]}];
 DB.trade_slip_line=[{id:9,slip_id:501,line_no:1,item_code:'3000-2046',qty:800,unit_price:2901,supply_amt:2320800,vat_amt:0,trade_kind:'일반',fc_currency:'USD',fc_price:2,fx_rate:1450.5}];
 await E('lgoSave()');await sleep(300);const c=CALLS[0];ok(c&&c.p_partner===10&&c.p_date==='2026-12-28'&&c.p_items.length===2&&c.p_items[0].picks[0].line_id===2&&c.p_items[0].picks[0].qty===300&&c.p_items[1].picks===null&&c.p_items[1].qty===500&&c.p_items[1].fc_price===2&&c.p_items[1].unit_price===2901,'저장 내용: 직접 선택 먼저, 단가·환율·주문번호',c);
 const sb=$('slipOv');ok(sb.classList.contains('on')&&/LG전자 주문처리/.test($('slipTitle').textContent)&&/납품처 파라콤/.test(sb.textContent.replace(/\s+/g,' ')),'전표 창 열림·납품처 표시');
 const dq=s=>[...sb.querySelectorAll(s)];ok(dq('[data-f="qty"]').every(e=>e.disabled)&&$('fPartner').disabled&&dq('#tLines .btn-r').every(e=>e.disabled)&&!/품목행/.test(sb.textContent)&&!$('fVat').disabled&&!$('fDate').disabled,'품목·수량 잠금, 과세·일자는 가능');
 alerts.length=0;await E('startConfirm()');ok(/과세\/영세/.test(alerts.join()),'과세 선택 전 확정 차단',alerts);
 E("curSlip.vat_type='영세'");const wr=await E('computeWarnings()');ok(wr.length===0,'확정 경고 없음(출고이상·배정 제외)',wr);
 await E('dropSlip()');ok(CALLS.some(z=>z[0]==='cancel'&&z[1].p_slip_id===501),'삭제 = 취소 함수(잔량 복원)');
 E("switchTab('wait')");await sleep(400);ok(/LG전자 주문/.test($('waitTbl').textContent)&&/납품 파라콤/.test($('waitTbl').textContent),'확정 대기에 표시',$('waitTbl').textContent.slice(0,300));
 w.XLSX.writeFile=(wb,fn)=>files.push({fn,wb});E('lghExcel();sgbExcel()');ok(files.length===2,'엑셀 2종');
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
