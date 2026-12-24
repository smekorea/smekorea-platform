-- 화면을 먼저 되돌린 뒤 실행. 이미 바꾼 전표일은 그대로 남음(필요하면 전표일을 출하일로 다시 바꾼 뒤 실행)
drop function public.change_slip_date(bigint,date,text); drop function public.ship_carry(date);
-- 칸 ship_schedule.slip_date·slip_date_reason 은 기록 보존을 위해 남겨 둠
