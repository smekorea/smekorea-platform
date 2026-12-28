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
  const DEF = {lines:null, off:[], mode:'diag', lang:'ko', bg:'white', ratio:'16:9', az:-32, el:27, zoom:1, title:true, titleTx:'', brand:true, people:true, lname:true, front:'smt', size:2560};
  const O = (() => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem('spaceplan_render') || '{}')); } catch(e){ return Object.assign({}, DEF); } })();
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
    q = hqMat(m).clone(); q.color.convertSRGBToLinear(); if (q.map){ q.map = q.map.clone(); q.map.encoding = THREE.sRGBEncoding; q.map.needsUpdate = true; }
    q.envMapIntensity = Math.max(.22, q.envMapIntensity); MC.set(m, q); return q;
  }
  const lineNames = () => [...new Set(LINES.filter(r => EQUIP.some(e => e.id===r.equip_id)).map(r => r.line))];
  const rowsOf = ln => LINES.filter(r => r.line===ln && EQUIP.some(e => e.id===r.equip_id)).sort((a, b) => (a.seq || 0) - (b.seq || 0));
  const groupsOf = lns => { const s = []; lns.forEach(ln => rowsOf(ln).forEach(r => { const g = nameOf(EQUIP.find(e => e.id===r.equip_id))[0]; if (!s.includes(g)) s.push(g); })); return s; };
  const selLines = () => { const all = lineNames(); return O.lines ? all.filter(n => O.lines.includes(n)) : all; };

  // 라인 하나 → 그룹 (x: 정면에서 볼 때 오른쪽이 0, 정면 = -z)
  // 대각선 모양에서는 조립라인2·코팅라인도 다른 라인처럼 정면을 보고 우→좌로 그림 (상무님 2026-12-29). 저장된 실제 라인 방향은 바꾸지 않음
  const RL2 = ln => /조립\s*라인\s*2|코팅/.test(ln);
  function buildLine(ln, toRight){   // toRight = 실제 방향과 관계없이 1번부터 왼쪽 → 오른쪽 (공정 이름 모양, 상무님 2026-12-27)
    const rows = rowsOf(ln), lr = !!toRight || !RL2(ln) && !!rows.length && rows[0].flow==='LR', G = new THREE.Group(), tags = []; let x = 0;
    const n = rows.length, seq = rows.map((r, i) => ({r, no:i + 1})); if (lr) seq.reverse();
    for (const {r, no} of seq){
      const e = EQUIP.find(q => q.id===r.equip_id), o = e.opt || {}, c0 = equipConv(e, r), nm = nameOf(e), off = O.off.includes(nm[0]);
      const gapIn = o.ghost ? c0.cin : 0, gapOut = o.ghost ? c0.cout : 0;               // 반투명 콘베어 = 설비 사이 빈 간격 → 그리지 않고 자리만 둠
      const ex = o.ghost ? {cin:0, cout:0} : {cin:c0.cin, cout:c0.cout}; if (lr) ex.flip = true; if (r.opt && r.opt.rearTray) ex.rearTray = true;
      const L = e.L + ex.cin + ex.cout, g = equipGroupC(e, L, e.W, e.H, ex); x += lr ? gapOut : gapIn;
      g.position.set(x*M, 0, -e.W/2*M);
      g.traverse(q => {
        if (q.isMesh){ let m = q.material; if (Array.isArray(m) && !O.brand) m = m.find(a => !a.map) || m[0];
          q.material = off ? ((Array.isArray(m) ? m[0] : m).transparent ? DIMG : DIM) : Array.isArray(m) ? m.map(mat) : mat(m);
          const b = Array.isArray(m) ? m[0] : m; q.castShadow = !(b.transparent && b.opacity < .5); q.receiveShadow = !off; }
        else if (q.isLine || q.isLineSegments) q.visible = false; });
      G.add(g); tags.push({no, n:nm, off, x:(x + L/2)*M, w:e.W*M, l:L*M, top:e.shape && /벨트형/.test(e.shape) ? .747 : .758, belt:e.shape && /벨트형/.test(e.shape) ? 0 : .037}); x += L + 2 + (lr ? gapIn : gapOut);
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
    return {s, P, c, r};
  }
  // 고른 방향에서 물건 전체가 여백 안에 들어오게 맞춰 그림. pad = [왼, 오, 위, 아래] 비율
  function shoot(S, W, H, fov, az, el2, pad, zoom, dist){
    W = Math.round(W); H = Math.round(H); const cam = new THREE.PerspectiveCamera(fov, W/H, .1, 1000), a = az*Math.PI/180, q = el2*Math.PI/180, d = S.r*(dist || 3);
    cam.position.set(S.c.x + Math.sin(a)*Math.cos(q)*d, S.c.y + Math.sin(q)*d, S.c.z - Math.cos(a)*Math.cos(q)*d); cam.lookAt(S.c); cam.updateMatrixWorld();
    let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; const v = new THREE.Vector3();
    for (const p of S.P){ v.copy(p).project(cam); const X = (v.x + 1)/2*W, Y = (1 - v.y)/2*H; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const k = Math.max((x1 - x0)/(W*(1 - pad[0] - pad[1])), (y1 - y0)/(H*(1 - pad[2] - pad[3])))/(zoom || 1), w = W*k, h = H*k;
    cam.setViewOffset(W, H, (x0 + x1)/2 - w*(pad[0] + (1 - pad[0] - pad[1])/2), (y0 + y1)/2 - h*(pad[2] + (1 - pad[2] - pad[3])/2), w, h); cam.updateProjectionMatrix();
    R.setSize(W, H, false); R.setClearColor(0, 0); R.render(S.s, cam); return cam;
  }
  const ssOf = (w, h, want) => Math.max(.5, Math.min(want, MAXB/w, MAXB/h, Math.sqrt(15.5e6/(w*h))));   // 메모리 때문에 한 번에 1,550만 점까지만
  function backdrop(x, w, h){ if (O.bg==='none') return; const g = x.createLinearGradient(0, 0, 0, h), P = O.bg==='soft' ? ['#e3e9f1', '#f4f7fa', '#dfe5ed'] : ['#ffffff', '#ffffff', '#f1f3f7']; g.addColorStop(0, P[0]); g.addColorStop(.5, P[1]); g.addColorStop(1, P[2]); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const titleTx = () => O.titleTx || TITLE[O.lang];
  function drawTitle(x, w, fs, pad){ if (!O.title) return 0; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `700 ${fs}px ${FONT}`; x.fillStyle = '#1B3A6B'; x.fillText(titleTx(), pad, pad*.7 + fs); x.fillStyle = '#C8001E'; x.fillRect(pad, pad*.7 + fs*1.32, fs*1.6, Math.max(2, fs*.1)); return pad*.7 + fs*1.6; }

  function paintDiag(cv, w, ss){
    const [a, b] = O.ratio==='a4' ? [297, 210] : O.ratio==='wide' ? [3, 1] : [16, 9], h = Math.round(w*b/a); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    backdrop(x, w, h); const top = O.title ? .13 : .06, k = ssOf(w, h, ss);
    shoot(SC.diag, w*k, h*k, 22, O.az, O.el, [.04, .04, top, .07], O.zoom); x.drawImage(R.domElement, 0, 0, w, h); drawTitle(x, w, w*.021, w*.03);
  }
  // 라인 간판 (상무님 2026-12-29): 인로더 위에 주황색 간판을 라인과 나란히 띄움(기둥 없음). 3D 물건이라 각도를 돌려도 라인 방향 그대로. 앞뒤 어느 쪽에서 봐도 글자가 바로 보임
  function sign(a){
    const f = a.tags.filter(q => q.n[1]==='인로더').sort((p, q) => p.no - q.no)[0], t1 = a.tags.reduce((p, q) => q.no < p.no ? q : p), tx = LINE_T[O.lang](a.ln), px = 200, c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = `700 ${px*.62}px ${FONT}`; const cw = Math.ceil(x.measureText(tx).width + px*.8); c.width = cw; c.height = px; const h = .36, w = h*cw/px;
    x.fillStyle = '#EE6C00'; x.fillRect(0, 0, cw, px); x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(12, 12, cw - 24, px - 24); x.font = `700 ${px*.62}px ${FONT}`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(tx, cw/2, px*.53);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
    const g = new THREE.Group(), face = new THREE.MeshBasicMaterial({map:tex}), side = new THREE.MeshStandardMaterial({color:new THREE.Color(0xB85200).convertSRGBToLinear(), roughness:.7}), y = f ? 1.62 : 2.02;   // 인로더 바로 위. 인로더 없는 조립라인2는 작업대 틀 바로 위
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .06), [side, side, side, side, face, face]); b.position.y = y + h/2; g.add(b);
    const st = a.lr ? 1 : -1; g.position.set(f ? f.x : t1.x + st*(t1.l/2 - w/2), 0, 0); a.G.add(g);   // 인로더가 없는 라인은 라인이 시작하는 끝
  }
  function paintName(cv, w, ss){
    const A = SC.name, maxL = Math.max(...A.map(a => a.L)), gap = 1.1, rows = [];
    A.forEach(a => { const r = rows[rows.length - 1]; if (r && r.len + gap + a.L <= maxL){ r.a.push(a); r.len += gap + a.L; } else rows.push({a:[a], len:a.L}); });
    // 한 장(A4 가로 비율 이내)에 모든 라인이 들어오게: 줄 높이를 필요한 만큼만 쓰고, 넘치면 그림을 줄여 가운데로 (상무님 2026-12-27)
    const pad = w*.022, fs = w*.0084, hd = fs*1.5, gp = fs*.75, th = O.title ? w*.021*1.6 + pad*.95 : pad*.5, u0 = (w - pad*2)/(maxL*1.012), m = cv.getContext('2d'), nr = v => rows.map(r => Math.max(...r.a.map(a => tagRows(m, a, a.L*1.012*v, fs)))), HM = SH;
    const tall = v => th + pad*.3 + nr(v).reduce((q, n) => q + hd + HM*v + fs*(.75 + n*1.7) + gp, 0); let u = u0; const cap = w*210/297; for (let k = 0; k < 40 && tall(u) > cap; k++) u *= .985;
    const NR = nr(u), h = Math.round(tall(u)), img = u*HM, sx0 = (w - maxL*1.012*u)/2;
    cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; backdrop(x, w, h); drawTitle(x, w, w*.021, pad);
    let y = th; rows.forEach((r, ri) => { let ox = sx0;
      if (ri){ x.strokeStyle = '#d5dce7'; x.lineWidth = Math.max(1, w/2600); x.beginPath(); x.moveTo(sx0, y - gp*.5); x.lineTo(w - sx0, y - gp*.5); x.stroke(); }
      r.a.forEach(a => { const iw = Math.round(a.L*1.012*u), ih = Math.round(img), k = ssOf(iw, ih, ss);
        const cam = strip(a, iw*k, ih*k); x.drawImage(R.domElement, ox, y + hd, iw, ih);
        x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `700 ${fs*1.45}px ${FONT}`; x.fillStyle = '#1B3A6B'; const lt = LINE_T[O.lang](a.ln); x.fillText(lt, ox, y + hd*.62);
        labels(x, a, cam, ox, y + hd, iw, ih, fs); ox += (a.L + gap)*u; }); y += hd + img + fs*(.75 + NR[ri]*1.7) + gp; });
  }
  const SH = 2.5, SY = .8;   // 라인 그림의 세로 범위(m)와 가운데 높이
  function tagRows(x, a, iw, fs){   // 공정 이름이 겹치지 않게 놓는 데 필요한 줄 수
    x.font = `700 ${fs}px ${FONT}`; const end = [-1e9, -1e9, -1e9]; let n = 1;
    a.tags.filter(g => !g.off).map(g => ({s:g.n[LI[O.lang]], x:(a.L*1.006 - g.x)/(a.L*1.012)*iw})).sort((p, q) => p.x - q.x).forEach(g => { const half = x.measureText(g.s).width/2 + fs*1.25, cx = Math.max(half, Math.min(iw - half, g.x)); let r = [0, 1, 2].find(i => cx - half > end[i] + fs*.4); if (r==null) r = end.indexOf(Math.min(...end)); end[r] = cx + half; n = Math.max(n, r + 1); }); return n; }
  function strip(a, W, H){ W = Math.round(W); H = Math.round(H); const S = a.S, cam = new THREE.PerspectiveCamera(1, W/H, 1, 2000), d = 60, q = 12*Math.PI/180;   // 멀리서 좁게 봐서 라인끼리 축척이 같음
    const wm = a.L*1.012; cam.fov = 2*Math.atan(wm/2/(W/H)/d)*180/Math.PI; cam.position.set(a.L/2, SY + Math.sin(q)*d, -Math.cos(q)*d); cam.lookAt(a.L/2, SY, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); R.setSize(W, H, false); R.setClearColor(0, 0); R.render(S.s, cam); return cam; }
  function labels(x, a, cam, ox, oy, iw, ih, fs){
    const T = a.tags.filter(g => !g.off).map(g => { const v = new THREE.Vector3(g.x, 0, -g.w/2 - .1).project(cam); return {no:g.no, s:g.n[LI[O.lang]], x:ox + (v.x + 1)/2*iw, y:oy + (1 - v.y)/2*ih}; }).sort((p, q) => p.x - q.x), end = [-1e9, -1e9, -1e9], base = oy + ih + fs*.75;
    T.forEach(g => { x.font = `700 ${fs}px ${FONT}`; const tw = x.measureText(g.s).width, half = tw/2 + fs*1.25, cx = Math.max(ox + half, Math.min(ox + iw - half, g.x)); let r = [0, 1, 2].find(i => cx - half > end[i] + fs*.4); if (r==null) r = end.indexOf(Math.min(...end)); end[r] = cx + half; g.cx = cx; g.tw = tw; g.ly = base + r*fs*1.7; });
    T.forEach(g => { x.strokeStyle = '#9AA7BA'; x.lineWidth = Math.max(1, fs*.06); x.beginPath(); x.moveTo(g.x, g.y + fs*.2); x.lineTo(g.x, g.ly - fs*.8); x.stroke(); });
    T.forEach(g => { x.textAlign = 'center'; x.textBaseline = 'middle'; const bx = g.cx - g.tw/2 - fs*.35; if (O.bg !== 'none'){ x.lineJoin = 'round'; x.strokeStyle = O.bg==='soft' ? '#eef2f7' : '#fff'; x.lineWidth = fs*.45; x.strokeText(g.s, g.cx + fs*.65, g.ly); x.beginPath(); x.arc(bx, g.ly, fs*.78, 0, 7); x.stroke(); }
      x.fillStyle = '#1B3A6B'; x.beginPath(); x.arc(bx, g.ly, fs*.72, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `700 ${fs*.74}px ${FONT}`; x.fillText(g.no, bx, g.ly + fs*.05); x.font = `700 ${fs}px ${FONT}`; x.fillStyle = '#111827'; x.fillText(g.s, g.cx + fs*.65, g.ly); });
  }
  function prepare(){   // 라인·공정·상표 선택이 바뀔 때만 다시 만듦
    const lns = selLines(); SC = null; if (!lns.length) return;
    if (O.mode==='name'){ SC = {name:lns.map(ln => { const a = buildLine(ln, true); a.S = scene(a.G); return a; })}; return; }
    // 실제 현장(상무님 2026-12-26): 좌→우 라인(조립 라인2 → ICT → 코팅라인)은 통로를 두고 우→좌 라인과 마주 봄 → 함께 그릴 때 180° 돌려 흐름 방향을 맞춤. 좌→우 라인만 고르면 정면으로
    const A = lns.map(n => buildLine(n)); if (O.lname) A.forEach(sign); const G = new THREE.Group(), face = A.some(a => !a.lr), maxL = Math.max(...A.map(a => a.L)), rows = [];
    A.forEach(a => { const r = rows[rows.length - 1]; if (r && r.lr===a.lr && r.len + 1.4 + a.L <= maxL + .5){ r.a.push(a); r.len += 1.4 + a.L; } else rows.push({a:[a], len:a.L, lr:a.lr}); });
    // 앞쪽(카메라 쪽)에 둘 라인: smt = SMT-1이 맨 앞 / asm = 조립라인이 앞. 어느 쪽이든 조립 라인1과 2는 통로를 두고 마주 봄
    const isS = r => r.a.some(a => /SMT/i.test(a.ln)), ord = O.front==='smt' ? rows.filter(r => !isS(r)).concat(rows.filter(isS).reverse()) : rows; let z = 0;
    for (let i = ord.length - 1; i >= 0; i--){ const r = ord[i], nx = ord[i + 1], turn = r.lr && face; let x = 0;   // x = 0 이 정면 오른쪽(먼저 시작하는 쪽)
      if (nx) z += r.lr !== nx.lr && nx.lr && face && !isS(r) && !isS(nx) ? GAPF : GAPZ;
      (r.lr && !turn ? r.a.slice().reverse() : r.a).forEach(a => { if (turn){ a.G.rotation.y = Math.PI; a.G.position.set(x + a.L, 0, z); } else a.G.position.set(x, 0, z); G.add(a.G); x += a.L + GAPX; }); }
    SC = {diag:scene(G)};
  }
  function paint(){ raf = 0; if (!box) return; const none = el('rdNone'); if (!SC){ cvs.style.display = 'none'; none.style.display = ''; return; } cvs.style.display = ''; none.style.display = 'none';
    try { const sg = O.mode + '|' + O.ratio; if (sg !== vSig){ vSig = sg; vReset(); }   // 모양·비율이 바뀌면 휴대폰 확대도 처음으로
      const zw = V.z > 1 && cvs.width ? Math.round(Math.min(4096, Math.sqrt(10e6*cvs.width/cvs.height), cvs.offsetWidth*V.z*(window.devicePixelRatio || 1))) : 0;   // 휴대폰 확대: 그 크기에 맞춰 더 선명하게
      if (O.mode==='name') paintName(cvs, Math.max(2200, zw), 1); else if (zw > 1800) paintDiag(cvs, zw, 1); else paintDiag(cvs, drag ? 1200 : 1800, drag ? 1 : 1.5); vApply(); } catch(e){ console.error('라인 렌더링', e); } }
  const later = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const redo = () => { prepare(); later(); };

  /* 휴대폰 전체화면·확대 (2026-12-28): 보기 전용 — O.zoom(저장되는 구도)과 따로 두어 PNG 저장에는 영향 없음. PC에서는 쓰지 않음 */
  const MOB = window.matchMedia('(max-width:800px),(pointer:coarse) and (max-height:500px)'), VMAX = 6;
  const V = {z:1, x:0, y:0}, pts = new Map(); let vSig = '', fs = false, pin = null, pan = null, tap = null, lastTap = null, sharpT = 0;
  function vApply(){ if (!cvs) return; const v = el('rdView'), mx = Math.max(0, (cvs.offsetWidth*V.z - v.clientWidth)/2), my = Math.max(0, (cvs.offsetHeight*V.z - v.clientHeight)/2);
    if (V.z <= 1.01){ V.z = 1; V.x = V.y = 0; } else { V.x = Math.max(-mx, Math.min(mx, V.x)); V.y = Math.max(-my, Math.min(my, V.y)); }
    cvs.style.transform = V.z > 1 ? `translate(${V.x}px,${V.y}px) scale(${V.z})` : ''; const a = el('rdZin'), b = el('rdZout'); if (a) a.disabled = V.z >= VMAX; if (b) b.disabled = V.z <= 1; }
  function vReset(){ V.z = 1; V.x = V.y = 0; pin = pan = null; vApply(); }
  const vMid = () => { const q = cvs.getBoundingClientRect(); return {x:q.left + q.width/2 - V.x, y:q.top + q.height/2 - V.y}; };   // 확대 전 그림 가운데(화면 좌표)
  function vZoom(z, px, py){ const c = vMid(), k = Math.max(1, Math.min(VMAX, z)); V.x = px - c.x - (px - c.x - V.x)*k/V.z; V.y = py - c.y - (py - c.y - V.y)*k/V.z; V.z = k; vApply(); }
  function vSharp(){ clearTimeout(sharpT); sharpT = setTimeout(() => { if (!pts.size && V.z > 1 && cvs.offsetWidth*V.z*(window.devicePixelRatio || 1) > cvs.width*1.1 && cvs.width < 4000) later(); }, 220); }
  function fsSet(on){ if (fs===on) return; fs = on; el('rdView').classList.toggle('fs', on); document.documentElement.classList.toggle('rd-lock', on); el('rdFs').textContent = tr(on ? '닫기' : '전체화면'); vReset(); }
  function vInit(){
    const v = el('rdView'), step = k => { const q = v.getBoundingClientRect(); vZoom(V.z*k, q.left + q.width/2, q.top + q.height/2); vSharp(); };
    // 휴대폰 뒤로가기 = 전체화면만 닫기
    el('rdFs').onclick = () => { if (fs){ if (history.state && history.state.rdfs) history.back(); else fsSet(false); } else { history.pushState({rdfs:1}, ''); fsSet(true); } };
    window.addEventListener('popstate', () => { if (fs) fsSet(false); });
    if (history.state && history.state.rdfs) history.replaceState(null, '');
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
    const fit = () => { if (!MOB.matches){ if (fs) fsSet(false); else if (V.z > 1) vReset(); } else vApply(); }; new ResizeObserver(fit).observe(v); MOB.addEventListener('change', () => { fit(); side(); });
  }
  const turn = e => { O.az = drag.az + (e.clientX - drag.x)*.3; O.az = ((O.az + 180) % 360 + 360) % 360 - 180; O.el = Math.max(3, Math.min(80, drag.el + (e.clientY - drag.y)*.25)); later(); };

  const CSS = `
body.rdonly .wrap>*:not(.topbar):not(#rdPane){display:none!important}
#rdPane{display:flex;gap:0;border:1px solid var(--line);min-height:560px;height:calc(100vh - 120px);background:#fff}
.rd-side{width:264px;flex:none;border-right:1px solid var(--line);background:#F6F7F9;padding:12px 14px;overflow:auto;font-size:13px}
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
.rd-save{width:100%;margin-top:16px;padding:10px;border:0;border-radius:4px;background:var(--point);color:#fff;font:700 14px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center}
.rd-save:disabled{opacity:.5;cursor:default}
.rd-note{font-size:12px;color:var(--text-sub);margin-top:8px;line-height:1.5}
.rd-view{flex:1;overflow:auto;display:flex;padding:14px;background:#E9ECF1}
.rd-view canvas{margin:auto;max-width:100%;max-height:100%;box-shadow:0 0 0 1px var(--line);background:#fff;touch-action:none}
.rd-view.none canvas{background:repeating-conic-gradient(#dfe3ea 0 25%,#fff 0 50%) 0 0/24px 24px}
.rd-view.diag canvas{cursor:grab}
#rdNone{margin:auto;color:var(--text-sub)}
@media(max-width:800px){#rdPane{flex-direction:column;height:auto}.rd-side{width:auto;border-right:0;border-bottom:1px solid var(--line)}.rd-view{min-height:320px}}
.rd-tools{display:none}
@media (max-width:800px),(pointer:coarse) and (max-height:500px){
.rd-view{position:relative;overflow:hidden}
.rd-tools{display:flex;gap:6px;position:absolute;z-index:2;top:8px;right:8px}
.rd-tools button{min-width:40px;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:4px;background:rgba(255,255,255,.94);color:var(--point);font:700 13px 'Noto Sans KR',sans-serif;cursor:pointer;text-align:center;touch-action:manipulation}
.rd-tools .z{padding:0;font-size:20px;line-height:1}
.rd-tools button:disabled{opacity:.4}
.rd-view.fs{position:fixed;inset:0;z-index:9500;min-height:0;padding:0;touch-action:none;overscroll-behavior:none}
.rd-view.fs .rd-tools{top:calc(8px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right))}
html.rd-lock,html.rd-lock body{overflow:hidden}
}`;
  const seg = (k, arr) => `<div class="rd-seg" data-seg="${k}">${arr.map(([v, s, c]) => `<button type="button" data-v="${v}" class="${String(O[k])===String(v) ? 'on ' : ''}${c || ''}">${s}</button>`).join('')}</div>`;
  function side(){
    const all = lineNames(), sl = selLines(), gs = groupsOf(all), use = groupsOf(sl), diag = O.mode==='diag';
    el('rdSide').innerHTML = `<h4>모양</h4>${seg('mode', [['diag', '대각선'], ['name', '공정 이름']])}
      <h4>라인 <button type="button" class="rd-all" data-all="line">${sl.length===all.length ? '모두 끄기' : '모두 켜기'}</button></h4>${all.map(n => `<label class="rd-ck"><input type="checkbox" data-line="${esc1(n)}"${sl.includes(n) ? ' checked' : ''}><span>${esc1(n)}</span></label>`).join('')}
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
      <h4>저장 크기</h4>${seg('size', [['2560', '보통'], ['3840', '크게 (인쇄용)']])}
      <button type="button" class="rd-save" id="rdSave" data-perm="v">이미지 저장 (PNG)</button>
      <div class="rd-note">라인 구성과 설비 모양은 스페이스 플래너의 기준정보를 따릅니다. 라인 사이 간격은 보기 좋게 모은 것으로 실제 배치와 다릅니다.</div>`;
    const v = el('rdView'); v.classList.toggle('diag', diag); v.classList.toggle('name', !diag); v.classList.toggle('none', O.bg==='none');
  }
  function save(){
    if (!SC || busy) return; busy = true; const b = el('rdSave'); b.disabled = true;
    setTimeout(() => { const done = () => { busy = false; b.disabled = false; };
      try { const c = document.createElement('canvas'); if (O.mode==='name') paintName(c, Number(O.size) || 2560, 1.8); else paintDiag(c, Number(O.size) || 2560, 1.8);
        const sl = selLines(), nm = `라인렌더링_${sl.length===lineNames().length ? '전체' : sl.map(s => s.replace(/\s/g, '')).join('_')}_${O.mode==='name' ? '공정이름' : '대각선'}.png`;
        c.toBlob(bl => { if (bl){ download(nm, bl); flash(tr('이미지를 저장했습니다')); } else alert('이미지를 만들지 못했습니다. 저장 크기를 보통으로 바꿔 다시 해 보세요.'); done(); later(); }, 'image/png');
      } catch(e){ console.error('라인 렌더링 저장', e); alert('이미지를 만들지 못했습니다. 저장 크기를 보통으로 바꿔 다시 해 보세요.'); done(); later(); } }, 30);
  }
  async function init(){
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'rdPane'; box.innerHTML = '<div class="rd-side" id="rdSide"></div><div class="rd-view" id="rdView"><canvas id="rdCv" class="no-i18n"></canvas><div id="rdNone" style="display:none">왼쪽에서 라인을 하나 이상 고르세요</div><div class="rd-tools"><button type="button" class="z" id="rdZout" aria-label="축소" disabled>−</button><button type="button" class="z" id="rdZin" aria-label="확대">+</button><button type="button" id="rdFs">전체화면</button></div></div>'; document.querySelector('.wrap').appendChild(box); cvs = el('rdCv');
    await loadEquip(); await loadLines(); if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('700 20px "Noto Sans KR"', '생산라인 조립코팅 SMT-12'), document.fonts.load('400 20px "Noto Sans KR"', '설비')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    if (!lineNames().length){ el('rdNone').textContent = tr('등록된 라인이 없습니다'); el('rdNone').style.display = ''; cvs.style.display = 'none'; return; }
    boot(); side(); vInit(); redo();
    const sd = el('rdSide');
    sd.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const s = b.closest('[data-seg]');
      if (s){ const k = s.dataset.seg; if (String(O[k])===b.dataset.v) return; O[k] = b.dataset.v; keep(); side(); if (k==='mode' || k==='front' || k==='lang') redo(); else if (k !== 'size') later(); return; }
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
      else if (i.dataset.opt==='lname'){ O.lname = i.checked; keep(); redo(); }
      else if (i.dataset.opt==='people'){ O.people = i.checked; keep(); redo(); } });
    sd.addEventListener('input', e => { if (e.target.id==='rdTitle'){ const s = e.target.value.trim(); O.titleTx = s===TITLE[O.lang] ? '' : s; keep(); later(); } });
    const touchV = e => MOB.matches && e.pointerType !== 'mouse';   // 휴대폰 손가락은 vInit에서 처리
    cvs.addEventListener('pointerdown', e => { if (O.mode !== 'diag' || touchV(e)) return; drag = {x:e.clientX, y:e.clientY, az:O.az, el:O.el}; cvs.setPointerCapture(e.pointerId); });
    cvs.addEventListener('pointermove', e => { if (!drag || touchV(e)) return; turn(e); });
    const up = e => { if (!drag || touchV(e)) return; drag = null; keep(); later(); }; cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
    let wt = 0; cvs.addEventListener('wheel', e => { if (O.mode !== 'diag') return; e.preventDefault(); O.zoom = Math.max(.6, Math.min(3, O.zoom*(e.deltaY < 0 ? 1.08 : 1/1.08))); later(); clearTimeout(wt); wt = setTimeout(keep, 300); }, {passive:false});
  }
  window.RD = {init, opt:O, refresh:() => { side(); redo(); }};
})();
