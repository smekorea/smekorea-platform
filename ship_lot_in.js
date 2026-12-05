/* ════════════════════════════════════════════════════════════════════════
   ship_lot_in.js — 입출고LOT관리 : 입고 모드 + 출고 FIFO 검사  (V20261205 준비본)
   ────────────────────────────────────────────────────────────────────────
   · ship_lot.html 의 전역(sbGet/sbPost/sbPatch/sbDelete/showToast/initColResize,
     품목체계표 캐시 lgPnToMakerId 등, itemRows/workerName/DEPT_EMP_MAP)을 그대로 사용
   · DB(lonsid_inbound_lot_fifo_prepare_20261205.sql)가 적용되기 전에는
     dbReady=false → 화면에 아무것도 나타나지 않고 기존 출하LOT관리와 100% 동일하게 동작
   · DB 적용 후에도 LOT관리업체등록에서 「입고LOT관리」 체크된 메이커가 없으면 동일
   · LOT 재고(lot_stock) 수량은 DB 트리거가 계산 — 화면은 기록만 넣고 뺀다
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const ENTITY = 'KOREA';
  const LI = {
    dbReady: false,
    makers: [],            // 입고LOT관리 대상 메이커 행
    inSet: new Set(),      // 입고LOT관리 대상 메이커명
    fifoSet: new Set(),    // FIFO 검사 메이커명
    mode: 'out', inTab: 'reg', lastOutTab: 'list',
    receipts: [], cur: null, scans: [], worker: '',
    locs: [], partners: [], mastersLoaded: false,
    rc: null, rcScans: [], rcRows: [], rcInv: [],
    stock: [], cmp: [], stSort: { k: 'first_in_date', a: true }, cmpSort: { k: 'diff', a: false },
    hist: [], hSort: { k: 'at', a: false },
    _fifoResolve: null
  };

  // ── 공통 ───────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
  const fmt = v => (Math.round(num(v) * 1000) / 1000).toLocaleString();
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => ymd(new Date());
  const fmtTs = v => { if (!v) return '-'; const d = new Date(v); return `${ymd(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ok = r => Array.isArray(r);
  const enc = encodeURIComponent;
  async function getAllRows(table, params) {
    try { const r = await sbGetAll(table, params); return ok(r) ? r : []; }
    catch (e) { console.error(table, e); showToast('⚠ ' + table + ' 조회 실패: ' + e.message, true); return []; }
  }
  function errText(r) { return (r && (r.message || r.hint)) ? (r.message || r.hint) : JSON.stringify(r || '').slice(0, 150); }
  async function rpc(name, body) {
    const res = await fetch(SB_URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: SB_HEADERS, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error((j && j.message) || ('HTTP ' + res.status));
    return j;
  }
  function badge(status) {
    const cls = { '입고중': 'wait', '입고마감': 'done', '차이보류': 'err', '매입확정': 'done', '취소': 'gray' }[status] || 'gray';
    return `<span class="lotx-badge ${cls}">${esc(status)}</span>`;
  }

  // ── 시작: DB 적용 여부 확인 ─────────────────────────────────────────────
  async function init() {
    const rows = await sbGet('scan_required_makers', 'is_active=eq.true&select=id,maker,inbound_lot_required,fifo_check,purchase_slip_mode,qr_sep,qr_order');
    if (!ok(rows)) { LI.dbReady = false; return; }          // 컬럼 없음 = DB 미적용 → 기존 화면 그대로
    LI.dbReady = true;
    $('lotxMakerFields').style.display = '';
    setMakers(rows);
  }
  function setMakers(rows) {
    const act = (rows || []).filter(m => m.is_active !== false);
    LI.makers = act.filter(m => m.inbound_lot_required);
    LI.inSet = new Set(LI.makers.map(m => m.maker));
    LI.fifoSet = new Set(act.filter(m => m.inbound_lot_required && m.fifo_check).map(m => m.maker));
    applyModeVisibility();
  }
  function makerRow(name) { return LI.makers.find(m => m.maker === name) || null; }
  function applyModeVisibility() {
    const on = LI.dbReady && LI.inSet.size > 0;
    $('lotxModeBar').style.display = on ? '' : 'none';
    const bn = document.querySelector('.brand-name');
    if (bn) bn.textContent = on ? '입출고LOT관리 프로세스' : '출하LOT관리 프로세스';
    $('lotxModeHint').textContent = on ? ('입고LOT관리: ' + [...LI.inSet].join(', ')) : '';
    if (!on && LI.mode === 'in') switchMode('out');
  }

  // ── 출고/입고 모드 전환 ────────────────────────────────────────────────
  function switchMode(m) {
    LI.mode = m;
    $('lotxModeOut').classList.toggle('active', m === 'out');
    $('lotxModeIn').classList.toggle('active', m === 'in');
    $('tabbarOut').style.display = m === 'out' ? '' : 'none';
    $('tabbarIn').style.display = m === 'in' ? '' : 'none';
    if (m === 'in') {
      const act = document.querySelector('#tabbarOut .tabbtn.active');
      if (act) LI.lastOutTab = act.id.replace('tabbtn-', '');
      document.querySelectorAll('.tabpanel').forEach(p => { if (!p.classList.contains('lotx-panel')) p.classList.remove('active'); });
      switchInTab(LI.inTab);
    } else {
      switchTab(LI.lastOutTab || 'list');
    }
  }
  async function switchInTab(tab) {
    LI.inTab = tab;
    ['reg', 'recon', 'stock', 'hist'].forEach(x => {
      $('tabbtn-in-' + x).classList.toggle('active', x === tab);
      $('tab-in-' + x).classList.toggle('active', x === tab);
    });
    await ensureMasters();
    if (tab === 'reg') { await loadReceipts(); setTimeout(() => { if (!$('liScanInput').disabled) $('liScanInput').focus(); }, 50); }
    if (tab === 'recon') await loadReconList();
    if (tab === 'stock') await loadStock();
    if (tab === 'hist') { if (!$('liHFrom').value) { const d = new Date(); $('liHFrom').value = ymd(new Date(d.getFullYear(), d.getMonth(), 1)); $('liHTo').value = today(); } }
  }

  // ── 기준정보: 창고·거래처·작업자·품목체계표 ─────────────────────────────
  async function ensureMasters() {
    if (LI.mastersLoaded) return;
    await ensureMakerPnMaster();
    const locs = await sbGet('stock_location', 'entity=eq.' + ENTITY + '&is_active=eq.true&order=sort_no,id&select=id,name');
    LI.locs = ok(locs) ? locs : [];
    LI.partners = await getAllRows('partners', 'select=id,name,alias1,alias2,currency,fx_rule,fx_fixed&order=name,id');
    $('liPartnerList').innerHTML = LI.partners.map(p => `<option value="${esc(p.name)}">`).join('');
    $('liNewLoc').innerHTML = LI.locs.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
    if (!Object.keys(DEPT_EMP_MAP || {}).length && typeof loadDeptEmpMap === 'function') await loadDeptEmpMap();
    const sel = $('liWorker');
    sel.innerHTML = '<option value="">작업자 선택</option>' + Object.keys(DEPT_EMP_MAP || {}).map(dept =>
      `<optgroup label="${esc(dept)}">` + (DEPT_EMP_MAP[dept] || []).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('') + '</optgroup>').join('');
    if (typeof workerName === 'string' && workerName) { sel.value = workerName; LI.worker = workerName; }
    LI.mastersLoaded = true;
  }
  function findPartner(name) {
    const n = String(name || '').trim(); if (!n) return null;
    return LI.partners.find(p => p.name === n) || LI.partners.find(p => p.alias1 === n || p.alias2 === n) || null;
  }
  function onWorker() { LI.worker = $('liWorker').value; refreshScanEnable(); }

  // 품번(LG품번 또는 메이커품번) → 품목체계표 maker_pn_id
  function resolvePn(pn) {
    const t = String(pn || '').trim(); if (!t) return null;
    let id = lgPnToMakerId[t];
    if (id === undefined) {
      const T = t.toUpperCase();
      for (const k in makerIdToMakerPn) { if (String(makerIdToMakerPn[k] || '').toUpperCase() === T) { id = Number(k); break; } }
    }
    if (id === undefined || id === null) return null;
    const lgs = [...(makerIdToLgPns[id] || [])], ics = [...(makerIdToItemCodes[id] || [])];
    return { maker_pn_id: Number(id), maker_pn: makerIdToMakerPn[id] || t, lg_pn: lgPnToMakerId[t] !== undefined ? t : (lgs[0] || null), item_code: ics[0] || null, item_codes: ics, description: makerIdToDescription[id] || '' };
  }
  function parseQr(raw, maker) {
    const m = makerRow(maker) || {};
    const sep = m.qr_sep || '!';
    const order = String(m.qr_order || 'PN,QTY,LOT').toUpperCase().split(',').map(x => x.trim());
    const parts = String(raw).split(sep);
    if (parts.length < order.length) return null;
    const out = {};
    order.forEach((k, i) => { out[k] = (i === order.length - 1) ? parts.slice(i).join(sep) : parts[i]; });
    const qty = num(out.QTY);
    if (!out.PN || !out.LOT || !(qty > 0)) return null;
    return { pn: out.PN.trim(), lot: out.LOT.trim(), qty };
  }

  // ══ ① 입고등록 ═══════════════════════════════════════════════════════
  async function loadReceipts(keepId) {
    const since = ymd(new Date(Date.now() - 45 * 864e5));
    const rows = await sbGet('inbound_lot_receipt', `entity=eq.${ENTITY}&or=(status.in.(입고중,입고마감,차이보류),receipt_date.gte.${since})&order=receipt_date.desc,id.desc&limit=200`);
    LI.receipts = ok(rows) ? rows : [];
    const sel = $('liReceiptSel');
    const want = keepId || (LI.cur && LI.cur.id) || '';
    sel.innerHTML = '<option value="">입고건 선택</option>' + LI.receipts.map(r =>
      `<option value="${r.id}">${esc(r.receipt_no)} · ${esc(r.maker)} · ${esc(r.partner_name || '-')} · ${esc(r.status)}</option>`).join('');
    sel.value = want && LI.receipts.some(r => String(r.id) === String(want)) ? String(want) : '';
    await selectReceipt(sel.value);
  }
  async function selectReceipt(id) {
    LI.cur = LI.receipts.find(r => String(r.id) === String(id)) || null;
    if (LI.cur) {
      LI.scans = await getAllRows('inbound_lot_scan', `receipt_id=eq.${LI.cur.id}&order=id.desc`);
    } else LI.scans = [];
    renderReceiptInfo(); renderScans(); refreshScanEnable();
  }
  function renderReceiptInfo() {
    const r = LI.cur, el = $('liReceiptInfo');
    if (!r) { el.innerHTML = '입고건을 선택하거나 새로 만드세요.'; $('liCloseBtn').style.display = ''; $('liReopenBtn').style.display = 'none'; return; }
    const loc = LI.locs.find(l => l.id === r.location_id);
    el.innerHTML = `${badge(r.status)} <b>${esc(r.receipt_no)}</b> · ${esc(r.receipt_date)} · ${esc(r.maker)} · ${esc(r.partner_name || '매입처 미지정')} · ${esc(loc ? loc.name : '-')} · ${esc(r.supply_kind)}` + (r.note ? `<br>${esc(r.note)}` : '');
    $('liCloseBtn').style.display = r.status === '입고중' ? '' : 'none';
    $('liReopenBtn').style.display = (r.status === '입고마감' || r.status === '차이보류') ? '' : 'none';
  }
  function refreshScanEnable() {
    const can = !!(LI.cur && LI.cur.status === '입고중' && LI.worker);
    const inp = $('liScanInput');
    inp.disabled = !can;
    inp.placeholder = !LI.cur ? '입고건을 먼저 선택' : (LI.cur.status !== '입고중' ? '마감된 입고건 — 스캔 불가' : (!LI.worker ? '작업자를 먼저 선택' : 'QR 스캔 대기'));
    if (can) inp.focus();
  }
  function toggleNewForm() {
    const f = $('liNewForm'); const show = f.style.display === 'none';
    f.style.display = show ? '' : 'none';
    if (show) {
      $('liNewDate').value = today();
      $('liNewMaker').innerHTML = LI.makers.map(m => `<option value="${esc(m.maker)}">${esc(m.maker)}</option>`).join('');
      if (LI.locs.length) $('liNewLoc').value = String(LI.locs[0].id);
      $('liNewPartner').value = ''; $('liNewNote').value = ''; $('liNewKind').value = '직거래';
    }
  }
  async function nextReceiptNo(dateStr) {
    const d = dateStr.replace(/-/g, '');
    const rows = await sbGet('inbound_lot_receipt', `receipt_no=like.IN-${d}-*&select=receipt_no&order=receipt_no.desc&limit=1`);
    const last = ok(rows) && rows[0] ? parseInt(rows[0].receipt_no.split('-')[2], 10) || 0 : 0;
    return `IN-${d}-${String(last + 1).padStart(3, '0')}`;
  }
  async function createReceipt() {
    const date = $('liNewDate').value, maker = $('liNewMaker').value;
    if (!date || !maker) { showToast('⚠ 입고일과 메이커를 입력해주세요', true); return; }
    if (!LI.worker) { showToast('⚠ 작업자를 먼저 선택해주세요', true); return; }
    const pname = $('liNewPartner').value.trim();
    const p = findPartner(pname);
    if (pname && !p && !confirm(`"${pname}"은(는) 등록된 거래처가 아닙니다.\n매입확정 전에 관리자설정 거래처에 등록해야 합니다.\n그대로 만들까요?`)) return;
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      const no = await nextReceiptNo(date);
      const r = await sbPost('inbound_lot_receipt', {
        entity: ENTITY, receipt_no: no, receipt_date: date, maker, partner_id: p ? p.id : null, partner_name: p ? p.name : (pname || null),
        location_id: num($('liNewLoc').value) || null, supply_kind: $('liNewKind').value, note: $('liNewNote').value.trim() || null,
        status: '입고중', created_by: LI.worker
      });
      if (ok(r) && r[0]) { $('liNewForm').style.display = 'none'; showToast(`✓ ${no} 생성`); await loadReceipts(r[0].id); return; }
      if (!(r && String(r.code) === '23505')) { showToast('⚠ 입고건 생성 실패: ' + errText(r), true); return; }
    }
    showToast('⚠ 입고번호가 겹쳤습니다. 다시 눌러주세요', true);
  }

  async function saveInScan(info, raw, scanType, reason) {
    const r = await sbPost('inbound_lot_scan', {
      receipt_id: LI.cur.id, maker_pn_id: info.maker_pn_id, maker_pn: info.maker_pn, lg_pn: info.lg_pn, item_code: info.item_code,
      lot_no: info.lot, qty: info.qty, raw_scan: raw || null, scan_type: scanType, exception_reason: reason || null,
      scanned_by: LI.worker, scanned_at: new Date().toISOString()
    });
    if (!ok(r) || !r[0]) return { err: errText(r) };
    LI.scans.unshift(r[0]);
    return { row: r[0] };
  }
  function lastCard(okFlag, html, row) {
    const el = $('liLastCard');
    el.className = 'lotx-last ' + (okFlag ? 'ok' : 'ng');
    el.innerHTML = html + (row ? ` <button class="lotx-sbtn" style="padding:2px 8px;float:right;" onclick="LotIn.editQty(${row.id})">수량 수정</button>` : '');
    if (typeof playSound === 'function') playSound(okFlag ? 'ok' : 'ng');
  }
  let inQueue = Promise.resolve();
  function onScanKey(e) {
    if (e.key !== 'Enter') return;
    const v = e.target.value; e.target.value = '';
    inQueue = inQueue.then(() => handleInScan(v)).catch(err => { console.error(err); showToast('⚠ 스캔 처리 중 오류', true); });
  }
  async function handleInScan(raw) {
    raw = String(raw || '').trim(); if (!raw || !LI.cur) return;
    const q = parseQr(raw, LI.cur.maker);
    if (!q) { lastCard(false, `<b>QR 형식 불일치</b> · ${esc(raw)}<br>LOT관리업체등록의 QR 규칙을 확인하거나 예외 수기입력을 쓰세요.`); return; }
    const info = resolvePn(q.pn);
    if (!info) { lastCard(false, `<b>품목체계표에 없는 품번</b> · ${esc(q.pn)}<br>메이커별 품목체계표에 먼저 등록해주세요.`); return; }
    const res = await saveInScan(Object.assign(info, { lot: q.lot, qty: q.qty }), raw, 'QR', null);
    if (res.err) { lastCard(false, `<b>저장 실패</b> · ${esc(res.err)}`); return; }
    const box = LI.scans.filter(s => s.maker_pn_id === info.maker_pn_id && s.lot_no === q.lot).length;
    lastCard(true, `<b>✓ 저장</b> · ${esc(info.maker_pn)} / LOT ${esc(q.lot)} / ${fmt(q.qty)} <span style="color:var(--muted);">(이 LOT ${box}번째 BOX)</span>`, res.row);
    renderScans();
  }
  function toggleExcForm() { const f = $('liExcForm'); f.style.display = f.style.display === 'none' ? '' : 'none'; }
  async function addException() {
    if (!LI.cur || LI.cur.status !== '입고중') { showToast('⚠ 입고중인 입고건을 선택해주세요', true); return; }
    if (!LI.worker) { showToast('⚠ 작업자를 먼저 선택해주세요', true); return; }
    const pn = $('liExcPn').value.trim(), lot = $('liExcLot').value.trim(), qty = num($('liExcQty').value), reason = $('liExcReason').value.trim();
    if (!pn || !lot || !(qty > 0)) { showToast('⚠ 품번·LOT·수량을 입력해주세요', true); return; }
    if (!reason) { showToast('⚠ 예외 사유를 입력해주세요', true); return; }
    const info = resolvePn(pn);
    if (!info) { showToast('⚠ 품목체계표에 없는 품번입니다', true); return; }
    const res = await saveInScan(Object.assign(info, { lot, qty }), null, '예외수기', reason);
    if (res.err) { showToast('⚠ 저장 실패: ' + res.err, true); return; }
    ['liExcPn', 'liExcLot', 'liExcQty', 'liExcReason'].forEach(i => $(i).value = '');
    lastCard(true, `<b>✓ 예외 등록</b> · ${esc(info.maker_pn)} / LOT ${esc(lot)} / ${fmt(qty)} · 사유: ${esc(reason)}`, res.row);
    renderScans();
  }
  async function editQty(id) {
    const row = LI.scans.find(s => s.id === id); if (!row) return;
    if (!LI.cur || LI.cur.status !== '입고중') { showToast('⚠ 마감된 입고건은 수정할 수 없습니다', true); return; }
    const v = prompt(`수량 수정 — ${row.maker_pn} / LOT ${row.lot_no}`, row.qty);
    if (v === null) return;
    const q = num(v); if (!(q > 0)) { showToast('⚠ 수량을 정확히 입력해주세요', true); return; }
    const r = await sbPatch('inbound_lot_scan', id, { qty: q });
    if (!ok(r)) { showToast('⚠ 수정 실패: ' + errText(r), true); return; }
    row.qty = q; renderScans(); showToast('✓ 수량 수정');
  }
  async function deleteScan(id) {
    if (!LI.cur || LI.cur.status !== '입고중') { showToast('⚠ 마감된 입고건은 삭제할 수 없습니다', true); return; }
    const row = LI.scans.find(s => s.id === id);
    if (row && row.lot_stock_id) {   // 이미 출고된 수량보다 많이 지우면 LOT 재고가 마이너스가 되므로 막음
      const ls = await sbGet('lot_stock', `id=eq.${row.lot_stock_id}&select=qty_remain`);
      if (ok(ls) && ls[0] && num(ls[0].qty_remain) < num(row.qty)) { showToast(`⚠ 이 LOT은 이미 출고되어 잔여(${fmt(ls[0].qty_remain)})가 삭제 수량보다 적습니다`, true); return; }
    }
    if (!confirm('정말 삭제하시겠습니까?')) return;
    const okDel = await sbDelete('inbound_lot_scan', [id]);
    if (!okDel) { showToast('⚠ 삭제 실패', true); return; }
    LI.scans = LI.scans.filter(s => s.id !== id); renderScans(); showToast('✓ 삭제');
  }
  function groupScans(scans) {
    const g = {};
    scans.forEach(s => {
      const k = s.maker_pn_id + '|' + s.lot_no;
      if (!g[k]) g[k] = { maker_pn_id: s.maker_pn_id, maker_pn: s.maker_pn, lg_pn: s.lg_pn, item_code: s.item_code, lot_no: s.lot_no, box: 0, qty: 0, exc: 0 };
      g[k].box++; g[k].qty += num(s.qty); if (s.scan_type === '예외수기') g[k].exc++;
    });
    return Object.values(g).sort((a, b) => String(a.maker_pn).localeCompare(String(b.maker_pn)) || String(a.lot_no).localeCompare(String(b.lot_no)));
  }
  function renderScans() {
    const sum = groupScans(LI.scans);
    const totQty = sum.reduce((a, b) => a + b.qty, 0), totBox = sum.reduce((a, b) => a + b.box, 0);
    $('liSumCount').textContent = LI.cur ? `${sum.length}개 LOT · ${totBox} BOX · ${fmt(totQty)}` : '';
    $('liSumBody').innerHTML = !LI.cur ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">입고건을 선택하세요</td></tr>'
      : !sum.length ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">아직 스캔이 없습니다</td></tr>'
      : sum.map(r => `<tr><td>${esc(r.maker_pn)}</td><td>${esc(r.lg_pn || '-')}</td><td>${esc(r.lot_no)}</td><td class="num">${r.box}</td><td class="num">${fmt(r.qty)}</td><td>${r.exc ? '<span class="lotx-badge err">예외 ' + r.exc + '</span>' : ''}</td></tr>`).join('')
        + `<tr style="font-weight:700;background:var(--bg-sub);"><td>합계</td><td></td><td></td><td class="num">${totBox}</td><td class="num">${fmt(totQty)}</td><td></td></tr>`;
    const editable = LI.cur && LI.cur.status === '입고중';
    $('liScanBody').innerHTML = LI.scans.map(s => `<tr>
      <td>${fmtTs(s.scanned_at)}</td><td>${esc(s.maker_pn)}</td><td>${esc(s.lot_no)}</td><td class="num">${fmt(s.qty)}</td>
      <td>${s.scan_type === '예외수기' ? '<span class="lotx-badge err">예외</span>' : 'QR'}</td>
      <td style="white-space:normal;">${esc(s.exception_reason || '')}</td><td>${esc(s.scanned_by || '')}</td>
      <td>${editable ? `<button class="lotx-sbtn" style="padding:2px 8px;" onclick="LotIn.editQty(${s.id})">수정</button> <button class="lotx-sbtn danger" style="padding:2px 8px;" onclick="LotIn.deleteScan(${s.id})">삭제</button>` : ''}</td></tr>`).join('');
  }
  async function closeReceipt() {
    if (!LI.cur) return;
    if (!LI.scans.length) { showToast('⚠ 스캔 내역이 없습니다', true); return; }
    const sum = groupScans(LI.scans);
    if (!confirm(`${LI.cur.receipt_no} 입고를 마감할까요?\n${sum.length}개 LOT · ${LI.scans.length} BOX · ${fmt(sum.reduce((a, b) => a + b.qty, 0))}\n\n마감 후 「매입대사·확정」에서 업체 거래명세서와 비교합니다.`)) return;
    const r = await sbPatch('inbound_lot_receipt', LI.cur.id, { status: '입고마감', closed_by: LI.worker || null, closed_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    if (!ok(r)) { showToast('⚠ 마감 실패: ' + errText(r), true); return; }
    showToast('✓ 입고 마감'); await loadReceipts(LI.cur.id);
  }
  async function reopenReceipt() {
    if (!LI.cur) return;
    if (!confirm(`${LI.cur.receipt_no} 마감을 취소하고 다시 스캔할 수 있게 할까요?`)) return;
    const r = await sbPatch('inbound_lot_receipt', LI.cur.id, { status: '입고중', closed_by: null, closed_at: null, updated_at: new Date().toISOString() });
    if (!ok(r)) { showToast('⚠ 처리 실패: ' + errText(r), true); return; }
    showToast('✓ 마감 취소'); await loadReceipts(LI.cur.id);
  }

  // ══ ② 매입대사·확정 ══════════════════════════════════════════════════
  async function loadReconList(keepId) {
    const since = ymd(new Date(Date.now() - 90 * 864e5));
    const rows = await sbGet('inbound_lot_receipt', `entity=eq.${ENTITY}&or=(status.in.(입고마감,차이보류),and(status.eq.매입확정,receipt_date.gte.${since}))&order=receipt_date.desc,id.desc&limit=200`);
    const list = ok(rows) ? rows : [];
    const sel = $('liRcSel'); const want = keepId || (LI.rc && LI.rc.id) || '';
    sel.innerHTML = '<option value="">입고건 선택 (입고 마감된 건)</option>' + list.map(r => `<option value="${r.id}">${esc(r.receipt_no)} · ${esc(r.maker)} · ${esc(r.partner_name || '-')} · ${esc(r.status)}</option>`).join('');
    LI._rcList = list;
    sel.value = want && list.some(r => String(r.id) === String(want)) ? String(want) : '';
    await selectRecon(sel.value);
  }
  async function selectRecon(id) {
    LI.rc = (LI._rcList || []).find(r => String(r.id) === String(id)) || null;
    LI.rcRows = []; LI.rcInv = [];
    if (!LI.rc) { $('liRcInfo').innerHTML = ''; $('liRcBody').innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px;">입고건을 선택하고 명세서를 붙여넣은 뒤 「비교하기」</td></tr>'; $('liRcResult').textContent = ''; $('liRcModeNote').textContent = ''; return; }
    LI.rcScans = await getAllRows('inbound_lot_scan', `receipt_id=eq.${LI.rc.id}&order=id`);
    const r = LI.rc;
    $('liRcInfo').innerHTML = `${badge(r.status)} ${esc(r.receipt_date)} · ${esc(r.partner_name || '매입처 미지정')} · ${esc(r.supply_kind)}` + (r.diff_note ? ` · 보류사유: ${esc(r.diff_note)}` : '') + (r.trade_slip_id ? ` · 매입전표 #${r.trade_slip_id}` : '');
    $('liInvNo').value = r.invoice_no || '';
    $('liInvPaste').value = (r.invoice_lines || []).map(x => [x.pn, x.qty, x.price == null ? '' : x.price].join('\t')).join('\n');
    $('liDiffNote').value = r.diff_note || '';
    const mode = (makerRow(r.maker) || {}).purchase_slip_mode || '명세서대사';
    $('liRcModeNote').textContent = mode === '명세서대사'
      ? '확정하면 매입매출관리에 매입전표를 만들고, 거래처·단가·환율이 모두 있으면 바로 확정합니다. 빠진 값이 있으면 「작성중」으로 남겨 매입매출관리에서 마무리합니다.'
      : `이 메이커는 매입전표 방식이 「${mode}」입니다 — 확정하면 입고건만 매입확정으로 바뀌고, 전표는 매입매출관리에서 등록합니다.`;
    compareRecon(true);
  }
  function parseInvoice(text) {
    return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const c = l.split(/\t|,(?=\s*[\d.]+\s*(?:,|$))|\s{2,}/).map(x => x.trim());
      return { pn: c[0], qty: num(c[1]), price: c[2] === undefined || c[2] === '' ? null : num(c[2]) };
    }).filter(x => x.pn);
  }
  function compareRecon(silent) {
    if (!LI.rc) { if (!silent) showToast('⚠ 입고건을 선택해주세요', true); return; }
    LI.rcInv = parseInvoice($('liInvPaste').value);
    const by = {};
    groupScans(LI.rcScans).forEach(g => {
      if (!by[g.maker_pn_id]) by[g.maker_pn_id] = { maker_pn_id: g.maker_pn_id, maker_pn: g.maker_pn, item_code: g.item_code, scan: 0, inv: 0, price: null, note: [] };
      by[g.maker_pn_id].scan += g.qty;
    });
    const extra = [];
    LI.rcInv.forEach(x => {
      const info = resolvePn(x.pn);
      if (!info) { extra.push({ maker_pn: x.pn, item_code: null, scan: 0, inv: x.qty, price: x.price, note: ['품목체계표에 없는 품번'] }); return; }
      const t = by[info.maker_pn_id] || (by[info.maker_pn_id] = { maker_pn_id: info.maker_pn_id, maker_pn: info.maker_pn, item_code: info.item_code, scan: 0, inv: 0, price: null, note: [] });
      t.inv += x.qty; if (x.price != null) t.price = x.price;
      if (!t.item_code) t.item_code = info.item_code;
    });
    LI.rcRows = Object.values(by).concat(extra);
    LI.rcRows.forEach(r => {
      if (!r.item_code) r.note.push('품목코드 없음');
      if (r.maker_pn_id && (makerIdToItemCodes[r.maker_pn_id] || new Set()).size > 1) r.note.push('품목코드 여러 개 — 첫 번째 사용');
    });
    const hasInv = LI.rcInv.length > 0;
    const nDiff = LI.rcRows.filter(r => r.scan !== r.inv).length;
    $('liRcResult').textContent = !hasInv ? '명세서를 붙여넣으세요' : (nDiff ? `차이 ${nDiff}건` : '차이 없음 — 확정 가능');
    $('liRcBody').innerHTML = !LI.rcRows.length ? '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px;">스캔 내역이 없습니다</td></tr>'
      : LI.rcRows.map(r => { const d = r.inv - r.scan; return `<tr>
        <td>${esc(r.maker_pn)}</td><td>${esc(r.item_code || '-')}</td><td class="num">${fmt(r.scan)}</td><td class="num">${hasInv ? fmt(r.inv) : '-'}</td>
        <td class="num ${!hasInv ? '' : (d ? 'diff-ng' : 'diff-ok')}">${hasInv ? (d > 0 ? '+' : '') + fmt(d) : '-'}</td>
        <td class="num">${r.price == null ? '-' : fmt(r.price)}</td><td style="white-space:normal;">${esc(r.note.join(' · '))}</td></tr>`; }).join('');
  }
  async function holdRecon() {
    if (!LI.rc) return;
    if (LI.rc.status === '매입확정') { showToast('⚠ 이미 매입확정된 건입니다', true); return; }
    const note = $('liDiffNote').value.trim();
    if (!note) { showToast('⚠ 차이 보류 사유를 입력해주세요', true); return; }
    compareRecon(true);
    const r = await sbPatch('inbound_lot_receipt', LI.rc.id, { status: '차이보류', diff_note: note, invoice_no: $('liInvNo').value.trim() || null, invoice_lines: LI.rcInv, updated_at: new Date().toISOString() });
    if (!ok(r)) { showToast('⚠ 저장 실패: ' + errText(r), true); return; }
    showToast('✓ 차이 보류로 저장'); await loadReconList(LI.rc.id);
  }
  function partnerFx(p, dateStr, fxMap) {
    const cur = (p && p.currency) || 'KRW'; if (cur === 'KRW') return { currency: 'KRW', fx_rate: 1 };
    const rule = p.fx_rule || '전월평균';
    if (rule === '계약고정') return { currency: cur, fx_rate: num(p.fx_fixed) || null };
    const x = new Date(dateStr + 'T00:00:00'); x.setDate(1); x.setMonth(x.getMonth() - 1);
    const ym = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0');
    return { currency: cur, fx_rate: fxMap[ym + '|' + cur] || null };
  }
  async function confirmRecon() {
    if (!LI.rc) { showToast('⚠ 입고건을 선택해주세요', true); return; }
    const rc = LI.rc;
    if (rc.status === '매입확정') { showToast('⚠ 이미 매입확정된 건입니다', true); return; }
    compareRecon(true);
    if (!LI.rcInv.length) { showToast('⚠ 업체 거래명세서 수량을 붙여넣어 주세요', true); return; }
    const diffs = LI.rcRows.filter(r => r.scan !== r.inv);
    if (diffs.length) { showToast(`⚠ 차이 ${diffs.length}건 — 차이가 0일 때만 확정할 수 있습니다 (또는 차이 보류)`, true); return; }
    const who = LI.worker || (typeof workerName === 'string' && workerName) || '';
    if (!who) { showToast('⚠ 「입고등록」에서 작업자를 먼저 선택해주세요', true); return; }
    const mode = (makerRow(rc.maker) || {}).purchase_slip_mode || '명세서대사';
    let slipId = null, msg = '';
    if (mode === '명세서대사') {
      if (LI.rcRows.some(r => !r.item_code)) { showToast('⚠ 품목코드가 없는 품번이 있어 전표를 만들 수 없습니다 (품목체계표 확인)', true); return; }
      if (!confirm(`${rc.receipt_no} 매입등록을 확정할까요?\n품목 ${LI.rcRows.length}건 · 매입전표를 만듭니다.`)) return;
      const p = rc.partner_id ? (LI.partners.find(x => x.id === rc.partner_id) || null) : null;
      const st = await sbGet('trade_setting', 'entity=eq.' + ENTITY + '&select=default_vat_pct');
      const vp = ok(st) && st[0] ? num(st[0].default_vat_pct) : 10;
      const fxMap = {}; (await getAllRows('fx_month', 'select=ym,currency,rate&order=ym,currency')).forEach(x => fxMap[x.ym + '|' + x.currency] = num(x.rate));
      const fx = partnerFx(p, rc.receipt_date, fxMap);
      const dl = rc.supply_kind === 'LG사급', foreign = fx.currency !== 'KRW';
      const lines = LI.rcRows.map((r, i) => {
        const pr = dl ? 0 : num(r.price); const sup = dl ? 0 : Math.round(r.inv * pr * 100) / 100;
        return { line_no: i + 1, item_code: r.item_code, description: makerIdToDescription[r.maker_pn_id] || r.maker_pn, brand: rc.maker, qty: r.inv, unit_price: pr, supply_amt: foreign ? sup : Math.round(sup), vat_amt: (dl || foreign) ? 0 : Math.round(sup * vp / 100), note: 'LOT입고 ' + rc.receipt_no };
      });
      const sup = lines.reduce((a, b) => a + b.supply_amt, 0), vat = lines.reduce((a, b) => a + b.vat_amt, 0);
      const emp = Object.keys(DEPT_EMP_MAP || {}).find(d => (DEPT_EMP_MAP[d] || []).includes(who)) || null;
      const head = await sbPost('trade_slip', {
        entity: ENTITY, slip_type: '매입', slip_date: rc.receipt_date, partner_id: p ? p.id : null, partner_name: p ? p.name : rc.partner_name,
        dept: emp, manager: who, location_id: rc.location_id, currency: fx.currency, fx_rate: fx.fx_rate, vat_type: foreign ? '영세' : '과세',
        status: '작성중', source_type: '입고LOT', source_id: rc.id, supply_kind: rc.supply_kind, supply_total: sup, vat_total: vat, total: sup + vat,
        note: '입출고LOT관리 ' + rc.receipt_no + (rc.invoice_no ? ' / 업체명세서 ' + rc.invoice_no : ''), created_by: who
      });
      if (!ok(head) || !head[0]) { showToast('⚠ 매입전표 생성 실패: ' + errText(head), true); return; }
      slipId = head[0].id;
      const ln = await sbPost('trade_slip_line', lines.map(l => Object.assign({ slip_id: slipId }, l)));
      if (!ok(ln)) { await sbDelete('trade_slip', [slipId]); showToast('⚠ 전표 품목 저장 실패: ' + errText(ln), true); return; }
      const missing = [];
      if (!p) missing.push('거래처');
      if (!dl && lines.some(l => !(l.unit_price > 0))) missing.push('단가');
      if (foreign && !(num(fx.fx_rate) > 0)) missing.push('환율');
      if (!missing.length) {
        try { const res = await rpc('confirm_trade_slip', { p_slip_id: slipId, p_user: who + ' (입고LOT 매입확정)', p_warnings: [] }); msg = `매입전표 ${res && res.slip_no ? res.slip_no : ''} 확정`; }
        catch (e) { msg = '매입전표 작성중으로 저장 (자동 확정 실패: ' + e.message + ')'; }
      } else msg = `매입전표 작성중으로 저장 — ${missing.join('·')} 입력 후 매입매출관리에서 확정하세요`;
    } else {
      if (!confirm(`${rc.receipt_no} 매입등록을 확정할까요?\n전표는 매입매출관리에서 「${mode}」로 등록합니다.`)) return;
      msg = `입고건 매입확정 — 매입전표는 매입매출관리에서 ${mode}`;
    }
    const r = await sbPatch('inbound_lot_receipt', rc.id, {
      status: '매입확정', invoice_no: $('liInvNo').value.trim() || null, invoice_lines: LI.rcInv, diff_note: null,
      trade_slip_id: slipId, confirmed_by: who, confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString()
    });
    if (!ok(r)) { showToast('⚠ 입고건 상태 저장 실패: ' + errText(r), true); return; }
    showToast('✓ ' + msg); await loadReconList(rc.id);
  }

  // ══ ③ LOT 재고현황 + 회계 재고 대조 ═════════════════════════════════
  async function loadStock() {
    await ensureMasters();
    LI.stock = await getAllRows('lot_stock', `entity=eq.${ENTITY}&order=maker_pn,first_in_date,id`);
    // 매입 미확정 입고분 (lot_stock_id 별)
    const openRc = await getAllRows('inbound_lot_receipt', `entity=eq.${ENTITY}&status=in.(입고중,입고마감,차이보류)&select=id&order=id`);
    const uinByLot = {};
    if (openRc.length) {
      const ids = openRc.map(r => r.id);
      for (let i = 0; i < ids.length; i += 100) {
        (await getAllRows('inbound_lot_scan', `receipt_id=in.(${ids.slice(i, i + 100).join(',')})&select=id,lot_stock_id,qty&order=id`)).forEach(s => { uinByLot[s.lot_stock_id] = (uinByLot[s.lot_stock_id] || 0) + num(s.qty); });
      }
    }
    LI.stock.forEach(s => { s.uin = uinByLot[s.id] || 0; });
    // 매출 미확정 출고분: 출고 LOT → 출하일정 → 확정 매출전표 여부
    const outs = await getAllRows('ship_lot_item_lot', 'lot_stock_id=not.is.null&select=id,qty,lot_stock_id,ship_lot_item(ship_schedule_id)&order=id');
    const sids = [...new Set(outs.map(o => o.ship_lot_item && o.ship_lot_item.ship_schedule_id).filter(Boolean))];
    const confirmed = new Set();
    for (let i = 0; i < sids.length; i += 150) {
      (await getAllRows('trade_slip', `source_type=eq.출하&status=eq.확정&source_id=in.(${sids.slice(i, i + 150).join(',')})&select=id,source_id&order=id`)).forEach(x => confirmed.add(x.source_id));
    }
    const uoutByLot = {};
    outs.forEach(o => { const sid = o.ship_lot_item && o.ship_lot_item.ship_schedule_id; if (!confirmed.has(sid)) uoutByLot[o.lot_stock_id] = (uoutByLot[o.lot_stock_id] || 0) + num(o.qty); });
    LI.stock.forEach(s => { s.uout = uoutByLot[s.id] || 0; });
    // 회계 재고 (stock_ledger) — 품목코드 기준 합계
    const byPn = {};
    LI.stock.forEach(s => {
      const k = s.maker_pn_id;
      if (!byPn[k]) byPn[k] = { maker_pn_id: k, maker_pn: s.maker_pn, maker: s.maker, lot: 0, book: 0, uin: 0, uout: 0, codes: [...(makerIdToItemCodes[k] || [])] };
      byPn[k].lot += num(s.qty_remain); byPn[k].uin += s.uin; byPn[k].uout += s.uout;
    });
    const allCodes = [...new Set(Object.values(byPn).flatMap(x => x.codes))];
    const book = {};
    for (let i = 0; i < allCodes.length; i += 80) {
      const part = allCodes.slice(i, i + 80).map(c => '"' + String(c).replace(/"/g, '') + '"').join(',');
      (await getAllRows('stock_ledger', `entity=eq.${ENTITY}&is_sample=not.is.true&item_code=in.(${enc(part)})&select=id,item_code,qty&order=id`)).forEach(x => { book[x.item_code] = (book[x.item_code] || 0) + num(x.qty); });
    }
    LI.cmp = Object.values(byPn).map(x => {
      x.book = x.codes.reduce((a, c) => a + (book[c] || 0), 0);
      x.diff = x.lot - x.book;
      x.expected = x.uin - x.uout;   // 정상 차이 = 매입 미확정 입고 − 매출 미확정 출고
      x.okFlag = Math.abs(x.diff - x.expected) < 1e-6;
      return x;
    });
    const ms = $('liStMaker'), keep = ms.value;
    ms.innerHTML = '<option value="">전체 메이커</option>' + [...new Set(LI.stock.map(s => s.maker).filter(Boolean))].map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
    ms.value = keep;
    renderStock();
  }
  function sortArr(arr, st) { const k = st.k, d = st.a ? 1 : -1; return arr.slice().sort((a, b) => { const x = a[k], y = b[k]; if (typeof x === 'number' || typeof y === 'number') return (num(x) - num(y)) * d; return String(x == null ? '' : x).localeCompare(String(y == null ? '' : y)) * d; }); }
  function setSortIcons(tableId, st, keyMap) {
    document.querySelectorAll('#' + tableId + ' th.sortable').forEach(th => {
      const old = th.querySelector('.sort-icon'); if (old) old.remove();
      const m = (th.getAttribute('onclick') || '').match(/'([a-z_]+)'\)/);
      if (m && m[1] === st.k) { const sp = document.createElement('span'); sp.className = 'sort-icon'; sp.textContent = st.a ? '↑' : '↓'; th.insertBefore(sp, th.querySelector('.col-resizer')); }
    });
  }
  function stockFiltered() {
    const mk = $('liStMaker').value, q = $('liStSearch').value.trim().toUpperCase(), hide = $('liStHideZero').checked;
    return LI.stock.filter(s => (!mk || s.maker === mk) && (!hide || num(s.qty_remain) !== 0) &&
      (!q || [s.maker_pn, s.lg_pn, s.lot_no].some(v => String(v || '').toUpperCase().includes(q))));
  }
  function renderStock() {
    const mk = $('liStMaker').value, q = $('liStSearch').value.trim().toUpperCase();
    const cmp = sortArr(LI.cmp.filter(c => (!mk || c.maker === mk) && (!q || String(c.maker_pn || '').toUpperCase().includes(q))), LI.cmpSort);
    $('liCmpBody').innerHTML = !cmp.length ? '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:14px;">LOT 재고가 없습니다</td></tr>'
      : cmp.map(c => `<tr><td>${esc(c.maker_pn)}</td><td class="num">${fmt(c.lot)}</td><td class="num">${fmt(c.book)}</td>
        <td class="num ${c.diff ? 'diff-ng' : ''}">${c.diff > 0 ? '+' : ''}${fmt(c.diff)}</td><td class="num">${fmt(c.uin)}</td><td class="num">${fmt(c.uout)}</td>
        <td>${c.okFlag ? '<span class="lotx-badge done">정상</span>' : '<span class="lotx-badge err">확인 필요</span>'}</td></tr>`).join('');
    const rows = sortArr(stockFiltered(), LI.stSort);
    $('liStockBody').innerHTML = !rows.length ? '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:14px;">해당 LOT이 없습니다</td></tr>'
      : rows.map(s => `<tr><td>${esc(s.maker || '')}</td><td>${esc(s.maker_pn || '')}</td><td>${esc(s.lg_pn || '')}</td><td>${esc(s.lot_no)}</td><td>${esc(s.first_in_date)}</td>
        <td class="num">${fmt(s.qty_in)}</td><td class="num">${fmt(s.qty_out)}</td><td class="num" style="font-weight:700;">${fmt(s.qty_remain)}</td>
        <td>${s.uin ? `<span class="lotx-badge wait">매입 미확정 ${fmt(s.uin)}</span>` : ''}</td></tr>`).join('');
    setSortIcons('liCmpTable', LI.cmpSort); setSortIcons('liStockTable', LI.stSort);
  }
  function sortStock(k) { LI.stSort = { k, a: LI.stSort.k === k ? !LI.stSort.a : true }; renderStock(); }
  function sortCmp(k) { LI.cmpSort = { k, a: LI.cmpSort.k === k ? !LI.cmpSort.a : true }; renderStock(); }
  function downloadStock() {
    if (typeof XLSX === 'undefined') { showToast('⚠ 엑셀 모듈을 불러오지 못했습니다', true); return; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(LI.cmp.map(c => ({ 메이커품번: c.maker_pn, 'LOT 재고': c.lot, '회계 재고': c.book, 차이: c.diff, '미확정 입고분': c.uin, '미확정 출고분': c.uout, 판정: c.okFlag ? '정상' : '확인 필요' }))), '품번별대조');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stockFiltered().map(s => ({ 메이커: s.maker, 메이커품번: s.maker_pn, LG품번: s.lg_pn, LOT: s.lot_no, 최초입고일: s.first_in_date, 누적입고: num(s.qty_in), 누적출고: num(s.qty_out), 잔여: num(s.qty_remain), '매입 미확정': s.uin }))), 'LOT별재고');
    XLSX.writeFile(wb, `LOT재고현황_${today()}.xlsx`);
  }

  // ══ ④ 예외·FIFO 이력 ════════════════════════════════════════════════
  async function loadHist() {
    const f = $('liHFrom').value, t2 = $('liHTo').value;
    if (!f || !t2) { showToast('⚠ 기간을 선택해주세요', true); return; }
    const from = new Date(f + 'T00:00:00').toISOString(), to = new Date(t2 + 'T23:59:59').toISOString();
    const inExc = await getAllRows('inbound_lot_scan', `scan_type=eq.예외수기&scanned_at=gte.${from}&scanned_at=lte.${to}&select=*,inbound_lot_receipt(receipt_no,maker)&order=scanned_at.desc`);
    const outExc = await getAllRows('ship_lot_item_lot', `maker_pn_id=not.is.null&or=(fifo_ok.eq.false,lot_stock_id.is.null)&created_at=gte.${from}&created_at=lte.${to}&select=*,ship_lot_item(item_code,ship_schedule_id)&order=created_at.desc`);
    LI.hist = inExc.map(s => ({ at: s.scanned_at, type: '입고예외', maker_pn: s.maker_pn, lot: s.lot_no, qty: num(s.qty), expected: '', reason: s.exception_reason, by: s.scanned_by, rel: (s.inbound_lot_receipt && s.inbound_lot_receipt.receipt_no) || '' }))
      .concat(outExc.map(o => ({ at: o.created_at, type: o.lot_stock_id ? 'FIFO위반' : '미입고LOT', maker_pn: makerIdToMakerPn[o.maker_pn_id] || o.maker_pn_id, lot: o.lot_no, qty: num(o.qty), expected: o.fifo_expected_lot || '', reason: o.fifo_reason, by: o.fifo_reason_by || o.created_by, rel: o.ship_lot_item ? ('출하일정 ' + o.ship_lot_item.ship_schedule_id + ' / ' + (o.ship_lot_item.item_code || '')) : '' })));
    renderHist();
  }
  function histFiltered() { const ty = $('liHType').value; return LI.hist.filter(h => !ty || h.type === ty); }
  function renderHist() {
    const rows = sortArr(histFiltered(), LI.hSort);
    const lbl = { '입고예외': ['err', '입고 예외'], 'FIFO위반': ['wait', 'FIFO 위반'], '미입고LOT': ['err', '미입고 LOT'] };
    $('liHistBody').innerHTML = !rows.length ? '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px;">해당 기간에 예외가 없습니다</td></tr>'
      : rows.map(h => `<tr><td>${fmtTs(h.at)}</td><td><span class="lotx-badge ${lbl[h.type][0]}">${lbl[h.type][1]}</span></td><td>${esc(h.maker_pn)}</td><td>${esc(h.lot)}</td>
        <td class="num">${fmt(h.qty)}</td><td>${esc(h.expected)}</td><td style="white-space:normal;">${esc(h.reason || '')}</td><td>${esc(h.by || '')}</td><td>${esc(h.rel)}</td></tr>`).join('');
    setSortIcons('liHistTable', LI.hSort);
  }
  function sortHist(k) { LI.hSort = { k, a: LI.hSort.k === k ? !LI.hSort.a : true }; renderHist(); }
  function downloadHist() {
    if (typeof XLSX === 'undefined') { showToast('⚠ 엑셀 모듈을 불러오지 못했습니다', true); return; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(histFiltered().map(h => ({ 일시: fmtTs(h.at), 구분: h.type, 메이커품번: h.maker_pn, LOT: h.lot, 수량: h.qty, '먼저 나가야 할 LOT': h.expected, 사유: h.reason || '', 입력자: h.by || '', 관련: h.rel }))), '예외FIFO이력');
    XLSX.writeFile(wb, `예외FIFO이력_${$('liHFrom').value}_${$('liHTo').value}.xlsx`);
  }

  // ══ 출고(바코드검수) FIFO 검사 — ship_lot.html processScan 에서 호출 ══════
  // 반환: {track:false} 대상 아님 / {cancel:true} 취소 / {track:true, maker_pn_id, fifo_ok, reason, expected}
  async function checkOut(item, scannedPn, qty, lot) {
    if (!LI.dbReady || !LI.inSet.size || !item) return { track: false };
    const row = (typeof itemRows !== 'undefined' ? itemRows : []).find(r => r.item_code === item.item_code);
    const maker = row && row.maker;
    if (!maker || !LI.inSet.has(maker)) return { track: false };
    let mid = lgPnToMakerId[String(scannedPn || '').trim()];
    if (mid === undefined && item.lg_pn) mid = lgPnToMakerId[item.lg_pn];
    if (mid === undefined) return { track: false };
    const out = { track: true, maker_pn_id: Number(mid), fifo_ok: null, reason: null, expected: null };
    if (!LI.fifoSet.has(maker)) return out;
    const lotNo = String(lot || '').trim();
    const rows = await sbGet('lot_stock', `entity=eq.${ENTITY}&maker_pn_id=eq.${mid}&qty_remain=gt.0&select=id,lot_no,first_in_date,qty_remain&order=first_in_date,id`);
    const avail = ok(rows) ? rows : [];
    const mine = avail.find(r => r.lot_no === lotNo);
    const oldest = avail[0] || null;
    let kind = null, msg = '';
    const pnShow = esc(item.maker_pn || item.item_code);
    if (!mine) {
      kind = '미입고 LOT';
      msg = `<b>${pnShow}</b> · 스캔 LOT <b>${esc(lotNo)}</b>은(는) 입고 기록이 없거나 잔여가 없습니다.` + (oldest ? `<br>먼저 나가야 할 LOT: <b>${esc(oldest.lot_no)}</b> (최초입고 ${esc(oldest.first_in_date)}, 잔여 ${fmt(oldest.qty_remain)})` : '<br>이 품번은 입고된 LOT 재고가 없습니다.');
    } else if (oldest && oldest.first_in_date < mine.first_in_date) {
      kind = 'FIFO 순서 아님';
      msg = `<b>${pnShow}</b><br>스캔 LOT: <b>${esc(lotNo)}</b> (최초입고 ${esc(mine.first_in_date)})<br>먼저 나가야 할 LOT: <b>${esc(oldest.lot_no)}</b> (최초입고 ${esc(oldest.first_in_date)}, 잔여 ${fmt(oldest.qty_remain)})`;
    } else if (num(qty) > num(mine.qty_remain)) {
      kind = '잔여 초과';
      msg = `<b>${pnShow}</b> · LOT <b>${esc(lotNo)}</b> 잔여 ${fmt(mine.qty_remain)}보다 많은 ${fmt(qty)}을(를) 출고합니다.`;
    }
    if (!kind) { out.fifo_ok = true; return out; }
    const who = (typeof workerName === 'string' && workerName) || '';
    const ans = await askFifo(kind, msg, who);
    if (!ans) return { cancel: true };
    out.fifo_ok = false; out.reason = `[${kind}] ${ans}`; out.expected = oldest && oldest.lot_no !== lotNo ? oldest.lot_no : null; out.by = who;
    return out;
  }
  function askFifo(kind, msg, who) {
    $('liFifoTitle').textContent = '⚠ ' + kind;
    $('liFifoMsg').innerHTML = msg;
    $('liFifoReason').value = '';
    $('liFifoWho').textContent = '입력자: ' + (who || '-') + ' (자동)';
    $('liFifoModal').classList.add('show');
    if (typeof playSound === 'function') playSound('ng');
    setTimeout(() => $('liFifoReason').focus(), 50);
    return new Promise(res => { LI._fifoResolve = res; });
  }
  function fifoAnswer(go) {
    if (go) {
      const v = $('liFifoReason').value.trim();
      if (!v) { showToast('⚠ 사유를 입력해주세요', true); $('liFifoReason').focus(); return; }
      $('liFifoModal').classList.remove('show'); const r = LI._fifoResolve; LI._fifoResolve = null; if (r) r(v);
    } else {
      $('liFifoModal').classList.remove('show'); const r = LI._fifoResolve; LI._fifoResolve = null; if (r) r(null);
    }
    const si = $('scanInput'); if (si) setTimeout(() => si.focus(), 50);
  }
  // 출고 LOT 기록 (lot_stock 차감은 DB 트리거)
  async function recordOut(itemCode, logId, chk, qty, lot, raw) {
    if (!chk || !chk.track) return;
    const row = (typeof itemRows !== 'undefined' ? itemRows : []).find(r => r.item_code === itemCode);
    if (!row) return;
    const r = await sbPost('ship_lot_item_lot', {
      ship_lot_item_id: row.id, lot_no: String(lot || '').trim(), qty: num(qty), created_by: (typeof workerName === 'string' && workerName) || null, created_at: new Date().toISOString(),
      ship_lot_log_id: logId || null, maker_pn_id: chk.maker_pn_id, fifo_ok: chk.fifo_ok, fifo_reason: chk.reason, fifo_reason_by: chk.reason ? (chk.by || null) : null,
      fifo_expected_lot: chk.expected, raw_scan: raw || null
    });
    if (!ok(r)) { console.error('출고 LOT 기록 실패', r); showToast('⚠ 출고 LOT 기록 실패 — LOT 재고에 반영되지 않았습니다', true); }
  }

  // ══ LOT관리업체등록 표 확장 ══════════════════════════════════════════
  function onMakersLoaded(list) {
    if (!LI.dbReady) return;
    setMakers(list);
    const tr = document.querySelector('#makerTable thead tr');
    if (tr && !tr.querySelector('.lotx-th')) {
      const last = tr.lastElementChild;
      ['입고LOT관리', 'FIFO검사', '매입전표방식', 'QR규칙'].forEach((h, i) => {
        const th = document.createElement('th'); th.className = 'lotx-th'; th.style.width = [86, 72, 96, 120][i] + 'px';
        th.innerHTML = esc(h) + '<div class="col-resizer"></div>'; tr.insertBefore(th, last);
      });
      $('makerTable').querySelectorAll('th').forEach(th => { th.style.width = th.style.width || (th.offsetWidth + 'px'); });
      initColResize('makerTable', 'shiplot_maker_col_v2');
    }
    const empty = document.querySelector('#makerTbody td[colspan="6"]'); if (empty) empty.setAttribute('colspan', '10');
  }
  function makerCells(m, editing) {
    if (editing) {
      return `<td style="text-align:center;"><input type="checkbox" id="editMakerInLot_${m.id}" ${m.inbound_lot_required ? 'checked' : ''}></td>
        <td style="text-align:center;"><input type="checkbox" id="editMakerFifo_${m.id}" ${m.fifo_check ? 'checked' : ''}></td>
        <td><select class="maker-edit-input" id="editMakerSlipMode_${m.id}">${['명세서대사', '엑셀업로드', '직접입력'].map(v => `<option ${m.purchase_slip_mode === v ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
        <td><input type="text" class="maker-edit-input" id="editMakerQrSep_${m.id}" value="${esc(m.qr_sep || '!')}" style="width:34px;"> <input type="text" class="maker-edit-input" id="editMakerQrOrder_${m.id}" value="${esc(m.qr_order || 'PN,QTY,LOT')}" style="width:80px;"></td>`;
    }
    return `<td style="text-align:center;">${m.inbound_lot_required ? '<span style="color:var(--point);font-weight:700;">대상</span>' : '<span style="color:var(--muted);">-</span>'}</td>
      <td style="text-align:center;">${m.inbound_lot_required && m.fifo_check ? '<span style="color:var(--point);font-weight:700;">검사</span>' : '<span style="color:var(--muted);">-</span>'}</td>
      <td>${m.inbound_lot_required ? esc(m.purchase_slip_mode || '명세서대사') : '-'}</td>
      <td class="no-i18n">${m.inbound_lot_required ? esc((m.qr_sep || '!') + ' / ' + (m.qr_order || 'PN,QTY,LOT')) : '-'}</td>`;
  }
  function makerFormValues(idOrNew) {
    const g = (a, b) => $(idOrNew === 'new' ? a : b + '_' + idOrNew);
    const inLot = g('newMakerInLot', 'editMakerInLot'), fifo = g('newMakerFifo', 'editMakerFifo'), mode = g('newMakerSlipMode', 'editMakerSlipMode'),
      sep = g('newMakerQrSep', 'editMakerQrSep'), ord = g('newMakerQrOrder', 'editMakerQrOrder');
    if (!inLot) return {};
    const order = String(ord.value || 'PN,QTY,LOT').toUpperCase().replace(/\s/g, '');
    return { inbound_lot_required: !!inLot.checked, fifo_check: !!fifo.checked, purchase_slip_mode: mode.value || '명세서대사', qr_sep: sep.value || '!', qr_order: /^(PN|QTY|LOT)(,(PN|QTY|LOT)){2}$/.test(order) ? order : 'PN,QTY,LOT' };
  }
  function resetMakerForm() {
    if (!$('newMakerInLot')) return;
    $('newMakerInLot').checked = false; $('newMakerFifo').checked = false; $('newMakerSlipMode').value = '명세서대사'; $('newMakerQrSep').value = '!'; $('newMakerQrOrder').value = 'PN,QTY,LOT';
  }

  window.LotIn = {
    get dbReady() { return LI.dbReady; },
    init, switchMode, switchInTab, onWorker,
    toggleNewForm, createReceipt, selectReceipt, toggleExcForm, addException, editQty, deleteScan, closeReceipt, reopenReceipt,
    selectRecon, compareRecon: () => compareRecon(false), holdRecon, confirmRecon,
    loadStock, renderStock, sortStock, sortCmp, downloadStock,
    loadHist, renderHist, sortHist, downloadHist,
    checkOut, recordOut, fifoAnswer,
    onMakersLoaded, makerCells, makerFormValues, resetMakerForm,
    _state: LI, _parseQr: parseQr, _resolvePn: resolvePn, _parseInvoice: parseInvoice
  };

  document.addEventListener('DOMContentLoaded', () => {
    const si = $('liScanInput'); if (si) si.addEventListener('keydown', onScanKey);
    init().catch(e => console.warn('입출고LOT관리 초기화 생략:', e));
  });
})();
