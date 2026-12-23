-- V20261223-19 LG전자 직납 매출은 LG사급품이어도 마감대기로 보내지 않음 (납품할 때 금액)
do $t$
declare d text; a text:=$n$when s.supply_kind='LG사급' and s.source_type<>'LG마감' then '마감대기'$n$;
 b text:=$n$when s.supply_kind='LG사급' and s.source_type<>'LG마감' and not (s.slip_type='매출' and exists (select 1 from partners lgp where lgp.id=s.partner_id and lgp.name='LG전자 주식회사')) then '마감대기'$n$;
begin
 d:=pg_get_functiondef('public.confirm_trade_slip'::regproc);
 if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception '바꿀 위치가 1곳이 아닙니다'; end if;
 execute replace(d,a,b);
end $t$;
