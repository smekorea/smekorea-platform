/* smerp-barcode.js — 메이커별 바코드(QR) 체계 공용 해석기 (V20261217-02)
 * 기준정보 › LOT관리 적용업체의 「바코드 체계」(scan_required_makers.qr_sep / qr_order)를
 * 입고검사(ship_lot_in.js)·출하 바코드검수(ship_lot.html)·기준정보 미리보기(master.html)가 같은 방식으로 읽는다.
 *
 * qr_order 항목 (쉼표로 순서대로):
 *   LGPN = LG품번 / MPN = 메이커품번 / PN = 품번(LG품번 또는 메이커품번 — 예전 방식) / LOT / QTY = 수량 / SKIP = 무시
 *   예) SMART·켐트로스  : 구분자 !  · PN,QTY,LOT        → RC-80TRJ10K0!5000!2611A
 *       CCTC           : 구분자 ,  · LGPN,MPN,LOT,QTY  → EAE00217630,TCC0603X5R104K500CTLG,7IJB640T4A,4000
 * 마지막 항목 뒤에 구분자가 더 있으면 마지막 항목에 그대로 붙인다(LOT 안에 구분자가 들어간 라벨 대응 — 예전 동작과 같음).
 */
(function () {
  const TOKENS = ['LGPN', 'MPN', 'PN', 'LOT', 'QTY', 'SKIP'];
  const LABEL = { LGPN: 'LG품번', MPN: '메이커품번', PN: '품번(LG·메이커)', LOT: 'LOT', QTY: '수량', SKIP: '무시' };
  const DEFAULT_SEP = '!', DEFAULT_ORDER = 'PN,QTY,LOT';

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
  function num(v) { const n = Number(String(v == null ? '' : v).replace(/,/g, '').trim()); return isFinite(n) ? n : NaN; }

  // raw 를 규칙대로 나눔 → { LGPN, MPN, PN, LOT, QTY(숫자) } / 형식이 안 맞으면 null
  function parse(raw, sep, order) {
    sep = sep || DEFAULT_SEP;
    const arr = splitOrder(order);
    if (validateOrder(arr)) return null;
    const s = String(raw == null ? '' : raw).trim();
    if (!s || s.indexOf(sep) < 0) return null;
    const parts = s.split(sep);
    if (parts.length < arr.length) return null;
    const out = {};
    arr.forEach((k, i) => {
      const v = (i === arr.length - 1 ? parts.slice(i).join(sep) : parts[i]).trim();
      if (k !== 'SKIP') out[k] = v;
    });
    const qty = num(out.QTY);
    if (!out.LOT || !(qty > 0)) return null;
    if (!out.LGPN && !out.MPN && !out.PN) return null;
    out.QTY = qty;
    return out;
  }
  // 샘플 값에서 구분자 자동 추정 (자주 쓰는 순서)
  function guessSep(sample) {
    const s = String(sample || '');
    const cands = [',', '!', '|', ';', '\t', '/', '#', '^', ' '];
    let best = '', bestN = 0;
    cands.forEach(c => { const n = s.split(c).length - 1; if (n > bestN) { best = c; bestN = n; } });
    return best;
  }
  function describe(sep, order) {
    const sepTxt = sep === '\t' ? 'TAB' : sep === ' ' ? '공백' : (sep || DEFAULT_SEP);
    return sepTxt + ' │ ' + splitOrder(order).map(k => LABEL[k] || k).join(' · ');
  }

  window.SMERP_BARCODE = { TOKENS, LABEL, DEFAULT_SEP, DEFAULT_ORDER, splitOrder, validateOrder, parse, guessSep, describe };
})();
