-- 거래조건 등록 되돌리기. 화면(order_review.html)을 먼저 이전 것으로 돌린 뒤 실행. 등록 목록·업체 기본값은 사라지고 발주에 적힌 글자는 남음
do $$ declare d text:=pg_get_functiondef('ord_doc(bigint,boolean)'::regprocedure); begin execute replace(d,'''terms'',_ord_term_doc(p_id),',''); end $$;
drop function if exists ord_terms(),ord_vendor_terms(text,bigint),ord_term_save(jsonb),ord_term_del(bigint),_ord_term_doc(bigint);
drop table if exists ord_vendor_term,ord_term;
