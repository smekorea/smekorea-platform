-- 통합 자재관리 ⑧ 창고별 (V20261225-13): 매출처 → 창고 연결을 화면에 함께 보냄. 조회 전용, 표·계산 함수(_mat_process_build) 변경 없음
-- 기준 = 기준정보 「창고·발주 구분」(stock_zone_rule). 연결 없는 매출처 = 국내(is_rest), SME GLOBAL 은 SMETH(태국)와 같은 창고
create or replace function public._mat_wh_map(p jsonb) returns jsonb language sql stable security definer set search_path to 'public' as $fn$
 with z as (select p2.name,z.warehouse from stock_zone_rule z join partners p2 on p2.id=any(z.partner_ids) where z.entity='KOREA' and z.maker_scope='SMART' and (z.valid_to is null or z.valid_to>=(now() at time zone 'Asia/Seoul')::date)),
 l as (select id,name from stock_location where entity='KOREA'),
 rs as (select l.id from stock_zone_rule r join l on l.name=r.warehouse where r.entity='KOREA' and r.maker_scope='SMART' and r.is_rest order by r.sort_no limit 1)
 select jsonb_build_object('OW',(select l.id from stock_zone_rule r join l on l.name=r.warehouse where r.entity='KOREA' and r.maker_scope='OTHER' order by r.sort_no limit 1),
  'SH',(select coalesce(jsonb_agg(id),'[]') from stock_location where entity='KOREA' and is_active and is_shared),
  'CW',(select jsonb_agg(coalesce((select l.id from z join l on l.name=z.warehouse where z.name=c or (z.name='SMETH' and c ~* '^(SME GLOBAL|SMETH)') limit 1),(select id from rs)) order by o) from jsonb_array_elements_text(p->'C') with ordinality t(c,o))) $fn$;
revoke all on function public._mat_wh_map(jsonb) from public,anon,authenticated;
create or replace function public.mat_process_data() returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '30s' as $fn$
declare v jsonb; begin
  if not coalesce(smerp_hq() and smerp_can('matproc','v'),false) then return jsonb_build_object('allowed',false); end if;
  v:=_mat_process_build(); return v||_mat_wh_map(v);
end $fn$;
