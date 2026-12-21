// smerp-lead.js — (V20261221-08) 메이커 납기 단일 기준 읽기
// 기준은 기준정보 › 메이커 납기 한 곳: 품번군별(maker_pn_leadtime) → 없으면 메이커 대표값(makers). 적용 시작일 전 날짜는 직전 납기.
// 사용: await SmerpLead.load(sb) → SmerpLead.days(maker, mkpn, 주문일)
(function(){
  // 해외법인 PO는 이 날짜 전 주문까지 메이커 대표값만 써 왔으므로 예전 표시를 그대로 유지
  const GROUP_SINCE = '2027-01-01';
  let MK = null, GR = [];
  const up = v => String(v == null ? '' : v).trim().toUpperCase();
  const eff = (d, prev, from, date) => (!from || date >= from || prev == null) ? d : prev;
  const today = () => new Date(Date.now() + 9*3600e3).toISOString().slice(0,10);
  async function load(sb){
    if (MK) return true;
    try {
      const {data, error} = await sb.rpc('maker_lead_rules');
      if (error) throw error;
      if (!data) return false;
      GR = (data.groups || []).map(g => ({M:up(g[0]), P:up(g[1]), d:g[2], p:g[3], f:g[4]})).sort((a,b) => b.P.length - a.P.length);
      MK = (data.makers || []).map(m => ({M:up(m[0]), d:m[1], p:m[2], f:m[3]}));
      return true;
    } catch(e) { console.warn('메이커 납기 로드 실패', e); return false; }
  }
  function days(maker, mkpn, date){
    if (!MK) return null;
    const M = up(maker), P = up(mkpn), D = /^\d{4}-\d{2}-\d{2}/.test(String(date||'')) ? String(date).slice(0,10) : today();
    if (!M) return null;
    if (D >= GROUP_SINCE && P) {
      const g = GR.find(x => P.startsWith(x.P) && (M === x.M || M.includes(x.M)));
      if (g) return eff(g.d, g.p, g.f, D);
    }
    const m = MK.find(x => x.M === M) || MK.find(x => x.M && (M.includes(x.M) || x.M.includes(M)));
    return m ? (eff(m.d, m.p, m.f, D) || null) : null;
  }
  window.SmerpLead = {load, days};
})();
