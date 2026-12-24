-- 발주검토 2단계 (V20261225-01): 발주서(국문·영문) · 4칸 결재 · 승인 · 명판/서명 · 발주완료
-- 1단계(order_review_stage1_20261224.sql) 다음에 적용. 되돌리기: order_review_stage2_20261225_ROLLBACK.sql
-- 명판·서명은 승인된 뒤, 「발주검토」 수정 권한이 있는 담당자가 업체용 발주서를 열 때만 내려간다 (2026-12-25 상무님: 담당자도 출력·발주완료)
-- 영문 상호·영문 주소·팩스·이메일 값은 회사 자료라 이 파일에 적지 않는다 (DB에 따로 입력)

-- 1. 칸 추가 -------------------------------------------------------------------
alter table ord_po add column doc_lang text check (doc_lang in ('ko','en')),
  add column skip_mid boolean not null default false,              -- 결재란 「담당」 해당 없음
  add column fx_rate numeric check (fx_rate>0),                    -- 원화 환산(결재용에만 표시)
  add column approved_by text, add column approved_at timestamptz,
  add column issued_by text, add column issued_at timestamptz;
alter table trade_setting add column if not exists email text;
create table ord_po_hist (                                         -- 승인된 발주를 다시 열기 전 내용
  id bigint generated always as identity primary key, po_id bigint not null references ord_po(id) on delete cascade,
  change_no int not null, action text not null, reason text, snap jsonb not null, by_name text, at timestamptz not null default now());
alter table ord_po_hist enable row level security;
revoke all on ord_po_hist from anon, authenticated;
grant select on ord_po_hist to authenticated;
create policy ord_read on ord_po_hist for select to authenticated using ((select smerp_hq()) and (select smerp_can('ord','v')));

-- 2. 발주서 자료 ----------------------------------------------------------------
create function ord_doc(p_id bigint,p_vendor boolean) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare o ord_po; begin perform _ord_need('ord','v');
  select * into o from ord_po where id=p_id; if not found then raise exception '발주를 찾을 수 없습니다'; end if;
  if o.status not in ('결재중','승인','발주완료') then raise exception '검토 완료된 발주만 발주서를 만들 수 있습니다'; end if;
  if p_vendor then perform _ord_need('ord','u'); if o.status='결재중' then raise exception '업체용 발주서는 승인 후에 만들 수 있습니다'; end if; end if;
  return jsonb_build_object('po',ord_get(p_id)-case when p_vendor then 'fx_rate' else '' end,
   'co',(select jsonb_build_object('name',company_name,'name_en',name_en,'addr',address,'addr_en',address_en,'tel',tel,'fax',fax,'email',email) from trade_setting where entity='KOREA'),
   'by',(select jsonb_build_object('name',name,'rank',rank,'phone',phone) from employees where emp_no=o.created_emp),
   'lang',coalesce(o.doc_lang,(select case when coalesce(country,'한국')='한국' then 'ko' else 'en' end from partners where id=o.vendor_id),'ko'),
   'fx',case when p_vendor or o.currency='KRW' then null else coalesce(o.fx_rate,(select fx_rate from ord_po where currency=o.currency and fx_rate is not null order by order_date desc,id desc limit 1)) end,
   'img',case when p_vendor then (select jsonb_object_agg(kind,img_url) from (select distinct on (kind) kind,img_url from company_image where entity='KOREA' and kind in ('명판','서명') order by kind,id desc) z) end);
end $$;
create function ord_doc_opt(p_id bigint,p jsonb) returns void language plpgsql security definer set search_path=public as $$   -- 언어·담당 칸·환율: 발주 내용은 바뀌지 않음
begin perform _ord_need('ord','u');
  update ord_po set doc_lang=coalesce(p->>'lang',doc_lang),skip_mid=coalesce((p->>'skip')::boolean,skip_mid),fx_rate=case when p?'fx' then nullif(p->>'fx','')::numeric else fx_rate end where id=p_id and status in ('결재중','승인','발주완료');
  if not found then raise exception '검토 완료된 발주만 발주서를 만들 수 있습니다'; end if; end $$;

-- 3. 승인 → 발주완료 -------------------------------------------------------------
create function ord_approve(p_id bigint,p_ver int) returns jsonb language plpgsql security definer set search_path=public as $$
declare o ord_po; begin perform _ord_need('ord','f');
  select * into o from ord_po where id=p_id for update;
  if not found or o.status<>'결재중' then raise exception '결재 중인 발주가 아닙니다'; end if;
  if o.ver<>p_ver then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
  update ord_po set status='승인',approved_by=_ord_me(),approved_at=now(),ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  return ord_get(p_id); end $$;
create function _ord_prev_add(p_id bigint,p_sign int) returns void language plpgsql security definer set search_path=public as $$   -- 부품류만 이전 발주(미입고 잔량)에 더하고 뺀다
begin
  if (select kind from ord_po where id=p_id) in ('소모품','기타') then return; end if;
  if p_sign>0 then
    insert into ord_prev(maker_pn,order_ym,qty_ordered,qty_received,eta_ym,updated_by)
     select upper(trim(i.maker_pn)),to_char(o.order_date,'YYYY-MM'),sum(l.qty),0,to_char(l.due_date,'YYYY-MM'),_ord_me() from ord_po o join ord_po_item i on i.po_id=o.id join ord_po_line l on l.item_id=i.id where o.id=p_id group by 1,2,5
    on conflict (maker_pn,order_ym,eta_ym) do update set qty_ordered=ord_prev.qty_ordered+excluded.qty_ordered,updated_by=excluded.updated_by,updated_at=now();
  else
    update ord_prev p set qty_ordered=greatest(0,p.qty_ordered-z.q),updated_by=_ord_me(),updated_at=now() from
     (select upper(trim(i.maker_pn)) pn,to_char(o.order_date,'YYYY-MM') om,to_char(l.due_date,'YYYY-MM') em,sum(l.qty) q from ord_po o join ord_po_item i on i.po_id=o.id join ord_po_line l on l.item_id=i.id where o.id=p_id group by 1,2,3) z
     where p.maker_pn=z.pn and p.order_ym=z.om and p.eta_ym=z.em;
    delete from ord_prev where qty_ordered=0 and qty_received=0 and maker_pn in (select upper(trim(maker_pn)) from ord_po_item where po_id=p_id);
  end if; end $$;
create function ord_issue(p_id bigint,p_ver int) returns jsonb language plpgsql security definer set search_path=public as $$   -- 업체에 보낸 뒤
declare o ord_po; begin perform _ord_need('ord','u');
  select * into o from ord_po where id=p_id for update;
  if not found or o.status<>'승인' then raise exception '승인된 발주가 아닙니다'; end if;
  if o.ver<>p_ver then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
  update ord_po set status='발주완료',issued_by=_ord_me(),issued_at=now(),ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  perform _ord_prev_add(p_id,1);
  return ord_get(p_id); end $$;

-- 다시 검토: 결재중은 수정 권한, 승인·발주완료는 승인 권한. 승인된 내용은 이력에 남기고 발주완료였으면 미입고 잔량에서 뺀다
create or replace function ord_reopen(p_id bigint,p_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
declare o ord_po; begin perform _ord_need('ord','u');
  if coalesce(trim(p_reason),'')='' then raise exception '다시 검토하는 사유를 적어 주세요'; end if;
  select * into o from ord_po where id=p_id for update;
  if not found or o.status not in ('결재중','승인','발주완료') then raise exception '검토 완료된 발주만 다시 검토할 수 있습니다'; end if;
  if o.status<>'결재중' then perform _ord_need('ord','f');
    insert into ord_po_hist(po_id,change_no,action,reason,snap,by_name) values(p_id,o.change_no,o.status||' 후 변경',trim(p_reason),ord_get(p_id),_ord_me()); end if;
  if o.status='발주완료' then perform _ord_prev_add(p_id,-1); end if;
  update ord_po set status='검토중',change_no=change_no+1,change_reason=trim(p_reason),reviewed_by=null,reviewed_at=null,approved_by=null,approved_at=null,issued_by=null,issued_at=null,ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  return ord_get(p_id); end $$;

-- 4. 실행 권한 ------------------------------------------------------------------
do $$ declare f record; begin
 for f in select oid::regprocedure::text s,proname from pg_proc where pronamespace='public'::regnamespace and proname in ('ord_doc','ord_doc_opt','ord_approve','ord_issue','ord_reopen','_ord_prev_add') loop
  execute 'revoke all on function '||f.s||' from public, anon, authenticated';
  if f.proname not like '\_%' then execute 'grant execute on function '||f.s||' to authenticated'; end if; end loop; end $$;
