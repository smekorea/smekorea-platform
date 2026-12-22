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
 stock_location:[{id:1,name:'국내',entity:'KOREA',manager_emp:11},{id:2,name:'본사',entity:'KOREA',manager_emp:10},{id:3,name:'제조팀',entity:'KOREA'},{id:4,name:'세영',entity:'KOREA',manager_emp:11}],stock_location_partner:[{id:1,location_id:4,partner_id:10}],stock_move:[],stock_balance_v:[{entity:'KOREA',location_id:1,item_code:'3000-2046',qty:500},{entity:'KOREA',location_id:4,item_code:'3000-2046',qty:30}],stock_move_req:[{id:7,entity:'KOREA',req_no:'MR-7',from_id:2,to_id:3,item_code:'5000-1',maker_pn:'TPS54',qty:10,status:'요청',requested_by:'김종길',requested_emp:11,requested_at:'2026-12-22T01:00:00Z',source_type:'직접',reason:'생산'},{id:8,entity:'KOREA',req_no:'MR-8',from_id:1,to_id:4,item_code:'3000-2046',qty:50,status:'요청',requested_by:'배병대',requested_emp:10,requested_at:'2026-12-22T02:00:00Z',source_type:'매출전표'}],
 partners:[{id:10,name:'파라콤',type:'매출처',entity:'KOREA',currency:'KRW'},{id:20,name:'스마트전자(주)',type:'매입처',entity:'KOREA',currency:'KRW'},{id:30,name:'(주)스카이로드',type:'매입처',entity:'KOREA',currency:'KRW'},{id:40,name:'TEXAS INSTRUMENTS',type:'매입처',entity:'KOREA',currency:'USD'}],
 employees:[{name:'배병대',dept:'구매영업2팀',emp_no:10,entity:'KOREA'},{name:'김종길',dept:'구매영업1팀',emp_no:11,entity:'KOREA'}],item_warn_rule:[],trade_kind:KINDS,
 stock_zone_rule:[{warehouse:'국내',maker_scope:'S',valid_from:'2026-01-01'},{warehouse:'본사',maker_scope:'O',valid_from:'2026-01-01'},{warehouse:'제조팀',maker_scope:'O',valid_from:'2026-01-01'}],fx_month:[],
 item_lookup_mv:[{item_code:'3000-2046',description:'RES 10K',brand:'SMART',maker_pn:'RC-80TRJ10K0',lg_pn:'EAA1'},{item_code:'5000-1',description:'IC',brand:'TI',maker_pn:'TPS54',lg_pn:'EAB2'},{item_code:'1000-200',description:'수입 물류비'},{item_code:'1000-01',description:'항공비/개발'},{item_code:'9001-9',description:'재작업'},{item_code:'959',description:'운임'}],
 stock_inventory:[{ym:'2026-11',item_code:'3000-2046',supply_type:'LG 사급'}]};
const rpcs=[],posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(m==='POST'&&tb==='rpc/smerp_is_admin')out=false;
  else if(m==='POST'&&tb.startsWith('rpc/')){rpcs.push([tb.slice(4),JSON.parse(o.body||'{}')]);out=[];}
  else if(m==='POST'){const b=JSON.parse(o.body);const arr=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:posts.length*100+i+1}));posts.push([tb,arr]);out=arr;}
  else if(m==='PATCH'||m==='DELETE')out=[];
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html?mvreq=1&from=1&to=4&src='+encodeURIComponent('출하지시')+'&items='+encodeURIComponent('3000-2046:70')+'&note='+encodeURIComponent('파라콤 출하 부족분'),beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user','배병대');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');w.localStorage.setItem('sme_emp_no','10');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+JSON.stringify(x).slice(0,300)));};
(async()=>{await sleep(1800);
 ok(w.document.getElementById('mvOv').classList.contains('on')&&w.eval("MV.from===1&&MV.to===4&&MV.lines[0].qty===70&&MV.src==='출하지시'&&MV.note==='파라콤 출하 부족분'"),'출하관리에서 넘어온 주소 → 창고이동 요청 창이 채워져 열림',w.eval('JSON.stringify(MV&&{f:MV.from,t:MV.to,s:MV.src})'));
 ok(w.document.getElementById('mvGo').textContent==='이동 요청 보내기','국내는 김종길 창고 → 요청 보내기');
 console.log(n+'개 중 실패 '+bad);process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});