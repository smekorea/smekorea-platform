begin;
drop function if exists create_move_req(text,bigint,bigint,jsonb,text,text,bigint,text), decide_move_req(bigint[],boolean,text,text), cancel_move_req(bigint[],text);
do $$ declare d text; begin
  d:=pg_get_functiondef('move_stock'::regproc);
  execute regexp_replace(d,'  if not wh_can_send\(p_from\) then raise exception [^\n]*\n','');
  d:=pg_get_functiondef('cancel_stock_move'::regproc);
  execute regexp_replace(d,'  if not wh_can_send\(m.from_id\) then raise exception [^\n]*\n','');
end $$;
drop function if exists wh_can_send(bigint), smerp_is_admin();
-- stock_move_req(요청 기록)와 stock_location.manager_emp는 기록 보존을 위해 남김. 완전히 지우려면: drop table stock_move_req; alter table stock_location drop column manager_emp;
commit;
