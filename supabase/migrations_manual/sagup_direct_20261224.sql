-- V20261224-01 LG사급 직거래 마감: 협력사 잔량 → 협력사 매출전표(합의 단가). 공급구분은 LG사급 유지(사급팀 실적), 재고 변동 없음
alter table public.trade_slip drop constraint trade_slip_source_type_check;
alter table public.trade_slip add constraint trade_slip_source_type_check check (source_type = any (array['출하','스마트입고','직접','경유','LG마감','입고LOT','LG주문','직거래마감']));
alter table public.sagup_settle add column if not exists lg_price numeric, add column if not exists reason text;
comment on column public.sagup_settle.lg_price is '직거래 마감 때의 LG 기준 단가(원). 합의 단가는 전표 줄 단가';
create or replace function public.sagup_direct_process(p_partner bigint, p_date date, p_items jsonb, p_reason text, p_user text, p_dept text default null, p_emp integer default null)
returns bigint language plpgsql set search_path to 'public' as $f$
declare pt record; sid bigint; it jsonb; pk jsonb; r record; need numeric; tot numeric; q numeric; pr numeric; amt numeric; vp numeric; n integer:=0; src bigint[]:='{}'; seen text[]:='{}'; ic text; rs text:=nullif(trim(p_reason),'');
begin
  if p_date is null or p_date<'2026-12-24' then raise exception '처리일은 2026-12-24부터 넣을 수 있습니다'; end if;
  if rs is null then raise exception '직거래 사유를 입력하세요'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception '처리할 품목이 없습니다'; end if;
  select id,name into pt from partners where id=p_partner;
  if pt.id is null or pt.name='LG전자 주식회사' then raise exception '협력사를 확인하세요'; end if;
  vp:=coalesce((select default_vat_pct from trade_setting where entity='KOREA' limit 1),10);
  perform pg_advisory_xact_lock(hashtext('sagup'),p_partner::integer);
  perform 1 from trade_slip where id in (select distinct o.slip_id from sagup_open(p_partner) o) for update;
  insert into trade_slip(entity,slip_type,slip_date,partner_id,partner_name,dept,manager,emp_no,location_id,currency,fx_rate,vat_type,status,source_type,supply_kind,note,created_by)
    values('KOREA','매출',p_date,pt.id,pt.name,p_dept,p_user,p_emp,(select id from stock_location where entity='KOREA' and is_active order by sort_no limit 1),'KRW',1,'과세','작성중','직거래마감','LG사급','직거래 사유: '||rs,p_user) returning id into sid;
  for it in select * from jsonb_array_elements(p_items) loop
    ic:=it->>'item_code'; tot:=(it->>'qty')::numeric; pr:=(it->>'unit_price')::numeric; need:=tot;
    if ic=any(seen) then raise exception '% — 같은 품목이 두 번 들어 있습니다',ic; end if; seen:=seen||ic;
    if tot is null or tot<=0 then raise exception '% — 수량을 확인하세요',ic; end if;
    if pr is null or pr<=0 then raise exception '% — 합의 단가를 입력하세요',ic; end if;
    n:=n+1;
    if jsonb_typeof(it->'picks')='array' and jsonb_array_length(it->'picks')>0 then
      if (select sum((x->>'qty')::numeric) from jsonb_array_elements(it->'picks') x)<>tot then raise exception '% — 선택한 납품 건 합계와 수량이 다릅니다',ic; end if;
      for pk in select * from jsonb_array_elements(it->'picks') loop
        q:=(pk->>'qty')::numeric; continue when q=0;
        select * into r from sagup_open(p_partner) o where o.line_id=(pk->>'line_id')::bigint and o.item_code=ic;
        if r.line_id is null or q<0 or r.left_qty<q then raise exception '% — 남은 수량이 바뀌었습니다. 다시 조회하세요 (%, 남은 수량 %)',ic,coalesce(r.slip_no,'-'),coalesce(r.left_qty,0); end if;
        insert into sagup_settle(kind,src_line_id,src_slip_id,slip_id,partner_id,item_code,qty,lg_price,reason,created_by) values('직거래',r.line_id,r.slip_id,sid,p_partner,ic,q,nullif((it->>'lg_price')::numeric,0),rs,p_user);
        src:=src||r.slip_id;
      end loop;
    else
      for r in select * from sagup_open(p_partner) o where o.item_code=ic and o.left_qty>0 order by o.slip_date,o.slip_id,o.line_id loop
        exit when need<=0; q:=least(need,r.left_qty);
        insert into sagup_settle(kind,src_line_id,src_slip_id,slip_id,partner_id,item_code,qty,lg_price,reason,created_by) values('직거래',r.line_id,r.slip_id,sid,p_partner,ic,q,nullif((it->>'lg_price')::numeric,0),rs,p_user);
        src:=src||r.slip_id; need:=need-q;
      end loop;
      if need>0 then raise exception '% — 수량이 협력사 잔량보다 %개 많습니다',ic,need; end if;
    end if;
    amt:=round(tot*pr);
    insert into trade_slip_line(slip_id,line_no,item_code,description,spec,brand,maker_pn,lg_pn,qty,unit_price,supply_amt,vat_amt,trade_kind)
      select sid,n,ic,o.description,o.spec,o.brand,o.maker_pn,o.lg_pn,tot,pr,amt,round(amt*vp/100),'일반'
      from (select l.* from trade_slip_line l join sagup_settle t on t.src_line_id=l.id where t.slip_id=sid and t.item_code=ic order by t.id desc limit 1) o;
  end loop;
  update trade_slip s set supply_total=x.a,vat_total=x.v,total=x.a+x.v from (select coalesce(sum(supply_amt),0) a,coalesce(sum(vat_amt),0) v from trade_slip_line where slip_id=sid) x where s.id=sid;
  perform sagup_sync(src);
  return sid;
end $f$;
revoke all on function public.sagup_direct_process(bigint,date,jsonb,text,text,text,integer) from public, anon;
grant execute on function public.sagup_direct_process(bigint,date,jsonb,text,text,text,integer) to authenticated;
-- 확정·취소·재고 집계에 새 전표 종류 연결
do $t$
declare d text; x text[]; 
begin
  foreach x slice 1 in array array[
    ['confirm_trade_slip',$n$s.supply_kind='LG사급' and s.source_type<>'LG마감' and not ($n$,$n$s.supply_kind='LG사급' and s.source_type not in ('LG마감','직거래마감') and not ($n$],
    ['confirm_trade_slip',$n$if s.source_type='LG주문' then$n$,$n$if s.source_type in ('LG주문','직거래마감') then$n$],
    ['confirm_trade_slip','전표 수량이 LG전자 주문처리 수량과 다릅니다','전표 수량이 처리 이력의 수량과 다릅니다'],
    ['cancel_trade_slip',$n$if s.source_type='LG주문' then$n$,$n$if s.source_type in ('LG주문','직거래마감') then$n$],
    ['_psi_smart_order_build',$n$not in ('LG주문','LG마감')$n$,$n$not in ('LG주문','LG마감','직거래마감')$n$],
    ['_mat_process_build',$n$not in ('LG주문','LG마감')$n$,$n$not in ('LG주문','LG마감','직거래마감')$n$]] loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=x[1];
    if length(d)-length(replace(d,x[2],''))<>length(x[2]) then raise exception '%: 위치가 1곳이 아닙니다 — %',x[1],x[2]; end if;
    execute replace(d,x[2],x[3]);
  end loop;
end $t$;
notify pgrst, 'reload schema';
