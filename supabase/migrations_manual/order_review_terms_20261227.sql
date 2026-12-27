-- 발주검토: 거래조건·결제조건·납품 장소 등록 목록 + 업체별 기본값 (2026-12-27 상무님 승인)
-- 되돌리기: order_review_terms_20261227_ROLLBACK.sql. 발주(ord_po)에는 고른 이름이 글자로 남으므로 목록을 바꿔도 만든 발주서는 그대로
create table ord_term (                      -- 등록 목록
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('trade_terms','pay_terms','ship_to')),
  name text not null check (trim(name)<>'' and length(name)<=120), name_en text, addr text, addr_en text,
  sort_no int not null default 100, is_active boolean not null default true,
  created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz not null default now());
create unique index ord_term_name on ord_term(kind,upper(name)) where is_active;
create table ord_vendor_term (               -- 업체별 기본값
  vendor_name text not null, kind text not null check (kind in ('trade_terms','pay_terms','ship_to')), name text not null,
  updated_by text, updated_at timestamptz not null default now(), primary key(vendor_name,kind));
alter table ord_term enable row level security; alter table ord_vendor_term enable row level security;
revoke all on ord_term,ord_vendor_term from public,anon,authenticated;
grant select on ord_term,ord_vendor_term to authenticated;
create policy ord_read on ord_term for select to authenticated using ((select smerp_hq()) and (select smerp_can('ord','v')));
create policy ord_read on ord_vendor_term for select to authenticated using ((select smerp_hq()) and (select smerp_can('ord','v')));

create function ord_terms() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform _ord_need('ord','v');
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,'name_en',name_en,'addr',addr,'addr_en',addr_en) order by kind,sort_no,id) from ord_term where is_active),'[]'); end $$;

-- 업체를 고르면 채울 값: 기본값과 지난 발주(검토 완료 이후) 중 나중 것 → 결제조건은 거래처 정보
create function ord_vendor_terms(p_vendor text,p_id bigint default null) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare vn text:=upper(trim(coalesce(p_vendor,''))); r jsonb;
begin perform _ord_need('ord','v'); if vn='' then return '{}'; end if;
  with c as (select kind,name v,'default' s,updated_at u from ord_vendor_term where vendor_name=vn
    union all select k.kind,k.v,'last',o.reviewed_at from ord_po o cross join lateral (values('trade_terms',o.trade_terms),('pay_terms',o.pay_terms),('ship_to',o.ship_to)) k(kind,v)
      where upper(o.vendor_name)=vn and o.status in ('결재중','승인','발주완료') and o.id is distinct from p_id and k.v is not null
    union all select 'pay_terms',payment_terms,'partner','-infinity'::timestamptz from partners where entity='KOREA' and upper(name)=vn and coalesce(trim(payment_terms),'')<>'')
  select jsonb_object_agg(kind,jsonb_build_object('v',v,'s',s)) into r from (select distinct on (kind) * from c order by kind,u desc nulls last) z;
  return coalesce(r,'{}'); end $$;

create function ord_term_save(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind'; n text:=regexp_replace(trim(coalesce(p->>'name','')),'\s+',' ','g'); vn text:=upper(trim(coalesce(p->>'vendor',''))); me text:=_ord_me();
begin perform _ord_need('ordbase','c');
  if k is null or k not in ('trade_terms','pay_terms','ship_to') then raise exception '등록할 구분이 올바르지 않습니다'; end if;
  if n='' then raise exception '이름을 입력해 주세요'; end if; if length(n)>120 then raise exception '이름은 120자까지 넣을 수 있습니다'; end if;
  begin insert into ord_term(kind,name,name_en,addr,addr_en,created_by,updated_by) values(k,n,coalesce(nullif(trim(p->>'name_en'),''),n),nullif(trim(p->>'addr'),''),nullif(trim(p->>'addr_en'),''),me,me);
  exception when unique_violation then raise exception '이미 등록된 항목입니다: %',n; end;
  if vn<>'' then insert into ord_vendor_term(vendor_name,kind,name,updated_by) values(vn,k,n,me) on conflict (vendor_name,kind) do update set name=excluded.name,updated_by=me,updated_at=now(); end if;
  return ord_terms(); end $$;

create function ord_term_del(p_id bigint) returns jsonb language plpgsql security definer set search_path=public as $$   -- 지우지 않고 사용 안 함으로 둔다
declare x ord_term; begin perform _ord_need('ordbase','c');
  update ord_term set is_active=false,updated_by=_ord_me(),updated_at=now() where id=p_id and is_active returning * into x;
  if not found then raise exception '이미 삭제된 항목입니다'; end if;
  delete from ord_vendor_term where kind=x.kind and upper(name)=upper(x.name);
  return ord_terms(); end $$;

-- 발주서: 고른 항목의 영문 표기·주소를 함께 내려 줌 (검토 완료 때 있던 등록 내용 기준)
create function _ord_term_doc(p_id bigint) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_object_agg(z.kind,z.j),'{}') from (select distinct on (k.kind) k.kind,jsonb_build_object('en',x.name_en,'addr',x.addr,'addr_en',x.addr_en) j
    from ord_po o cross join lateral (values('trade_terms',o.trade_terms),('pay_terms',o.pay_terms),('ship_to',o.ship_to)) k(kind,v)
    join ord_term x on x.kind=k.kind and upper(x.name)=upper(k.v) where o.id=p_id order by k.kind,(x.created_at<=coalesce(o.reviewed_at,now())) desc,x.id desc) z $$;
do $$ declare d text:=pg_get_functiondef('ord_doc(bigint,boolean)'::regprocedure); a text:='''lang'',coalesce(o.doc_lang';   -- 기존 ord_doc 에 terms 한 줄만 더함
begin if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'ord_doc 구조가 다릅니다'; end if;
  execute replace(d,a,'''terms'',_ord_term_doc(p_id),'||a); end $$;

revoke all on function ord_terms(),ord_vendor_terms(text,bigint),ord_term_save(jsonb),ord_term_del(bigint),_ord_term_doc(bigint) from public,anon,authenticated;
grant execute on function ord_terms(),ord_vendor_terms(text,bigint),ord_term_save(jsonb),ord_term_del(bigint) to authenticated;

insert into ord_term(kind,name,name_en,sort_no,created_by,updated_by) values
 ('trade_terms','국내 납품','Domestic',10,'개발','개발'),('trade_terms','FOB Shanghai','FOB Shanghai',20,'개발','개발'),('trade_terms','FOB Shenzhen','FOB Shenzhen',30,'개발','개발'),('trade_terms','FOB Taiwan','FOB Taiwan',40,'개발','개발'),
 ('pay_terms','30일현금','Cash, 30 days',10,'개발','개발'),('pay_terms','60일현금','Cash, 60 days',20,'개발','개발'),('pay_terms','90일현금','Cash, 90 days',30,'개발','개발'),('pay_terms','120일현금','Cash, 120 days',40,'개발','개발'),('pay_terms','익월말','End of the following month',50,'개발','개발'),
 ('pay_terms','어음30일','Note, 30 days',60,'개발','개발'),('pay_terms','어음60일','Note, 60 days',70,'개발','개발'),('pay_terms','어음90일','Note, 90 days',80,'개발','개발'),('pay_terms','어음120일','Note, 120 days',90,'개발','개발');
insert into ord_term(kind,name,name_en,addr,addr_en,sort_no,created_by,updated_by) select 'ship_to','본사','Head office',address,address_en,10,'개발','개발' from trade_setting where entity='KOREA';
