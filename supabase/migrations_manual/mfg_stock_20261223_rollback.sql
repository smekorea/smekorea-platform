-- 되돌리기: 화면(mfg_stock.html)을 이전 버전으로 먼저 돌린 뒤 실행. 추가한 칸은 이력 보존을 위해 남겨 둠(이전 화면에 영향 없음)
drop function if exists mfg_stock_post(jsonb),mfg_stock_edit(bigint,integer,integer,text),mfg_stock_cancel(bigint),mfg_stock_seed(jsonb,date,text,bigint),mfg_stock_due(),mfg_part_price(),
  _mfg_st_pick(bigint),_mfg_st_undo(mfg_stock_move,text),_mfg_st_apply(text,text,text,integer,date,text),_mfg_st_sum(text),_mfg_st_add(text,text,text,integer,integer,date,text);
-- 재고조사 교체 전 재고는 mfg_stock_base.old_rows 에 있음. 필요하면 확인 후 복원하고 표를 지울 것
