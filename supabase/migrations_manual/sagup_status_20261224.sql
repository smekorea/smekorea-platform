-- V20261224-02 LG사급 현황: 기간별 기초 이월·공급·LG전자·직거래·반납·이월 (조회 함수만, 자료 변경 없음)
-- 기초 + 공급 = LG전자 + 직거래 + 반납 + 이월 이 항상 맞음. 처리일이 납품일보다 빠르면 납품일에 처리된 것으로 봄
create or replace function public.sagup_status(p_from date, p_to date)
returns table(partner_id bigint, partner_name text, item_code text, description text, brand text, maker_pn text, lg_pn text,
  opening numeric, sup numeric, lg numeric, dt numeric, ret numeric, closing numeric, draft numeric, first_date date)
language sql stable set search_path to 'public' as $f$
  with l as (select l.id, s.id sid, s.slip_date d, s.partner_id::bigint pid, s.partner_name pn, l.item_code ic, l.description ds, l.brand br, l.maker_pn mp, l.lg_pn lp, l.qty q
      from trade_slip s join trade_slip_line l on l.slip_id=s.id
      where s.entity='KOREA' and s.slip_type='매출' and s.status='확정' and s.supply_kind='LG사급' and s.source_type in ('출하','직접') and s.closed_slip_id is null
        and s.slip_date>='2026-12-24' and s.slip_date<=p_to and s.partner_name<>'LG전자 주식회사' and l.item_code is not null and coalesce(l.trade_kind,'일반') in ('일반','반품')),
  t as (select l.id, l.pid, l.ic, t.kind, t.qty q, greatest(s.slip_date,l.d) d, s.status='작성중' dr
      from sagup_settle t join l on l.id=t.src_line_id join trade_slip s on s.id=t.slip_id where t.canceled_at is null and greatest(s.slip_date,l.d)<=p_to),
  a as (select pid, ic, max(pn) pn, max(ds) ds, max(br) br, max(mp) mp, max(lp) lp,
      coalesce(sum(q) filter (where q>0 and d<p_from),0) s0, coalesce(sum(q) filter (where q>0),0) s1, coalesce(-sum(q) filter (where q<0 and d<p_from),0) r0, coalesce(-sum(q) filter (where q<0),0) r1 from l group by 1,2),
  b as (select pid, ic, coalesce(sum(q) filter (where kind='LG주문' and d<p_from),0) g0, coalesce(sum(q) filter (where kind='LG주문'),0) g1,
      coalesce(sum(q) filter (where kind='직거래' and d<p_from),0) k0, coalesce(sum(q) filter (where kind='직거래'),0) k1, coalesce(sum(q) filter (where dr),0) dr from t group by 1,2),
  c as (select a.*, coalesce(g0,0) g0, coalesce(g1,0) g1, coalesce(k0,0) k0, coalesce(k1,0) k1, coalesce(b.dr,0) dr from a left join b using(pid,ic)),
  e as (select c.*, least(r0,greatest(s0-g0-k0,0)) e0, least(r1,greatest(s1-g1-k1,0)) e1 from c),
  p as (select l.pid, l.ic, l.d, l.sid, l.id, l.q-coalesce((select sum(t.q) from t where t.id=l.id),0) lf from l where l.q>0),
  w as (select p.*, sum(lf) over (partition by pid,ic order by d,sid,id) cu from p),
  f as (select w.pid, w.ic, min(w.d) fd from w join e using(pid,ic) where w.lf>0 and w.cu>e.e1 group by 1,2)
  select pid, pn, ic, ds, br, mp, lp, s0-g0-k0-e0, s1-s0, g1-g0, k1-k0, e1-e0, s1-g1-k1-e1, dr, fd from e left join f using(pid,ic)
  where s0-g0-k0-e0<>0 or s1<>s0 or g1<>g0 or k1<>k0 or e1<>e0 $f$;
revoke all on function public.sagup_status(date,date) from public, anon;
grant execute on function public.sagup_status(date,date) to authenticated;

-- 확정 매출 비교 (일일 마감보고와 같은 기준: 부서에 '제조'가 있으면 제조사업부, 협력사 수량 전표 제외, 외화는 원화 환산)
create or replace function public.sagup_sales(p_from date, p_to date)
returns table(kind text, n bigint, amt numeric, margin numeric, no_margin bigint)
language sql stable set search_path to 'public' as $f$
  select k, count(*), round(sum(coalesce(supply_total,0)*fx)), round(sum(coalesce(margin_amt,0))), count(*) filter (where margin_amt is null)
  from (select s.supply_total, s.margin_amt, case when coalesce(s.currency,'KRW')<>'KRW' then coalesce(nullif(s.fx_rate,0),1) else 1 end fx,
      case when s.dept like '%제조%' then '제조사업부' when s.supply_kind is distinct from 'LG사급' then '일반 직거래' when s.source_type='직거래마감' then '사급 직거래' when s.source_type in ('LG주문','LG마감') then 'LG전자 주문처리' else 'LG전자 직납' end k
    from trade_slip s where s.entity='KOREA' and s.slip_type='매출' and s.status='확정' and s.slip_date between p_from and p_to
      and not (s.supply_kind='LG사급' and s.source_type not in ('LG마감','직거래마감') and s.partner_name is distinct from 'LG전자 주식회사')) x group by k $f$;
revoke all on function public.sagup_sales(date,date) from public, anon;
grant execute on function public.sagup_sales(date,date) to authenticated;
notify pgrst, 'reload schema';
