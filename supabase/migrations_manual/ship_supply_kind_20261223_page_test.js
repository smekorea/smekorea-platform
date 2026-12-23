const fs=require('fs'),{JSDOM,VirtualConsole}=require('/home/claude/jt/node_modules/jsdom');const R='/home/claude/smekorea-platform/';
let html=fs.readFileSync(R+'shipment.html','utf8').replace(/<script src="[^"]*"[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
const KIND={'A-1':'LG사급','A-2':'직거래'},posts=[],alerts=[];let conf=true,confs=[];
async function f(url,o={}){const u=decodeURIComponent(String(url).split('/rest/v1/')[1]||''),tb=u.split('?')[0],m=o.method||'GET';let out=[];
 if(tb==='rpc/item_supply_kinds')out=JSON.parse(o.body).p_items.filter(c=>KIND[c]).map(c=>({item_code:c,kind:KIND[c]}));
 else if(m==='POST'){const b=JSON.parse(o.body);out=(Array.isArray(b)?b:[b]).map((x,i)=>({...x,id:100+i}));posts.push([tb,out]);}
 else if(tb==='partners')out=['LG전자 주식회사','(주)동진전자','(주)테크노전자','(주)테크노전자제2공장','주식회사 세영테크놀러지'].map((name,i)=>({id:i+1,name,type:'매출처',entity:'KOREA',is_active:true}));
 return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(out),json:async()=>out};}
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSERR',String(e.message).slice(0,160)));
const w=new JSDOM(html,{runScripts:'dangerously',virtualConsole:vc,pretendToBeVisual:true,url:'https://x.test/shipment.html',beforeParse(w){w.fetch=f;w.alert=m=>alerts.push(String(m));w.confirm=m=>{confs.push(m);return conf;};w.localStorage.setItem('sme_user','김종길');}}).window;
let n=0,bad=0;const ok=(c,t,x)=>{n++;if(!c)bad++;console.log((c?'OK ':'NG ')+t+(c?'':' → '+JSON.stringify(x)));};const E=x=>w.eval(x),$=i=>w.document.getElementById(i);
setTimeout(async()=>{
 E("customerMasterNames=['LG전자 주식회사','(주)동진전자','(주)테크노전자','(주)테크노전자제2공장','주식회사 세영테크놀러지']");
 $('inCustomer').value='주식회사 세영테크놀러지';
 const items=[{item_code:'A-1',qty_required:100,maker:'TI'},{item_code:'A-2',qty_required:10,maker:'X'},{item_code:'N-1',qty_required:5,maker:'SMART'},{item_code:'N-2',qty_required:7,maker:'NEW'}];
 w.__i=items;const r=await E('attachSupplyKind(__i,false)');ok(r.map(x=>x.supply_kind).join()==='LG사급,직거래,직거래,','자동 구분: 재고조사·SMART·모르면 빈칸',r);
 E("pendingLotPreview={enriched:__i.map(x=>Object.assign({check_type:'manual',description:'d'},x)),warnings:[],customer:'',slipNo:'',amount:null,dupSchedules:[]};renderLotPreview()");
 let t=$('lotPreviewArea').textContent;ok(/LG사급 1품목.*마감처 LG전자 \(수량만\)/.test(t)&&/직거래 2품목/.test(t)&&/확인 필요 1품목/.test(t),'납품처 → 마감처 안내',t.slice(0,300));
 E('confirmLotPreview()');ok(alerts.length===1&&E('parsedLotItems')===null,'고르지 않으면 등록 진행 막음',alerts);
 E("skSet('new',3,'LG사급')");E('confirmLotPreview()');ok(E('parsedLotItems').length===4&&E('parsedLotItems[3].supply_kind')==='LG사급','고르면 진행');
 ok(E("lgDestPartner('동진전자')")==='(주)동진전자'&&E("lgDestPartner('테크노전자제2공장')")==='(주)테크노전자제2공장'&&E("lgDestPartner('테크노전자')")==='(주)테크노전자'&&E("lgDestPartner('창원1공장')")==='','LG 도착지 → 협력사 찾기');
 $('inCustomer').value='LG전자 주식회사';w.__p={items:[{}],warnings:[],customer:'LG전자 주식회사',extraCategory:'동진전자'};ok(E("applyLgDest(__p,true,'inCustomer')")===true&&$('inCustomer').value==='(주)동진전자'&&w.__p.extraCategory==='','도착지가 협력사면 납품처 변경');
 conf=false;$('inCustomer').value='LG전자 주식회사';w.__p={items:[{}],warnings:[],customer:'LG전자 주식회사',extraCategory:'동진전자'};ok(E("applyLgDest(__p,true,'inCustomer')")===false&&$('inCustomer').value==='LG전자 주식회사'&&w.__p.warnings.length===1,'취소하면 LG전자 직납 유지');conf=true;
 // 저장
 console.log(n+'건 중 실패 '+bad);process.exit(bad?1:0);
},900);
