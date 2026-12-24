-- 발주검토 2단계 되돌리기 (1단계 상태로). 승인·발주완료 상태의 발주가 있으면 멈춘다
do $$ begin if exists(select 1 from ord_po where status in ('승인','발주완료')) then raise exception '승인·발주완료 발주가 있어 되돌릴 수 없습니다'; end if; end $$;
drop function if exists ord_doc(bigint,boolean), ord_doc_opt(bigint,jsonb), ord_approve(bigint,int), ord_issue(bigint,int), _ord_prev_add(bigint,int);
create or replace function ord_reopen(p_id bigint,p_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform _ord_need('ord','u');
  if coalesce(trim(p_reason),'')='' then raise exception '다시 검토하는 사유를 적어 주세요'; end if;
  update ord_po set status='검토중',change_no=change_no+1,change_reason=trim(p_reason),reviewed_by=null,reviewed_at=null,ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id and status='결재중';
  if not found then raise exception '결재 중인 발주만 다시 검토할 수 있습니다'; end if;
  return ord_get(p_id); end $$;
drop table if exists ord_po_hist;
alter table ord_po drop column if exists doc_lang, drop column if exists skip_mid, drop column if exists fx_rate, drop column if exists approved_by, drop column if exists approved_at, drop column if exists issued_by, drop column if exists issued_at;
-- trade_setting.email 은 남겨 둔다 (회사 정보)
