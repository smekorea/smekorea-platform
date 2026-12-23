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
const posts=[],alerts=[],files=[];
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];const m=o.method||'GET';let out=[];
  if(m==='POST'&&tb==='rpc/price_lookup')out=JSON.parse(o.body).p_items.filter(c=>c==='3000-2046'||c==='5000-1').map(c=>({item_code:c,buy_price:c==='3000-2046'?1.1:500,sell_price:c==='3000-2046'?1.5:700}));
  else if(m==='POST'&&tb.startsWith('rpc/'))out=[];
  else if(m==='POST'){const b=JSON.parse(o.body);const arr=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:posts.length*100+i+1}));posts.push([tb,arr]);out=arr;}
  else if(m==='PATCH'||m==='DELETE'){posts.push(['PATCH '+u,[JSON.parse(o.body||'{}')]]);out=[];}
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('/home/claude/jt/node_modules/jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user','배병대');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+String(JSON.stringify(x)).slice(0,300)));};

(async()=>{await sleep(1500);
 const D=(k,p,src,ty)=>w.eval('isDelivery')({supply_kind:k,partner_name:p,source_type:src||'출하',slip_type:ty||'매출'});
 ok(D('LG사급','파라콤')===true,'협력사 사급 = 수량만');ok(D('LG사급','LG전자 주식회사')===false,'LG전자 직납 사급 = 금액');ok(D('LG사급','LG전자 주식회사','LG마감')===false,'LG마감 전표 그대로');ok(D('LG사급','LG전자 주식회사','직접','매입')===true,'매입은 그대로');
 // 업로드
 w.downloadTemplate&&0;const H=w.eval('SALE_HEAD');const row=o=>H.map(h=>o[h]==null?'':o[h]);
 for(const [pt,exp] of [['LG전자 주식회사',150],['파라콤',0]]){posts.length=0;alerts.length=0;await w.bulkProcess([H,row({'일자':'2026-12-24','거래처':pt,'품목코드':'3000-2046','수량':100})],'file');await sleep(80);
  const l=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1])[0];ok(l&&l.supply_amt===exp,'매출 업로드 '+pt+' 공급가 '+exp,[l,alerts]);}
 // 전표 창: 거래처를 LG전자로 바꾸면 금액, 협력사로 바꾸면 0
 w.eval("curSlip={id:null,entity:'KOREA',slip_type:'매출',slip_date:'2026-12-24',partner_id:10,partner_name:'파라콤',currency:'KRW',fx_rate:1,vat_type:'과세',status:'작성중',source_type:'직접',supply_kind:'LG사급'};curLines=[{line_no:1,item_code:'3000-2046',description:'RES',qty:100,unit_price:1.5,supply_amt:0,vat_amt:0,trade_kind:'일반',_kind:'LG사급'}];renderSlip();");
 w.eval("pickPartner(PBYID[71])");await sleep(150);ok(w.eval('curLines[0].supply_amt')===150,'전표 창: LG전자로 변경 → 금액 계산',w.eval('curLines[0]'));
 w.eval("pickPartner(PBYID[10])");await sleep(150);ok(w.eval('curLines[0].supply_amt')===0,'전표 창: 협력사로 변경 → 수량만',w.eval('curLines[0]'));
 // 자동 생성 (출하)
 DB.ship_lot_item=[{id:1,ship_schedule_id:5,item_code:'3000-2046',qty_required:100,qty_scanned:100,is_done:true,unit_price:2,maker:'SMART'},{id:2,ship_schedule_id:5,item_code:'5000-1',qty_required:10,qty_scanned:10,is_done:true,unit_price:700}];
 for(const [cu,exp] of [['LG전자 주식회사',200],['파라콤',0]]){DB.trade_slip=[];posts.length=0;const n1=await w.TradeAutoGen.createForShips([{id:5,customer:cu,ship_date:'2026-12-24',manager:'김종길'}]);
  const hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);const g=hd.find(x=>x.supply_kind==='LG사급'),j=hd.find(x=>x.supply_kind==='직거래');
  ok(hd.length===2&&g.supply_total===exp&&j.supply_total===7000&&(!!g.note)===(exp>0),'출하 자동전표 '+cu+' 사급 '+exp+' / 직거래 7000, 섞이면 2장',hd);}
 // 검수 확정
 const sync=async(pid,pr)=>{DB.trade_slip=[{id:9,slip_no:null,status:'작성중',supply_kind:'LG사급',partner_id:pid,source_type:'출하',currency:'KRW',fx_rate:1}];DB.trade_slip_line=[{id:91,item_code:'3000-2046',qty:100,unit_price:pr,supply_amt:0,vat_amt:0,note:null,source_line_id:1}];posts.length=0;return w.TradeAutoGen.syncAndConfirm({id:5},'박형호');};
 let r=await sync(71,2);let pt=posts.find(p=>/PATCH trade_slip\?/.test(p[0]));ok(r.confirmed.length===1&&pt[1][0].supply_total===200&&pt[1][0].vat_total===20,'검수확정 LG전자: 금액 200 + 확정',[r,posts]);
 r=await sync(71,0);ok(r.pending.length===1&&r.pending[0].reason==='price'&&!r.confirmed.length,'검수확정 LG전자 단가 0: 확정대기',r);
 r=await sync(10,0);pt=posts.find(p=>/PATCH trade_slip\?/.test(p[0]));ok(r.confirmed.length===1&&pt[1][0].supply_total===0,'검수확정 협력사: 수량만 확정(지금과 같음)',r);
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
