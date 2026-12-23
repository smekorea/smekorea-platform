-- V20261223-26 LG전자 주문처리: 협력사로 나간 LG사급 잔량 → LG전자 매출전표, 처리 이력
alter table public.trade_slip add column if not exists deliver_partner_id bigint references public.partners(id), add column if not exists deliver_partner_name text;
comment on column public.trade_slip.deliver_partner_name is '납품처가 전표 거래처와 다를 때 (LG전자 주문처리: 거래처 LG전자, 납품처 협력사)';
alter table public.trade_slip drop constraint trade_slip_source_type_check;
alter table public.trade_slip add constraint trade_slip_source_type_check check (source_type = any (array['출하','스마트입고','직접','경유','LG마감','입고LOT','LG주문']));
create table public.sagup_settle(
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('LG주문','직거래')),
  src_line_id bigint not null references public.trade_slip_line(id), src_slip_id bigint not null references public.trade_slip(id),
  slip_id bigint not null references public.trade_slip(id),
  partner_id bigint not null references public.partners(id), item_code text not null, qty numeric not null check (qty>0),
  order_no text, created_by text, created_at timestamptz not null default now(),
  canceled_at timestamptz, canceled_by text, cancel_reason text);
comment on table public.sagup_settle is 'LG사급 협력사 공급분 처리 이력 — 어느 납품 줄(src_line)을 어느 전표(slip)로 몇 개 처리했는지. canceled_at 이 있으면 취소되어 잔량이 돌아온 것';
create index sagup_settle_src_idx on public.sagup_settle(src_line_id) where canceled_at is null;
create index sagup_settle_slip_idx on public.sagup_settle(slip_id);
alter table public.sagup_settle enable row level security;
revoke all on public.sagup_settle from anon;
revoke all on sequence public.sagup_settle_id_seq from anon;
grant select,insert,update on public.sagup_settle to authenticated;
create policy smerp_hq on public.sagup_settle for all to authenticated using ((select smerp_hq())) with check ((select smerp_hq()));

-- 협력사 납품 줄별 잔량 (2026-12-24 출하분부터). 반납은 먼저 나간 건부터 줄임
create or replace function public.sagup_open(p_partner bigint default null)
returns table(line_id bigint, slip_id bigint, slip_no text, slip_date date, manager text, partner_id bigint, partner_name text, item_code text, description text, brand text, maker_pn text, lg_pn text,
  qty numeric, lg_qty numeric, dt_qty numeric, ret_qty numeric, left_qty numeric)
language sql stable set search_path to 'public' as $f$
  with l as (select l.id, s.id sid, s.slip_no, s.slip_date, s.manager, s.partner_id::bigint pid, s.partner_name, l.item_code, l.description, l.brand, l.maker_pn, l.lg_pn, l.qty
      from trade_slip s join trade_slip_line l on l.slip_id=s.id
      where s.entity='KOREA' and s.slip_type='매출' and s.status='확정' and s.supply_kind='LG사급' and s.source_type in ('출하','직접') and s.closed_slip_id is null
        and s.slip_date>='2026-12-24' and s.partner_name<>'LG전자 주식회사' and (p_partner is null or s.partner_id=p_partner)
        and l.item_code is not null and coalesce(l.trade_kind,'일반') in ('일반','반품')),
  st as (select src_line_id, sum(st.qty) filter (where kind='LG주문') lg, sum(st.qty) filter (where kind='직거래') dt from sagup_settle st where canceled_at is null group by src_line_id),
  ret as (select pid, item_code, -sum(qty) r from l where qty<0 group by pid, item_code),
  a as (select l.*, coalesce(st.lg,0) lg, coalesce(st.dt,0) dt, l.qty-coalesce(st.lg,0)-coalesce(st.dt,0) lf from l left join st on st.src_line_id=l.id where l.qty>0),
  b as (select a.*, coalesce(ret.r,0) r, sum(a.lf) over (partition by a.pid,a.item_code order by a.slip_date,a.sid,a.id)-a.lf bf from a left join ret on ret.pid=a.pid and ret.item_code=a.item_code)
  select id, sid, slip_no, slip_date, manager, pid, partner_name, item_code, description, brand, maker_pn, lg_pn, qty, lg, dt, greatest(least(r-bf,lf),0), lf-greatest(least(r-bf,lf),0) from b $f$;
revoke all on function public.sagup_open(bigint) from public, anon;
grant execute on function public.sagup_open(bigint) to authenticated;

-- 협력사 전표 마감 표시: 남은 수량이 없으면 마감완료
create or replace function public.sagup_sync(p_slips bigint[]) returns void language sql set search_path to 'public' as $f$
  update trade_slip s set close_status=case when x.lf<=0 then '마감완료' else '마감대기' end, updated_at=now()
  from (select o.slip_id, sum(o.left_qty) lf from sagup_open(null) o where o.slip_id=any(p_slips) group by o.slip_id) x
  where s.id=x.slip_id and s.status='확정' $f$;
revoke all on function public.sagup_sync(bigint[]) from public, anon;
grant execute on function public.sagup_sync(bigint[]) to authenticated;

-- LG전자 주문처리: p_items = [{item_code,qty,order_no,unit_price,fc_currency,fc_price,fx_rate,picks:[{line_id,qty}]}]
create or replace function public.lg_order_process(p_partner bigint, p_date date, p_items jsonb, p_user text, p_dept text default null, p_emp integer default null)
returns bigint language plpgsql set search_path to 'public' as $f$
declare lg record; pt record; sid bigint; it jsonb; pk jsonb; r record; need numeric; q numeric; n integer:=0; src bigint[]:='{}'; amt numeric; pq numeric;
begin
  if p_date is null or p_date<'2026-12-24' then raise exception '처리일은 2026-12-24부터 넣을 수 있습니다'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception '처리할 품목이 없습니다'; end if;
  select id,name into lg from partners where name='LG전자 주식회사' and entity='KOREA' limit 1;
  select id,name into pt from partners where id=p_partner;
  if lg.id is null or pt.id is null or lg.id=pt.id then raise exception '협력사를 확인하세요'; end if;
  perform pg_advisory_xact_lock(hashtext('sagup'),p_partner::integer);
  perform 1 from trade_slip where id in (select distinct o.slip_id from sagup_open(p_partner) o) for update;
  insert into trade_slip(entity,slip_type,slip_date,partner_id,partner_name,deliver_partner_id,deliver_partner_name,dept,manager,emp_no,location_id,currency,fx_rate,vat_type,status,source_type,supply_kind,created_by)
    values('KOREA','매출',p_date,lg.id,lg.name,pt.id,pt.name,p_dept,p_user,p_emp,(select id from stock_location where entity='KOREA' and is_active order by sort_no limit 1),'KRW',1,null,'작성중','LG주문','LG사급',p_user) returning id into sid;
  for it in select * from jsonb_array_elements(p_items) loop
    need:=(it->>'qty')::numeric;
    if need is null or need<=0 then raise exception '% — 주문 수량을 확인하세요',it->>'item_code'; end if;
    n:=n+1; pq:=need;
    if jsonb_typeof(it->'picks')='array' and jsonb_array_length(it->'picks')>0 then
      if (select sum((x->>'qty')::numeric) from jsonb_array_elements(it->'picks') x)<>need then raise exception '% — 선택한 납품 건 합계와 주문 수량이 다릅니다',it->>'item_code'; end if;
      for pk in select * from jsonb_array_elements(it->'picks') loop
        q:=(pk->>'qty')::numeric; continue when q=0;
        select * into r from sagup_open(p_partner) o where o.line_id=(pk->>'line_id')::bigint and o.item_code=it->>'item_code';
        if r.line_id is null or q<0 or r.left_qty<q then raise exception '% — 남은 수량이 바뀌었습니다. 다시 조회하세요 (%, 남은 수량 %)',it->>'item_code',coalesce(r.slip_no,'-'),coalesce(r.left_qty,0); end if;
        insert into sagup_settle(kind,src_line_id,src_slip_id,slip_id,partner_id,item_code,qty,order_no,created_by) values('LG주문',r.line_id,r.slip_id,sid,p_partner,r.item_code,q,nullif(trim(it->>'order_no'),''),p_user);
        src:=src||r.slip_id;
      end loop;
    else
      for r in select * from sagup_open(p_partner) o where o.item_code=it->>'item_code' and o.left_qty>0 order by o.slip_date,o.slip_id,o.line_id loop
        exit when need<=0; q:=least(need,r.left_qty);
        insert into sagup_settle(kind,src_line_id,src_slip_id,slip_id,partner_id,item_code,qty,order_no,created_by) values('LG주문',r.line_id,r.slip_id,sid,p_partner,r.item_code,q,nullif(trim(it->>'order_no'),''),p_user);
        src:=src||r.slip_id; need:=need-q;
      end loop;
      if need>0 then raise exception '% — 주문 수량이 협력사 잔량보다 %개 많습니다',it->>'item_code',need; end if;
    end if;
    amt:=round(pq*coalesce((it->>'unit_price')::numeric,0));
    insert into trade_slip_line(slip_id,line_no,item_code,description,spec,brand,maker_pn,lg_pn,qty,unit_price,supply_amt,vat_amt,trade_kind,fc_currency,fc_price,fx_rate,memo)
      select sid,n,it->>'item_code',o.description,o.spec,o.brand,o.maker_pn,o.lg_pn,pq,coalesce((it->>'unit_price')::numeric,0),amt,0,'일반',it->>'fc_currency',(it->>'fc_price')::numeric,(it->>'fx_rate')::numeric,
        case when nullif(trim(it->>'order_no'),'') is not null then '주문 '||trim(it->>'order_no') end
      from (select l.* from trade_slip_line l join sagup_settle t on t.src_line_id=l.id where t.slip_id=sid and t.item_code=it->>'item_code' order by t.id desc limit 1) o;
  end loop;
  update trade_slip set supply_total=(select coalesce(sum(supply_amt),0) from trade_slip_line where slip_id=sid), total=(select coalesce(sum(supply_amt),0) from trade_slip_line where slip_id=sid) where id=sid;
  perform sagup_sync(src);
  return sid;
end $f$;
revoke all on function public.lg_order_process(bigint,date,jsonb,text,text,integer) from public, anon;
grant execute on function public.lg_order_process(bigint,date,jsonb,text,text,integer) to authenticated;

-- 확정·취소 함수에 연결
do $t$
declare d text; a text; b text;
begin
  d:=pg_get_functiondef('public.confirm_trade_slip'::regproc);
  a:=$n$  for l in select * from trade_slip_line where slip_id=s.id and item_code is not null and qty<>0 order by line_no loop$n$;
  b:=$n$  -- (2026-12-23) LG전자 주문처리: 재고는 협력사로 나갈 때 이미 빠짐 → 금액만. 전표 수량과 처리 이력이 같아야 함
  if s.source_type='LG주문' then
    if exists(select 1 from (select item_code,sum(qty) q from trade_slip_line where slip_id=s.id group by 1) x full join (select item_code,sum(qty) q from sagup_settle where slip_id=s.id and canceled_at is null group by 1) y using(item_code) where x.q is distinct from y.q) then
      raise exception '전표 수량이 LG전자 주문처리 수량과 다릅니다. 전표를 삭제하고 다시 처리하세요.';
    end if;
    return jsonb_build_object('slip_no',no,'id',s.id);
  end if;
$n$;
  if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception 'confirm: 위치가 1곳이 아닙니다'; end if;
  execute replace(d,a,b||a);
  d:=pg_get_functiondef('public.cancel_trade_slip'::regproc);
  a:=$n$  if s.status='확정' and s.source_type<>'LG마감' then$n$;
  b:=$n$  if exists(select 1 from sagup_settle where src_slip_id=s.id and canceled_at is null) then
    raise exception 'LG전자 주문처리나 직거래 마감으로 처리한 수량이 있는 협력사 전표입니다. 그 전표를 먼저 취소하세요: %',
      (select string_agg(distinct coalesce(t.slip_no,'작성중'),', ') from sagup_settle x join trade_slip t on t.id=x.slip_id where x.src_slip_id=s.id and x.canceled_at is null);
  end if;
  if s.source_type='LG주문' then
    update sagup_settle set canceled_at=now(),canceled_by=p_user,cancel_reason=p_reason where slip_id=s.id and canceled_at is null;
    perform sagup_sync(array(select distinct src_slip_id from sagup_settle where slip_id=s.id));
  end if;
$n$;
  if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception 'cancel: 위치가 1곳이 아닙니다'; end if;
  execute replace(d,a,b||a);
end $t$;

-- 재고 이동으로 세는 집계(PSI 스마트전자 발주·통합자재관리)에서 제외 — 협력사로 나갈 때 이미 잡힘
do $t$
declare d text; f text; a text;
begin
  foreach f in array array['_psi_smart_order_build','_mat_process_build'] loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=f;
    a:=$n$where s.entity='KOREA' and s.status='확정' and $n$;
    if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception '%: 위치가 1곳이 아닙니다',f; end if;
    execute replace(d,a,a||$n$s.source_type not in ('LG주문','LG마감') and $n$);
  end loop;
end $t$;
notify pgrst, 'reload schema';
