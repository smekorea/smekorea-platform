-- 되돌리기 (화면을 먼저 이전 버전으로). 직거래마감 전표를 모두 취소한 뒤 실행. 칸(lg_price·reason)과 이력은 남겨 둠
do $t$ begin if exists(select 1 from trade_slip where source_type='직거래마감' and status<>'취소') then raise exception '직거래마감 전표가 남아 있습니다'; end if; end $t$;
drop function public.sagup_direct_process(bigint,date,jsonb,text,text,text,integer);
-- 확정·취소·집계 함수의 '직거래마감' 조건은 전표가 없으면 영향이 없으므로 그대로 두어도 됨
