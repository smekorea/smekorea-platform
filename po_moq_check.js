// po_moq_check.js — (V20261210-04) 해외법인 PO 등록 시 MOQ·주문단위·BOX 점검
// 기준 1순위 (V20261210-05): 기준정보 품목 마스터의 품번별 MOQ·BOX MOQ (maker_pn_master, 보조메이커품번 포함)
//   → 주문단위 = MOQ, BOX 올림 기준 = BOX MOQ의 80%
// 기준 2순위: 품번군 기준(maker_pn_leadtime) — 메이커 + 메이커품번 앞자리(가장 긴 일치)
//   moq(최소수량) / order_unit(주문단위 배수) / box_unit(BOX 수량) / box_threshold(BOX 올림 기준 수량)
// 권장수량 계산은 스마트 자재관리 발주(adjustQty)와 같은 방식
// 사용: await PoMoq.load(sb) → PoMoq.check(maker, mkpn, qty) / PoMoq.cell(r) / await PoMoq.confirmRows(rows)
(function(){
  let RULES = null, PN = null;
  const BOX_RATIO = 0.8;
  const up = v => String(v == null ? '' : v).trim().toUpperCase();
  const fmt = n => Number(n || 0).toLocaleString();
  const tr = s => (window.SMERP_I18N && SMERP_I18N.t) ? SMERP_I18N.t(s) : s;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  async function load(sb){
    if (RULES) return RULES;
    PN = {};
    try {
      for (let pg = 0;; pg++) {
        const {data, error} = await sb.from('maker_pn_master').select('brand,maker_pn,sub_maker_pn,moq,box_moq')
          .not('moq', 'is', null).order('id', {ascending:true}).range(pg*1000, pg*1000+999);
        if (error) throw error;
        (data || []).forEach(m => {
          const r = {src:'품번', M: up(m.brand), moq: m.moq, order_unit: m.moq, box_unit: m.box_moq || null,
                     box_threshold: (m.box_moq && m.box_moq > m.moq) ? Math.round(m.box_moq * BOX_RATIO) : null};
          [m.maker_pn, m.sub_maker_pn].forEach(k => { if (k) (PN[up(k)] = PN[up(k)] || []).push(r); });
        });
        if (!data || data.length < 1000) break;
      }
    } catch(e) { console.warn('품번별 MOQ 로드 실패', e); }
    try {
      const {data, error} = await sb.from('maker_pn_leadtime').select('maker_name,pfx,moq,order_unit,box_unit,box_threshold');
      if (error) throw error;
      RULES = (data || []).filter(r => r.pfx && (r.moq || r.order_unit || r.box_unit))
        .map(r => ({...r, M: up(r.maker_name), P: up(r.pfx)}))
        .sort((a, b) => b.P.length - a.P.length);
    } catch(e) { console.warn('MOQ 기준 로드 실패', e); RULES = []; }
    return RULES;
  }
  function rule(maker, mkpn){
    if (!RULES) return null;
    const M = up(maker), P = up(mkpn);
    if (!P) return null;
    const hit = PN && PN[P];
    if (hit) return hit.find(r => !M || !r.M || M.includes(r.M) || r.M.includes(M)) || hit[0];
    return RULES.find(r => P.startsWith(r.P) && (!M || !r.M || M.includes(r.M) || r.M.includes(M))) || null;
  }
  function recommend(qty, r){
    const unit = r.order_unit || 0, box = r.box_unit || 0, th = r.box_threshold || 0, moq = r.moq || 0;
    let out;
    if (box > 0 && th > 0) {
      let boxes = Math.floor(qty / box), rem = qty - boxes * box;
      if (rem > th) { boxes += 1; rem = 0; }
      else if (rem > 0 && unit > 0) rem = Math.ceil(rem / unit) * unit;
      out = boxes * box + rem;
    } else out = unit > 0 ? Math.ceil(qty / unit) * unit : qty;
    if (moq > 0 && out < moq) out = moq;
    return out;
  }
  // 결과: null(기준 없음) | {ok:true, r} | {ok:false, r, rec, reasons[]}
  function check(maker, mkpn, qty){
    const r = rule(maker, mkpn);
    qty = Math.round(Number(qty) || 0);
    if (!r || qty <= 0) return r ? {ok:true, r} : null;
    const rec = recommend(qty, r);
    if (rec === qty) return {ok:true, r};
    const reasons = [];
    if (r.moq && qty < r.moq) reasons.push('MOQ 미달');
    const box = r.box_unit || 0, th = r.box_threshold || 0;
    const rem = box > 0 ? qty % box : qty;
    if (box > 0 && th > 0 && rem > th) reasons.push('BOX 근접');
    else if (!reasons.length && r.order_unit && qty % r.order_unit) reasons.push('주문단위 배수 아님');
    if (!reasons.length) reasons.push('권장수량 다름');
    return {ok:false, r, rec, reasons};
  }
  function ruleText(r, raw){
    const a = [];
    if (r.moq) a.push('MOQ ' + fmt(r.moq));
    if (r.order_unit && r.order_unit !== r.moq) a.push((raw ? '단위' : tr('단위')) + ' ' + fmt(r.order_unit));
    if (r.box_unit) a.push('BOX ' + fmt(r.box_unit));
    return a.join(' · ');
  }
  // 미리보기 칸
  function cell(maker, mkpn, qty){
    const c = check(maker, mkpn, qty);
    if (!c) return `<td style="font-size:11px;color:#9ca3af;">${tr('기준 없음')}</td>`;
    if (c.ok) return `<td style="font-size:11px;color:#047857;" title="${esc(ruleText(c.r))}">✓ ${esc(ruleText(c.r))}</td>`;
    return `<td style="font-size:11px;color:#b91c1c;font-weight:700;background:rgba(220,38,38,.07);" title="${esc(ruleText(c.r))}">⚠ ${esc(c.reasons.map(tr).join('·'))} → ${tr('권장')} ${fmt(c.rec)}<div style="font-weight:400;color:#6b7280;">${esc(ruleText(c.r))}</div></td>`;
  }
  // 직접 입력: 수량 칸 아래 안내
  function hint(el, maker, mkpn, qty, qtyEl){
    if (!el) return;
    const c = check(maker, mkpn, qty);
    if (qtyEl) { qtyEl.style.borderColor = (c && !c.ok) ? '#dc2626' : ''; qtyEl.style.color = (c && !c.ok) ? '#b91c1c' : ''; }
    if (!c) { el.innerHTML = mkpn ? `<span style="color:#9ca3af;">${tr('MOQ 기준 없음')}</span>` : ''; return; }
    el.innerHTML = c.ok ? `<span style="color:#047857;">✓ ${esc(ruleText(c.r))}</span>`
      : `<span style="color:#b91c1c;font-weight:700;">⚠ ${esc(c.reasons.map(tr).join('·'))} → ${tr('권장')} ${fmt(c.rec)}</span> <span style="color:#6b7280;">(${esc(ruleText(c.r))})</span>`;
  }
  // 등록 전 확인: rows = [{pono,mkpn,maker,qty}] → 경고 없으면 true, 있으면 확인창(확인=true/취소=false). 확인 시 r.moq_ack 기록
  function confirmRows(rows){
    const warns = rows.map(r => ({r, c: check(r.maker, r.mkpn, r.qty)})).filter(x => x.c && !x.c.ok);
    if (!warns.length) return Promise.resolve(true);
    return new Promise(resolve => {
      const old = document.getElementById('moqModal'); if (old) old.remove();
      const m = document.createElement('div');
      m.id = 'moqModal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:600;display:flex;align-items:center;justify-content:center;';
      m.innerHTML = `<div style="background:#fff;padding:26px;max-width:760px;width:95%;max-height:85vh;overflow-y:auto;font-family:'Noto Sans KR',sans-serif;">
        <div style="font-size:16px;font-weight:800;color:#b91c1c;margin-bottom:6px;">⚠ ${tr('MOQ·주문단위 기준과 다른 수량')} — ${warns.length}${tr('건')}</div>
        <div style="font-size:12.5px;color:#6b7280;margin-bottom:14px;">${tr('불가피하게 그대로 등록하려면 「확인 후 등록」을 누르세요. 확인한 사람과 시각이 PO에 기록됩니다.')}</div>
        <table style="border-collapse:collapse;font-size:12px;table-layout:auto;">
          <thead><tr style="background:#f3f4f6;">
            <th style="padding:7px 10px;text-align:left;">PO No.</th><th style="padding:7px 10px;text-align:left;">Maker P/N</th>
            <th style="padding:7px 10px;text-align:right;">${tr('주문수량')}</th><th style="padding:7px 10px;text-align:right;">${tr('권장수량')}</th>
            <th style="padding:7px 10px;text-align:left;">${tr('사유')}</th><th style="padding:7px 10px;text-align:left;">${tr('기준')}</th></tr></thead>
          <tbody>${warns.map(x => `<tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:7px 10px;color:#111827;" class="no-i18n">${esc(x.r.pono)}</td>
            <td style="padding:7px 10px;color:#111827;" class="no-i18n">${esc(x.r.mkpn)}</td>
            <td style="padding:7px 10px;text-align:right;color:#b91c1c;font-weight:700;">${fmt(x.r.qty)}</td>
            <td style="padding:7px 10px;text-align:right;color:#111827;">${fmt(x.c.rec)}</td>
            <td style="padding:7px 10px;color:#b91c1c;">${esc(x.c.reasons.map(tr).join('·'))}</td>
            <td style="padding:7px 10px;color:#6b7280;">${esc(ruleText(x.c.r))}</td></tr>`).join('')}</tbody>
        </table>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px;">
          <button id="moqCancel" style="padding:9px 18px;border:1.5px solid #d1d5db;background:#fff;cursor:pointer;font-family:inherit;">${tr('취소 (수량 수정)')}</button>
          <button id="moqOk" style="padding:9px 18px;border:none;background:#b91c1c;color:#fff;font-weight:700;cursor:pointer;font-family:inherit;">${tr('확인 후 등록')}</button>
        </div></div>`;
      document.body.appendChild(m);
      m.querySelector('#moqCancel').onclick = () => { m.remove(); resolve(false); };
      m.querySelector('#moqOk').onclick = () => {
        const who = localStorage.getItem('sme_user') || '';
        const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
        warns.forEach(x => { x.r.moq_ack = `${x.c.reasons.join('·')} ${fmt(x.r.qty)}(권장 ${fmt(x.c.rec)}, ${ruleText(x.c.r, true)}) | 확인 ${who} ${d}`; });
        m.remove(); resolve(true);
      };
    });
  }
  window.PoMoq = {load, check, cell, hint, confirmRows, ruleText};
})();
