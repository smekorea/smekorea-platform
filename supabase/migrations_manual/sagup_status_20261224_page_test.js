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
 const R=(pid,pn,ic,o,s,l,d,r,c,dr,f)=>({partner_id:pid,partner_name:pn,item_code:ic,description:'IC',brand:'TI',maker_pn:'M-'+ic,lg_pn:'L-'+ic,opening:o,sup:s,lg:l,dt:d,ret:r,closing:c,draft:dr,first_date:f});
 DB['rpc/sagup_open']=[];DB['rpc/sagup_status']=[R(10,'파라콤','3000-2046',200,1000,800,50,20,330,50,'2026-12-24'),R(10,'파라콤','5000-1',0,100,100,0,0,0,0,null),R(20,'세영','3000-2046',0,70,0,0,0,70,0,'2026-12-26')];
 DB['rpc/sagup_sales']=[{kind:'LG전자 직납',n:1,amt:100,margin:10,no_margin:0},{kind:'LG전자 주문처리',n:2,amt:200,margin:20,no_margin:1},{kind:'사급 직거래',n:1,amt:50,margin:5,no_margin:0},{kind:'일반 직거래',n:4,amt:600,margin:60,no_margin:0},{kind:'제조사업부',n:1,amt:50,margin:0,no_margin:0}];
 DB.sagup_settle=[];E("switchTab('lg')");await sleep(300);ok($('sgbBox').style.display===''&&$('lgStat').style.display==='none'&&$('lghBox').style.display==='none'&&$('lgPeriod').style.display==='none','처음 = 협력사 잔량만');
 E("setLgView('stat')");await sleep(300);ok($('lgStat').style.display===''&&$('sgbBox').style.display==='none'&&$('lgPeriod').style.display!=='none','현황 화면 전환',$('sgbBox').style.display);
 const sr=E('lgsSaleRows()');ok(sr[3].amt===350&&sr[6].amt===1000&&/35\.0%/.test($('lgsSale').textContent)&&/60\.0%/.test($('lgsSale').textContent)&&/미계산 1/.test($('lgsSale').textContent),'매출 비교: LG사급 350(35%) / 일반 직거래 60%',$('lgsSale').textContent);
 const st=$('lgsSum').textContent;ok(/기초 이월 200 \+ 공급 1,170 = LG전자 900 \+ 직거래 50 \+ 반납 20 \+ 이월 400/.test(st)&&200+1170===900+50+20+400&&/확정 전 처리 50/.test(st),'합계식',st);
 ok(E('LGS_ROWS.length')===3,'협력사·품목별 3줄');$('lgsG').value='i';E('renderLgs()');const a=E('LGS_ROWS');ok(a.length===2&&a.find(x=>x.item_code==='3000-2046').closing===400&&a.find(x=>x.item_code==='3000-2046').cnt===2,'품목별 묶음',a);
 $('lgsG').value='p';E('renderLgs()');ok(E("LGS_ROWS.find(x=>x.partner_name==='파라콤').sup")===1100,'협력사별 묶음');$('lgsG').value='pi';$('lgsS').value='z';E('renderLgs()');ok(E('LGS_ROWS.length')===1,'모두 마감만');$('lgsS').value='';$('lgsQ').value='세영';E('renderLgs()');ok(E('LGS_ROWS.length')===1,'검색');$('lgsQ').value='';E('renderLgs()');
 const L=(id,sid,d,q,k)=>({id,item_code:'3000-2046',qty:q,trade_kind:k||'일반',trade_slip:{id:sid,slip_no:'SK-'+sid,slip_date:d,partner_id:10,partner_name:'파라콤'}});
 DB.trade_slip_line=[L(1,1,'2026-12-24',1000),L(2,2,'2026-12-26',200),L(3,3,'2026-12-28',-20,'반품'),L(4,4,'2026-12-28',9,'샘플출고(무상)')];
 DB.sagup_settle=[{id:1,kind:'LG주문',src_line_id:1,partner_id:10,slip_id:501,item_code:'3000-2046',qty:800,order_no:'PO-9',s:{slip_no:'SK-501',slip_date:'2026-12-28',status:'확정',partner_name:'LG전자 주식회사',deliver_partner_name:'파라콤',trade_slip_line:[]},o:{}},{id:2,kind:'직거래',src_line_id:2,partner_id:10,slip_id:502,item_code:'3000-2046',qty:50,s:{slip_no:'SK-502',slip_date:'2026-12-28',status:'작성중',partner_name:'파라콤',trade_slip_line:[]},o:{}},{id:3,kind:'직거래',src_line_id:9,partner_id:20,slip_id:503,item_code:'3000-2046',qty:7,s:{slip_no:'SK-503',slip_date:'2026-12-28',status:'확정',partner_name:'세영',trade_slip_line:[]},o:{}}];
 const ix=E("LGS_ROWS.findIndex(x=>x.k==='10|3000-2046')");await E(`lgsOpen(${ix})`);const d=E('LGSD');
 ok(d.d.length===3&&d.d[0].left===180&&d.d[0].ret===20&&d.d[1].left===150&&d.d[0].left+d.d[1].left===330&&d.h.length===2,'펼치기: 남은 수량 합 = 이월 330, 다른 협력사 제외',d);
 ok(/PO-9/.test($('lgsDet').textContent)&&/SK-502/.test($('lgsDet').textContent),'펼치기: 처리 이력');await E(`lgsOpen(${ix})`);ok($('lgsDet').innerHTML==='','다시 누르면 접힘');
 w.XLSX.writeFile=(wb,fn)=>files.push({fn,wb});E('lgsExcel()');const x=w.XLSX.utils.sheet_to_json(files[0].wb.Sheets['수량 현황'],{header:1});ok(x.length===4&&x[0].includes('이월')&&files[0].wb.SheetNames.length===2,'엑셀',x);
 E('lgQuick(0,0)');await sleep(200);ok(/-01$/.test($('lgFrom').value)&&/-(28|29|30|31)$/.test($('lgTo').value),'이번 달');E('lgQuick(0,2)');ok(/-16$/.test($('lgFrom').value),'16일~말일');E('lgQuick(0,1)');ok(/-01$/.test($('lgFrom').value)&&/-15$/.test($('lgTo').value),'1~15일');
 E("setLgView('hist')");await sleep(300);ok($('lghBox').style.display===''&&/PO-9/.test($('lghTbl').textContent)&&$('lgStat').style.display==='none','처리 이력 전환');
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
})();
