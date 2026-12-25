/* ══════════════════════════════════════════════════════════════
   smerp-guide.js v1.2 (2026-12-25) — 사용 가이드 창 (전 화면 공통)
   사용: <script src="smerp-guide.js?v=1" data-screen="trade" defer></script>  (mfg 폴더는 ../smerp-guide.js)
         배지 자리: <span data-guide-slot></span>          → 그 화면에 가이드가 있을 때만 GUIDE 배지가 나옴
         특정 가이드 열기: SMERP_GUIDE.open('trade','sale-lot')
         메인(index.html): data-screen="*" → 가이드가 있는 메뉴 이름 옆에 배지
   내용: DB smerp_guide (화면 조회 권한이 있는 사람만 읽음), 수정은 권한 guide(u), 고칠 때마다 smerp_guide_log 에 이력
   단계: {t:'o|b|q' 모양, n:이름(줄바꿈 \n), d:설명 한 줄, w:위치, c:주의, v:[{i:조건, d:할 일, to:되돌아갈 단계 번호 | '가이드 slug', r:1=고쳐야 함}]}
   한 장 흐름도: steps=[{t:'map', vb:'0 0 1400 640', nodes:[{x,y,w,h, sh:'rect|round|pill|dia', c:'btn|out|wait|', no:번호, n:이름, s:설명, to:'가이드 slug'}], links:[{d:경로, w:1=주황}],
     labels:[{x,y,n,w}], head:[표 제목], rows:[[칸…]], notes:[{h,d}]}] — 위치는 DB에서, 글자는 수정 화면에서 고침 (V20261224-03)
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
const me=document.currentScript,SCR=(me&&me.getAttribute('data-screen'))||'';
const URL0='https://muxuhrbsbrstmrrvlupw.supabase.co/rest/v1/',KEY='sb_publishable_RYvQTDoDvwTuVPezpIeotg_EDSd9Wbb';
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),NL=v=>E(v).replace(/\n/g,'<br>');
async function api(p,o){const r=await fetch(URL0+p,Object.assign({headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'}},o));
  const x=await r.text();if(!r.ok){let m=x;try{m=JSON.parse(x).message||x;}catch(e){}throw new Error(m);}return x?JSON.parse(x):null;}
const canEdit=()=>!!(window.SMERP_AUTH&&SMERP_AUTH.personal&&SMERP_AUTH.can('u','guide'));
let W=null,G=[],cur=0,scr='',scrName='',ed=null,ro=null;

function css(){if(document.getElementById('sgCss'))return;const s=document.createElement('style');s.id='sgCss';s.textContent=`
.sg-bd{position:relative;display:inline-flex;align-items:center;justify-content:center;height:17px;min-height:17px!important;padding:0 5px;border:0;border-radius:9px;background:#E5E7EB;color:#4B5563;font:700 9px/1 'Noto Sans KR',sans-serif;letter-spacing:.2px;cursor:pointer;flex:none}.sg-bd::after{content:'';position:absolute;inset:-6px -4px}
.sg-bd:hover{background:#D1D5DB;color:#1F2937}.sg-bd:focus-visible{outline:2px solid #1a56db;outline-offset:2px}.m-name .sg-bd{margin-left:8px;vertical-align:middle}
.sg{border:0;padding:0;width:min(1060px,calc(100vw - 20px));max-height:calc(100vh - 24px);margin:auto;color:#111827;background:#fff;border-radius:4px;overflow:hidden;font:15px/1.55 'Noto Sans KR',sans-serif}
.sg[open]{display:flex;flex-direction:column}.sg::backdrop{background:#0f1b30a6}.sg *{box-sizing:border-box;min-width:0}.sg p,.sg-c,.sg-d{margin:0;text-align:left}
.sg button{font:inherit;color:inherit;border:1px solid #c7cfdc;background:#fff;border-radius:3px;cursor:pointer;min-height:36px;padding:0 12px}.sg button:hover{border-color:#1B3A6B}.sg button.sg-on,.sg button.sg-p{background:#1B3A6B;border-color:#1B3A6B;color:#fff;font-weight:700}
.sg-top{background:#1B3A6B;color:#fff;display:flex;align-items:center;padding:5px 8px 5px 18px;flex:none}.sg-top b{font-size:17px;flex:1}.sg-top button,.sg-top button:hover{background:none;border:0;color:#fff;font-size:24px;width:44px;height:42px;padding:0}
.sg-b{overflow:auto;padding:14px 18px 18px}.sg-pick{display:flex;flex-wrap:wrap;gap:6px}.sg .sg-su{margin:14px 0 8px;font-size:16px;font-weight:500}
.sg-g{position:relative;border:1px solid #c7cfdc;border-top:2px solid #1B3A6B}
.sg-r{display:grid;grid-template-columns:196px 40px minmax(0,1fr) minmax(0,.95fr)}.sg-r>div{padding:11px 0}.sg-r>.sg-d{padding:11px 16px;border-left:1px solid #c7cfdc;display:flex;flex-direction:column;justify-content:center}
.sg-r+.sg-r>.sg-d{border-top:1px solid #e6eaf1}.sg-r.sg-th{background:#e4ebf6;font-weight:700;text-align:center;border-bottom:1px solid #c7cfdc}.sg-r.sg-th>div,.sg-r.sg-th>.sg-d{text-align:center;padding:7px;display:block}
.sg-f{display:grid;place-items:center}.sg-r>.sg-v{padding-right:16px;display:grid;gap:8px;align-content:center}
.sg-x{position:relative;z-index:1;width:156px;min-height:42px;padding:6px 8px;display:grid;place-items:center;text-align:center;border:1.5px solid #1B3A6B;background:#fff;font-weight:700;font-size:14px;line-height:1.3}
.sg-x.sg-o{border-radius:24px;background:#e4ebf6}.sg-x.sg-q{border:0;background:none;min-height:70px;padding:12px 24px;font-weight:500}.sg-x.sg-q svg{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.sg-c{position:relative;z-index:1;border:1px solid #d9b45c;background:#fffaf0;padding:6px 11px;font-size:14px;line-height:1.45}.sg-c b{color:#8A5A00}.sg-c.sg-red{border-color:#dc9a95;background:#fdf4f3}.sg-c.sg-red b,.sg-c i{color:#B3261E;font-style:normal}
.sg-c button{min-height:30px;padding:0 9px;margin-top:3px;font-size:13px;color:#1B3A6B;border-color:#1B3A6B;display:block}
.sg-d small{font-size:13px;color:#1B3A6B}.sg-d em{font-style:normal;color:#B3261E;font-size:14px;font-weight:500}
.sg-g>svg{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}
.sg-ft{font-size:13px;color:#4b5568;margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}.sg-ft span:first-child{flex:1 1 260px}
.sg-e label{font-size:13px;color:#4b5568;display:grid;gap:2px}.sg-e input,.sg-e select,.sg-e textarea{font:14px 'Noto Sans KR',sans-serif;color:#111827;border:1px solid #b9c4d6;border-radius:3px;padding:6px 8px;width:100%;background:#fff}
.sg-e .sg-st{border:1px solid #c7cfdc;padding:10px 12px;margin-top:10px;display:grid;grid-template-columns:120px 1fr 1.6fr 1fr;gap:8px}.sg-e .sg-st>.sg-hd,.sg-e .sg-st>.sg-w{grid-column:1/-1;display:flex;gap:6px;align-items:center}.sg-e .sg-st>.sg-hd b{flex:1}
.sg-e .sg-br{grid-column:1/-1;display:grid;grid-template-columns:1fr 1.7fr 1.1fr auto auto;gap:6px;align-items:center;background:#fffaf0;padding:6px}.sg-e .sg-br label{display:flex;align-items:center;gap:4px;white-space:nowrap}.sg-e .sg-br input[type=checkbox]{width:18px}

.sg.sg-wide{width:min(1420px,calc(100vw - 20px))}.sg-map{overflow-x:auto;border:1px solid #c7cfdc;border-top:2px solid #1B3A6B;padding:8px}.sg-map svg{display:block;width:100%;min-width:1000px;height:auto;font-family:'Noto Sans KR',sans-serif}.sg-map [data-g]{cursor:pointer}.sg-map [data-g]:hover .sg-nb{stroke-width:3.5}.sg-map [data-g]:focus{outline:none}.sg-map [data-g]:focus-visible .sg-nb{stroke:#1a56db;stroke-width:4}
.sg-mt{overflow-x:auto;margin-top:12px}.sg-mt table{min-width:900px}.sg-mt td:first-child{text-align:center;font-weight:700;color:#1B3A6B}.sg-mt td:nth-child(2){font-weight:700}.sg-mt td.sg-n:not(:first-child){text-align:right;white-space:nowrap}
.sg-nt{margin:12px 0 0;display:grid;grid-template-columns:130px minmax(0,1fr);gap:5px 12px;font-size:14px}.sg-nt dt{font-weight:700;color:#1B3A6B}.sg-nt dd{margin:0}
.sg-e .sg-me{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px;margin:6px 0 14px}.sg-e .sg-me>div{border:1px solid #c7cfdc;padding:8px;display:grid;gap:5px}
.sg-t{border-collapse:collapse;width:100%;font-size:14px}.sg-t th,.sg-t td{border:1px solid #c7cfdc;padding:6px 9px;color:#111827}.sg-t th{background:#eef2f8}
@media(max-width:760px){.sg-b{padding:12px 10px 18px}.sg-r{grid-template-columns:118px 24px minmax(0,1fr)}.sg-r>.sg-d{grid-column:3;border-left:0;padding:0 10px 12px 0;font-size:14px}.sg-r+.sg-r>.sg-d{border-top:0}.sg-r.sg-th{display:none}.sg-r>.sg-f,.sg-r>.sg-m{grid-row:1/3}.sg-r>.sg-v{padding-right:10px}.sg-r>.sg-v:empty{padding:6px 0}.sg-x{width:104px;font-size:13px}.sg-x.sg-q{padding:12px 14px}.sg-e .sg-st,.sg-e .sg-br{grid-template-columns:minmax(0,1fr)}}
`;document.head.appendChild(s);}

const DIA='<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 1 99 50 50 99 1 50Z" fill="#fff" stroke="#1B3A6B" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>';
// 한 장 흐름도
const MAPC={btn:['#1B3A6B','#1B3A6B','#fff'],out:['#e4ebf6','#1B3A6B','#111827'],wait:['#fff4d6','#8A5A00','#111827']};
const isMap=g=>!!(g&&g.steps&&g.steps[0]&&g.steps[0].t==='map');
function mapHtml(m){const N=v=>+v||0,tx=(x,y,t,z,b,c,a)=>`<text x="${x}" y="${y}" text-anchor="${a||'middle'}" font-size="${z}" font-weight="${b?700:400}" fill="${c}">${E(t)}</text>`;
  const node=q=>{const x=N(q.x),y=N(q.y),w=N(q.w),h=N(q.h),c=MAPC[q.c]||['#fff','#1B3A6B','#111827'],ns=String(q.n||'').split('\n'),H=ns.length*22+(q.s?20:0);let ty=y-H/2+17;
    const at=`class="sg-nb" fill="${c[0]}" stroke="${c[1]}" stroke-width="1.8"`,sh=q.sh==='dia'?`<path ${at} d="M${x} ${y-h/2}L${x+w/2} ${y}L${x} ${y+h/2}L${x-w/2} ${y}Z"/>`:`<rect ${at} x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx="${q.sh==='pill'?h/2:q.sh==='round'?8:0}"/>`;
    const li=q.to?G.findIndex(g=>g.slug===q.to):-1,t=ns.map(v=>{const o=tx(x,ty,v,18,1,c[2]);ty+=22;return o;}).join('')+(q.s?tx(x,ty-1,q.s,14.5,0,c[2]):'');
    const no=q.no?`<circle cx="${x-w/2+4}" cy="${y-h/2+2}" r="15" fill="#1B3A6B" stroke="#fff" stroke-width="2"/>`+tx(x-w/2+4,y-h/2+8,q.no,16,1,'#fff'):'';
    return `<g ${li>=0?`data-g="go" data-i="${li}" role="button" tabindex="0" aria-label="${one(q.n)} — ${E(G[li].name)} 가이드 열기"><title>${E(G[li].name)} 가이드</title>`:'>'}${sh}${t}${no}</g>`;};
  const mk=(i,k)=>`<marker id="${i}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8Z" fill="${k}"/></marker>`;
  return `<div class="sg-map no-i18n"><svg viewBox="${E(m.vb||'0 0 1400 640')}" role="group" aria-label="흐름도"><defs>${mk('sgM','#1B3A6B')}${mk('sgN','#8A5A00')}</defs>${(m.links||[]).map(l=>`<path d="${E(l.d)}" fill="none" stroke="${l.w?'#8A5A00':'#1B3A6B'}" stroke-width="1.8" ${l.w?'stroke-dasharray="5 4"':''} marker-end="url(#${l.w?'sgN':'sgM'})"/>`).join('')}${(m.nodes||[]).map(node).join('')}${(m.labels||[]).map(l=>tx(N(l.x),N(l.y),l.n,16,1,l.w?'#8A5A00':'#1B3A6B')).join('')}</svg></div>`
   +((m.rows||[]).length?`<div class="sg-mt no-i18n"><table class="sg-t" data-mobile="scroll"><thead><tr>${(m.head||[]).map(h=>`<th>${E(h)}</th>`).join('')}</tr></thead><tbody>${m.rows.map(w=>`<tr>${w.map(c=>`<td class="${/^[−-]?[\d,]+$|^없음$|^변동 없음$/.test(c)?'sg-n':''}">${E(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'')
   +((m.notes||[]).length?`<dl class="sg-nt no-i18n">${m.notes.map(n=>`<dt>${E(n.h)}</dt><dd>${E(n.d)}</dd>`).join('')}</dl>`:'');}
const one=v=>E(String(v||'').replace(/\n/g,' '));
function shell(){css();if(W&&W.isConnected)return;W=document.createElement('dialog');W.className='sg';W.setAttribute('data-perm','v');
  W.innerHTML='<div class="sg-top"><b></b><button type="button" data-g="x" data-perm="v" aria-label="닫기">×</button></div><div class="sg-b"></div>';document.body.appendChild(W);
  W.addEventListener('click',onClick);W.addEventListener('cancel',e=>{if(ed&&!leave())e.preventDefault();else ed=null;});
  W.addEventListener('keydown',e=>{const g=e.target.closest&&e.target.closest('g[data-g]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();cur=+g.dataset.i;draw();body().scrollTop=0;}});
  ['keydown','input','change'].forEach(t=>W.addEventListener(t,e=>e.stopPropagation()));   // 뒤 화면의 단축키·입력 처리와 섞이지 않게
  ro=new ResizeObserver(lines);}
const leave=()=>!ed||confirm('저장하지 않은 내용이 있습니다. 닫을까요?');
const body=()=>W.querySelector('.sg-b');
async function load(s){const r=await api('smerp_guide?select=*&is_active=is.true&screen=eq.'+encodeURIComponent(s)+'&order=sort_no,id');return Array.isArray(r)?r:[];}
async function open(s,slug){shell();ed=null;scr=s||SCR;W.querySelector('.sg-top b').textContent='사용 가이드';W.classList.remove('sg-wide');body().innerHTML='<p>불러오는 중…</p>';if(!W.open)W.showModal();
  try{G=await load(scr);}catch(e){body().innerHTML='<p>가이드를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</p>';return;}
  cur=Math.max(0,G.findIndex(x=>x.slug===slug));draw();}
function draw(){if(!G.length){body().innerHTML='<p>등록된 가이드가 없습니다.</p>'+(canEdit()?'<p><button type="button" class="sg-p" data-g="new" data-perm="v">새 가이드</button></p>':'');return;}
  const g=G[cur],st=g.steps||[];scrName=g.screen_name||scrName;
  W.querySelector('.sg-top b').textContent=(g.screen_name?g.screen_name+' ':'')+'가이드';
  const map=isMap(g);W.classList.toggle('sg-wide',map);
  body().innerHTML=`<div class="sg-pick no-i18n">${G.map((x,i)=>`<button type="button" data-g="go" data-i="${i}" data-perm="v" class="${i===cur?'sg-on':''}">${E(x.name)}</button>`).join('')}</div><p class="sg-su no-i18n">${E(g.summary)}</p>
  ${map?mapHtml(st[0]):`<div class="sg-g"><svg aria-hidden="true"></svg><div class="sg-r sg-th"><div>기본 흐름</div><div></div><div>이럴 때는</div><div class="sg-d">설명</div></div>${st.map((s,i)=>`<div class="sg-r no-i18n"><div class="sg-f"><div class="sg-x ${s.t==='q'?'sg-q':s.t==='o'?'sg-o':''}">${s.t==='q'?DIA:''}<span>${NL(s.n)}</span></div></div><div class="sg-m"></div><div class="sg-v">${(s.v||[]).map(v=>{const bk=typeof v.to==='number'&&st[v.to],lk=typeof v.to==='string'?G.findIndex(x=>x.slug===v.to):-1;
    return`<div class="sg-c ${v.r?'sg-red':''}" data-f="${i}" ${bk?`data-b="${v.to}"`:''}><b>${E(v.i)}</b> ${E(v.d)}${bk?` <i>↩ ${one(st[v.to].n)}</i>`:''}${lk>=0?`<button type="button" data-g="go" data-i="${lk}" data-perm="v">${E(G[lk].name)} 가이드 →</button>`:''}</div>`;}).join('')}</div><div class="sg-d"><span>${E(s.d)}</span>${s.c?`<em>${E(s.c)}</em>`:''}${s.w?`<small>${E(s.w)}</small>`:''}</div></div>`).join('')}</div>`}
  <div class="sg-ft"><span>Rev ${g.rev} · ${E(String(g.updated_at||'').slice(0,10))}</span><button type="button" data-g="hist" data-perm="v">변경 이력</button>${canEdit()?'<button type="button" data-g="edit" data-perm="v">수정</button><button type="button" data-g="new" data-perm="v">새 가이드</button>':''}</div>`;
  ro.disconnect();if(!map){ro.observe(body().querySelector('.sg-g'));lines();}}
function lines(){const o=W&&W.querySelector('.sg-g'),v=o&&o.querySelector(':scope>svg');if(!v)return;const O=o.getBoundingClientRect(),R=e=>{const q=e.getBoundingClientRect();return{x:q.left-O.left+q.width/2,l:q.left-O.left,r:q.right-O.left,t:q.top-O.top,b:q.bottom-O.top,m:q.top-O.top+q.height/2};};
  v.setAttribute('width',O.width);v.setAttribute('height',O.height);const B=[...o.querySelectorAll('.sg-x')].map(R);
  const mk=(i,k)=>`<marker id="${i}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8Z" fill="${k}"/></marker>`,L=(d,k,m,s)=>`<path d="${d}" fill="none" stroke="${k}" stroke-width="1.5" ${s?'stroke-dasharray="4 3"':''} marker-end="url(#${m})"/>`;
  let h=`<defs>${mk('sgA','#1B3A6B')}${mk('sgB','#B98A22')}${mk('sgC','#B3261E')}</defs>`;
  B.forEach((p,i)=>{if(B[i+1])h+=L(`M${p.x} ${p.b}V${B[i+1].t-1}`,'#1B3A6B','sgA');});
  o.querySelectorAll('.sg-c').forEach(e=>{const q=R(e),p=B[+e.dataset.f],red=e.classList.contains('sg-red'),x=(p.r+q.l)/2-3;h+=L(`M${p.r} ${p.m}H${x}V${q.m}H${q.l-1}`,red?'#B3261E':'#B98A22',red?'sgC':'sgB');
    if(e.dataset.b!=null&&e.dataset.b!==e.dataset.f){const k=B[+e.dataset.b];h+=L(`M${q.l} ${q.b-7}H${(p.r+q.l)/2+6}V${k.b-8}H${k.r+1}`,'#B3261E','sgC',1);}});
  v.innerHTML=h;}

/* ── 수정 ── */
const clone=x=>JSON.parse(JSON.stringify(x));
function mapEd(){const m=ed.steps[0],I=(p,v,x)=>`<input data-m="${p}" maxlength="${x||60}" value="${E(v)}">`;
  body().innerHTML=`<div class="sg-e"><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:8px"><label>가이드 이름<input data-h="name" maxlength="30" value="${E(ed.name)}"></label><label>한 줄 요약<input data-h="summary" maxlength="120" value="${E(ed.summary)}"></label></div>
  <p class="sg-su">흐름도 글자 <small>(상자 위치와 화살표는 개발에서 고칩니다)</small></p><div class="sg-me">${m.nodes.map((q,i)=>`<div><label>이름<textarea data-m="nodes.${i}.n" rows="${String(q.n).split('\n').length}" maxlength="30">${E(q.n)}</textarea></label><label>설명${I('nodes.'+i+'.s',q.s||'',30)}</label></div>`).join('')}</div>
  <p class="sg-su">표</p><div class="sg-mt"><table class="sg-t"><thead><tr>${m.head.map(h=>`<th>${E(h)}</th>`).join('')}</tr></thead><tbody>${m.rows.map((w,i)=>`<tr>${w.map((c,j)=>`<td>${j?I('rows.'+i+'.'+j,c):E(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="sg-su">기준</p>${m.notes.map((n,i)=>`<div style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:6px;margin-bottom:5px">${I('notes.'+i+'.h',n.h,20)}${I('notes.'+i+'.d',n.d,120)}</div>`).join('')}
  <label style="margin-top:12px">변경 내용 (필수)<input id="sgNote" maxlength="200" value="${E(ed.note||'')}"></label>
  <div class="sg-ft"><span>${ed.id?'<button type="button" data-g="off" data-perm="v">가이드 삭제</button>':''}</span><button type="button" data-g="cancel" data-perm="v">취소</button><button type="button" class="sg-p" data-g="save" data-perm="v">저장</button></div></div>`;}
function drawEd(){if(isMap(ed))return mapEd();W.classList.remove('sg-wide');const s=ed.steps,opt=(v,t,c)=>`<option value="${E(v)}" ${v===c?'selected':''}>${t}</option>`;
  body().innerHTML=`<div class="sg-e"><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:8px"><label>가이드 이름<input data-h="name" maxlength="30" value="${E(ed.name)}"></label><label>한 줄 요약<input data-h="summary" maxlength="120" value="${E(ed.summary)}"></label></div>
  ${s.map((x,i)=>`<div class="sg-st" data-s="${i}"><div class="sg-hd"><b>${i+1}단계</b><button type="button" data-g="up" data-perm="v" ${i?'':'disabled'}>위로</button><button type="button" data-g="down" data-perm="v" ${i<s.length-1?'':'disabled'}>아래로</button><button type="button" data-g="del" data-perm="v">단계 삭제</button></div>
   <label>모양<select data-k="t">${opt('o','시작·끝',x.t)}${opt('b','작업',x.t)}${opt('q','판단',x.t)}</select></label><label>이름<textarea data-k="n" rows="1" maxlength="30">${E(x.n)}</textarea></label><label>설명 (한 줄)<input data-k="d" maxlength="80" value="${E(x.d)}"></label><label>화면 위치<input data-k="w" maxlength="40" value="${E(x.w)}"></label>
   <label style="grid-column:1/-1">주의 (꼭 필요할 때만, 빨간 글씨)<input data-k="c" maxlength="80" value="${E(x.c)}"></label>
   ${(x.v||[]).map((v,j)=>`<div class="sg-br" data-v="${j}"><input data-k="i" maxlength="30" aria-label="조건" placeholder="이럴 때는" value="${E(v.i)}"><input data-k="d" maxlength="90" aria-label="할 일" placeholder="할 일" value="${E(v.d)}"><select data-k="to" aria-label="이동">${opt('','이동 없음',v.to==null?'':'-')}${s.map((y,k)=>k<=i?opt('#'+k,'↩ '+(k+1)+'단계 '+one(y.n),typeof v.to==='number'?'#'+v.to:''):'').join('')}${G.filter(y=>y.id!==ed.id).map(y=>opt(y.slug,'→ '+E(y.name),v.to)).join('')}</select><label><input type="checkbox" data-k="r" ${v.r?'checked':''}>고쳐야 함</label><button type="button" data-g="delv" data-perm="v">삭제</button></div>`).join('')}
   <div class="sg-w"><button type="button" data-g="addv" data-perm="v">＋ 이럴 때는</button></div></div>`).join('')}
  <p style="margin:10px 0"><button type="button" data-g="add" data-perm="v">＋ 단계 추가</button></p>
  <label>변경 내용 (필수)<input id="sgNote" maxlength="200" value="${E(ed.note||'')}"></label>
  <div class="sg-ft"><span>${ed.id?'<button type="button" data-g="off" data-perm="v">가이드 삭제</button>':''}</span><button type="button" data-g="cancel" data-perm="v">취소</button><button type="button" class="sg-p" data-g="save" data-perm="v">저장</button></div></div>`;}
function pull(){const q=(r,s)=>r.querySelector(s),B=body();ed.name=q(B,'[data-h=name]').value.trim();ed.summary=q(B,'[data-h=summary]').value.trim();ed.note=q(B,'#sgNote').value.trim();
  if(isMap(ed)){B.querySelectorAll('[data-m]').forEach(el=>{const p=el.dataset.m.split('.'),k=p.pop();p.reduce((o,x)=>o[x],ed.steps[0])[k]=el.value.trim();});return;}
  B.querySelectorAll('.sg-st').forEach(el=>{const x=ed.steps[+el.dataset.s];['t','n','d','w','c'].forEach(k=>{x[k]=q(el,':scope>label [data-k='+k+']').value.trim();});
    el.querySelectorAll('.sg-br').forEach(b=>{const v=x.v[+b.dataset.v],t=q(b,'[data-k=to]').value;v.i=q(b,'[data-k=i]').value.trim();v.d=q(b,'[data-k=d]').value.trim();v.r=q(b,'[data-k=r]').checked?1:0;if(!t)delete v.to;else v.to=t[0]==='#'?+t.slice(1):t;});});}
// 단계 순서가 바뀌면 되돌아갈 단계 번호도 따라감 (map: 옛 번호 → 새 번호, 없으면 삭제)
function remap(m){ed.steps.forEach((x,i)=>(x.v||[]).forEach(v=>{if(typeof v.to==='number'){const n=m(v.to);if(n==null||n>i)delete v.to;else v.to=n;}}));}
async function save(active){pull();const a=ed;
  if(active){if(!a.name||!a.summary){alert('가이드 이름과 한 줄 요약을 입력하세요.');return;}
    if(isMap(a)?a.steps[0].nodes.some(x=>!x.n):!a.steps.length||a.steps.some(x=>!x.n||!x.d||(x.v||[]).some(v=>!v.i||!v.d))){alert('단계 이름과 설명, 「이럴 때는」 칸을 모두 채워 주세요.');return;}
    if(!a.note){alert('변경 내용을 입력하세요.');body().querySelector('#sgNote').focus();return;}}
  const bt=[...body().querySelectorAll('button')];bt.forEach(b=>{b.disabled=true;});
  try{const r=await api('rpc/guide_save',{method:'POST',body:JSON.stringify({p_id:a.id||null,p_screen:scr,p_name:a.name,p_summary:a.summary,p_steps:a.steps,p_note:active?a.note:'가이드 삭제',p_rev:a.id?a.rev:null,p_active:!!active})});
    ed=null;G=await load(scr);cur=Math.max(0,G.findIndex(x=>x.id===r));draw();badges();}
  catch(e){alert('저장 실패: '+e.message);bt.forEach(b=>{b.disabled=false;});}}
async function hist(){const g=G[cur];let r;try{r=await api('smerp_guide_log?select=id,rev,note,by_name,created_at,data&guide_id=eq.'+g.id+'&order=rev.desc');}catch(e){alert('이력을 불러오지 못했습니다.');return;}
  hist.r=r;body().innerHTML=`<p class="sg-su no-i18n">${E(g.name)}</p><table class="sg-t" data-mobile="scroll"><thead><tr><th>Rev</th><th>적용일</th><th>변경 내용</th><th>작성</th>${canEdit()?'<th></th>':''}</tr></thead><tbody class="no-i18n">${r.map((x,i)=>`<tr><td style="text-align:center">${x.rev}</td><td style="text-align:center">${E(new Date(x.created_at).toLocaleDateString('sv-SE'))}</td><td>${E(x.note)}</td><td style="text-align:center">${E(x.by_name)}</td>${canEdit()?`<td style="text-align:center">${i?`<button type="button" data-g="back" data-i="${i}" data-perm="v">이 내용 불러오기</button>`:''}</td>`:''}</tr>`).join('')}</tbody></table><div class="sg-ft"><span></span><button type="button" data-g="show" data-perm="v">가이드로 돌아가기</button></div>`;}
function onClick(e){const b=e.target.closest('button,g[data-g]');if(!b){if(e.target===W&&!ed){W.close();}return;}const a=b.dataset.g;if(!a)return;e.stopPropagation();
  const si=b.closest('.sg-st')?+b.closest('.sg-st').dataset.s:-1,again=()=>{const y=body().scrollTop;drawEd();body().scrollTop=y;};
  if(a==='x'){if(leave()){ed=null;W.close();}}
  else if(a==='go'){cur=+b.dataset.i;draw();body().scrollTop=0;}
  else if(a==='show')draw();else if(a==='hist')hist();
  else if(a==='edit'){ed=clone(G[cur]);ed.note='';drawEd();}
  else if(a==='new'){ed={name:'',summary:'',steps:[{t:'o',n:'',d:'',w:'',c:'',v:[]}],note:'신규 작성'};drawEd();}
  else if(a==='back'){const x=hist.r[+b.dataset.i];ed=Object.assign(clone(G[cur]),clone(x.data),{note:'Rev '+x.rev+' 내용으로 되돌림'});drawEd();}
  else if(a==='cancel'){if(leave()){ed=null;draw();}}
  else if(a==='save')save(true);
  else if(a==='off'){if(confirm('정말 삭제하시겠습니까?'))save(false);}
  else{pull();const S=ed.steps;
    if(a==='add')S.push({t:'b',n:'',d:'',w:'',c:'',v:[]});
    else if(a==='addv')(S[si].v=S[si].v||[]).push({i:'',d:'',r:0});
    else if(a==='delv'){if(!confirm('정말 삭제하시겠습니까?'))return;S[si].v.splice(+b.closest('.sg-br').dataset.v,1);}
    else if(a==='del'){if(!confirm('정말 삭제하시겠습니까?'))return;S.splice(si,1);remap(n=>n===si?null:n>si?n-1:n);}
    else if(a==='up'||a==='down'){const j=si+(a==='up'?-1:1);[S[si],S[j]]=[S[j],S[si]];remap(n=>n===si?j:n===j?si:n);}
    again();}}

/* ── 배지 ── */
function mkBadge(s,slug){const b=document.createElement('button');b.type='button';b.className='sg-bd no-i18n';b.textContent='GUIDE';b.title='사용 가이드';b.setAttribute('data-perm','v');
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();open(s,typeof slug==='function'?slug():slug);});return b;}
async function badges(){let r;try{r=await api('smerp_guide?select=screen&is_active=is.true'+(SCR==='*'?'':'&screen=eq.'+encodeURIComponent(SCR)));}catch(e){return;}
  const has=new Set((Array.isArray(r)?r:[]).map(x=>x.screen));css();
  if(SCR==='*'){document.querySelectorAll('tr[onclick*="openWithPW("]').forEach(tr=>{const m=/openWithPW\('([\w-]+)'\)/.exec(tr.getAttribute('onclick')),k=m&&(tr.dataset.guide||m[1]),n=tr.querySelector('.m-name');if(!n)return;const o=n.querySelector('.sg-bd');if(o)o.remove();if(has.has(k))n.appendChild(mkBadge(k));});return;}
  document.querySelectorAll('[data-guide-slot]').forEach(s=>{s.textContent='';if(has.has(SCR)||canEdit())s.appendChild(mkBadge(SCR,()=>window[s.dataset.guideFn]&&window[s.dataset.guideFn]()));});}
window.SMERP_GUIDE={open,badges};
if(SCR){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',badges);else badges();}
})();
