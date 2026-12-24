-- 되돌리기: 이미 만든 전표·기록은 그대로 둠
do $$ declare f regprocedure;
begin
  foreach f in array array['public.lg_order_process(bigint,date,jsonb,text,text,integer)'::regprocedure,'public.sagup_direct_process(bigint,date,jsonb,text,text,text,integer)'::regprocedure] loop
    execute replace(pg_get_functiondef(f),E'  perform _mfg_sagup_dept(sid);\n',''); end loop;
  execute replace(pg_get_functiondef('public.mfg_ship_line(bigint,text)'::regprocedure),'st:=case when kn=''제품 마감'' or s.source_type in (''LG주문'',''직거래마감'') or (s.source_type is distinct from ''출하'' and kn in','st:=case when kn=''제품 마감'' or (kn in');
  execute replace(pg_get_functiondef('public.confirm_trade_slip(bigint,text,jsonb)'::regprocedure),E'    -- (2026-12-24) 제조 제품: 납품·마감 비교에 「마감」으로 기록 (재고 변동 없음)\n    for l in select * from trade_slip_line where slip_id=s.id and item_code is not null and qty<>0 order by line_no loop perform mfg_ship_line(l.id,p_user); end loop;\n','');
end $$;
drop function public._mfg_sagup_dept(bigint);
create or replace function public.item_supply_kinds(p_items text[]) returns table(item_code text, kind text, src text)
language sql stable set search_path to 'public' as $f$
  with r as (select distinct unnest(p_items) ic),
  inv as (select distinct on (s.item_code) s.item_code, case when replace(coalesce(s.supply_type,''),' ','')='LG사급' then 'LG사급' else '직거래' end k from stock_inventory s join r on r.ic=s.item_code order by s.item_code, s.ym desc),
  prv as (select distinct on (l.item_code) l.item_code, l.supply_kind k from ship_lot_item l join r on r.ic=l.item_code where l.supply_kind is not null order by l.item_code, l.id desc)
  select r.ic, coalesce(inv.k, prv.k, '직거래'), case when inv.k is not null then '재고조사' when prv.k is not null then '이전 선택' else '제조 제품' end
  from r left join inv on inv.item_code=r.ic left join prv on prv.item_code=r.ic left join mfg_product m on m.item_code=r.ic
  where inv.k is not null or prv.k is not null or m.item_code is not null $f$;
alter table public.mfg_product drop column direct;
