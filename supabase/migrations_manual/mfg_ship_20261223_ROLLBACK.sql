-- 되돌리기: 확정·취소 함수에서 끼워 넣은 줄만 제거 → 함수 삭제. 이미 차감된 출하가 있으면 해당 전표를 먼저 확정 취소할 것
do $$ declare d text; begin
  d:=pg_get_functiondef('confirm_trade_slip(bigint,text,jsonb)'::regprocedure);
  execute replace(replace(d,E'    if s.slip_type=''매출'' and s.entity=''KOREA'' and mfg_ship_line(l.id,p_user) then continue; end if;\n',''),E'    -- (2026-12-23) 제조 제품: 제품 코드가 아니라 BOM 부품을 제조 재고에서 차감\n','');
  d:=pg_get_functiondef('cancel_trade_slip(bigint,text,text)'::regprocedure);
  execute replace(d,E'  perform mfg_ship_undo(s.id,p_user);\n','');
end $$;
update trade_kind set is_active=false where slip_type='매출' and name in ('제품 마감','제품 직접출하');
drop function if exists mfg_ship_retry(bigint),mfg_ship_info(),mfg_ship_line(bigint,text),mfg_ship_undo(bigint,text),_mfg_ship_apply(bigint,text),_mfg_bom(text),_mfg_norm(text);
-- 표 mfg_ship, mfg_ship_part, mfg_product, mfg_close_partner 는 기록 보존을 위해 남겨 둠
