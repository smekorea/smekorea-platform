const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');const R='/home/claude/smekorea-platform/';
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+JSON.stringify(x).slice(0,300)));};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DB={stock_location:[{id:1,name:'국내'},{id:2,name:'본사'},{id:4,name:'세영'}],partners:[{id:10}],stock_location_partner:[{location_id:4}],
 stock_balance_v:[{item_code:'3000-2046',location_id:1,qty:500},{item_code:'3000-2046',location_id:4,qty:30},{item_code:'5000-1',location_id:2,qty:3}]};
const opened=[];
function mk(file,extra){let html=fs.readFileSync(R+file,'utf8').replace(/<script src="[^"]*"[^>]*><\/script>/g,'');
 return new JSDOM(html,{runScripts:'dangerously',url:'https://x.test/'+file,virtualConsole:new VirtualConsole(),pretendToBeVisual:true,beforeParse(w){
  w.fetch=async(url,o={})=>{const tb=decodeURIComponent(url.split('/rest/v1/')[1]||'').split('?')[0];const out=(extra&&extra(tb,url,o))||DB[tb]||[];return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};};
  w.alert=()=>{};w.confirm=()=>true;w.open=u=>{opened.push(u);return {};};w.t=x=>x;
  w.localStorage.setItem('sme_user','배병대');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');}}).window;}
(async()=>{
 const w=mk('shipment.html');await sleep(800);
 w.document.getElementById('inCustomer').value='파라콤';const bx=w.document.createElement('div');bx.id='shipShortBox';w.document.body.appendChild(bx);
 await w.eval('shipShortCheck')([{item_code:'3000-2046',qty_required:100,maker:'SMART'},{item_code:'5000-1',qty_required:10,maker:'TI'}]);
 const t=(w.document.getElementById('shipShortBox')||{}).textContent||'';
 ok(/세영 창고 재고 부족/.test(t)&&/부족 70/.test(t)&&!/5000-1/.test(t),'출하지시: 세영 부족 70 알림(스마트전자 품목만)',t);
 w.eval('openShipShortReq')();const u=decodeURIComponent(opened[0]||'');
 ok(/trade\.html\?mvreq=1&from=1&to=4&src=출하지시&items=3000-2046:70/.test(u),'창고이동 요청 → 매입매출관리 요청 창 주소',u);
 await w.eval('shipShortCheck')([{item_code:'3000-2046',qty_required:20,maker:'SMART'}]);
 ok(!w.document.getElementById('shipShortBox').textContent.trim(),'20개(세영 30 안) → 알림 없음');
 const ups=[];
 const m=mk('master.html',(tb,url,o)=>{if(tb==='stock_location'&&o.method==='PATCH'){ups.push([url,JSON.parse(o.body)]);return [];}
   if(tb==='stock_location')return [{id:1,name:'국내',sort_no:1,manager_emp:11},{id:2,name:'본사',sort_no:2,manager_emp:null}];
   if(tb==='employees')return [{emp_no:10,name:'배병대',dept:'구매영업2팀'},{emp_no:11,name:'김종길',dept:'구매영업1팀'}];
   if(tb==='rpc/can_edit_stock_zone')return true;return null;});
 await sleep(800);
 if(typeof m.sb==='undefined'){console.log('master: sb 없음(인증 스크립트 제외) — 함수만 확인');}
 ok(typeof m.loadWhm==='function'&&typeof m.saveWhm==='function'&&m.document.getElementById('whm-tbody'),'기준정보: 창고 담당자 표·함수 있음');
 console.log(n+'개 중 실패 '+bad);process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
