-- 매출전표가 확정된 출하지시 보호 (2026-12-23)
-- ① 확정 전표가 있으면 출하지시 삭제·거래명세표(품목) 교체를 막는다 — 매입매출관리에서 「확정 취소」 먼저
-- ② 확정 전이거나 취소한 전표는 품목이 지워질 때 출하와의 연결을 끊는다 — 다시 검수하면 새 전표가 만들어지게(예전 품목으로 확정되는 것 방지)
create or replace function public.ship_confirmed_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $fn$
declare sid bigint; nos text; r record;
begin
  if tg_table_name='ship_schedule' then sid:=old.id;
  elsif tg_op='DELETE' then sid:=old.ship_schedule_id;
  else sid:=new.ship_schedule_id; end if;
  if sid is null then return case when tg_op='DELETE' then old else new end; end if;
  select string_agg(slip_no,', ' order by slip_no) into nos from trade_slip where source_type='출하' and source_id=sid and status='확정';
  if nos is not null then
    raise exception '매출전표가 확정된 출하입니다 (%). 매입매출관리에서 「확정 취소」를 먼저 하세요.',nos;
  end if;
  if tg_op='DELETE' then
    for r in select id,status from trade_slip where source_type='출하' and source_id=sid loop
      if r.status='작성중' then perform cancel_trade_slip(r.id,coalesce((select name from employees where emp_no=smerp_emp()),'출하관리'),'출하지시 변경 — 다시 검수하면 새 전표'); end if;
      update trade_slip set source_id=null,note=concat_ws(' / ',note,'출하지시 #'||sid||' 연결 해제'),updated_at=now() where id=r.id;
    end loop;
    return old;
  end if;
  return new;
end $fn$;
revoke all on function public.ship_confirmed_guard() from public,anon,authenticated;
drop trigger if exists ship_confirmed_guard on ship_schedule;
create trigger ship_confirmed_guard before delete on ship_schedule for each row execute function ship_confirmed_guard();
drop trigger if exists ship_confirmed_guard on ship_lot_item;
create trigger ship_confirmed_guard before insert or delete on ship_lot_item for each row execute function ship_confirmed_guard();
