-- V20261223-02 공용 창고 (상무님 OK 2026-12-23 07:45): 상위11+VRC = 스마트 담당자 공용. 담당자 지정 막음
-- 바로 이동 가능: 스마트전자 창고 담당자(현재 지정된 사람, 바뀌면 자동 반영) + shared_emps(배병대 6) + 관리자. 그 외는 이동 요청 → 이 사람들 중 누구나 확정
alter table stock_location add column if not exists is_shared boolean not null default false;
alter table stock_location add column if not exists shared_emps integer[] not null default '{}';
comment on column stock_location.is_shared is '공용 창고 — 담당자를 지정하지 않고 스마트전자 창고 담당자 + shared_emps가 바로 이동';
comment on column stock_location.shared_emps is '공용 창고를 쓸 수 있는 추가 직원 사번(일괄 발주 담당 등)';
update stock_location set is_shared=true,shared_emps='{6}',manager_emp=null,updated_at=now() where entity='KOREA' and name='상위11+VRC';
alter table stock_location add constraint stock_location_shared_no_mgr check (not is_shared or manager_emp is null);
create or replace function wh_shared_emps(p_loc bigint) returns integer[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array(
    select unnest(s.shared_emps)
    union
    select m.manager_emp from stock_location m where m.entity=s.entity and m.is_active and m.division='부품' and not m.is_shared and m.manager_emp is not null
      and exists(select 1 from stock_zone_rule z where z.entity=m.entity and z.warehouse=m.name and z.maker_scope='SMART' and z.valid_from<=current_date and (z.valid_to is null or z.valid_to>=current_date))
    order by 1),'{}') from stock_location s where s.id=p_loc and s.is_shared $$;
create or replace function wh_can_send(p_loc bigint) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case when l.is_shared then coalesce(smerp_emp()=any(wh_shared_emps(l.id)),false) else l.manager_emp is null or l.manager_emp=smerp_emp() end from stock_location l where l.id=p_loc),false) or smerp_is_admin() $$;
revoke all on function wh_shared_emps(bigint) from public, anon;
grant execute on function wh_shared_emps(bigint) to authenticated;
