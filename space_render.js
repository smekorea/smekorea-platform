/* 라인 렌더링 (2026-12-26) — 레이아웃 센터 > 라인 렌더링 (space_planner.html?app=render)
   공정 구성(space_line)과 설비 사양(space_equip)의 모양을 그대로 써서 회사소개서용 라인 이미지를 만든다. 자료는 읽기만 하고 저장하지 않음(화면 선택값만 이 PC에 기억)
   모양 2가지: diag = 고른 라인을 한 장에 모은 3D / name = 라인마다 번호·공정 이름(같은 축척)
   space_planner.html 의 EQUIP·LINES·equipConv·equipGroupC·hqMat·download·tr 를 사용 */
(function(){
  const M = 0.001, GAPZ = 4.6, GAPF = 3.8, GAPX = 2,   // 라인 앞뒤·좌우 간격 m (2026-12-27 상무님: 조금 더 넓게, 이전 3.6·1.4). GAPF = 마주 보는 조립라인 사이(상무님: 좁게, 이전 5.2)
    FONT = '"Noto Sans KR","Noto Sans SC",sans-serif';
  // 설비 → 공정 묶음 g, 그림에 넣는 이름 ko·en·zh. 여기 없는 설비는 설비명 그대로, 묶음은 「기타」
  const NAME = {
    'INLOADER':['로더·이송','인로더','Loader','上板机'], 'UNLOADER':['로더·이송','언로더','Unloader','下板机'], 'VACUUM LOADER':['로더·이송','진공 로더','Vacuum loader','真空上板机'],
    'TURN CONVEYOR':['로더·이송','반전 콘베어','Turn conveyor','翻板机'], 'GATE CONVEYOR':['로더·이송','게이트 콘베어','Gate conveyor','门式接驳台'], 'NG BUFFER':['로더·이송','NG 버퍼','NG buffer','NG缓存机'], 'WORK TABLE':['로더·이송','작업대','Work table','接驳台'],
    'SCREEN PRINTER':['스크린 프린터','스크린 프린터','Screen printer','锡膏印刷机'], 'SPI':['SPI·AOI 검사','SPI 검사','SPI','锡膏检测 SPI'], '3D AOI':['SPI·AOI 검사','3D AOI 검사','3D AOI','3D AOI检测'],
    'CHIP MOUNTER':['칩 마운터','칩 마운터','Chip mounter','贴片机'], 'REFLOW':['리플로우','리플로우','Reflow oven','回流焊'], '라벨부착기':['라벨 부착','라벨 부착','Labeling','贴标机'],
    '자동 컷팅기':['자동 컷팅','자동 컷팅','Auto router','自动分板机'], '컨베어':['조립','조립 작업대','Assembly line','组装线'], '열융착기':['조립','열융착','Heat staking','热熔机'], 'ICT':['ICT 검사','ICT 검사','ICT','ICT测试'],
    'COATING':['코팅·경화','코팅기','Conformal coating','三防涂覆机'], '질소발생기':['리플로우','질소발생기','N2 generator','制氮机'] };
  const OVEN = ['코팅·경화','경화 오븐','Curing oven','固化炉'];
  const LINE_T = {en:s => s.replace(/조립\s*라인\s*(\d*)/, 'Assembly line $1').replace(/코팅\s*라인/, 'Coating line').replace(/^SMT-(\d+)\s*라인/, 'SMT line $1').replace(/라인/, ' line').trim(),
    zh:s => s.replace(/조립\s*라인\s*(\d*)/, '组装线$1').replace(/코팅\s*라인/, '涂覆线').replace(/^SMT-(\d+)\s*라인/, 'SMT $1线').replace(/라인/, '线').trim(), ko:s => s};
  const TITLE = {ko:'SMEKOREA 생산라인', en:'SMEKOREA Production Lines', zh:'SMEKOREA 生产线'};
  const LI = {ko:1, en:2, zh:3};
  const nameOf = e => e.shape==='경화 오븐' ? OVEN : (NAME[e.name] || ['기타', e.name, e.name, e.name]);
  let gapDirty = false;
  const DEF = {lines:null, off:[], mode:'diag', lang:'ko', bg:'white', ratio:'16:9', az:-32, el:27, zoom:1, title:true, titleTx:'', brand:true, people:true, lname:true, front:'smt', size:2560, hq:'1',
    gap:{}, gapx:{}, rowk:1, nm:{}, pn:{}, tagc:{}, font:'', tagBg:'#1B3A6B', tagFg:'#FFFFFF', tagSz:100, tagDy:0, tagSh:'box', ttC:'#1B3A6B', ttSz:100, plC:'#111827', plSz:100};   // gap~ = 직접 고치는 라인 간격·글자 (상무님 2026-12-29)
  const NEW = () => JSON.parse(JSON.stringify(DEF));
  const O = (() => { try { return Object.assign(NEW(), JSON.parse(localStorage.getItem('spaceplan_render') || '{}')); } catch(e){ return NEW(); } })();
  const keep = () => { try { localStorage.setItem('spaceplan_render', JSON.stringify(O)); } catch(e) {} };
  let R = null, ENV = null, MAXB = 4096, box = null, cvs = null, raf = 0, drag = null, SC = null, busy = false;
  const el = id => document.getElementById(id), esc1 = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  function boot(){
    if (R) return;
    R = new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.outputEncoding = THREE.sRGBEncoding; R.setPixelRatio(1);
    const gl = R.getContext(); MAXB = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    if (THREE.RoomEnvironment){ const pm = new THREE.PMREMGenerator(R); ENV = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose(); }
  }
  // 재질: 밝은 회사소개서용(실사형) / 흐리게(고르지 않은 공정)
  const MC = new Map(), DIM = new THREE.MeshStandardMaterial({color:new THREE.Color(0xc3cbd7).convertSRGBToLinear(), roughness:1, metalness:0, envMapIntensity:.25}), DIMG = new THREE.MeshStandardMaterial({color:new THREE.Color(0xc3cbd7).convertSRGBToLinear(), roughness:1, metalness:0, envMapIntensity:.25, transparent:true, opacity:.35, depthWrite:false});
  function mat(m){
    let q = MC.get(m); if (q) return q;
    q = hqMat(m).clone(); q.color.convertSRGBToLinear(); if (q.map){ q.map = q.map.clone(); q.map.encoding = THREE.sRGBEncoding; q.map.anisotropy = R.capabilities.getMaxAnisotropy(); q.map.needsUpdate = true; }
    q.envMapIntensity = Math.max(.22, q.envMapIntensity); MC.set(m, q); return q;
  }
  const lineNames = () => [...new Set(LINES.filter(r => EQUIP.some(e => e.id===r.equip_id)).map(r => r.line))];
  const rowsOf = ln => LINES.filter(r => r.line===ln && EQUIP.some(e => e.id===r.equip_id)).sort((a, b) => (a.seq || 0) - (b.seq || 0));
  const groupsOf = lns => { const s = []; lns.forEach(ln => rowsOf(ln).forEach(r => { const g = nameOf(EQUIP.find(e => e.id===r.equip_id))[0]; if (!s.includes(g)) s.push(g); })); return s; };
  const selLines = () => { const all = lineNames(); return O.lines ? all.filter(n => O.lines.includes(n)) : all; };

  // 라인 하나 → 그룹 (x: 정면에서 볼 때 오른쪽이 0, 정면 = -z)
  // 대각선 모양에서는 조립라인2·코팅라인도 다른 라인처럼 정면을 보고 우→좌로 그림 (상무님 2026-12-29). 저장된 실제 라인 방향은 바꾸지 않음
  const dress = (g, off) => g.traverse(q => {
    if (q.isMesh){ let m = q.material; if (Array.isArray(m) && !O.brand) m = m.find(a => !a.map) || m[0];
          q.material = off ? ((Array.isArray(m) ? m[0] : m).transparent ? DIMG : DIM) : Array.isArray(m) ? m.map(mat) : mat(m);
          const b = Array.isArray(m) ? m[0] : m; q.castShadow = !(b.transparent && b.opacity < .5); q.receiveShadow = !off; }
        else if (q.isLine || q.isLineSegments) q.visible = false; });
  const RL2 = ln => /조립\s*라인\s*2|코팅/.test(ln);
  // 질소발생기 (상무님 2026-12-30): 라인에 연결되지 않아 공정 구성에는 없음 → 리플로우 후단 뒤쪽에 화면이 하류를 보게 나란히 세움. 라인 길이에는 넣지 않음
  const N2X = 0, N2Z = .82;
  function addN2(G, tags, e, x0, x1, lr, off, no, w){
    const g = equipGroupC(e, e.L, e.W, e.H, {cin:0, cout:0}), D = e.W*M, a = lr ? x0 - N2X : x1 + N2X - D; dress(g, off);
    if (lr){ g.rotation.y = Math.PI/2; g.position.set(a, 0, N2Z + e.L*M); } else { g.rotation.y = -Math.PI/2; g.position.set(a + D, 0, N2Z); }
    G.add(g); tags.push({no:no + .5, aux:true, n:nameOf(e), off, x:a + D/2, w, l:D, top:0, belt:0});
  }
  function buildLine(ln, toRight){   // toRight = 실제 방향과 관계없이 1번부터 왼쪽 → 오른쪽 (공정 이름 모양, 상무님 2026-12-27)
    const rows = rowsOf(ln), lr = !!toRight || !RL2(ln) && !!rows.length && rows[0].flow==='LR', G = new THREE.Group(), tags = []; let x = 0;
    const n2 = EQUIP.find(q => q.shape==='질소발생기'), n = rows.length, seq = rows.map((r, i) => ({r, no:i + 1})); if (lr) seq.reverse();
    for (const {r, no} of seq){
      const e = EQUIP.find(q => q.id===r.equip_id), o = e.opt || {}, c0 = equipConv(e, r), nm = nameOf(e), off = O.off.includes(nm[0]);
      const gapIn = o.ghost ? c0.cin : 0, gapOut = o.ghost ? c0.cout : 0;               // 반투명 콘베어 = 설비 사이 빈 간격 → 그리지 않고 자리만 둠
      const ex = o.ghost ? {cin:0, cout:0} : {cin:c0.cin, cout:c0.cout}; if (lr) ex.flip = true; if (r.opt && r.opt.rearTray) ex.rearTray = true;
      const L = e.L + ex.cin + ex.cout, g = equipGroupC(e, L, e.W, e.H, ex); x += lr ? gapOut : gapIn;
      g.position.set(x*M, 0, -e.W/2*M);
      dress(g, off);
      G.add(g); tags.push({no, n:nm, off, x:(x + L/2)*M, w:e.W*M, l:L*M, top:e.shape && /벨트형/.test(e.shape) ? .747 : .758, belt:e.shape && /벨트형/.test(e.shape) ? 0 : .037});
      if (n2 && e.shape==='리플로우') addN2(G, tags, n2, x*M, (x + L)*M, lr, off, no, e.W*M); x += L + 2 + (lr ? gapIn : gapOut);
    }
    const a = {ln, G, L:Math.max(.1, x*M), tags, n, lr, toRight:!!toRight}; return O.people ? RDPPL.attach(a) : a;
  }
  function corners(G){   // 화면 맞춤용 모서리 점
    G.updateMatrixWorld(true); const P = [], b = new THREE.Box3();
    G.traverse(q => { if (!q.isMesh) return; if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); b.copy(q.geometry.boundingBox).applyMatrix4(q.matrixWorld); for (let i = 0; i < 8; i++) P.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)); });
    return P;
  }
  function scene(G){
    const s = new THREE.Scene(); s.environment = ENV; s.add(G); const P = corners(G), bb = new THREE.Box3().setFromPoints(P), c = bb.getCenter(new THREE.Vector3()), r = Math.max(1, bb.getSize(new THREE.Vector3()).length()/2);
    s.add(new THREE.HemisphereLight(0xffffff, 0xc9ced6, .33));
    const sun = new THREE.DirectionalLight(0xfff6ea, .64); sun.position.set(c.x + r*.45, r*1.05 + 1, c.z - r*.85); sun.target.position.copy(c); sun.castShadow = true; const ms = Math.min(4096, MAXB); sun.shadow.mapSize.set(ms, ms); sun.shadow.bias = -.0004; sun.shadow.normalBias = .015; sun.shadow.radius = 3;
    // 그림자 카메라를 물건에 딱 맞춤
    const sc = sun.shadow.camera; sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); const vw = new THREE.Matrix4().lookAt(sun.position, c, new THREE.Vector3(0, 1, 0)); vw.setPosition(sun.position); const iv = vw.clone().invert(), lb = new THREE.Box3(), v = new THREE.Vector3(); P.forEach(p => { lb.expandByPoint(v.copy(p).applyMatrix4(iv)); lb.expandByPoint(v.set(p.x, 0, p.z).applyMatrix4(iv)); });
    sc.left = lb.min.x - .3; sc.right = lb.max.x + .3; sc.bottom = lb.min.y - .3; sc.top = lb.max.y + .3; sc.near = .1; sc.far = Math.max(5, -lb.min.z + r*2); sc.updateProjectionMatrix(); s.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0xffffff, .16); fill.position.set(c.x - r, r*.6, c.z - r*.6); fill.target.position.copy(c); s.add(fill, fill.target);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({opacity:.26})); fl.rotation.x = -Math.PI/2; fl.position.y = .002; fl.receiveShadow = true; s.add(fl);
    return {s, P, c, r, sun};
  }
  // 고른 방향에서 물건 전체가 여백 안에 들어오게 맞춰 그림. pad = [왼, 오, 위, 아래] 비율
  function shoot(S, W, H, fov, az, el2, pad, zoom, dry){
    W = Math.round(W); H = Math.round(H); const cam = new THREE.PerspectiveCamera(fov, W/H, .1, 1000), a = az*Math.PI/180, q = el2*Math.PI/180, d = S.r*3;
    cam.position.set(S.c.x + Math.sin(a)*Math.cos(q)*d, S.c.y + Math.sin(q)*d, S.c.z - Math.cos(a)*Math.cos(q)*d); cam.lookAt(S.c); cam.updateMatrixWorld();
    let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; const v = new THREE.Vector3();
    for (const p of S.P){ v.copy(p).project(cam); const X = (v.x + 1)/2*W, Y = (1 - v.y)/2*H; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const k = Math.max((x1 - x0)/(W*(1 - pad[0] - pad[1])), (y1 - y0)/(H*(1 - pad[2] - pad[3])))/(zoom || 1), w = W*k, h = H*k;
    cam.setViewOffset(W, H, (x0 + x1)/2 - w*(pad[0] + (1 - pad[0] - pad[1])/2), (y0 + y1)/2 - h*(pad[2] + (1 - pad[2] - pad[3])/2), w, h); cam.updateProjectionMatrix(); if (dry) return cam;
    R.setSize(W, H, false); R.setClearColor(0, 0); R.render(S.s, cam); return cam;
  }
  // 고화질 (2026-12-30): 그릴 칸을 조각으로 나눠 가로세로 k배로 그린 뒤 줄여 붙임 → 그래픽카드 메모리 한도와 관계없이 크고 선명하게. k = 정수
  function tiles(x, S, cam, dx, dy, dw, dh, k){
    const T = Math.floor(Math.min(4096, MAXB)/k), v = cam.view && cam.view.enabled ? Object.assign({}, cam.view) : null, b = v || {fullWidth:dw, fullHeight:dh, offsetX:0, offsetY:0, width:dw, height:dh}, sh = R.shadowMap; sh.needsUpdate = true;
    try { for (let ty = 0; ty < dh; ty += T) for (let tx = 0; tx < dw; tx += T){ const w = Math.min(T, dw - tx), h = Math.min(T, dh - ty);
      cam.setViewOffset(b.fullWidth, b.fullHeight, b.offsetX + b.width*tx/dw, b.offsetY + b.height*ty/dh, b.width*w/dw, b.height*h/dh); R.setSize(w*k, h*k, false); R.setClearColor(0, 0); R.render(S.s, cam); sh.autoUpdate = false; x.drawImage(R.domElement, dx + tx, dy + ty, w, h); } }
    finally { sh.autoUpdate = true; if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  }
  const ssOf = (w, h, want) => Math.max(.5, Math.min(want, MAXB/w, MAXB/h, Math.sqrt(15.5e6/(w*h))));   // 메모리 때문에 한 번에 1,550만 점까지만
  function backdrop(x, w, h){ if (O.bg==='none') return; const g = x.createLinearGradient(0, 0, 0, h), P = O.bg==='soft' ? ['#e3e9f1', '#f4f7fa', '#dfe5ed'] : ['#ffffff', '#ffffff', '#f1f3f7']; g.addColorStop(0, P[0]); g.addColorStop(.5, P[1]); g.addColorStop(1, P[2]); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const ft = px => { const f = O.font && typeof SIGN_FONTS !== 'undefined' && SIGN_FONTS.find(q => q[0]===O.font); return f ? `${f[3]} ${px}px ${f[1].replace(/,sans-serif$|,serif$/, '')},${FONT}` : `700 ${px}px ${FONT}`; };
  const lineTx = ln => ((O.nm[O.lang] || {})[ln]) || LINE_T[O.lang](ln), procTx = n => ((O.pn[O.lang] || {})[n[1]]) || n[LI[O.lang]], tagCol = ln => O.tagc[ln] || O.tagBg;
  const titleTx = () => O.titleTx || TITLE[O.lang];
  function drawTitle(x, w, fs, pad){ if (!O.title) return 0; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = ft(fs); x.fillStyle = O.ttC; x.fillText(titleTx(), pad, pad*.7 + fs); x.fillStyle = '#C8001E'; x.fillRect(pad, pad*.7 + fs*1.32, fs*1.6, Math.max(2, fs*.1)); return pad*.7 + fs*1.6; }

  function paintDiag(cv, w, ss, hq){
    const [a, b] = O.ratio==='a4' ? [297, 210] : O.ratio==='wide' ? [3, 1] : [16, 9], h = Math.round(w*b/a); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    backdrop(x, w, h); const top = O.title ? Math.min(.3, .06 + .07*Math.max(1, O.ttSz/100)) : .06, k = hq ? 1 : ssOf(w, h, ss);
    const cam = shoot(SC.diag, w*k, h*k, 22, O.az, O.el, [.04, .04, top, .07], O.zoom, hq); if (hq) tiles(x, SC.diag, cam, 0, 0, w, h, hq); else x.drawImage(R.domElement, 0, 0, w, h); if (O.lname) lineTags(x, cam, w, h); drawTitle(x, w, w*.021*O.ttSz/100, w*.03);
  }
  // 라인명 (상무님 2026-12-29): 인로더 바로 위에 두고, 그림을 돌려도 글자는 항상 화면 정면을 봄. 테두리 없음. 인로더가 없는 조립라인2는 라인이 시작하는 끝의 작업대 틀 위
  function tagPoint(a){ const f = a.tags.filter(q => q.n[1]==='인로더').sort((p, q) => p.no - q.no)[0], t1 = a.tags.reduce((p, q) => q.no < p.no ? q : p), o = new THREE.Object3D(); o.position.set(f ? f.x : t1.x + (a.lr ? 1 : -1)*(t1.l/2 - .7), f ? 1.7 : 2.08, 0); a.G.add(o); return {ln:a.ln, o}; }
  function lineTags(x, cam, w, h){
    const fs = w*.0074*O.tagSz/100, bare = O.tagSh==='none', ph = fs*1.9; x.font = ft(fs); x.textAlign = 'center'; x.textBaseline = 'middle';
    SC.names.forEach(q => { const v = q.o.getWorldPosition(new THREE.Vector3()); v.y += O.tagDy; v.project(cam); const s = lineTx(q.ln), pw = x.measureText(s).width + fs*1.4; if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return;   // 확대해서 화면 밖이면 그리지 않음
      const cx = Math.max(pw/2 + fs*.4, Math.min(w - pw/2 - fs*.4, (v.x + 1)/2*w)), cy = Math.max(ph/2 + fs*.4, Math.min(h - ph/2 - fs*.4, (1 - v.y)/2*h - ph/2)), X = cx - pw/2, Y = cy - ph/2, c = O.tagSh==='pill' ? ph/2 : O.tagSh==='sq' ? 0 : fs*.3;
      if (bare){ x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = fs*.32; x.strokeText(s, cx, cy + fs*.06); x.fillStyle = tagCol(q.ln); x.fillText(s, cx, cy + fs*.06); return; }   // 바탕 없음 = 바탕색을 글자색으로
      x.beginPath(); x.moveTo(X + c, Y); x.arcTo(X + pw, Y, X + pw, Y + ph, c); x.arcTo(X + pw, Y + ph, X, Y + ph, c); x.arcTo(X, Y + ph, X, Y, c); x.arcTo(X, Y, X + pw, Y, c); x.closePath(); x.fillStyle = tagCol(q.ln); x.fill(); x.fillStyle = O.tagFg; x.fillText(s, cx, cy + fs*.06); });
  }
  function paintName(cv, w, ss, hq){
    const A = SC.name, maxL = Math.max(...A.map(a => a.L)), gap = 1.1, rows = [];
    A.forEach(a => { const r = rows[rows.length - 1]; if (r && r.len + gap + a.L <= maxL){ r.a.push(a); r.len += gap + a.L; } else rows.push({a:[a], len:a.L}); });
    // 한 장(A4 가로 비율 이내)에 모든 라인이 들어오게: 줄 높이를 필요한 만큼만 쓰고, 넘치면 그림을 줄여 가운데로 (상무님 2026-12-27)
    const pad = w*.022, fs = w*.0084*O.plSz/100, ls = w*.0084*1.45*O.tagSz/100, hd = Math.max(w*.0126, ls*1.05), gp = w*.0063*O.rowk, tz = w*.021*O.ttSz/100, th = O.title ? tz*1.6 + pad*.95 : pad*.5, u0 = (w - pad*2)/(maxL*1.012), m = cv.getContext('2d'), nr = v => rows.map(r => Math.max(...r.a.map(a => tagRows(m, a, a.L*1.012*v, fs)))), HM = SH;
    const tall = v => th + pad*.3 + nr(v).reduce((q, n) => q + hd + HM*v + fs*(.75 + n*1.7) + gp, 0); let u = u0; const cap = w*210/297; for (let k = 0; k < 40 && tall(u) > cap; k++) u *= .985;
    const NR = nr(u), h = Math.round(tall(u)), img = u*HM, sx0 = (w - maxL*1.012*u)/2;
    cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; backdrop(x, w, h); drawTitle(x, w, tz, pad);
    let y = th; rows.forEach((r, ri) => { let ox = sx0;
      if (ri){ x.strokeStyle = '#d5dce7'; x.lineWidth = Math.max(1, w/2600); x.beginPath(); x.moveTo(sx0, y - gp*.5); x.lineTo(w - sx0, y - gp*.5); x.stroke(); }
      r.a.forEach(a => { const iw = Math.round(a.L*1.012*u), ih = Math.round(img), k = hq ? 1 : ssOf(iw, ih, ss);
        const cam = strip(a, iw*k, ih*k, hq); if (hq) tiles(x, a.S, cam, Math.round(ox), Math.round(y + hd), iw, ih, hq); else x.drawImage(R.domElement, ox, y + hd, iw, ih);
        x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = ft(ls); x.fillStyle = tagCol(a.ln); x.fillText(lineTx(a.ln), ox, y + hd*.62);
        labels(x, a, cam, ox, y + hd, iw, ih, fs); ox += (a.L + gap)*u; }); y += hd + img + fs*(.75 + NR[ri]*1.7) + gp; });
  }
  const SH = 2.5, SY = .8;   // 라인 그림의 세로 범위(m)와 가운데 높이
  function tagRows(x, a, iw, fs){   // 공정 이름이 겹치지 않게 놓는 데 필요한 줄 수
    x.font = ft(fs); const end = [-1e9, -1e9, -1e9]; let n = 1;
    a.tags.filter(g => !g.off).map(g => ({s:procTx(g.n), x:(a.L*1.006 - g.x)/(a.L*1.012)*iw})).sort((p, q) => p.x - q.x).forEach(g => { const half = x.measureText(g.s).width/2 + fs*1.25, cx = Math.max(half, Math.min(iw - half, g.x)); let r = [0, 1, 2].find(i => cx - half > end[i] + fs*.4); if (r==null) r = end.indexOf(Math.min(...end)); end[r] = cx + half; n = Math.max(n, r + 1); }); return n; }
  function strip(a, W, H, dry){ W = Math.round(W); H = Math.round(H); const S = a.S, cam = new THREE.PerspectiveCamera(1, W/H, 1, 2000), d = 60, q = 12*Math.PI/180;   // 멀리서 좁게 봐서 라인끼리 축척이 같음
    const wm = a.L*1.012; cam.fov = 2*Math.atan(wm/2/(W/H)/d)*180/Math.PI; cam.position.set(a.L/2, SY + Math.sin(q)*d, -Math.cos(q)*d); cam.lookAt(a.L/2, SY, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (dry) return cam; R.setSize(W, H, false); R.setClearColor(0, 0); R.render(S.s, cam); return cam; }
  function labels(x, a, cam, ox, oy, iw, ih, fs){
    const T = a.tags.filter(g => !g.off).map(g => { const v = new THREE.Vector3(g.x, 0, -g.w/2 - .1).project(cam); return {no:g.no, aux:g.aux, s:procTx(g.n), x:ox + (v.x + 1)/2*iw, y:oy + (1 - v.y)/2*ih}; }).sort((p, q) => p.x - q.x), end = [-1e9, -1e9, -1e9], base = oy + ih + fs*.75;
    T.forEach(g => { x.font = ft(fs); const tw = x.measureText(g.s).width, half = tw/2 + fs*1.25, cx = Math.max(ox + half, Math.min(ox + iw - half, g.x)); let r = [0, 1, 2].find(i => cx - half > end[i] + fs*.4); if (r==null) r = end.indexOf(Math.min(...end)); end[r] = cx + half; g.cx = cx; g.tw = tw; g.ly = base + r*fs*1.7; });
    T.forEach(g => { x.strokeStyle = '#9AA7BA'; x.lineWidth = Math.max(1, fs*.06); x.beginPath(); x.moveTo(g.x, g.y + fs*.2); x.lineTo(g.x, g.ly - fs*.8); x.stroke(); });
    T.forEach(g => { x.textAlign = 'center'; x.textBaseline = 'middle'; const bx = g.cx - g.tw/2 - fs*.35; if (O.bg !== 'none'){ x.lineJoin = 'round'; x.strokeStyle = O.bg==='soft' ? '#eef2f7' : '#fff'; x.lineWidth = fs*.45; x.strokeText(g.s, g.cx + fs*.65, g.ly); x.beginPath(); x.arc(bx, g.ly, fs*.78, 0, 7); x.stroke(); }
      x.fillStyle = '#1B3A6B'; x.beginPath(); x.arc(bx, g.ly, fs*.72, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `700 ${fs*.74}px ${FONT}`; x.fillText(g.aux ? '+' : g.no, bx, g.ly + fs*.05); x.font = ft(fs); x.fillStyle = O.plC; x.fillText(g.s, g.cx + fs*.65, g.ly); });
  }
  function prepare(){   // 라인·공정·상표 선택이 바뀔 때만 다시 만듦
    const lns = selLines(); SC = null; if (!lns.length) return;
    if (O.mode==='name'){ SC = {name:lns.map(ln => { const a = buildLine(ln, true); a.S = scene(a.G); return a; })}; return; }
    // 실제 현장(상무님 2026-12-26): 좌→우 라인(조립 라인2 → ICT → 코팅라인)은 통로를 두고 우→좌 라인과 마주 봄 → 함께 그릴 때 180° 돌려 흐름 방향을 맞춤. 좌→우 라인만 고르면 정면으로
    const A = lns.map(n => buildLine(n)); SC = {A, names:A.map(tagPoint)}; place();
  }
  const gKey = (a, b) => [a, b].sort().join('|');
  function place(){   // 라인 놓기. SC.gaps = 앞뒤 간격 목록(앞 → 뒤), SC.gapx = 같은 줄 좌우 간격 목록
    const A = SC.A, G = new THREE.Group(), face = A.some(a => !a.lr), maxL = Math.max(...A.map(a => a.L)), rows = []; if (SC.diag){ const u = SC.diag.sun.shadow; if (u.map) u.map.dispose(); }
    A.forEach(a => { const r = rows[rows.length - 1]; if (r && r.lr===a.lr && r.len + 1.4 + a.L <= maxL + .5){ r.a.push(a); r.len += 1.4 + a.L; } else rows.push({a:[a], len:a.L, lr:a.lr}); });
    // 앞쪽(카메라 쪽)에 둘 라인: smt = SMT-1이 맨 앞 / asm = 조립라인이 앞
    const isS = r => r.a.some(a => /SMT/i.test(a.ln)), ord = O.front==='smt' ? rows.filter(r => !isS(r)).concat(rows.filter(isS).reverse()) : rows; let z = 0; SC.gaps = []; SC.gapx = [];
    for (let i = ord.length - 1; i >= 0; i--){ const r = ord[i], nx = ord[i + 1], turn = r.lr && face; let x = 0;   // x = 0 이 정면 오른쪽(먼저 시작하는 쪽)
      if (nx){ const k = gKey(r.a[0].ln, nx.a[0].ln), d = r.lr !== nx.lr && nx.lr && face && !isS(r) && !isS(nx) ? GAPF : GAPZ; SC.gaps.push({k, d, f:nx.a.map(a => a.ln), b:r.a.map(a => a.ln)}); z += O.gap[k] ?? d; }
      (r.lr && !turn ? r.a.slice().reverse() : r.a).forEach((a, n, all) => { if (n){ const k = gKey(all[n - 1].ln, a.ln); SC.gapx.push({k, d:GAPX, f:[all[n - 1].ln], b:[a.ln]}); x += O.gapx[k] ?? GAPX; }
        if (turn){ a.G.rotation.y = Math.PI; a.G.position.set(x + a.L, 0, z); } else a.G.position.set(x, 0, z); G.add(a.G); x += a.L; }); }
    SC.diag = scene(G); gapDirty = false;
  }
  // 화질 고르기 표시 (상무님 2026-12-30): 지금 화면이 보통인지 고화질인지, 실제 그린 크기와 저장될 크기
  const px = (w, h) => `${w.toLocaleString()} × ${h.toLocaleString()}`;
  function qTag(hq){ const on = O.hq==='1', q = el('rdPx'), v = el('rdSz'); el('rdHq').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.rq===O.hq); b.setAttribute('aria-pressed', b.dataset.rq===O.hq); });
    if (q) q.textContent = on && !hq ? tr('선명하게 그리는 중') : px(cvs.width*(hq || 1), cvs.height*(hq || 1)); if (v){ const w = Number(O.size) || 2560; v.textContent = px(w, Math.round(w*cvs.height/cvs.width)); } }
  let hqT = 0;   // PC 화면: 움직이는 동안은 빠르게, 멈추면 고화질로 다시 그림
  function paint(hq){ raf = 0; clearTimeout(hqT); hq = hq===2 && !MOB.matches ? 2 : 0; if (!box) return; const none = el('rdNone'); if (!SC){ cvs.style.display = 'none'; none.style.display = ''; return; } cvs.style.display = ''; none.style.display = 'none';
    try { if (gapDirty && SC.A) place(); const sg = O.mode + '|' + O.ratio; if (sg !== vSig){ vSig = sg; vReset(); }   // 모양·비율이 바뀌면 휴대폰 확대도 처음으로
      const zw = V.z > 1 && cvs.width ? Math.round(Math.min(4096, Math.sqrt(10e6*cvs.width/cvs.height), cvs.offsetWidth*V.z*(window.devicePixelRatio || 1))) : 0;   // 휴대폰 확대: 그 크기에 맞춰 더 선명하게
      if (O.mode==='name') paintName(cvs, MOB.matches ? Math.max(2200, zw) : fitW(), hq ? 1 : 1.5, hq); else if (zw > 1800) paintDiag(cvs, zw, 1); else { const w = fitW(); paintDiag(cvs, drag ? Math.min(1200, w) : w, drag ? 1 : 1.5, hq); } fitCv(); vApply(); qTag(hq); if (!hq && !drag && !MOB.matches && O.hq==='1') hqT = setTimeout(() => { if (!raf && !drag && !busy) paint(2); }, 350); } catch(e){ console.error('라인 렌더링', e); } }
  const later = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const redo = () => { prepare(); gapUI(); later(); };

  /* 휴대폰 전체화면·확대 (2026-12-28): 보기 전용 — O.zoom(저장되는 구도)과 따로 두어 PNG 저장에는 영향 없음. PC는 전체화면만 씀(2026-12-30) */
  const MOB = window.matchMedia('(max-width:800px),(pointer:coarse) and (max-height:500px)'), VMAX = 6;
  const V = {z:1, x:0, y:0}, pts = new Map(); let vSig = '', fs = false, pin = null, pan = null, tap = null, lastTap = null, sharpT = 0;
  /* PC: 그림을 보이는 칸에 꽉 차게 늘리고, 그 크기에 맞춰 선명하게 그림 (2026-12-30) */
  const fitBox = () => { const v = el('rdView'), g = fs ? 0 : 28, k = cvs.width/cvs.height; return Math.max(100, Math.floor(Math.min(v.clientWidth - g, (v.clientHeight - g)*k))); };
  const fitW = () => MOB.matches ? 1800 : Math.max(900, Math.min(3840, Math.round(fitBox()*(window.devicePixelRatio || 1))));
  function fitCv(){ if (MOB.matches){ cvs.style.width = cvs.style.height = ''; return; } const w = fitBox(); cvs.style.width = w + 'px'; cvs.style.height = Math.floor(w*cvs.height/cvs.width) + 'px'; }
  let idleT = 0; const wake = () => { const v = el('rdView'); v.classList.remove('idle'); clearTimeout(idleT); if (fs && !MOB.matches) idleT = setTimeout(() => v.classList.add('idle'), 2500); };   // PC 전체화면: 마우스를 멈추면 닫기 버튼 숨김
  function vApply(){ if (!cvs) return; const v = el('rdView'), mx = Math.max(0, (cvs.offsetWidth*V.z - v.clientWidth)/2), my = Math.max(0, (cvs.offsetHeight*V.z - v.clientHeight)/2);
    if (V.z <= 1.01){ V.z = 1; V.x = V.y = 0; } else { V.x = Math.max(-mx, Math.min(mx, V.x)); V.y = Math.max(-my, Math.min(my, V.y)); }
    cvs.style.transform = V.z > 1 ? `translate(${V.x}px,${V.y}px) scale(${V.z})` : ''; const a = el('rdZin'), b = el('rdZout'); if (a) a.disabled = V.z >= VMAX; if (b) b.disabled = V.z <= 1; }
  function vReset(){ V.z = 1; V.x = V.y = 0; pin = pan = null; vApply(); }
  const vMid = () => { const q = cvs.getBoundingClientRect(); return {x:q.left + q.width/2 - V.x, y:q.top + q.height/2 - V.y}; };   // 확대 전 그림 가운데(화면 좌표)
  function vZoom(z, px, py){ const c = vMid(), k = Math.max(1, Math.min(VMAX, z)); V.x = px - c.x - (px - c.x - V.x)*k/V.z; V.y = py - c.y - (py - c.y - V.y)*k/V.z; V.z = k; vApply(); }
  function vSharp(){ clearTimeout(sharpT); sharpT = setTimeout(() => { if (!pts.size && V.z > 1 && cvs.offsetWidth*V.z*(window.devicePixelRatio || 1) > cvs.width*1.1 && cvs.width < 4000) later(); }, 220); }
  function fsSet(on){ if (fs===on) return; fs = on; el('rdView').classList.toggle('fs', on); document.documentElement.classList.toggle('rd-lock', on); el('rdFs').textContent = tr(on ? '닫기' : '전체화면'); vReset(); wake(); if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (SC) later(); }
  function vInit(){
    const v = el('rdView'), step = k => { const q = v.getBoundingClientRect(); vZoom(V.z*k, q.left + q.width/2, q.top + q.height/2); vSharp(); };
    // 휴대폰 뒤로가기 = 전체화면만 닫기
    // PC: 모니터 전체(브라우저 전체화면). 막혀 있으면 창 안에서만 꽉 차게. Esc = 닫기
    document.addEventListener('fullscreenchange', () => { if (fs && !MOB.matches && !document.fullscreenElement) fsSet(false); });
    document.addEventListener('keydown', e => { if (e.key==='Escape' && fs && !MOB.matches) fsSet(false); }); v.addEventListener('mousemove', wake);
    el('rdFs').onclick = () => { if (!MOB.matches){ if (fs) fsSet(false); else { fsSet(true); if (v.requestFullscreen) v.requestFullscreen().catch(() => {}); } return; }
      if (fs){ if (history.state && history.state.rdfs) history.back(); else fsSet(false); } else { history.pushState({rdfs:1}, ''); fsSet(true); } };
    window.addEventListener('popstate', () => { if (fs) fsSet(false); });
    if (history.state && history.state.rdfs) history.replaceState(null, '');
    el('rdHq').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.rq===O.hq) return; O.hq = b.dataset.rq; keep(); later(); };
    el('rdZin').onclick = () => step(1.5); el('rdZout').onclick = () => step(1/1.5);
    const two = () => { const [a, b] = [...pts.values()]; return {d:Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x:(a.x + b.x)/2, y:(a.y + b.y)/2}; };
    v.addEventListener('pointerdown', e => { if (!MOB.matches || e.pointerType==='mouse' || e.target.closest('.rd-tools') || (!fs && e.target !== cvs) || pts.size > 1) return;
      pts.set(e.pointerId, {x:e.clientX, y:e.clientY}); try { v.setPointerCapture(e.pointerId); } catch(_) {}
      if (pts.size===2){ if (drag){ O.az = drag.az; O.el = drag.el; drag = null; later(); } pan = tap = null; const m = two(), c = vMid(); pin = {d:m.d, z:V.z, qx:(m.x - c.x - V.x)/V.z, qy:(m.y - c.y - V.y)/V.z}; return; }
      tap = {x:e.clientX, y:e.clientY, at:Date.now()};
      if (V.z > 1) pan = {x:e.clientX - V.x, y:e.clientY - V.y}; else if (O.mode==='diag') drag = {x:e.clientX, y:e.clientY, az:O.az, el:O.el}; });
    v.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
      if (pin && pts.size===2){ const m = two(), c = vMid(); V.z = Math.max(1, Math.min(VMAX, pin.z*m.d/pin.d)); V.x = m.x - c.x - pin.qx*V.z; V.y = m.y - c.y - pin.qy*V.z; vApply(); }
      else if (pan){ V.x = e.clientX - pan.x; V.y = e.clientY - pan.y; vApply(); }
      else if (drag) turn(e); });
    const end = e => { if (!pts.delete(e.pointerId)) return;
      if (pin){ pin = null; const q = [...pts.values()][0]; pan = q && V.z > 1 ? {x:q.x - V.x, y:q.y - V.y} : null; }
      if (pts.size) return; pan = null; if (drag){ drag = null; keep(); later(); }
      if (e.type==='pointerup' && tap && Date.now() - tap.at < 300){ if (lastTap && tap.at - lastTap.at < 400 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40){ lastTap = null; vReset(); } else lastTap = tap; } else lastTap = null;
      tap = null; vSharp(); };
    v.addEventListener('pointerup', end); v.addEventListener('pointercancel', end);
    const fit = () => { if (!MOB.matches){ if (V.z > 1) vReset(); if (SC){ fitCv(); later(); } } else { fitCv(); vApply(); } }; new ResizeObserver(fit).observe(v); MOB.addEventListener('change', () => { if (fs) fsSet(false); fit(); side(); });
  }
  const turn = e => { O.az = drag.az + (e.clientX - drag.x)*.3; O.az = ((O.az + 180) % 360 + 360) % 360 - 180; O.el = Math.max(3, Math.min(80, drag.el + (e.clientY - drag.y)*.25)); later(); };

  const CSS = `
body.rdonly .wrap>*:not(.topbar):not(#rdPane){display:none!important}
#rdPane{display:flex;gap:0;border:1px solid var(--line);min-height:560px;height:calc(100vh - 120px);background:#fff}
.rd-side{width:284px;flex:none;border-right:1px solid var(--line);background:#F6F7F9;padding:12px 14px;overflow:auto;font-size:13px}
.rd-side h4{font-size:13px;color:var(--point);margin:14px 0 6px;display:flex;align-items:center;gap:6px}
.rd-side h4:first-child{margin-top:0}
.rd-side h4 .rd-all{margin-left:auto;font-size:12px;font-weight:400;color:var(--text-sub);background:none;border:0;cursor:pointer;text-decoration:underline;font-family:inherit}
.rd-ck{display:flex;align-items:center;gap:7px;padding:3px 0;cursor:pointer}
.rd-ck input{width:15px;height:15px;accent-color:var(--point)}
.rd-seg{display:flex;border:1px solid var(--line);border-radius:4px;overflow:hidden;background:#fff}
.rd-seg button{flex:1;border:0;border-right:1px solid var(--line-lt);background:#fff;padding:6px 3px;font:400 12.5px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center;white-space:nowrap}
.rd-seg button:last-child{border-right:0}
.rd-seg button.on{background:var(--point);color:#fff;font-weight:700}
.rd-in{width:100%;border:1px solid var(--line);border-radius:4px;padding:6px 8px;font:400 13px 'Noto Sans KR',sans-serif;margin-top:4px}
.rd-ed{border:1px solid var(--line);border-radius:4px;background:#fff;margin-bottom:6px}
.rd-ed summary{padding:7px 10px;font-weight:700;cursor:pointer}
.rd-ed[open] summary{border-bottom:1px solid var(--line-lt)}
.rd-edb{padding:8px 10px 10px}
.rd-rg{display:grid;grid-template-columns:56px 1fr 66px;gap:6px;align-items:center;padding:3px 0;font-size:12.5px}
.rd-rg input[type=range]{width:100%;min-width:0;accent-color:var(--point);margin:0}
.rd-num{display:flex;align-items:center;gap:3px}
.rd-num input{width:46px;border:1px solid var(--line);border-radius:3px;padding:3px 4px;text-align:right;font:400 12.5px 'Noto Sans KR',sans-serif;-moz-appearance:textfield}
.rd-num input::-webkit-inner-spin-button{display:none}
.rd-num i{font-style:normal;color:var(--text-sub);font-size:12px}
.rd-gp{border-top:1px solid var(--line-lt);padding:6px 0 3px;font-size:12px}
.rd-gp:first-child{border-top:0;padding-top:0}
.rd-cl{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;font-size:12.5px}
.rd-cl input[type=color],.rd-nm input[type=color]{width:42px;height:28px;padding:0;border:1px solid var(--line);border-radius:3px;flex:none}
.rd-nmh{display:flex;justify-content:space-between;font-size:12px;color:var(--text-sub);margin-bottom:3px}
.rd-nm{display:flex;gap:6px;margin-bottom:4px}
.rd-nm .rd-in,.rd-pn .rd-in{margin:0;padding:4px 7px}
.rd-pn{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:4px}
.rd-lb{font-weight:700;margin:10px 0 4px;font-size:12.5px}
.rd-rst{margin-top:8px;width:100%;padding:5px;border:1px solid var(--line);border-radius:4px;background:#F6F7F9;font:400 12.5px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center}
.rd-save{width:100%;margin-top:16px;padding:10px;border:0;border-radius:4px;background:var(--point);color:#fff;font:700 14px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center}
.rd-save:disabled{opacity:.5;cursor:default}
.rd-note{font-size:12px;color:var(--text-sub);margin-top:8px;line-height:1.5}
.rd-view{flex:1;overflow:auto;display:flex;padding:14px;background:#E9ECF1}
.rd-view canvas{margin:auto;max-width:100%;max-height:100%;box-shadow:0 0 0 1px var(--line);background:#fff;touch-action:none}
.rd-view.none canvas{background:repeating-conic-gradient(#dfe3ea 0 25%,#fff 0 50%) 0 0/24px 24px}
.rd-view.diag canvas{cursor:grab}
#rdNone{margin:auto;color:var(--text-sub)}
@media(max-width:800px){#rdPane{flex-direction:column;height:auto}.rd-side{width:auto;border-right:0;border-bottom:1px solid var(--line)}.rd-view{min-height:320px}}
.rd-view{position:relative}
.rd-tools{display:flex;gap:6px;position:absolute;z-index:2;top:22px;right:22px}
.rd-tools button{min-width:40px;height:34px;padding:0 12px;border:1px solid var(--line);border-radius:4px;background:rgba(255,255,255,.94);color:var(--point);font:700 13px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center;touch-action:manipulation}
.rd-hq{display:flex}
.rd-hq button:first-child{border-radius:4px 0 0 4px}
.rd-hq button:last-child{border-radius:0 4px 4px 0;border-left:0}
.rd-hq button.on{background:var(--point);border-color:var(--point);color:#fff}
.rd-px{align-self:center;padding:3px 8px;border-radius:4px;background:rgba(255,255,255,.9);color:var(--text-sub);font-size:12px;white-space:nowrap}
.rd-tools .z{display:none;padding:0;font-size:20px;line-height:1}
.rd-tools button:disabled{opacity:.4}
.rd-view.fs{position:fixed;inset:0;z-index:9500;min-height:0;padding:0;overflow:hidden;background:#fff}
.rd-view.fs canvas{box-shadow:none}
.rd-view.fs.idle{cursor:none}
.rd-view.fs.idle canvas{cursor:none}
.rd-view.fs.idle .rd-tools{opacity:0;pointer-events:none}
@media (min-width:801px){
.rdonly .wrap{max-width:none;height:100vh;min-height:640px;display:flex;flex-direction:column;padding-bottom:10px;box-sizing:border-box}
.rdonly #rdPane{flex:1;height:auto;min-height:0}
}
@media (max-width:800px),(pointer:coarse) and (max-height:500px){
.rd-view{overflow:hidden}
.rd-tools{top:8px;right:8px}
.rd-tools button{height:40px}
.rd-tools .z{display:block}
.rd-hq,.rd-px{display:none}
.rd-view.fs{touch-action:none;overscroll-behavior:none}
.rd-view.fs .rd-tools{top:calc(8px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right))}
html.rd-lock,html.rd-lock body{overflow:hidden}
}`;
  const seg = (k, arr) => `<div class="rd-seg" data-seg="${k}">${arr.map(([v, s, c]) => `<button type="button" data-v="${v}" class="${String(O[k])===String(v) ? 'on ' : ''}${c || ''}">${s}</button>`).join('')}</div>`;
  function side(){
    const all = lineNames(), sl = selLines(), gs = groupsOf(all), use = groupsOf(sl), diag = O.mode==='diag';
    el('rdSide').innerHTML = `<h4>모양</h4>${seg('mode', [['diag', '대각선'], ['name', '공정 이름']])}
      <h4>라인 <button type="button" class="rd-all" data-all="line">${sl.length===all.length ? '모두 끄기' : '모두 켜기'}</button></h4>${all.map(n => `<label class="rd-ck"><input type="checkbox" data-line="${esc1(n)}"${sl.includes(n) ? ' checked' : ''}><span>${esc1(n)}</span></label>`).join('')}
      <h4>직접 고치기</h4>${gapEd(diag)}${diag && !O.lname ? '' : tagEd(diag, sl)}${txtEd(diag, sl)}
      <h4>공정 <button type="button" class="rd-all" data-all="proc">${use.every(g => !O.off.includes(g)) ? '모두 끄기' : '모두 켜기'}</button></h4>${gs.filter(g => use.includes(g)).map(g => `<label class="rd-ck"><input type="checkbox" data-proc="${esc1(g)}"${O.off.includes(g) ? '' : ' checked'}><span>${esc1(g)}</span></label>`).join('')}
      <div class="rd-note">끈 공정은 흐리게 나와 고른 공정이 돋보입니다</div>
      ${diag ? `<h4>각도</h4><div class="rd-seg"><button type="button" data-ang="32">왼쪽 대각선</button><button type="button" data-ang="0">정면</button><button type="button" data-ang="-32">오른쪽 대각선</button></div><div class="rd-seg" style="margin-top:4px"><button type="button" data-ang="back">반대편에서 보기</button></div>${sl.some(n => /SMT/i.test(n)) && sl.some(n => !/SMT/i.test(n)) ? `<h4>앞쪽 라인</h4>${seg('front', [['smt', 'SMT 라인'], ['asm', '조립라인']])}` : ''}<div class="rd-note">${MOB.matches ? '그림을 끌면 돌아가고, 두 손가락으로 확대·축소합니다' : '그림을 끌면 돌아가고, 휠로 확대·축소합니다'}</div>
      <h4>비율</h4>${seg('ratio', [['16:9', '16:9'], ['a4', 'A4 가로'], ['wide', '긴 띠']])}` : ''}
      <h4>배경</h4>${seg('bg', [['white', '흰색'], ['soft', '연회색'], ['none', '투명']])}
      <h4>이미지 글자</h4>${seg('lang', [['ko', '한국어', 'no-i18n'], ['en', 'English', 'no-i18n'], ['zh', '中文', 'no-i18n']])}
      <label class="rd-ck" style="margin-top:8px"><input type="checkbox" data-opt="title"${O.title ? ' checked' : ''}><span>제목 넣기</span></label>${O.title ? `<input class="rd-in no-i18n" id="rdTitle" maxlength="60" value="${esc1(titleTx())}" aria-label="이미지 제목">` : ''}
      <label class="rd-ck"><input type="checkbox" data-opt="brand"${O.brand ? '' : ' checked'}><span>설비 상표·글자 숨기기</span></label>
      <label class="rd-ck"><input type="checkbox" data-opt="people"${O.people ? ' checked' : ''}><span>작업자 넣기</span></label>${diag ? `
      <label class="rd-ck"><input type="checkbox" data-opt="lname"${O.lname ? ' checked' : ''}><span>라인명 넣기</span></label>` : ''}
      <h4>저장 크기</h4>${seg('size', [['2560', '보통'], ['3840', '크게 (인쇄용)']].concat(MOB.matches ? [] : [['7680', '초고화질']]))}<div class="rd-note no-i18n" id="rdSz" style="margin-top:4px"></div>
      <button type="button" class="rd-save" id="rdSave" data-perm="v">이미지 저장 (PNG)</button>
      <div class="rd-note">라인 구성과 설비 모양은 스페이스 플래너의 기준정보를 따릅니다. 라인 사이 간격은 보기 좋게 모은 것으로 실제 배치와 다릅니다.</div>`;
    const v = el('rdView'); v.classList.toggle('diag', diag); v.classList.toggle('name', !diag); v.classList.toggle('none', O.bg==='none'); gapUI();
  }
  /* 직접 고치는 칸 (2026-12-29): 라인 간격 / 라인명 꾸미기 / 제목·공정 이름 글자. 접었다 펼침 */
  const OPEN = new Set(), D = (k, t, h) => `<details class="rd-ed" data-ed="${k}"${OPEN.has(k) ? ' open' : ''}><summary>${t}</summary><div class="rd-edb">${h}</div></details>`;
  const rng = (k, t, v, a, b, st, u) => `<label class="rd-rg"><span>${t}</span><input type="range" data-rg="${k}" min="${a}" max="${b}" step="${st}" value="${v}"><span class="rd-num"><input type="number" class="no-i18n" data-rgn="${k}" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${t}"><i class="no-i18n">${u}</i></span></label>`;
  const col = (k, t) => `<label class="rd-cl"><span>${t}</span><input type="color" data-col="${k}" value="${esc1(O[k])}"></label>`;
  const fix = v => String(Math.round(v*10)/10);
  function gapUI(){   // 지금 보이는 라인끼리의 간격 줄 (라인·앞쪽 선택이 바뀌면 다시 만듦)
    const h = el('rdGap'); if (!h) return; const nmO = a => a.map(n => esc1(n)).join(' · ');
    if (O.mode==='name'){ h.innerHTML = rng('rowk', '줄 간격', O.rowk, 0, 8, .1, '×'); return; }
    if (!SC || !SC.gaps || !(SC.gaps.length + SC.gapx.length)){ h.innerHTML = '<div class="rd-note" style="margin:0">라인을 두 개 이상 고르면 간격을 고칠 수 있습니다</div>'; return; }
    const v = SC.gaps.map(g => O.gap[g.k] ?? g.d), row = (g, ax, val) => `<div class="rd-gp"><div class="no-i18n">${nmO(g.f)} ↔ ${nmO(g.b)}</div>${rng(ax + ':' + g.k, ax==='gx' ? '좌우' : '앞뒤', fix(val), ax==='gx' ? 0 : 2.5, 12, .1, 'm')}</div>`;
    h.innerHTML = (v.length > 1 ? `<div class="rd-gp all">${rng('gall', '모두 같게', fix(v.reduce((a, b) => a + b, 0)/v.length), 2.5, 12, .1, 'm')}</div>` : '') + SC.gaps.map((g, i) => row(g, 'gz', v[i])).join('') + SC.gapx.map(g => row(g, 'gx', O.gapx[g.k] ?? g.d)).join('');
  }
  function gapEd(diag){ return D('gap', '라인 간격', `<div id="rdGap"></div>${diag ? '<div class="rd-note">앞뒤는 라인 가운데에서 가운데까지, 좌우는 끝에서 끝까지의 거리입니다</div>' : ''}<button type="button" class="rd-rst" data-rst="gap">처음 간격으로</button>`); }
  function tagEd(diag, sl){ const T = O.nm[O.lang] || {};
    return D('tag', '라인명 꾸미기', `<div class="rd-nmh"><span>이름</span><span>${diag && O.tagSh !== 'none' ? '바탕색' : '글자색'}</span></div>${sl.map(n => `<div class="rd-nm"><input class="rd-in no-i18n" data-nm="${esc1(n)}" maxlength="40" value="${esc1(T[n] || LINE_T[O.lang](n))}" aria-label="${esc1(n)}"><input type="color" data-tagc="${esc1(n)}" value="${esc1(tagCol(n))}"></div>`).join('')}
      <button type="button" class="rd-rst" data-same>첫 줄 색을 모두에 적용</button>
      ${diag ? `<div class="rd-lb">바탕 모양</div>${seg('tagSh', [['box', '기본'], ['pill', '둥글게'], ['sq', '각지게'], ['none', '없음']])}${O.tagSh==='none' ? '' : col('tagFg', '글자색')}` : ''}
      ${rng('tagSz', '글자 크기', O.tagSz, 50, 300, 5, '%')}${diag ? rng('tagDy', '높이', fix(O.tagDy), -1.5, 3, .1, 'm') : ''}
      <button type="button" class="rd-rst" data-rst="tag">처음 모양으로</button>`); }
  function txtEd(diag, sl){ const P = O.pn[O.lang] || {}, pl = []; sl.forEach(ln => rowsOf(ln).forEach(q => { const n = nameOf(EQUIP.find(e => e.id===q.equip_id)); if (!pl.some(m => m[1]===n[1])) pl.push(n); })); const g2 = EQUIP.find(q => q.shape==='질소발생기'); if (g2 && pl.some(m => m[1]==='리플로우')) pl.push(nameOf(g2));
    const fo = typeof SIGN_FONTS==='undefined' ? [] : SIGN_FONTS;
    return D('txt', diag ? '글꼴·제목 글자' : '글꼴·제목·공정 이름 글자', `<label class="rd-cl"><span>글꼴</span><select class="rd-in no-i18n" id="rdFont" style="width:150px;margin:0"><option value="">${esc1(tr('기본'))} (Noto Sans)</option>${fo.map(f => `<option value="${esc1(f[0])}"${O.font===f[0] ? ' selected' : ''}>${esc1(f[0])}</option>`).join('')}</select></label>
      ${O.title ? `<div class="rd-lb">제목</div>${col('ttC', '글자색')}${rng('ttSz', '글자 크기', O.ttSz, 50, 250, 5, '%')}` : ''}
      ${diag ? '' : `<div class="rd-lb">공정 이름</div>${col('plC', '글자색')}${rng('plSz', '글자 크기', O.plSz, 60, 180, 5, '%')}<div class="rd-pn">${pl.map(n => `<input class="rd-in no-i18n" data-pn="${esc1(n[1])}" maxlength="30" value="${esc1(P[n[1]] || n[LI[O.lang]])}" aria-label="${esc1(n[1])}">`).join('')}</div>`}
      <button type="button" class="rd-rst" data-rst="txt">처음 글자로</button>`); }
  function fontLoad(){ if (!O.font || !document.fonts) return; const tx = titleTx() + lineNames().map(lineTx).join('') + EQUIP.map(e => procTx(nameOf(e))).join(''); document.fonts.load(ft(40), tx).then(later).catch(() => {}); }
  function setRg(k, v){ // 간격·크기 값 하나 바꾸기
    if (k==='gall') SC.gaps.forEach(g => { O.gap[g.k] = v; const q = [...el('rdSide').querySelectorAll('[data-rg],[data-rgn]')].filter(i => (i.dataset.rg || i.dataset.rgn)==='gz:' + g.k); q.forEach(i => i.value = v); });
    else if (k.startsWith('gz:')) O.gap[k.slice(3)] = v; else if (k.startsWith('gx:')) O.gapx[k.slice(3)] = v; else O[k] = v;
    if (/^g(all|z:|x:)/.test(k)) gapDirty = true; keep(); later(); }
  function save(){
    if (!SC || busy) return; clearTimeout(hqT); if (MOB.matches && Number(O.size) > 4000) O.size = '3840'; busy = true; const b = el('rdSave'); b.disabled = true;
    setTimeout(() => { const done = () => { busy = false; b.disabled = false; };
      try { const c = document.createElement('canvas'); if (O.mode==='name') paintName(c, Number(O.size) || 2560, 1.8, Number(O.size) > 4000 ? 2 : 3); else paintDiag(c, Number(O.size) || 2560, 1.8, Number(O.size) > 4000 ? 2 : 3);
        const sl = selLines(), nm = `라인렌더링_${sl.length===lineNames().length ? '전체' : sl.map(s => s.replace(/\s/g, '')).join('_')}_${O.mode==='name' ? '공정이름' : '대각선'}.png`;
        c.toBlob(bl => { if (bl){ download(nm, bl); flash(tr('이미지를 저장했습니다')); } else alert('이미지를 만들지 못했습니다. 저장 크기를 보통으로 바꿔 다시 해 보세요.'); done(); later(); }, 'image/png');
      } catch(e){ console.error('라인 렌더링 저장', e); alert('이미지를 만들지 못했습니다. 저장 크기를 보통으로 바꿔 다시 해 보세요.'); done(); later(); } }, 30);
  }
  async function init(){
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'rdPane'; box.innerHTML = '<div class="rd-side" id="rdSide"></div><div class="rd-view" id="rdView"><canvas id="rdCv" class="no-i18n"></canvas><div id="rdNone" style="display:none">왼쪽에서 라인을 하나 이상 고르세요</div><div class="rd-tools"><span class="rd-px no-i18n" id="rdPx"></span><div class="rd-hq" id="rdHq" role="group" aria-label="화면 화질"><button type="button" data-rq="0">보통</button><button type="button" data-rq="1">고화질</button></div><button type="button" class="z" id="rdZout" aria-label="축소" disabled>−</button><button type="button" class="z" id="rdZin" aria-label="확대">+</button><button type="button" id="rdFs">전체화면</button></div></div>'; document.querySelector('.wrap').appendChild(box); cvs = el('rdCv');
    await loadEquip(); await loadLines(); if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('700 20px "Noto Sans KR"', '생산라인 조립코팅 SMT-12'), document.fonts.load('400 20px "Noto Sans KR"', '설비')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    if (!lineNames().length){ el('rdNone').textContent = tr('등록된 라인이 없습니다'); el('rdNone').style.display = ''; cvs.style.display = 'none'; return; }
    boot(); side(); vInit(); redo(); fontLoad();
    const sd = el('rdSide');
    sd.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const s = b.closest('[data-seg]');
      if (s){ const k = s.dataset.seg; if (String(O[k])===b.dataset.v) return; O[k] = b.dataset.v; keep(); side(); if (k==='size') qTag(O.hq==='1' ? 2 : 0); if (k==='mode' || k==='front') redo(); else if (k !== 'size') later(); if (k==='lang') fontLoad(); return; }
      if (b.dataset.same != null){ const c = tagCol(selLines()[0]); O.tagc = {}; O.tagBg = c; keep(); side(); later(); return; }
      if (b.dataset.rst){ const N = NEW(), K = {gap:O.mode==='name' ? ['rowk'] : ['gap','gapx'], tag:['nm','tagc','tagBg','tagFg','tagSz','tagDy','tagSh'], txt:['font','ttC','ttSz','plC','plSz','pn']}[b.dataset.rst]; if (!confirm(tr('처음 값으로 되돌리시겠습니까?'))) return; K.forEach(q => O[q] = N[q]); gapDirty = true; keep(); side(); later(); return; }
      if (b.dataset.ang==='back'){ O.az = O.az > 0 ? O.az - 180 : O.az + 180; keep(); later(); return; }
      if (b.dataset.ang != null){ O.az = Number(b.dataset.ang); O.el = O.az ? 27 : 16; O.zoom = 1; keep(); later(); return; }
      if (b.dataset.all==='line'){ O.lines = selLines().length===lineNames().length ? [] : null; keep(); side(); redo(); return; }
      if (b.dataset.all==='proc'){ const u = groupsOf(selLines()); O.off = u.every(g => !O.off.includes(g)) ? u : O.off.filter(g => !u.includes(g)); keep(); side(); redo(); return; }
      if (b.id==='rdSave') save();
    });
    sd.addEventListener('change', e => { const i = e.target;
      if (i.dataset.line){ const s = selLines(), n = i.dataset.line; O.lines = i.checked ? lineNames().filter(q => q===n || s.includes(q)) : s.filter(q => q !== n); if (O.lines.length===lineNames().length) O.lines = null; keep(); side(); redo(); }
      else if (i.dataset.proc){ const n = i.dataset.proc; O.off = i.checked ? O.off.filter(q => q !== n) : O.off.concat(n); keep(); side(); redo(); }
      else if (i.dataset.opt==='title'){ O.title = i.checked; keep(); side(); later(); }
      else if (i.dataset.opt==='brand'){ O.brand = !i.checked; keep(); redo(); }
      else if (i.dataset.opt==='lname'){ O.lname = i.checked; keep(); side(); later(); }
      else if (i.dataset.opt==='people'){ O.people = i.checked; keep(); redo(); } });
    sd.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.ed) OPEN[d.open ? 'add' : 'delete'](d.dataset.ed); }, true);
    sd.addEventListener('change', e => { const i = e.target;
      if (i.id==='rdFont'){ O.font = i.value; keep(); fontLoad(); later(); }
      else if (i.dataset.rgn){ const v = Math.max(+i.min, Math.min(+i.max, Number(i.value) || 0)); i.value = v; const g = [...sd.querySelectorAll('[data-rg]')].find(q => q.dataset.rg===i.dataset.rgn); if (g) g.value = v; setRg(i.dataset.rgn, v); }
      else if (i.dataset.nm && !i.value.trim()) i.value = lineTx(i.dataset.nm); else if (i.dataset.pn && !i.value.trim()) i.value = procTx(EQUIP.map(nameOf).find(n => n[1]===i.dataset.pn)); });
    sd.addEventListener('input', e => { const i = e.target, put = (o, k, v, d) => { const m = o[O.lang] || (o[O.lang] = {}); if (!v || v===d) delete m[k]; else m[k] = v; keep(); fontLoad(); later(); };
      if (i.dataset.rg){ const v = Number(i.value), n = [...sd.querySelectorAll('[data-rgn]')].find(q => q.dataset.rgn===i.dataset.rg); if (n) n.value = v; setRg(i.dataset.rg, v); }
      else if (i.dataset.col){ O[i.dataset.col] = i.value; keep(); later(); }
      else if (i.dataset.tagc){ O.tagc[i.dataset.tagc] = i.value; keep(); later(); }
      else if (i.dataset.nm) put(O.nm, i.dataset.nm, i.value.trim(), LINE_T[O.lang](i.dataset.nm));
      else if (i.dataset.pn) put(O.pn, i.dataset.pn, i.value.trim(), EQUIP.map(nameOf).find(n => n[1]===i.dataset.pn)[LI[O.lang]]); });
    sd.addEventListener('input', e => { if (e.target.id==='rdTitle'){ const s = e.target.value.trim(); O.titleTx = s===TITLE[O.lang] ? '' : s; keep(); later(); } });
    const touchV = e => MOB.matches && e.pointerType !== 'mouse';   // 휴대폰 손가락은 vInit에서 처리
    cvs.addEventListener('pointerdown', e => { if (O.mode !== 'diag' || touchV(e)) return; drag = {x:e.clientX, y:e.clientY, az:O.az, el:O.el}; cvs.setPointerCapture(e.pointerId); });
    cvs.addEventListener('pointermove', e => { if (!drag || touchV(e)) return; turn(e); });
    const up = e => { if (!drag || touchV(e)) return; drag = null; keep(); later(); }; cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
    let wt = 0; cvs.addEventListener('wheel', e => { if (O.mode !== 'diag') return; e.preventDefault(); O.zoom = Math.max(.6, Math.min(3, O.zoom*(e.deltaY < 0 ? 1.08 : 1/1.08))); later(); clearTimeout(wt); wt = setTimeout(keep, 300); }, {passive:false});
  }
  window.RD = {init, opt:O, refresh:() => { side(); redo(); }};
})();
