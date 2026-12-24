-- V20261224-05 매출 전표일을 출하일과 따로: 출하지시 전표일 칸, 확정 전표의 전표일 변경, 출하했지만 다음 달 전표 목록
alter table public.ship_schedule add column if not exists slip_date date, add column if not exists slip_date_reason text;
comment on column public.ship_schedule.slip_date is '매출 전표일 (직거래만). 비어 있으면 출하일과 같음';
create or replace function public.change_slip_date(p_slip_id bigint, p_date date, p_reason text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare s record; sd date; no text; rs text:=nullif(trim(p_reason),''); w record;
begin
  if not coalesce(smerp_hq() and smerp_can('trade','f'),false) then raise exception '매출 확정 권한이 있어야 전표일을 바꿀 수 있습니다'; end if;
  select name,dept into w from employees where emp_no=smerp_emp();
  if rs is null then raise exception '변경 사유를 입력하세요'; end if;
  select * into s from trade_slip where id=p_slip_id for update;
  if s.id is null or s.slip_type<>'매출' or s.source_type<>'출하' or s.status<>'확정' or coalesce(s.supply_kind,'직거래')<>'직거래' then raise exception '출하에서 만든 확정 직거래 매출전표만 바꿀 수 있습니다'; end if;
  select ship_date into sd from ship_schedule where id=s.source_id;
  if sd is null then raise exception '출하지시를 찾을 수 없습니다'; end if;
  if p_date is null or p_date<sd then raise exception '전표일은 출하일(%)보다 빠를 수 없습니다',sd; end if;
  if p_date>(date_trunc('month',sd)+interval '3 months - 1 day')::date then raise exception '전표일은 출하한 달부터 두 달 뒤 말일까지 고를 수 있습니다'; end if;
  if p_date=s.slip_date then raise exception '지금 전표일과 같습니다'; end if;
  no:=next_slip_no(s.entity,p_date);
  update trade_slip set slip_date=p_date,slip_no=no,ecount_done=false,ecount_done_at=null,updated_at=now(),updated_by=w.name where id=s.id;
  update mfg_ship set slip_no=no where slip_id=s.id;
  update ship_schedule set slip_date=nullif(p_date,sd),slip_date_reason=case when p_date=sd then null else rs end where id=s.source_id;
  insert into trade_slip_log(slip_id,slip_no,entity,action,by_name,by_dept,slip_dept,detail) values(s.id,no,s.entity,'전표일 변경',w.name,w.dept,s.dept,
    format('%s → %s · 전표번호 %s → %s · 사유: %s%s',s.slip_date,p_date,s.slip_no,no,rs,case when s.ecount_done then ' · 이카운트 반영 표시 해제' else '' end));
  return jsonb_build_object('slip_no',no,'old_no',s.slip_no,'ecount',coalesce(s.ecount_done,false));
end $f$;
revoke all on function public.change_slip_date(bigint,date,text) from public, anon;
grant execute on function public.change_slip_date(bigint,date,text) to authenticated;
-- 기준일까지 출하했지만 전표는 다음 달인 확정 매출. stk = 부품사업부 재고에서 빠진 줄(재고 더하기 대상)
create or replace function public.ship_carry(p_asof date)
returns table(slip_id bigint, slip_no text, slip_date date, ship_date date, partner_name text, manager text, reason text, item_code text, description text, brand text, maker_pn text, qty numeric, supply_amt numeric, stk boolean)
language sql stable set search_path to 'public' as $f$
  select s.id,s.slip_no,s.slip_date,h.ship_date,s.partner_name,s.manager,h.slip_date_reason,l.item_code,l.description,l.brand,l.maker_pn,l.qty,round(l.supply_amt*case when coalesce(s.currency,'KRW')<>'KRW' then coalesce(nullif(s.fx_rate,0),1) else 1 end),
    exists(select 1 from stock_ledger g left join stock_location w on w.id=g.location_id where g.slip_line_id=l.id and g.item_code=l.item_code and not g.is_sample and w.division is distinct from '제조')
  from trade_slip s join ship_schedule h on h.id=s.source_id join trade_slip_line l on l.slip_id=s.id
  where s.entity='KOREA' and s.slip_type='매출' and s.source_type='출하' and s.status='확정' and h.ship_date<=p_asof and s.slip_date>p_asof and date_trunc('month',s.slip_date)>date_trunc('month',h.ship_date) and l.item_code is not null $f$;
revoke all on function public.ship_carry(date) from public, anon;
grant execute on function public.ship_carry(date) to authenticated;
notify pgrst, 'reload schema';
