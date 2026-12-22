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
 stock_location:[{id:1,name:'국내',entity:'KOREA'},{id:2,name:'본사',entity:'KOREA'},{id:3,name:'제조팀',entity:'KOREA'}],stock_location_partner:[],
 partners:[{id:10,name:'파라콤',type:'매출처',entity:'KOREA',currency:'KRW'},{id:20,name:'스마트전자(주)',type:'매입처',entity:'KOREA',currency:'KRW'},{id:30,name:'(주)스카이로드',type:'매입처',entity:'KOREA',currency:'KRW'},{id:40,name:'TEXAS INSTRUMENTS',type:'매입처',entity:'KOREA',currency:'USD'}],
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
  else if(m==='PATCH'||m==='DELETE')out=[];
  else if(DB[tb])out=DB[tb];
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const dom=new JSDOM(html,{runScripts:'dangerously',resources:'usable',virtualConsole:new (require('jsdom').VirtualConsole)().on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,200))),pretendToBeVisual:true,url:'https://x.test/trade.html',beforeParse(w){
  w.fetch=fetchStub;w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.t=x=>x;w.SmerpPager={render(){}};
  w.localStorage.setItem('sme_user','배병대');w.localStorage.setItem('sme_auth','1');w.localStorage.setItem('sme_entity','KOREA');
  w.HTMLElement.prototype.scrollIntoView=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':'  → '+String(JSON.stringify(x)).slice(0,300)));};
(async()=>{
  await sleep(1500);
  w.XLSX.writeFile=(wb,fn)=>files.push({fn,wb});
  w.downloadTemplate();w.rcvTemplate();
  const rows=(i,sh)=>w.XLSX.utils.sheet_to_json(files[i].wb.Sheets[sh||files[i].wb.SheetNames[0]],{header:1,defval:''});
  const S=rows(0),P=rows(1);
  ok(S[0][0]==='SMEKR 매출 업로드'&&/^예\)/.test(S[1][0])&&S[2].includes('품목코드')&&S[2].includes('거래구분'),'매출 양식: 1행 제목·2행 예시·3행 항목',S.slice(0,3));
  ok(P[0][0]==='SMEKR 매입 입고리스트'&&/^예\)/.test(P[1][0])&&P[2].includes('담당자')&&P[2][0]==='입고일자','매입 양식: 1행 제목·2행 예시·3행 항목(담당자 추가)',P.slice(0,3));
  ok(rows(0,'작성방법').some(r=>/기타: 재작업비·개발비/.test(r[1])),'작성방법에 기타 항목 목록');
  // ── 매출 업로드: 양식 그대로(제목·예시 포함) + 자료
  const H=S[2],row=o=>H.map(h=>o[h]==null?'':o[h]);
  const sale=[S[0],S[1],H,row({'일자':'2026-12-24','거래처':'파라콤','품목코드':'3000-2046','수량':100}),row({'일자':'2026-12-24','거래처':'파라콤','품목코드':'9001-9','수량':1,'단가':50000,'거래구분':'재작업비'}),
    row({'일자':'2026-12-24','거래처':'파라콤','품목코드':'1000-01','수량':1,'단가':3000000})];
  posts.length=0;alerts.length=0;await w.bulkProcess(sale,'file');await sleep(50);
  const L=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1]),Hd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);
  ok(!alerts.length&&L.length===3,'매출 업로드: 제목·예시 줄 건너뛰고 3줄 등록',alerts);
  ok(L.find(l=>l.item_code==='3000-2046').trade_kind==='일반'&&Hd.some(h=>h.supply_kind==='LG사급'),'부품: 공급구분 비우면 재고조사 공급유형(LG사급)',Hd.map(h=>h.supply_kind));
  ok(L.find(l=>l.item_code==='9001-9').trade_kind==='재작업비'&&L.find(l=>l.item_code==='9001-9').unit_price===50000,'기타 재작업비: 적은 단가 그대로',L);
  ok(L.find(l=>l.item_code==='1000-01').trade_kind==='개발비','품목코드 1000-01 매출 → 개발비 자동',L);
  posts.length=0;alerts.length=0;await w.bulkProcess([H,row({'일자':'2026-12-24','거래처':'파라콤','품목코드':'9001-9','수량':1,'거래구분':'재작업비'}),row({'일자':'2026-12-24','거래처':'파라콤','품목코드':'9001-9','수량':1,'거래구분':'기타'})],'file');
  const eh=w.document.getElementById('errBody')?w.document.getElementById('errBody').textContent:w.document.body.textContent;
  ok(!posts.length&&/기타는 단가\(금액\)를 적어야/.test(eh)&&/기타 항목을 적어 주세요/.test(eh),'기타 단가 없음·「기타」만 적고 자동 없음 → 오류, 저장 안 함',eh.slice(0,200));
  // ── 이카운트 구매 엑셀 (담당자가 준 양식 칸) → 변환
  const EH=['일자','순번','거래처코드','거래처명','담당자','입고창고','거래유형','통화','환율','프로젝트','품목코드','품목명','규격','수량','단가','외화금액','공급가액','부가세','적요','적요1','적요2'];
  const er=o=>EH.map(h=>o[h]==null?'':o[h]);
  const ec=[['매입업로드양식'],EH,er({'일자':'20261224','거래처명':'스마트전자(주)','담당자':'김종길','입고창고':'국내','거래유형':'부가세','품목명':'RC-80TRJ10K0','수량':5000,'단가':1.1,'규격':'7인치 릴','적요':'발주 A1','공급가액':0,'부가세':0}),
    er({'일자':'20261224','거래처명':'TEXAS INSTRUMENTS','담당자':'78150','입고창고':'본사','거래유형':'영세','통화':'USD','환율':1450,'품목코드':'5000-1','수량':1000,'외화금액':145}),
    er({'일자':'20261224','거래처명':'(주)스카이로드','입고창고':'','거래유형':'부가세','품목코드':'1000-200','수량':1,'단가':48000})];
  posts.length=0;alerts.length=0;await w.bulkProcess(ec,'file');await sleep(50);
  const EL=posts.filter(p=>p[0]==='trade_slip_line').flatMap(p=>p[1]),EHd=posts.filter(p=>p[0]==='trade_slip').flatMap(p=>p[1]);
  ok(!alerts.length&&EL.length===3&&EHd.every(h=>h.slip_type==='매입'),'이카운트 구매 3줄 → 매입 전표',alerts.concat(w.document.body.textContent.match(/저장하지 않았습니다[^]{0,300}/)||[]));
  const a=EL.find(l=>l.item_code==='3000-2046')||{};ok(a.memo==='발주 A1'&&a.note==='7인치 릴'&&EHd.find(h=>h.partner_id===20).manager==='김종길','품목명(메이커품번)으로 품목 찾기, 규격·적요 → 비고, 담당자',[a,EHd]);
  const b=EL.find(l=>l.item_code==='5000-1')||{};ok(b.fc_currency==='USD'&&b.fc_price===0.145&&b.unit_price===210.25&&EHd.find(h=>h.partner_id===40).vat_type==='영세','USD 외화금액÷수량 × 환율 → 원화 210.25, 거래유형 영세, 담당자 코드 무시',b);
  const c=EL.find(l=>l.item_code==='1000-200')||{};ok(c.trade_kind==='물류비'&&c.unit_price===48000&&EHd.find(h=>h.partner_id===30).location_id===2,'1000-200 → 물류비 자동, 창고 비우면 본사',[c,EHd.find(h=>h.partner_id===30)]);
  posts.length=0;await w.bulkProcess([EH,er({'일자':'20261224','거래처명':'스마트전자(주)','입고창고':'100','품목코드':'3000-2046','수량':1,'단가':1})],'file');
  ok(!posts.length&&/창고는 이름으로/.test(w.document.body.textContent),'창고 숫자 코드 → 오류');
  // ── 입고리스트 (양식 그대로)
  const PH=P[2],pr=o=>PH.map(h=>o[h]==null?'':o[h]);
  await w.rcvRead([{name:'입고리스트',rows:[P[0],P[1],PH,pr({'입고일자':'2026-12-24','매입처':'스마트전자(주)','창고':'국내','품번':'RC-80TRJ10K0','수량':100}),
    pr({'입고일자':'2026-12-24','매입처':'(주)스카이로드','품번':'1000-200','수량':1,'단가':30000,'담당자':'김종길'}),pr({'입고일자':'2026-12-24','매입처':'(주)스카이로드','품번':'959','수량':1})]}],'x.xlsx');
  const RV=w.eval('RCV').rows;
  ok(RV.length===3&&!RV.some(r=>/^예/.test(r.date)),'입고리스트: 제목·예시 건너뜀',RV.map(r=>r.date));
  ok(RV[0].tk==='일반'&&RV[0].std===1.1&&!RV[0].er.length,'부품: 단가표 비교 그대로',RV[0]);
  ok(RV[1].tk==='물류비'&&RV[1].etc&&RV[1].wh==='본사'&&RV[1].std==null&&!RV[1].er.length&&RV[1].mgr==='김종길','기타 물류비: 단가표 비교 없음·본사·담당자',RV[1]);
  ok(RV[2].er.some(e=>/기타는 단가/.test(e)),'기타인데 단가 없음 → 오류',RV[2].er);
  // ── 전표 화면: 품목 입력 → 기타 자동 체크
  w.openNewSlip('매입');await sleep(50);
  const inp=w.document.querySelector('#tLines input[data-f="item_code"]');inp.value='1000-200';inp.dispatchEvent(new w.Event('change'));await sleep(100);
  const cb=w.document.querySelector('#tLines input[data-etc]'),sel=w.document.querySelector('#tLines select[data-f="trade_kind"]');
  ok(cb.checked&&sel.value==='물류비'&&[...sel.options].every(o=>['샘플(무상)','샘플(유상)','물류비','소모품'].includes(o.value)),'전표: 1000-200 → 기타 체크·물류비, 목록은 기타 항목만',[cb.checked,sel.value,[...sel.options].map(o=>o.value)]);
  cb.checked=false;cb.dispatchEvent(new w.Event('change'));await sleep(100);
  const sel2=w.document.querySelector('#tLines select[data-f="trade_kind"]');
  ok(!w.document.querySelector('#tLines input[data-etc]').checked&&sel2.value==='일반'&&[...sel2.options].map(o=>o.value).join()==='일반,반품','기타 해제 → 부품(일반·반품)',[...sel2.options].map(o=>o.value));
  const inp2=w.document.querySelector('#tLines input[data-f="item_code"]');inp2.value='1000-200';inp2.dispatchEvent(new w.Event('change'));await sleep(100);
  ok(w.document.querySelector('#tLines select[data-f="trade_kind"]').value==='일반','직접 해제한 줄은 다시 자동으로 바뀌지 않음');
  w.switchTab('set');await sleep(100);ok(/자동 선택 품목코드/.test(w.document.getElementById('tkTbl').innerHTML)&&w.document.getElementById('tkTbl').innerHTML.includes('1000-01, 1000-200, 959'),'기준정보 거래구분: 부품/기타·자동 품목코드 칸');
  // ── V20261222-03 붙여넣기·자동 줄·메이커
  w.openNewSlip('매출');await sleep(80);
  const pv=t=>{w.document.getElementById('pasteTxt').value=t;w.previewPaste();return w.document.getElementById('pastePrev').textContent;};
  let tx=pv('3000-2046\t10\t\nTPS54\t20\t\nEAC1\t30\t5\nZZZ\t1\t');
  ok(/찾은 품목 3줄/.test(tx)&&/못 넣는 줄 1줄/.test(tx)&&/품목을 찾을 수 없음/.test(tx)&&!w.document.getElementById('pasteAdd').hidden,'3열: ERP·메이커품번·LG품번 찾기, 없는 품번 표시',tx.slice(0,200));
  w.applyPaste();await sleep(150);
  ok(w.eval('curLines').filter(l=>l.item_code).map(l=>l.item_code+':'+l.qty).join()==='3000-2046:10,5000-1:20,7000-1:30'&&!w.eval('curLines').slice(-1)[0].item_code,'추가 후 끝에 빈 줄',w.eval('curLines').map(l=>l.item_code));
  ok(w.eval('curLines')[2].unit_price===5,'붙여넣은 단가 그대로');
  w.openNewSlip('매출');await sleep(80);
  tx=pv('업체 요청 리스트\n예) 품번\nNo\tMAKER\tPart No\tQTY\tRemark\n1\tMURATA\tCAP-1\t500\t긴급\n2\t\tCAP-1\t1\t');
  ok(/제목줄을 보고/.test(tx)&&/7000-2/.test(tx)&&/여러 개에 걸림/.test(tx),'제목줄(고객 양식): 순서 달라도 읽고, 메이커로 좁힘 / 메이커 없으면 여러 개 알림',tx.slice(0,300));
  w.applyPaste();await sleep(150);const L2=w.eval('curLines').filter(l=>l.item_code);
  ok(L2.length===1&&L2[0].item_code==='7000-2'&&L2[0].memo==='긴급','고객 양식 비고 → 참고',L2);
  w.pasteExample(0);ok(/찾은 품목 3줄/.test(pv(w.document.getElementById('pasteTxt').value)),'예시 넣기 3열 → 3줄 찾음');
  w.pasteBackToInput();w.pasteExample(1);ok(/제목줄을 보고/.test(pv(w.document.getElementById('pasteTxt').value))&&/찾은 품목 3줄/.test(w.document.getElementById('pastePrev').textContent),'예시 넣기 제목줄 포함 → 3줄 찾음');
  w.openNewSlip('매출');await sleep(80);
  let it=w.document.querySelector('#tLines input[data-f="item_code"]');it.value='CAP-1';it.dispatchEvent(new w.Event('change'));await sleep(120);
  ok(w.eval('curLines').length===1,'품목을 못 찾으면 새 줄 안 생김');
  it=w.document.querySelector('#tLines input[data-f="item_code"]');it.value='EAC1';it.dispatchEvent(new w.Event('change'));await sleep(150);
  ok(w.eval('curLines').length===2&&w.document.activeElement===w.document.querySelector('#tLines input[data-i="1"][data-f="item_code"]'),'1번 줄 입력 → 2번 줄 자동 생성·커서 이동',w.eval('curLines').length);
  it=w.document.querySelector('#tLines input[data-i="0"][data-f="item_code"]');it.value='TPS54';it.dispatchEvent(new w.Event('change'));await sleep(150);
  ok(w.eval('curLines').length===2,'위 줄을 고칠 때는 줄 추가 안 함');
  const th=[...w.document.querySelectorAll('#tLines th')].map(x=>x.textContent);const td=w.document.querySelector('#tLines tbody tr').children[4].textContent;
  ok(th.includes('메이커')&&!th.includes('브랜드')&&td==='TI','전표 줄 「메이커」 칸',[th,td]);
  it=w.document.querySelector('#tLines input[data-i="1"][data-f="item_code"]');it.value='EAC1';it.dispatchEvent(new w.Event('change'));await sleep(150);
  ok(w.document.querySelectorAll('#tLines tbody tr')[1].children[4].textContent==='SAMWHA','메이커는 동일메이커 표준명(samwha → SAMWHA)');
  console.log(n+'개 중 실패 '+bad);process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
