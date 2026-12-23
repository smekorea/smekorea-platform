-- V20261223-25 출하지시 품목별 공급구분(LG사급/직거래)
alter table public.ship_lot_item add column if not exists supply_kind text check (supply_kind in ('직거래','LG사급'));
comment on column public.ship_lot_item.supply_kind is '출하지시에서 담당자가 확인한 공급구분. 비어 있으면(이전 등록) 자동 기준';
-- 품목 공급구분 자동 기준: 가장 최근 재고조사 → 이전 출하지시에서 고른 값 → 제조 제품은 직거래. 없으면 결과에 안 나옴
create or replace function public.item_supply_kinds(p_items text[]) returns table(item_code text, kind text, src text)
language sql stable set search_path to 'public' as $f$
  with r as (select distinct unnest(p_items) ic),
  inv as (select distinct on (s.item_code) s.item_code, case when replace(coalesce(s.supply_type,''),' ','')='LG사급' then 'LG사급' else '직거래' end k from stock_inventory s join r on r.ic=s.item_code order by s.item_code, s.ym desc),
  prv as (select distinct on (l.item_code) l.item_code, l.supply_kind k from ship_lot_item l join r on r.ic=l.item_code where l.supply_kind is not null order by l.item_code, l.id desc)
  select r.ic, coalesce(inv.k, prv.k, '직거래'), case when inv.k is not null then '재고조사' when prv.k is not null then '이전 선택' else '제조 제품' end
  from r left join inv on inv.item_code=r.ic left join prv on prv.item_code=r.ic left join mfg_product m on m.item_code=r.ic
  where inv.k is not null or prv.k is not null or m.item_code is not null $f$;
revoke all on function public.item_supply_kinds(text[]) from public, anon;
grant execute on function public.item_supply_kinds(text[]) to authenticated;
