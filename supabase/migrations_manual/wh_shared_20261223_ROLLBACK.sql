create or replace function wh_can_send(p_loc bigint) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select l.manager_emp is null or l.manager_emp=smerp_emp() from stock_location l where l.id=p_loc),false) or smerp_is_admin() $$;
drop function if exists wh_shared_emps(bigint);
alter table stock_location drop constraint if exists stock_location_shared_no_mgr;
update stock_location set is_shared=false where is_shared;
