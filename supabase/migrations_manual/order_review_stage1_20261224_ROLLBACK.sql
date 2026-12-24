-- 발주검토 1단계 되돌리기. 발주 자료가 있으면 먼저 백업할 것
-- 기본정보 등록창으로 품목 마스터·메이커 납기·재고운영기준·단가표에 넣은 값은 남는다 (ord_base_log로 확인 후 정리)
do $$ declare f record; begin
 for f in select oid::regprocedure::text s from pg_proc where pronamespace='public'::regnamespace and (proname like 'ord\_%' or proname like '\_ord\_%') loop execute 'drop function '||f.s||' cascade'; end loop; end $$;
drop table if exists ord_po_line, ord_po_item, ord_po, ord_prev, ord_contact, ord_base_log;
delete from app_user_perm where screen_key in ('ord','ordbase');
delete from app_role_perm where screen_key in ('ord','ordbase');
delete from app_screen where key in ('ord','ordbase');
