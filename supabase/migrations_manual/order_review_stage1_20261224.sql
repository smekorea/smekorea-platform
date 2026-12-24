-- 발주검토 1단계 (V20261224-10)
-- 등록 → 검토 → 검토 완료(결재중)까지. 발주서 출력·승인·발주완료는 2단계
-- 새 표 6개는 모두 본사 로그인 + 「발주검토」 조회 권한이 있어야 읽히고, 쓰기는 아래 함수로만 한다
-- 기존 표를 바꾸는 곳: ord_base_save / ord_base_confirm 뿐 (품목 마스터의 MOQ·BOX·새 품번, 메이커 납기, 재고운영기준, 단가표)

-- 1. 권한 관리에 2줄 ---------------------------------------------------------
insert into app_screen(key,grp,label,file,actions,sort_no) values
 ('ord','부품사업부','발주검토','order_review.html','vcudf',36),
 ('ordbase','부품사업부','발주 기본정보 등록 (승인 = 단가·적정재고 확정)','order_review.html','vcuf',37)
on conflict (key) do nothing;
insert into app_user_perm(emp_no,screen_key,v,c,u,d,f,updated_by) values (2,'ord',true,true,true,true,true,'개발'),(2,'ordbase',true,true,true,false,true,'개발')
on conflict (emp_no,screen_key) do nothing;

-- 2. 표 -----------------------------------------------------------------------
create table ord_po (
  id bigint generated always as identity primary key,
  po_no text not null unique, order_date date not null default (now() at time zone 'Asia/Seoul')::date,
  kind text not null default '부품' check (kind in ('부품','고객 PO','제조 자재','소모품','기타')),
  vendor_id bigint references partners(id), vendor_name text not null,
  currency text not null default 'KRW' check (currency in ('KRW','USD','CNY','JPY','EUR')),
  contact_name text, contact_tel text, contact_email text,
  trade_terms text, pay_terms text, ship_to text, remark text,
  status text not null default '검토중' check (status in ('검토중','결재중','승인','발주완료','취소')),
  change_no int not null default 0, change_reason text, ver int not null default 1,
  created_emp int, created_by text, created_at timestamptz not null default now(),
  updated_by text, updated_at timestamptz not null default now(),
  reviewed_by text, reviewed_at timestamptz);
create table ord_po_item (
  id bigint generated always as identity primary key,
  po_id bigint not null references ord_po(id) on delete cascade, line_no int not null,
  maker_pn text not null, input_pn text, brand text, lg_pn text, name text,
  unit_price numeric not null default 0 check (unit_price>=0), warehouse text,
  po_ref text, po_qty numeric, reason text,
  forecast jsonb not null default '{}',      -- {"매출처":{"2027-01":수량}} 담당자가 고친 값만
  review jsonb);                             -- 검토 완료 때의 숫자와 판정 (이후 재고가 바뀌어도 그대로)
create table ord_po_line (
  id bigint generated always as identity primary key,
  item_id bigint not null references ord_po_item(id) on delete cascade, line_no int not null,
  qty numeric not null check (qty>0), due_date date not null);
create table ord_prev (                      -- 이전 월별 발주 대비 입고 (당분간 담당자 입력)
  id bigint generated always as identity primary key,
  maker_pn text not null, order_ym text not null check (order_ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  qty_ordered numeric not null default 0 check (qty_ordered>=0), qty_received numeric not null default 0 check (qty_received>=0),
  eta_ym text not null check (eta_ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  updated_by text, updated_at timestamptz not null default now(), unique (maker_pn,order_ym,eta_ym));
create table ord_contact (                   -- 업체 담당자 자동저장
  id bigint generated always as identity primary key,
  vendor_name text not null, name text not null, tel text, email text, updated_by text, used_at timestamptz not null default now(),
  unique (vendor_name,name));
create table ord_base_log (                  -- 기본정보 등록 이력·확인 대기
  id bigint generated always as identity primary key,
  maker_pn text not null, brand text, field text not null, old_value text, new_value text, currency text, reason text, place text,
  status text not null default '적용' check (status in ('적용','확인 대기','확정','반려')),
  created_by text, created_at timestamptz not null default now(), decided_by text, decided_at timestamptz, decided_note text);
create index on ord_po_item(po_id); create index on ord_po_line(item_id); create index on ord_po_item(upper(maker_pn));

do $$ declare n text; begin
 foreach n in array array['ord_po','ord_po_item','ord_po_line','ord_prev','ord_contact','ord_base_log'] loop
  execute format('alter table %I enable row level security',n);
  execute format('revoke all on %I from anon, authenticated',n);
  execute format('grant select on %I to authenticated',n);
  execute format('create policy ord_read on %I for select to authenticated using ((select smerp_hq()) and (select smerp_can(''ord'',''v'')))',n);
 end loop; end $$;

-- 3. 공통 ---------------------------------------------------------------------
create function _ord_need(p_screen text,p_act text) returns void language plpgsql stable security definer set search_path=public as $$
begin if not coalesce(smerp_hq() and smerp_can(p_screen,p_act),false) then raise exception '권한이 없습니다'; end if; end $$;
create function _ord_me() returns text language sql stable security definer set search_path=public as $$ select name from employees where emp_no=smerp_emp() $$;
create function _ord_names(p_brand text) returns text[] language sql stable security definer set search_path=public as $$   -- 같은 메이커의 다른 이름
 select array_agg(distinct upper(trim(x))) from (select p_brand x union select a.alias from maker_alias a where upper(a.standard_name)=upper(p_brand)
   union select a.standard_name from maker_alias a where upper(a.alias)=upper(p_brand)
   union select b.alias from maker_alias a join maker_alias b on b.standard_name=a.standard_name where upper(a.alias)=upper(p_brand)) z where x is not null $$;

-- 4. 품번별 검토 자료 ----------------------------------------------------------
create function _ord_match(p_pns text[]) returns table(k text,id bigint) language sql stable security definer set search_path=public as $$
  -- 메이커품번 → 포산 품번(RCF80… = RC-80…, 스마트전자) → 보조메이커품번 → LG품번 → ERP코드 순으로 찾고, 앞 순서에서 찾으면 뒤는 보지 않음
  with p as (select distinct upper(trim(x)) k from unnest(p_pns) x where trim(coalesce(x,''))<>''),
  hit as (select p.k,m.id,1 r from p join maker_pn_master m on upper(trim(m.maker_pn))=p.k
    union all select p.k,m.id,2 from p join maker_pn_master m on upper(m.brand)='SMART' and p.k ~ '^[A-Z]{2}F\d' and upper(trim(m.maker_pn))=overlay(p.k placing '-' from 3 for 1)
    union all select p.k,m.id,2 from p join maker_pn_master m on upper(trim(m.sub_maker_pn))=p.k
    union all select p.k,g.maker_pn_id,3 from p join maker_pn_lgpn_map g on upper(trim(g.lg_pn))=p.k
    union all select p.k,c.maker_pn_id,4 from p join maker_pn_itemcode_map c on upper(trim(c.item_code))=p.k)
  select distinct z.k,z.id from (select h.k,h.id,h.r,min(h.r) over(partition by h.k) mr from hit h) z where z.r=z.mr $$;
create function ord_item_info(p_pns text[]) returns jsonb language plpgsql stable security definer set search_path=public set statement_timeout='30s' as $$
declare v jsonb; b text; d0 date; ys text[]; bs date; cds text[];
begin
  perform _ord_need('ord','v');
  if coalesce(array_length(p_pns,1),0)>300 then raise exception '품번은 한 번에 300개까지 검토할 수 있습니다'; end if;
  select max(ym) into b from stock_inventory; bs:=(to_date(b,'YYYY-MM')+interval '1 month')::date;
  select max(to_date('20'||left(year,2)||lpad(replace(month,'월',''),2,'0'),'YYYYMM')) into d0 from sales_data where year=(select max(year) from sales_data);
  select array_agg(distinct to_char(x,'YY')||'년') into ys from generate_series(d0-interval '11 month',d0,interval '1 month') x;
  select array_agg(distinct c) into cds from (select i.item_code c from _ord_match(p_pns) h join maker_pn_itemcode_map i on i.maker_pn_id=h.id
    union select s.item_code from _ord_match(p_pns) h join maker_pn_master m on m.id=h.id join stock_inventory s on s.ym=b and upper(trim(s.maker_pn))=upper(trim(m.maker_pn))) z;   -- 이 품번들만 읽는다
  with p as (select distinct on (upper(trim(x))) trim(x) inp,upper(trim(x)) k from unnest(p_pns) x where trim(coalesce(x,''))<>''),
  best as materialized (select k,id from _ord_match(p_pns)),
  one as (select k,min(id) id from best group by k having count(distinct id)=1),
  ma as materialized (select o.k,m.* from one o join maker_pn_master m on m.id=o.id),
  nm as materialized (select brand,_ord_names(brand) n from (select distinct brand from ma) z),   -- 메이커 이름은 메이커당 한 번만
  cd as materialized (select ma.k,c.item_code c from ma join maker_pn_itemcode_map c on c.maker_pn_id=ma.id
     union select ma.k,s.item_code from ma join stock_inventory s on s.ym=b and upper(trim(s.maker_pn))=upper(trim(ma.maker_pn))),
  sr as materialized (select s.item_code c,s.customer,to_date('20'||left(s.year,2)||lpad(replace(s.month,'월',''),2,'0'),'YYYYMM') m,sum(s.qty) q from sales_data s where s.item_code=any(cds) and s.year=any(ys) group by 1,2,3),
  sl as materialized (select cd.k,sr.customer,sr.m,sum(sr.q) q from sr join cd using(c) where sr.m>=d0-interval '11 month' group by 1,2,3),
  lg as materialized (select item_code c,location_id,sum(qty) qty from stock_balance_v where entity='KOREA' and item_code=any(cds) group by 1,2),
  bu as materialized (select distinct on (item_code) item_code c,trade_date,unit_price,qty,supplier,id from purchase_data where item_code=any(cds) and qty>0 and unit_price>0 order by item_code,trade_date desc,id desc),
  s12 as (select k,jsonb_object_agg(to_char(m,'YYYY-MM'),q) j from (select k,m,sum(q) q from sl group by 1,2) z group by 1),
  cu as (select k,jsonb_agg(jsonb_build_array(customer,a,bb,c) order by a+bb+c desc,customer) j from
     (select k,customer,coalesce(sum(q) filter(where m=d0-interval '2 month'),0) a,coalesce(sum(q) filter(where m=d0-interval '1 month'),0) bb,coalesce(sum(q) filter(where m=d0),0) c from sl where m>=d0-interval '2 month' group by 1,2) z group by 1),
  iv as (select cd.k,sum(s.real_qty) q from cd join stock_inventory s on s.ym=b and s.item_code=cd.c group by 1),
  mv as (select cd.k,sum(case t.slip_type when '매입' then l.qty when '매출' then -l.qty else 0 end) q from trade_slip t join trade_slip_line l on l.slip_id=t.id and l.item_code=any(cds) join cd on cd.c=l.item_code
     where t.entity='KOREA' and t.status='확정' and coalesce(t.source_type,'') not in ('LG주문','LG마감','직거래마감') and t.slip_date>=bs group by 1),
  zu as (select sl.k,coalesce(z.warehouse,'국내') w,sum(sl.q)/3 a from sl join ma on ma.k=sl.k and upper(ma.brand)='SMART' left join partners pt on pt.name=sl.customer
     left join stock_zone_rule z on z.maker_scope='SMART' and z.valid_to is null and pt.id=any(z.partner_ids) where sl.m>=d0-interval '2 month' group by 1,2),
  wh as (select k,jsonb_agg(jsonb_build_object('w',w,'q',q,'a',a,'s',s) order by q desc) j from
     (select cd.k,l.name w,sum(g.qty) q,l.is_shared s,max(zu.a) a from cd join lg g on g.c=cd.c join stock_location l on l.id=g.location_id and l.is_active
       left join zu on zu.k=cd.k and zu.w=l.name group by 1,2,4 having sum(g.qty)>0) z group by 1),
  pr as (select k,jsonb_agg(jsonb_build_array(p,c,n) order by p) j from (select ma.k,r.buy_price p,coalesce(r.buy_currency,r.currency) c,count(*) n from ma join price_rule r on upper(r.maker_pn)=upper(ma.maker_pn) and r.entity='KOREA' and r.valid_to is null and r.buy_price>0 group by 1,2,3) z group by 1),
  lb as (select k,j from (select cd.k,jsonb_build_object('d',u.trade_date,'p',u.unit_price,'q',u.qty,'s',u.supplier) j,row_number() over(partition by cd.k order by u.trade_date desc,u.id desc) r from cd join bu u on u.c=cd.c) z where r=1),
  lo as (select k,j from (select p.k,jsonb_build_object('d',o.order_date,'p',i.unit_price,'c',o.currency,'q',(select sum(qty) from ord_po_line where item_id=i.id),'no',o.po_no) j,row_number() over(partition by p.k order by o.order_date desc,o.id desc) r
     from p join ord_po_item i on upper(i.maker_pn)=p.k join ord_po o on o.id=i.po_id and o.status in('결재중','승인','발주완료')) z where r=1),
  op as (select p.k,jsonb_agg(jsonb_build_object('no',o.po_no,'d',o.order_date,'q',(select sum(qty) from ord_po_line where item_id=i.id),'st',o.status,'id',o.id)) j from p join ord_po_item i on upper(i.maker_pn)=p.k join ord_po o on o.id=i.po_id and o.status in('검토중','결재중','승인') group by 1),
  pv as (select p.k,jsonb_agg(jsonb_build_array(o.order_ym,o.qty_ordered,o.qty_received,o.eta_ym) order by o.order_ym,o.eta_ym) j,max(o.updated_at) u from p join ord_prev o on o.maker_pn=coalesce((select upper(trim(maker_pn)) from ma where ma.k=p.k),p.k) group by 1),
  pb as (select p.k,jsonb_agg(jsonb_build_array(g.field,g.new_value)) j from p join ord_base_log g on upper(g.maker_pn)=coalesce((select upper(trim(maker_pn)) from ma where ma.k=p.k),p.k) and g.status='확인 대기' group by 1)
  select jsonb_build_object('stock_ym',b,'sales_ym',to_char(d0,'YYYY-MM'),'last_in',(select max(slip_date) from trade_slip where entity='KOREA' and status='확정' and slip_type='매입' and slip_date>=bs),
   'items',(select jsonb_object_agg(p.inp,jsonb_strip_nulls(jsonb_build_object('found',ma.id is not null,'pn',ma.maker_pn,'brand',ma.brand,'ds',ma.description,'moq',ma.moq,'box',ma.box_moq,
      'lg',(select jsonb_agg(lg_pn order by id) from maker_pn_lgpn_map where maker_pn_id=ma.id),'codes',(select jsonb_agg(c order by c) from cd where cd.k=p.k),
      'tg',(select target_months from brand_stock_rule where upper(brand)=any(nm.n) and target_months is not null limit 1),
      'lead',(select to_jsonb(x) from (select days d,prev_days p,valid_from f from maker_pn_leadtime where days is not null and upper(maker_name)=any(nm.n) and upper(ma.maker_pn) like upper(pfx)||'%' order by length(pfx) desc limit 1) x),
      'mlead',(select to_jsonb(x) from (select lead_time_days d,prev_lead_days p,lead_from f from makers where upper(maker_name)=any(nm.n) and lead_time_days>0 limit 1) x),
      'stock',case when ma.id is null then null else coalesce(iv.q,0)+coalesce(mv.q,0) end,'hasstock',iv.q is not null or mv.q is not null,'s12',s12.j,'cu',cu.j,'wh',wh.j,'price',pr.j,'lastbuy',lb.j,'lastord',lo.j,'open',op.j,'prev',pv.j,'prev_at',pv.u,'pend',pb.j,
      'cand',case when ma.id is null then (select jsonb_agg(jsonb_build_array(maker_pn,brand,lg)) from (select distinct m.maker_pn,m.brand,(select min(lg_pn) from maker_pn_lgpn_map where maker_pn_id=m.id) lg from maker_pn_master m
          where m.id in(select id from best where best.k=p.k) or (length(p.k)>=5 and left(upper(m.maker_pn),5)=left(p.k,5) and abs(length(m.maker_pn)-length(p.k))<=2) limit 200) q) end)))
     from p left join ma on ma.k=p.k left join nm on nm.brand=ma.brand left join s12 on s12.k=p.k left join cu on cu.k=p.k left join iv on iv.k=p.k left join mv on mv.k=p.k left join wh on wh.k=p.k left join pr on pr.k=p.k left join lb on lb.k=p.k left join lo on lo.k=p.k left join op on op.k=p.k left join pv on pv.k=p.k left join pb on pb.k=p.k)) into v;
  return v;
end $$;

-- 5. 저장·검토 완료 -------------------------------------------------------------
create function ord_save(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare o ord_po; it jsonb; ln jsonb; iid bigint; n int:=0; k int; me text:=_ord_me(); d date; vn text:=upper(trim(p->>'vendor_name')); v_id bigint; no text;
begin
  if p->>'id' is null then perform _ord_need('ord','c'); else perform _ord_need('ord','u'); end if;
  if coalesce(vn,'')='' then raise exception '발주처를 선택해 주세요'; end if;
  if jsonb_array_length(coalesce(p->'items','[]'))=0 then raise exception '품목을 입력해 주세요'; end if;
  select id,name into v_id,vn from partners where entity='KOREA' and upper(name)=vn; vn:=coalesce(vn,upper(trim(p->>'vendor_name')));
  d:=coalesce(nullif(p->>'order_date','')::date,(now() at time zone 'Asia/Seoul')::date);
  if p->>'id' is null then
    perform pg_advisory_xact_lock(hashtext('ord_po_no'));
    no:='SME-'||to_char(d,'YYMMDD')||'-'; select no||lpad((coalesce(max(substring(po_no from '\d+$')::int),0)+1)::text,2,'0') into no from ord_po where po_no like no||'%';
    insert into ord_po(po_no,order_date,vendor_name,created_emp,created_by) values(no,d,vn,smerp_emp(),me) returning * into o;
  else
    select * into o from ord_po where id=(p->>'id')::bigint for update;
    if not found then raise exception '발주를 찾을 수 없습니다'; end if;
    if o.status<>'검토중' then raise exception '% 상태라 고칠 수 없습니다. 「수정하고 다시 검토」를 먼저 눌러 주세요',o.status; end if;
    if o.ver<>(p->>'ver')::int then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
    delete from ord_po_item where po_id=o.id;
  end if;
  update ord_po set order_date=d,kind=coalesce(p->>'kind','부품'),vendor_id=v_id,vendor_name=vn,currency=coalesce(p->>'currency','KRW'),contact_name=nullif(trim(p->>'contact_name'),''),contact_tel=nullif(trim(p->>'contact_tel'),''),contact_email=nullif(trim(p->>'contact_email'),''),
    trade_terms=nullif(p->>'trade_terms',''),pay_terms=nullif(p->>'pay_terms',''),ship_to=nullif(p->>'ship_to',''),remark=nullif(p->>'remark',''),ver=ver+1,updated_by=me,updated_at=now() where id=o.id returning * into o;
  for it in select * from jsonb_array_elements(p->'items') loop n:=n+1; k:=0;
    if coalesce(trim(it->>'maker_pn'),'')='' then raise exception '%번째 품번이 비어 있습니다',n; end if;
    insert into ord_po_item(po_id,line_no,maker_pn,input_pn,brand,lg_pn,name,unit_price,warehouse,po_ref,po_qty,reason,forecast)
      values(o.id,n,trim(it->>'maker_pn'),it->>'input_pn',it->>'brand',it->>'lg_pn',it->>'name',coalesce((it->>'unit_price')::numeric,0),nullif(it->>'warehouse',''),nullif(it->>'po_ref',''),nullif(it->>'po_qty','')::numeric,nullif(trim(it->>'reason'),''),coalesce(it->'forecast','{}')) returning id into iid;
    if jsonb_array_length(coalesce(it->'lines','[]'))=0 then raise exception '%: 수량과 납기를 입력해 주세요',it->>'maker_pn'; end if;
    for ln in select * from jsonb_array_elements(it->'lines') loop k:=k+1;
      if coalesce((ln->>'q')::numeric,0)<=0 or coalesce(ln->>'d','')='' then raise exception '%: 수량과 납기를 확인해 주세요',it->>'maker_pn'; end if;
      insert into ord_po_line(item_id,line_no,qty,due_date) values(iid,k,(ln->>'q')::numeric,(ln->>'d')::date); end loop;
  end loop;
  if o.contact_name is not null then insert into ord_contact(vendor_name,name,tel,email,updated_by) values(o.vendor_name,o.contact_name,o.contact_tel,o.contact_email,me)
    on conflict (vendor_name,name) do update set tel=coalesce(excluded.tel,ord_contact.tel),email=coalesce(excluded.email,ord_contact.email),updated_by=me,used_at=now(); end if;
  return ord_get(o.id);
end $$;

create function ord_get(p_id bigint) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform _ord_need('ord','v');
 return (select to_jsonb(o)||jsonb_build_object('items',(select jsonb_agg(to_jsonb(i)||jsonb_build_object('lines',(select jsonb_agg(jsonb_build_object('q',l.qty,'d',l.due_date) order by l.line_no) from ord_po_line l where l.item_id=i.id)) order by i.line_no) from ord_po_item i where i.po_id=o.id)) from ord_po o where o.id=p_id); end $$;

create function ord_done(p_id bigint,p_ver int,p_reviews jsonb) returns jsonb language plpgsql security definer set search_path=public as $$   -- p_reviews: {"line_no":{v:판정,need:사유필요,…}}
declare o ord_po; i ord_po_item; r jsonb;
begin perform _ord_need('ord','u');
  select * into o from ord_po where id=p_id for update;
  if not found or o.status<>'검토중' then raise exception '검토 중인 발주가 아닙니다'; end if;
  if o.ver<>p_ver then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
  for i in select * from ord_po_item where po_id=p_id loop r:=p_reviews->i.line_no::text;
    if r is null or r->>'v' is null then raise exception '%: 검토 결과가 없습니다',i.maker_pn; end if;
    if coalesce((r->>'need')::boolean,true) and i.reason is null then raise exception '%: 사유를 적어 주세요',i.maker_pn; end if;
    update ord_po_item set review=r where id=i.id; end loop;
  update ord_po set status='결재중',reviewed_by=_ord_me(),reviewed_at=now(),ver=ver+1,updated_at=now() where id=p_id;
  return ord_get(p_id); end $$;

create function ord_reopen(p_id bigint,p_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform _ord_need('ord','u');
  if coalesce(trim(p_reason),'')='' then raise exception '다시 검토하는 사유를 적어 주세요'; end if;
  update ord_po set status='검토중',change_no=change_no+1,change_reason=trim(p_reason),reviewed_by=null,reviewed_at=null,ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id and status='결재중';
  if not found then raise exception '결재 중인 발주만 다시 검토할 수 있습니다'; end if;
  return ord_get(p_id); end $$;

create function ord_cancel(p_id bigint) returns void language plpgsql security definer set search_path=public as $$   -- 번호가 비지 않게 지우지 않고 취소로 둔다
begin perform _ord_need('ord','d');
  update ord_po set status='취소',ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id and status in('검토중','결재중');
  if not found then raise exception '검토중·결재중인 발주만 삭제할 수 있습니다'; end if; end $$;

create function ord_prev_save(p_pn text,p_rows jsonb) returns void language plpgsql security definer set search_path=public as $$
declare k text:=upper(trim(p_pn)); begin perform _ord_need('ord','u');
  if coalesce(k,'')='' then raise exception '품번이 없습니다'; end if;
  delete from ord_prev where maker_pn=k;
  insert into ord_prev(maker_pn,order_ym,qty_ordered,qty_received,eta_ym,updated_by)
   select k,x->>0,sum((x->>1)::numeric),sum((x->>2)::numeric),x->>3,_ord_me() from jsonb_array_elements(coalesce(p_rows,'[]')) x group by 2,5; end $$;

-- 6. 기본정보 등록 --------------------------------------------------------------
create function ord_base_save(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare m maker_pn_master; me text:=_ord_me(); pn text:=upper(trim(p->>'maker_pn')); br text:=upper(trim(p->>'brand')); rs text:=nullif(trim(p->>'reason'),''); mk makers; x numeric; n int:=0; std text;
begin perform _ord_need('ordbase','c');
  if coalesce(pn,'')='' then raise exception '품번이 없습니다'; end if;
  if nullif(trim(p->>'link_to'),'') is not null then
    select * into m from maker_pn_master where upper(maker_pn)=upper(trim(p->>'link_to')) and (br is null or br='' or upper(brand)=br) order by id limit 1; if not found then raise exception '연결할 품번을 찾을 수 없습니다'; end if;
    insert into ord_base_log(maker_pn,brand,field,old_value,new_value,place,created_by) values(m.maker_pn,m.brand,'품번 연결',pn,m.maker_pn,'발주검토',me); n:=n+1;
  else
    select * into m from maker_pn_master where upper(maker_pn)=pn and (br is null or br='' or upper(brand)=br) order by id limit 1;
    if not found then
      if coalesce(br,'')='' then raise exception '메이커를 입력해 주세요'; end if;
      select standard_name into std from maker_alias where upper(alias)=br limit 1; br:=coalesce(std,(select brand from maker_pn_master where upper(brand)=br limit 1),br);
      insert into maker_pn_master(brand,maker_pn,description,migrated_from) values(br,pn,nullif(trim(p->>'name'),''),'발주검토') returning * into m;
      insert into ord_base_log(maker_pn,brand,field,new_value,place,created_by) values(m.maker_pn,m.brand,'새 품번',m.maker_pn,'품목 마스터',me); n:=n+1;
      if nullif(trim(p->>'lg_pn'),'') is not null then insert into maker_pn_lgpn_map(maker_pn_id,lg_pn) values(m.id,upper(trim(p->>'lg_pn'))) on conflict do nothing; end if;
    end if;
  end if;
  x:=nullif(p->>'moq','')::numeric; if x>0 and x is distinct from m.moq then
    if m.moq>0 and rs is null then raise exception '이미 있는 MOQ(%)를 바꾸는 사유를 적어 주세요',m.moq; end if;
    update maker_pn_master set moq=x where id=m.id; insert into ord_base_log(maker_pn,brand,field,old_value,new_value,reason,place,created_by) values(m.maker_pn,m.brand,'MOQ',m.moq,x,rs,'품목 마스터',me); n:=n+1; end if;
  x:=nullif(p->>'box','')::numeric; if x>0 and x is distinct from m.box_moq then
    if m.box_moq>0 and rs is null then raise exception '이미 있는 BOX MOQ(%)를 바꾸는 사유를 적어 주세요',m.box_moq; end if;
    update maker_pn_master set box_moq=x where id=m.id; insert into ord_base_log(maker_pn,brand,field,old_value,new_value,reason,place,created_by) values(m.maker_pn,m.brand,'BOX MOQ',m.box_moq,x,rs,'품목 마스터',me); n:=n+1; end if;
  x:=nullif(p->>'lead','')::numeric; if x>0 then   -- 납기는 메이커 전체 기준이라 비어 있을 때만 등록. 바꾸는 것은 기준정보에서
    select * into mk from makers where upper(maker_name)=any(_ord_names(m.brand)) order by (lead_time_days>0) desc nulls last limit 1;
    if mk.lead_time_days>0 then if mk.lead_time_days<>x then raise exception '% 납기는 %일로 등록돼 있습니다. 바꾸려면 기준정보 › 메이커 납기에서 고쳐 주세요',mk.maker_name,mk.lead_time_days; end if;
    else if mk.id is null then insert into makers(maker_name,lead_time_weeks,lead_time_days) values(upper(m.brand),ceil(x/7),x); else update makers set lead_time_days=x,lead_time_weeks=ceil(x/7) where id=mk.id; end if;
      insert into ord_base_log(maker_pn,brand,field,new_value,place,created_by) values(m.maker_pn,m.brand,'메이커 납기',x||'일','메이커 납기',me); n:=n+1; end if; end if;
  x:=nullif(p->>'price','')::numeric; if x>0 then update ord_base_log set status='반려',decided_by=me,decided_at=now(),decided_note='새 값으로 다시 등록' where maker_pn=m.maker_pn and field='매입 단가' and status='확인 대기';
    insert into ord_base_log(maker_pn,brand,field,old_value,new_value,currency,reason,place,status,created_by) values(m.maker_pn,m.brand,'매입 단가',nullif(p->>'old_price',''),x,coalesce(nullif(p->>'currency',''),'KRW'),rs,'단가표','확인 대기',me); n:=n+1; end if;
  x:=nullif(p->>'target','')::numeric; if x>0 then update ord_base_log set status='반려',decided_by=me,decided_at=now(),decided_note='새 값으로 다시 등록' where brand=m.brand and field='적정재고' and status='확인 대기';
    insert into ord_base_log(maker_pn,brand,field,old_value,new_value,reason,place,status,created_by) values(m.maker_pn,m.brand,'적정재고',(select target_months from brand_stock_rule where upper(brand)=any(_ord_names(m.brand)) limit 1),x,rs,'재고운영기준','확인 대기',me); n:=n+1; end if;
  return jsonb_build_object('maker_pn',m.maker_pn,'brand',m.brand,'n',n); end $$;

create function ord_base_confirm(p_id bigint,p_ok boolean,p_note text) returns void language plpgsql security definer set search_path=public as $$
declare g ord_base_log; me text:=_ord_me(); begin perform _ord_need('ordbase','f');
  select * into g from ord_base_log where id=p_id for update; if not found or g.status<>'확인 대기' then raise exception '확인 대기 중인 항목이 아닙니다'; end if;
  if p_ok and g.field='적정재고' then
    update brand_stock_rule set target_months=g.new_value::numeric,updated_by=me,updated_at=now() where upper(brand)=any(_ord_names(g.brand));
    if not found then insert into brand_stock_rule(brand,target_months,description,updated_by) values(g.brand,g.new_value::numeric,'발주검토에서 등록',me); end if;
  elsif p_ok and g.field='매입 단가' then
    if exists(select 1 from price_rule where upper(maker_pn)=upper(g.maker_pn) and entity='KOREA' and valid_to is null and partner_id is not null) then raise exception '매출처별 단가가 있는 품번입니다. 단가표(Cost Table)에서 고쳐 주세요'; end if;
    perform register_price(jsonb_build_array(jsonb_build_object('maker_pn',g.maker_pn,'brand',g.brand,'buy_price',g.new_value,'buy_currency',g.currency,'currency',g.currency,'sell_price',(select sell_price from price_rule where upper(maker_pn)=upper(g.maker_pn) and entity='KOREA' and valid_to is null and partner_id is null limit 1),'change_reason',coalesce(g.reason,'발주검토에서 등록'))),me);
  end if;
  update ord_base_log set status=case when p_ok then '확정' else '반려' end,decided_by=me,decided_at=now(),decided_note=nullif(trim(p_note),'') where id=p_id; end $$;

-- 7. 실행 권한: 로그인한 사람만 (함수 안에서 화면 권한을 다시 확인) -------------------
do $$ declare f record; begin
 for f in select oid::regprocedure::text s,proname from pg_proc where pronamespace='public'::regnamespace and (proname like 'ord\_%' or proname like '\_ord\_%') loop
  execute 'revoke all on function '||f.s||' from public, anon, authenticated';
  if f.proname not like '\_%' then execute 'grant execute on function '||f.s||' to authenticated'; end if; end loop; end $$;
