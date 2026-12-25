-- 통합 자재관리 ① 종합 개편: 팀별 월말 재고 금액(최근 13개월)과 재고운영기준의 목표를 함께 보냄. 조회 전용, 표·계산 함수 변경 없음
create or replace function public._mat_sum_data() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
 select jsonb_build_object(
  'TR',(select jsonb_agg(jsonb_build_array(ym,t,a) order by ym,t) from (select ym,replace(supply_type,' ','') t,round(sum(stock_amount)) a from stock_inventory
     where ym>=(select to_char(to_date(max(ym),'YYYY-MM')-interval '12 month','YYYY-MM') from stock_inventory) group by 1,2) z),
  'GO',(select jsonb_agg(jsonb_build_array(brand,supply_type,target_months,target_amount) order by supply_type,brand) from brand_stock_rule)) $fn$;
revoke all on function public._mat_sum_data() from public,anon,authenticated;
create or replace function public.mat_process_data() returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '30s' as $fn$
declare v jsonb; begin
  if not coalesce(smerp_hq() and smerp_can('matproc','v'),false) then return jsonb_build_object('allowed',false); end if;
  v:=_mat_process_build(); return v||_mat_wh_map(v)||_mat_sum_data();
end $fn$;
