const fs=require('fs'),{JSDOM}=require('jsdom');const R='/home/claude/smekorea-platform/';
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
 stock_location:[{id:1,name:'국내',entity:'KOREA',manager_emp:11},{id:2,name:'본사',entity:'KOREA',manager_emp:10},{id:3,name:'제조팀',entity:'KOREA'},{id:4,name:'세영',entity:'KOREA',manager_emp:11},{id:6,name:'상위11+VRC',entity:'KOREA',is_shared:true,manager_emp:null},{id:7,name:'공용2',entity:'KOREA',is_shared:true,manager_emp:null}],stock_location_partner:[{id:1,location_id:4,partner_id:10}],stock_move:[],stock_balance_v:[{entity:'KOREA',location_id:1,item_code:'3000-2046',qty:500},{entity:'KOREA',location_id:4,item_code:'3000-2046',qty:30}],stock_move_req:[{id:7,entity:'KOREA',req_no:'MR-7',from_id:2,to_id:3,item_code:'5000-1',maker_pn:'TPS54',qty:10,status:'요청',requested_by:'김종길',requested_emp:11,requested_at:'2026-12-22T01:00:00Z',source_type:'직접',reason:'생산'},{id:8,entity:'KOREA',req_no:'MR-8',from_id:1,to_id:4,item_code:'3000-2046',qty:50,status:'요청',requested_by:'배병대',requested_emp:10,requested_at:'2026-12-22T02:00:00Z',source_type:'매출전표'}],
 partners:[{id:10,name:'파라콤',type:'매출처',entity:'KOREA',currency:'KRW'},{id:20,name:'스마트전자(주)',type:'매입처',entity:'KOREA',currency:'KRW'},{id:30,name:'(주)스카이로드',type:'매입처',entity:'KOREA',currency:'KRW'},{id:40,name:'TEXAS INSTRUMENTS',type:'매입처',entity:'KOREA',currency:'USD'}],
 employees:[{name:'배병대',dept:'구매영업2팀',emp_no:10,entity:'KOREA'},{name:'김종길',dept:'구매영업1팀',emp_no:11,entity:'KOREA'}],item_warn_rule:[],trade_kind:KINDS,
 stock_zone_rule:[{warehouse:'국내',maker_scope:'S',valid_from:'2026-01-01'},{warehouse:'본사',maker_scope:'O',valid_from:'2026-01-01'},{warehouse:'제조팀',maker_scope:'O',valid_from:'2026-01-01'}],fx_month:[],
 item_lookup_mv:[{item_code:'3000-2046',description:'RES 10K',brand:'SMART',maker_pn:'RC-80TRJ10K0',lg_pn:'EAA1'},{item_code:'5000-1',description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2'},{item_code:'1000-200',description:'수입 물류비'},{item_code:'1000-01',description:'항공비/개발'},{item_code:'9001-9',description:'재작업'},{item_code:'959',description:'운임'}],
 stock_inventory:[{ym:'2026-11',item_code:'3000-2046',supply_type:'LG 사급'}]};
const rpcs=[],posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(m==='POST'&&tb==='rpc/smerp_is_admin')out=false;
  else if(m==='POST'&&tb==='rpc/wh_shared_emps')out=JSON.parse(o.body).p_loc===6?[10,11]:[11];
  else if(m==='POST'&&tb.startsWith('rpc/')){rpcs.push([tb.slice(4),JSON.parse(o.body||'{}')]);out=[];}
  else if(m==='POST'){const b=JSON.parse(o.body);const arr=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:posts.length*100+i+1}));posts.push([tb,arr]);out=arr;}
  else if(m==='PATCH'||m==='DELETE')out=[];
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user','배병대');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');w.localStorage.setItem('sme_emp_no','10');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+JSON.stringify(x).slice(0,300)));};
(async()=>{
  await sleep(1500);
  ok(w.eval('MYEMP')===10&&w.eval('canSend(2)')&&!w.eval('canSend(1)')&&w.eval('canSend(3)'),'담당자 판단: 본사=내 창고·국내=김종길·제조팀=담당 없음');
  ok(w.eval('canSend(6)')&&!w.eval('canSend(7)'),'공용 창고: 명단에 있으면 바로 이동, 없으면 요청',w.eval('JSON.stringify(LOCS.map(l=>l._sh))'));
  ok(/공용 담당자 .*김종길/.test(w.eval('whoSend(7)')),'공용 담당자 이름 표시',w.eval('whoSend(7)'));
  w.switchTab('stock');await sleep(200);
  ok(/확정할 요청 1/.test(w.document.getElementById('mvBtn').textContent),'재고 탭 버튼: 내가 확정할 요청 1건 표시',w.document.getElementById('mvBtn').textContent);
  w.mvOpen();await sleep(200);
  const req=w.document.getElementById('mvReq').innerHTML;
  ok(/MR-7/.test(req)&&/mvDecide\(7,true\)/.test(req)&&!/mvDecide\(8/.test(req)&&/mvReqCancel\(8\)/.test(req),'요청 목록: 본사 요청은 확정·거절, 내가 보낸 국내 요청은 요청 취소',req.slice(0,300));
  ok(w.document.getElementById('mvGo').textContent==='이동 요청 보내기'&&/김종길/.test(w.document.getElementById('mvFoot').textContent),'보내는 창고 국내(남의 창고) → 이동 요청 보내기');
  w.eval("MV.lines=[{it:IBYCODE['3000-2046'],qty:20}];MV.bal['3000-2046']={1:500};MV.note='세영 부족'");rpcs.length=0;
  await w.mvSave();await sleep(100);
  const cr=rpcs.find(r=>r[0]==='create_move_req');
  ok(cr&&cr[1].p_from===1&&cr[1].p_to===3&&cr[1].p_lines[0].qty===20&&cr[1].p_reason==='세영 부족'&&!rpcs.some(r=>r[0]==='move_stock'),'요청 보내기 → create_move_req(재고는 안 옮김)',rpcs);
  w.eval("MV.from=2");w.mvRender();
  ok(w.document.getElementById('mvGo').textContent==='창고이동 확인','보내는 창고 본사(내 창고) → 바로 이동');
  w.eval("MV.lines=[{it:IBYCODE['5000-1'],qty:5}];MV.bal['5000-1']={2:100}");rpcs.length=0;await w.mvSave();await sleep(100);
  ok(rpcs.some(r=>r[0]==='move_stock'&&r[1].p_from===2),'내 창고 → move_stock 바로 실행',rpcs);
  rpcs.length=0;await w.mvDecide(7,true);await sleep(100);
  ok(rpcs.some(r=>r[0]==='decide_move_req'&&r[1].p_ids[0]===7&&r[1].p_ok===true),'확정 → decide_move_req(ok)',rpcs);
  w.prompt=()=>'재고 없음';rpcs.length=0;await w.mvDecide(7,false);await sleep(50);
  ok(rpcs.some(r=>r[0]==='decide_move_req'&&r[1].p_ok===false&&r[1].p_note==='재고 없음'),'거절 → 사유 함께',rpcs);
  rpcs.length=0;await w.mvReqCancel(8);await sleep(50);
  ok(rpcs.some(r=>r[0]==='cancel_move_req'&&r[1].p_ids[0]===8),'요청 취소 → cancel_move_req',rpcs);
  w.document.getElementById('mvOv').classList.remove('on');
  // 매출 전표: 파라콤(세영 창고 연결) 3000-2046 100개 → 세영 30 → 부족 70, 국내 500
  w.openNewSlip('매출');await sleep(50);
  w.pickPartner(w.eval('PBYID[10]'));await sleep(50);
  const inp=w.document.querySelector('#tLines input[data-f="item_code"]');inp.value='3000-2046';inp.dispatchEvent(new w.Event('change'));await sleep(100);
  const q=w.document.querySelector('#tLines input[data-f="qty"]');q.value='100';q.dispatchEvent(new w.Event('change'));await sleep(300);
  const sb=w.document.getElementById('whShort');
  ok(sb&&/세영 창고 재고 부족/.test(sb.textContent)&&/부족 70/.test(sb.textContent)&&/국내 500/.test(sb.textContent),'매출 전표: 세영 부족 70·국내 500 알림',sb&&sb.textContent);
  w.whShortReq();await sleep(100);
  ok(w.eval("MV.from===1&&MV.to===4&&MV.lines[0].qty===70&&MV.src==='매출전표'"),'알림 → 국내→세영 70개 요청 창 채움',w.eval('JSON.stringify({f:MV.from,t:MV.to,l:MV.lines.map(l=>l.qty),s:MV.src})'));
  q.value='20';q.dispatchEvent(new w.Event('change'));await sleep(300);
  const sb2=w.document.querySelector('#tLines input[data-f="qty"]')?w.document.getElementById('whShort'):null;
  ok(!sb2||!sb2.textContent,'수량 20(세영 30 안) → 알림 없음',sb2&&sb2.textContent);
  console.log(n+'개 중 실패 '+bad);process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});