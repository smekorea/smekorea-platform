create or replace function public.mat_process_data() returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '30s' as $fn$
begin
  if not coalesce(smerp_hq() and smerp_can('matproc','v'),false) then return jsonb_build_object('allowed',false); end if;
  return _mat_process_build();
end $fn$;
drop function if exists public._mat_wh_map(jsonb);
