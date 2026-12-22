const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
let html=fs.readFileSync('/home/claude/smekorea-platform/master.html','utf8').replace(/<script src="[^"]*"[^>]*><\/script>/g,'').replace('const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);','var sb = window.__sb;');
const D={stock_zone_rule:[{id:1,maker_scope:'SMART',order_label:'세영',warehouse:'세영',valid_from:'2026-12-21',partner_ids:[]},{id:2,maker_scope:'SMART',order_label:'국내',warehouse:'국내',valid_from:'2026-12-21'},{id:3,maker_scope:'OTHER',warehouse:'본사',valid_from:'2026-12-21'}],
 stock_location:[{id:1,name:'국내',manager_emp:6},{id:2,name:'세영',manager_emp:null},{id:8,name:'본사',manager_emp:null}],employees:[{emp_no:6,name:'배병대',dept:'구매영업2팀'},{emp_no:11,name:'김종길',dept:'구매영업1팀'}],partners:[]};
const ups=[];
function q(tb){const o={_tb:tb,select(){return o},eq(){return o},order(){return o},range(){return Promise.resolve({data:D[tb]})},update(b){ups.push([tb,b]);return {eq:(k,v)=>Promise.resolve({error:null,v})}},then(r){return Promise.resolve({data:D[tb]}).then(r)}};return o;}
const w=new JSDOM(html,{runScripts:'dangerously',url:'https://x.test/master.html',virtualConsole:new VirtualConsole(),beforeParse(w){w.__sb={from:t=>q(t),rpc:async()=>({data:true}),auth:{getSession:async()=>({data:{}}),onAuthStateChange(){} }};w.alert=()=>{};w.localStorage.setItem('sme_auth','1');}}).window;
(async()=>{await new Promise(r=>setTimeout(r,500));
 
 await w.loadZone();await new Promise(r=>setTimeout(r,100));
 const rows=[...w.document.querySelectorAll('#zone-tbody tr')].map(tr=>[...tr.children].map(td=>{const s=td.querySelector('select');return s?'SEL:'+s.options[s.selectedIndex].text:td.textContent.trim()}));
 console.log(JSON.stringify(rows.map(r=>[r[3],r[8]])), w.document.querySelectorAll('#zone-table thead th').length);
 await w.saveWhm(2,'11');console.log(JSON.stringify(ups), w.document.querySelector('.whm-sel[data-loc="2"]').value);
})();
