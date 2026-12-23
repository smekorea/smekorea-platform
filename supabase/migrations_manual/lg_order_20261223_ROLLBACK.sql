-- 되돌리기 (화면을 먼저 이전 버전으로 되돌린 뒤). LG주문 전표가 있으면 먼저 모두 취소해야 하며, 처리 이력 표는 자료가 있으면 지우지 않고 남겨 둘 것
do $t$ declare d text; i int; j int; begin
  if exists(select 1 from trade_slip where source_type='LG주문' and status<>'취소') then raise exception 'LG주문 전표가 남아 있습니다'; end if;
  d:=pg_get_functiondef('public.confirm_trade_slip'::regproc);
  i:=position('  -- (2026-12-23) LG전자 주문처리' in d); j:=position('  for l in select * from trade_slip_line where slip_id=s.id' in d);
  execute substr(d,1,i-1)||substr(d,j);
  d:=pg_get_functiondef('public.cancel_trade_slip'::regproc);
  i:=position('  if exists(select 1 from sagup_settle' in d); j:=position('  if s.status=''확정'' and s.source_type<>''LG마감'' then' in d);
  execute substr(d,1,i-1)||substr(d,j);
end $t$;
drop function public.lg_order_process(bigint,date,jsonb,text,text,integer); drop function public.sagup_sync(bigint[]); drop function public.sagup_open(bigint);
