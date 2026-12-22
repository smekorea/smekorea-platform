-- 되돌리기: 함수만 삭제하고 백업 표(mfg_master_backup)는 자료 보존을 위해 남김
drop function if exists mfg_master_restore(bigint,text);
drop function if exists mfg_master_replace(text,jsonb,jsonb,text,text);
drop function if exists mfg_master_apply(text,jsonb,jsonb,text,text,text);
drop function if exists mfg_master_ver(text);
drop function if exists mfg_check_summary();
