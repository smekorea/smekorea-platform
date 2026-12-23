-- 되돌리기 (화면을 먼저 이전 버전으로 되돌린 뒤 실행). fx_day 자료는 지워짐
do $t$ declare d text; a text:=$n$
  if s.vat_type is null then raise exception '과세/영세를 선택해야 확정할 수 있습니다'; end if;$n$;
begin d:=pg_get_functiondef('public.confirm_trade_slip'::regproc); execute replace(d,a,''); end $t$;
update public.trade_slip set vat_type='과세' where vat_type is null;
alter table public.trade_slip alter column vat_type set not null;
drop table public.fx_day; drop function public.lg_fx_editor();
-- 경고 종류 조건은 그대로 둠 (넓힌 것이라 이전 화면에도 문제 없음)
