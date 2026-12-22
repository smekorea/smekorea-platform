-- 되돌리기: 새 생산관리 표에 넣은 자료도 함께 지워지므로 먼저 내려받을 것
drop function if exists mfg_plan_confirm(date,bigint[],jsonb);
drop table if exists mfg_prod_result, mfg_prod_job, mfg_prod_plan, mfg_prod_capa, mfg_prod_set;
drop function if exists mfg_prod_stamp();
