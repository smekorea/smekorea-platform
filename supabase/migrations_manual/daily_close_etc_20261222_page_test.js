const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');const R='/home/claude/smekorea-platform/';
const FILE=process.argv[2]||R+'daily_close.html';
let html=fs.readFileSync(FILE,'utf8');
html=html.replace(/<script src="[^"]*"[^>]*><\/script>/g,'').replace('<head>',()=>'<head><script src="file:///home/claude/jt/node_modules/exceljs/dist/exceljs.min.js"></script>');
const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),ym=today.slice(0,7);
const SL=[{id:1,slip_no:'SK-1',slip_type:'매출',slip_date:today,partner_id:10,partner_name:'파라콤',supply_kind:'직거래',source_type:'직접',vat_type:'과세',currency:'KRW',fx_rate:1,supply_total:150000,vat_total:15000,total:165000,margin_amt:20000,etc_amt:50000,status:'확정'},
 {id:2,slip_no:'SK-2',slip_type:'매입',slip_date:today,partner_id:30,partner_name:'(주)스카이로드',supply_kind:'직거래',source_type:'직접',vat_type:'과세',currency:'KRW',fx_rate:1,supply_total:148000,vat_total:14800,total:162800},
 {id:3,slip_no:'SK-3',slip_type:'매입',slip_date:today,partner_id:20,partner_name:'스마트전자(주)',supply_kind:'직거래',source_type:'직접',vat_type:'과세',currency:'KRW',fx_rate:1,supply_total:5500,vat_total:550,total:6050}];
const LN=[{slip_id:1,line_no:1,item_code:'3000-2046',description:'RES',qty:100,supply_amt:100000,trade_kind:'일반'},{slip_id:1,line_no:2,item_code:'9001-9',description:'재작업',qty:1,supply_amt:50000,trade_kind:'재작업비'},
 {slip_id:2,line_no:1,item_code:'1000-200',description:'수입 물류비',qty:1,supply_amt:48000,trade_kind:'물류비'},{slip_id:2,line_no:2,item_code:'737-0091',description:'필름',qty:2,supply_amt:100000,trade_kind:'소모품'},
 {slip_id:3,line_no:1,item_code:'3000-2046',description:'RES',qty:5000,supply_amt:5500,trade_kind:'일반'}];
const TK=[['매입','일반','부품'],['매입','물류비','기타'],['매입','소모품','기타'],['매출','일반','부품'],['매출','재작업비','기타']].map(([slip_type,name,grp])=>({slip_type,name,grp,margin_mode:grp==='기타'?'기타':'포함'}));
async function fetchStub(url,o={}){const u=decodeURIComponent(url.split('/rest/v1/')[1]||'');const tb=u.split('?')[0];let out=[];
  if((o.method||'GET')!=='GET')out=[];else if(tb==='trade_slip')out=SL;else if(tb==='trade_slip_line')out=u.includes('slip_id=in.')?LN:[];else if(tb==='trade_kind')out=TK;else if(tb==='partners')out=[{id:10,name:'파라콤'},{id:20,name:'스마트전자(주)'},{id:30,name:'(주)스카이로드'}];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not load link|Not implemented/.test(e.message))console.log('JSERR',e.message.slice(0,200));});
let blob=null;
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:vc,pretendToBeVisual:true,url:'https://x.test/daily_close.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>console.log('ALERT',m);w.localStorage.setItem('sme_user','조승연');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_token','x');
  const B=w.Blob;w.Blob=function(p,o){blob=p[0];return new B([],o);};w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};}});
const w=dom.window,sleep=ms=>new Promise(r=>setTimeout(r,ms));let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+String(x).slice(0,300)));};
(async()=>{await sleep(2000);const D=w.document;const tx=id=>D.getElementById(id).textContent;
  if(process.argv[2]){console.log('MAIN 카드:',[...D.querySelectorAll('#cardsSale .card')].map(c=>c.textContent).join(' | '));process.exit(0);}
  ok(/기타 항목/.test(tx('saleTbl'))&&/재작업비/.test(tx('saleTbl')),'매출 표: 기타 항목 칸·재작업비',tx('saleTbl').slice(0,200));
  ok(/그중 기타 148,000/.test(tx('cardsSale')),'매입 카드: 그중 기타 148,000',tx('cardsSale'));
  ok(/기타매출50,000/.test(tx('cardsSale').replace(/\s/g,'')),'기타매출 카드 50,000');
  w.switchTab('buy');await sleep(100);const b=tx('buyTbl');
  ok(/기타 매입/.test(b)&&/물류비·소모품/.test(b)&&/148,000/.test(b),'매입 표: 기타 매입 148,000 · 물류비·소모품',b.slice(0,300));
  w.switchTab('sum');await sleep(100);const e=tx('sumEtc');
  ok(/매입물류비148,000/.test(e.replace(/\s|1(?=48)/g,''))||(/물류비/.test(e)&&/48,000/.test(e)&&/소모품/.test(e)&&/100,000/.test(e)&&/재작업비/.test(e)&&/매입 기타 합계148,000/.test(e)),'기타 항목별 표: 물류비 48,000·소모품 100,000·재작업비 50,000',e);
  ok(/그중 기타 매입148,000/.test(tx('sumBuy')),'매입 구분: 그중 기타 매입',tx('sumBuy'));
  await w.downloadExcel();await sleep(500);
  const ExcelJS=require('/home/claude/jt/node_modules/exceljs');const wb=new ExcelJS.Workbook();await wb.xlsx.load(Buffer.from(blob));
  const ws=wb.worksheets[0];const cells=[];ws.eachRow(r=>r.eachCell(c=>cells.push(String(c.value&&c.value.result!=null?c.value.result:c.value))));const all=cells.join('|');
  ok(/기타 항목별/.test(all)&&/매입 · 물류비\|1\|48000/.test(all)&&/매출 · 재작업비\|1\|50000/.test(all)&&/그중 기타 매입\|148000/.test(all),'엑셀: 기타 항목별·그중 기타 매입',all.slice(-600));
  ok(ws.getCell('E5').value==='매입금액'&&ws.getCell('M5').value==='매출금액','엑셀 마감대장 열 위치 그대로');
  console.log(n+'개 중 실패 '+bad);process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
