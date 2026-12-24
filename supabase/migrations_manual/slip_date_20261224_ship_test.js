const fs=require('fs'),{JSDOM,VirtualConsole}=require('/home/claude/jt/node_modules/jsdom');const R='/home/claude/smekorea-platform/';
let html=fs.readFileSync(R+'shipment.html','utf8').replace(/<script src="[^"]*"[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
let SLIPS=[];const PATCH=[];const KIND={'A-1':'LG사급','A-2':'직거래'},posts=[],alerts=[];let conf=true,confs=[];
async function f(url,o={}){const u=decodeURIComponent(String(url).split('/rest/v1/')[1]||''),tb=u.split('?')[0],m=o.method||'GET';let out=[];
 if(tb==='rpc/item_supply_kinds')out=JSON.parse(o.body).p_items.filter(c=>KIND[c]).map(c=>({item_code:c,kind:KIND[c]}));
 else if(m==='POST'){const b=JSON.parse(o.body);out=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:100+i}));posts.push([tb,out]);}
 else if(m==='PATCH'){PATCH.push([u,JSON.parse(o.body)]);out=[];}
 else if(tb==='trade_slip')out=SLIPS;
 else if(tb==='partners')out=['협력사A','협력사B'].map((name,i)=>({id:i+1,name,type:'매출처',entity:'KOREA',is_active:true}));
 return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,160)));
const w=new JSDOM(html,{runScripts:'dangerously',virtualConsole:vc,pretendToBeVisual:true,url:'https://x.test/shipment.html',beforeParse(w){w.fetch=f;w.alert=m=>alerts.push(String(m));w.confirm=m=>{confs.push(m);return conf;};w.localStorage.setItem('sme_user','담당자B');}}).window;
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':' → '+JSON.stringify(x)));};const E=x=>w.eval(x),$=i=>w.document.getElementById(i);
setTimeout(async()=>{
 E("openInputModal()");const sd=$('inShipDate'),sl=$('inSlipDate');ok(sl.value===sd.value&&$('inSlipWhyBox').style.display==='none','기본 = 출하일');
 sd.value='2026-12-24';E("slipDateSync('in')");ok(sl.value==='2026-12-24','출하일을 바꾸면 전표일도 따라감');
 sl.value='2027-01-04';E("slipDateUI('in')");ok($('inSlipWhyBox').style.display===''&&/LG사급/.test($('inSlipNote').textContent),'다른 날짜면 사유 칸');
 alerts.length=0;ok(E("slipDateRead('in')")===null&&/사유/.test(alerts[0]),'사유 필수');$('inSlipWhy').value='협의';ok(JSON.stringify(E("slipDateRead('in')"))==='{"slip_date":"2027-01-04","slip_date_reason":"협의"}','저장 값');
 sd.value='2026-12-26';E("slipDateSync('in')");ok(sl.value==='2027-01-04','따로 고른 전표일은 유지');sl.value='2026-12-20';alerts.length=0;ok(E("slipDateRead('in')")===null&&/빠를 수 없/.test(alerts[0]),'출하일보다 빠르면 막음');sl.value='2027-03-02';alerts.length=0;ok(E("slipDateRead('in')")===null&&/두 달/.test(alerts[0]),'두 달 뒤 말일 넘으면 막음');
 sl.value='2026-12-26';ok(E("slipDateRead('in')").slip_date===null,'같은 날이면 비움');
 // 수정: 확정 전표가 있으면 막음
 E("allData=[{id:5,ship_date:'2026-12-24',slip_date:null,customer:'협력사A',manager:'담당자B',input_by:'구매영업2팀'}];customerMasterNames=['협력사A','협력사B'];openEditModal(5)");$('editBy').value='담당자B';$('editReason').value='날짜';$('editSlipDate').value='2027-01-04';$('editSlipWhy').value='협의';
 SLIPS=[{slip_no:'SK-1',supply_kind:'직거래'}];alerts.length=0;await E('saveEdit()');ok(/전표일 변경/.test(alerts[0]||'')&&!PATCH.length,'확정 전표가 있으면 안내하고 막음',alerts);
 SLIPS=[];await E('saveEdit()');ok(PATCH.length===2&&PATCH[0][1].slip_date==='2027-01-04'&&/^trade_slip\?/.test(PATCH[1][0])&&/작성중/.test(PATCH[1][0])&&PATCH[1][1].slip_date==='2027-01-04','확정 전이면 출하지시와 작성중 전표 함께 변경',PATCH);
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
},900);
