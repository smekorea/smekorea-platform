/* smerp-barcode.js — 메이커별 바코드(QR) 체계 공용 해석기
 * V20261217-02 최초 / V20261218-08 체계 여러 개·구분자 여러 개·수량 단위(PCS 등) 정리·읽기 방식
 * 기준정보 › LOT관리 적용업체의 「바코드 체계」(scan_required_makers.qr_rules, 예전 칸 qr_sep/qr_order)를
 * 입고검사(ship_lot_in.js)·출하 바코드검수(ship_lot.html)·기준정보 미리보기(master.html)가 같은 방식으로 읽는다.
 *
 * 체계(rule) = { seps:['!','I'], order:'LGPN,MPN,LOT,QTY', sample:'...' }
 *   order 항목: LGPN=LG품번 / MPN=메이커품번 / PN=품번(LG품번 또는 메이커품번 — 예전 방식) / LOT / QTY=수량 / SKIP=무시
 *   예) SMART·켐트로스 : ! · PN,QTY,LOT        → RC-80TRJ10K0!5000!2611A
 *       CCTC          : , · LGPN,MPN,LOT,QTY  → EAE00217630,TCC0603X5R104K500CTLG,7IJB640T4A,4000
 *       CUMSUMI       : ! 또는 I 또는 | · LGPN,MPN,LOT,QTY → EAH30118501IGBJ1506IJQ10102PI1,500PCS
 * 구분자가 기호이면 마지막 항목 뒤에 구분자가 더 있어도 마지막 항목에 붙인다(LOT 안 구분자 — 예전 동작).
 * 구분자가 영문자·숫자이면(예: I) 칸 수가 정확히 맞을 때만 읽는다(LOT 안의 같은 글자로 잘못 나뉘는 것 방지).
 * 수량: 천단위 쉼표·앞뒤 단위 글자(PCS·EA·PC 등) 제거. K·M(천·백만 단위)은 곱하지 않고 읽지 않음.
 * 읽기 방식(read_mode, 출고): BOTH=QR+바코드 / QR=QR만 / BARCODE=바코드만.
 */
(function () {
  const TOKENS = ['LGPN', 'MPN', 'PN', 'LOT', 'QTY', 'SKIP'];
  const LABEL = { LGPN: 'LG품번', MPN: '메이커품번', PN: '품번(LG·메이커)', LOT: 'LOT', QTY: '수량', SKIP: '무시' };
  const DEFAULT_SEP = '!', DEFAULT_ORDER = 'PN,QTY,LOT';
  const READ_MODES = { BOTH: 'QR+바코드', QR: 'QR만', BARCODE: '바코드만' };

  function splitOrder(order) {
    return String(order || DEFAULT_ORDER).toUpperCase().replace(/\s/g, '').split(',').filter(Boolean);
  }
  // 순서 검사 — 문제가 없으면 '' , 있으면 안내 문구
  function validateOrder(order) {
    const arr = Array.isArray(order) ? order : splitOrder(order);
    if (arr.length < 3) return '항목은 3개 이상이어야 합니다.';
    if (arr.some(k => TOKENS.indexOf(k) < 0)) return '알 수 없는 항목이 있습니다.';
    const cnt = k => arr.filter(x => x === k).length;
    if (cnt('LOT') !== 1) return 'LOT 항목을 하나만 지정해주세요.';
    if (cnt('QTY') !== 1) return '수량 항목을 하나만 지정해주세요.';
    if (cnt('LGPN') + cnt('MPN') + cnt('PN') < 1) return 'LG품번 또는 메이커품번 항목을 지정해주세요.';
    if (cnt('LGPN') > 1 || cnt('MPN') > 1 || cnt('PN') > 1) return '품번 항목은 종류별로 하나만 지정해주세요.';
    return '';
  }
  // 수량 칸 → 숫자 (1,500PCS → 1500 / 3000 EA → 3000 / Q:200 → 200 / 3KPCS → NaN / JQ27092P → NaN)
  //  앞에는 Q·QTY(+ : # =)만, 뒤에는 단위 글자만 허용 — LOT 같은 값을 수량으로 잘못 읽지 않게
  function parseQty(v) {
    const s = String(v == null ? '' : v).replace(/,/g, '').trim();
    const m = s.match(/^(?:Q(?:TY)?\s*[:#=]?\s*)?(\d+(?:\.\d+)?)\s*([A-Za-z.]*)$/i);
    if (!m) return NaN;
    const unit = (m[2] || '').toUpperCase();
    if (unit && /^[KM]/.test(unit)) return NaN;   // 천·백만 단위는 곱하지 않음
    return Number(m[1]);
  }
  function isWordChar(c) { return /^[A-Za-z0-9]$/.test(c); }

  // raw 를 구분자 하나 + 순서로 나눔 → { LGPN, MPN, PN, LOT, QTY(숫자), QTY_RAW } / 형식이 안 맞으면 null
  function parse(raw, sep, order) {
    sep = sep || DEFAULT_SEP;
    const arr = splitOrder(order);
    if (validateOrder(arr)) return null;
    const s = String(raw == null ? '' : raw).trim();
    if (!s || s.indexOf(sep) < 0) return null;
    const parts = s.split(sep);
    if (parts.length < arr.length) return null;
    if (isWordChar(sep) && parts.length !== arr.length) return null;   // 영문자·숫자 구분자는 칸 수 정확히
    const out = {};
    arr.forEach((k, i) => {
      const v = (i === arr.length - 1 ? parts.slice(i).join(sep) : parts[i]).trim();
      if (k !== 'SKIP') out[k] = v;
    });
    const qty = parseQty(out.QTY);
    if (!out.LOT || !(qty > 0)) return null;
    if (!out.LGPN && !out.MPN && !out.PN) return null;
    out.QTY_RAW = out.QTY;
    out.QTY = qty;
    return out;
  }
  // 체계 하나(구분자 여러 개) — 구분자 순서대로 시도, 첫 성공
  function parseRule(raw, rule) {
    if (!rule) return null;
    const seps = (rule.seps && rule.seps.length) ? rule.seps : [rule.sep || DEFAULT_SEP];
    for (const sp of seps) {
      if (!sp) continue;
      const q = parse(raw, sp, rule.order);
      if (q) { q.sep = sp; return q; }
    }
    return null;
  }
  // 메이커 행 → 체계 목록 (새 칸 qr_rules 우선, 없으면 예전 칸 qr_sep/qr_order)
  function rulesOf(m) {
    if (!m) return [];
    let arr = m.qr_rules;
    if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch (e) { arr = null; } }
    if (Array.isArray(arr) && arr.length) {
      return arr.map(r => ({
        seps: (Array.isArray(r.seps) ? r.seps : [r.sep]).filter(x => x != null && x !== ''),
        order: String(r.order || DEFAULT_ORDER).toUpperCase().replace(/\s/g, ''),
        sample: r.sample || ''
      })).filter(r => r.seps.length);
    }
    return [{ seps: [m.qr_sep || DEFAULT_SEP], order: String(m.qr_order || DEFAULT_ORDER).toUpperCase().replace(/\s/g, ''), sample: m.qr_sample || '' }];
  }
  // 샘플 값에서 구분자 자동 추정
  //  knownPns(선택): 이 메이커의 LG품번·메이커품번 목록 — 품번이 한 칸으로 정확히 떨어지는 글자를 고름(I 같은 영문자 포함)
  function guessSep(sample, knownPns) {
    const s = String(sample || '');
    const known = new Set((knownPns || []).map(x => String(x).toUpperCase()));
    if (known.size) {
      const cands = [...new Set(s.split(''))].filter(c => c.trim() !== '' || c === '\t');
      let best = '', bestScore = -1;
      cands.forEach(c => {
        const parts = s.split(c);
        if (parts.length < 3) return;
        const hits = parts.filter(p => known.has(p.trim().toUpperCase())).length;
        if (!hits) return;
        const score = hits * 10 + (isWordChar(c) ? 0 : 5) - Math.abs(parts.length - 4);
        if (score > bestScore) { best = c; bestScore = score; }
      });
      if (best) return best;
    }
    const cands = [',', '!', '|', ';', '\t', '/', '#', '^', ' '];
    let best = '', bestN = 0;
    cands.forEach(c => { const n = s.split(c).length - 1; if (n > bestN) { best = c; bestN = n; } });
    return best;
  }
  function sepText(sep) { return sep === '\t' ? 'TAB' : sep === ' ' ? '공백' : sep; }
  function describe(sep, order) {
    const seps = Array.isArray(sep) ? sep : [sep || DEFAULT_SEP];
    return seps.map(sepText).join(' 또는 ') + ' │ ' + splitOrder(order).map(k => LABEL[k] || k).join(' · ');
  }
  function describeRules(m) { return rulesOf(m).map(r => describe(r.seps, r.order)).join(' / '); }
  function readModeOf(m) { const v = String((m && m.read_mode) || 'BOTH').toUpperCase(); return READ_MODES[v] ? v : 'BOTH'; }

  window.SMERP_BARCODE = { TOKENS, LABEL, DEFAULT_SEP, DEFAULT_ORDER, READ_MODES, splitOrder, validateOrder, parseQty, parse, parseRule, rulesOf, guessSep, describe, describeRules, readModeOf, sepText };
})();
