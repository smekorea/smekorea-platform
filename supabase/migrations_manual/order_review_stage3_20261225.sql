-- 발주검토 3단계 (V20261225-02): 입고 자동 차감 · 발주 현황 · 창고이동 요청
-- 2단계(order_review_stage2_20261225.sql) 다음에 적용. 되돌리기: order_review_stage3_20261225_ROLLBACK.sql
-- 미입고 잔량은 저장하지 않고 볼 때마다 계산한다: 발주(발주완료) + 이전 발주(직접 입력) − 매입 확정 전표
--   전표를 취소하면 잔량도 되돌아오고, 매입매출관리의 확정 기능은 건드리지 않는다

alter table ord_po_line add column eta_date date,                       -- 업체가 알려 준 입고 예정일 (없으면 납기 요청일)
  add column recv_man numeric not null default 0 check (recv_man>=0),   -- 직접 입력한 입고 (자동 차감 시작 전 입고, 소모품·기타)
  add column closed boolean not null default false, add column close_reason text,   -- 더 받지 않기로 한 잔량
  add column updated_by text, add column updated_at timestamptz;

create function _ord_recv_from() returns date language sql immutable as $$ select date '2027-01-01' $$;   -- 이 날짜 전표부터 자동 차감

-- 품번별 발주 단위와 입고 배분: 입고일 순으로, 그때까지 발주된 것 중 입고 예정이 빠른 발주부터 채운다
create function _ord_units(p_pns text[]) returns table(k text,src text,line_id bigint,po_id bigint,po_no text,od date,eta date,qty numeric,man numeric,auto numeric,closed boolean) language plpgsql stable security definer set search_path=public as $$
declare g record; r record; n int; i int; lf numeric[]; au numeric[]; q numeric; x numeric; ov numeric;
begin
 for g in
  with ks as (select distinct z from unnest(p_pns) z where z is not null),
  u as (select v.maker_pn k,'이전' src,null::bigint line_id,null::bigint po_id,null::text po_no,(v.order_ym||'-01')::date od,((v.eta_ym||'-01')::date+interval '1 month -1 day')::date eta,v.qty_ordered qty,v.qty_received man,false closed from ord_prev v join ks on ks.z=v.maker_pn
   union all select upper(trim(i.maker_pn)),'발주',l.id,o.id,o.po_no,o.order_date,coalesce(l.eta_date,l.due_date),l.qty,l.recv_man,l.closed from ord_po o join ord_po_item i on i.po_id=o.id join ord_po_line l on l.item_id=i.id join ks on ks.z=upper(trim(i.maker_pn))
     where o.status='발주완료' and o.kind not in ('소모품','기타'))
  select u.k uk,array_agg(u.src order by u.eta,u.od,u.line_id) s,array_agg(u.line_id order by u.eta,u.od,u.line_id) l,array_agg(u.po_id order by u.eta,u.od,u.line_id) p,array_agg(u.po_no order by u.eta,u.od,u.line_id) no,array_agg(u.od order by u.eta,u.od,u.line_id) d,
   array_agg(u.eta order by u.eta,u.od,u.line_id) e,array_agg(u.qty order by u.eta,u.od,u.line_id) qt,array_agg(u.man order by u.eta,u.od,u.line_id) mn,array_agg(u.closed order by u.eta,u.od,u.line_id) c from u group by 1
 loop
  n:=cardinality(g.s); ov:=0; lf:='{}'; au:='{}';
  for i in 1..n loop lf[i]:=case when g.c[i] then 0 else greatest(0,g.qt[i]-g.mn[i]) end; au[i]:=0; end loop;
  for r in select s.slip_date dt,sum(l.qty) q from trade_slip_line l join trade_slip s on s.id=l.slip_id
    where s.entity='KOREA' and s.slip_type='매입' and s.status='확정' and s.slip_date>=_ord_recv_from()
     and l.item_code in (select c.item_code from maker_pn_master m join maker_pn_itemcode_map c on c.maker_pn_id=m.id where upper(trim(m.maker_pn))=g.uk
       union select v.item_code from stock_inventory v where v.ym=(select max(ym) from stock_inventory) and upper(trim(v.maker_pn))=g.uk) group by 1 order by 1
  loop q:=r.q;
   if q<0 then   -- 반품·정정: 나중에 채운 것부터 되돌림
    x:=least(-q,ov); ov:=ov-x; q:=q+x;
    for i in reverse n..1 loop exit when q>=0; x:=least(-q,au[i]); au[i]:=au[i]-x; if not g.c[i] then lf[i]:=lf[i]+x; end if; q:=q+x; end loop;
   else
    for i in 1..n loop exit when q<=0; if (g.s[i]='발주' and g.d[i]<=r.dt) or (g.s[i]='이전' and g.d[i]<=r.dt) then x:=least(q,lf[i]); lf[i]:=lf[i]-x; au[i]:=au[i]+x; q:=q-x; end if; end loop;
    ov:=ov+greatest(0,q);
   end if;
  end loop;
  for i in 1..n loop k:=g.uk; src:=g.s[i]; line_id:=g.l[i]; po_id:=g.p[i]; po_no:=g.no[i]; od:=g.d[i]; eta:=g.e[i]; qty:=g.qt[i]; man:=g.mn[i]; auto:=au[i]; closed:=g.c[i]; return next; end loop;
  if ov>0 then k:=g.uk; src:='초과'; line_id:=null; po_id:=null; po_no:=null; od:=null; eta:=null; qty:=ov; man:=0; auto:=0; closed:=false; return next; end if;
 end loop; end $$;

-- 발주 현황
create function ord_status() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v jsonb; begin perform _ord_need('ord','v');
 with un as materialized (select * from _ord_units((select array_agg(distinct upper(trim(i.maker_pn))) from ord_po o join ord_po_item i on i.po_id=o.id where o.status='발주완료' and o.kind not in ('소모품','기타'))))
 select jsonb_build_object('from',_ord_recv_from(),'last_in',(select max(slip_date) from trade_slip where entity='KOREA' and slip_type='매입' and status='확정' and slip_date>=_ord_recv_from()),
  'lines',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'po',o.id,'no',o.po_no,'od',o.order_date,'vn',o.vendor_name,'kd',o.kind,'pn',i.maker_pn,'nm',i.name,'q',l.qty,'due',l.due_date,'eta',l.eta_date,'man',l.recv_man,'auto',coalesce(u.auto,0),'cl',l.closed,'rs',l.close_reason,'by',o.created_by,'ub',l.updated_by) order by coalesce(l.eta_date,l.due_date),o.id,l.id)
    from ord_po o join ord_po_item i on i.po_id=o.id join ord_po_line l on l.item_id=i.id left join un u on u.line_id=l.id where o.status='발주완료'),'[]'),
  'over',coalesce((select jsonb_agg(jsonb_build_array(k,qty) order by k) from un where src='초과'),'[]')) into v;
 return v; end $$;
create function ord_line_set(p_id bigint,p jsonb) returns void language plpgsql security definer set search_path=public as $$   -- 입고 예정일·직접 입력 입고·잔량 종결
declare l ord_po_line; m numeric; c boolean; rs text:=nullif(trim(p->>'reason'),''); begin perform _ord_need('ord','u');
  select z.* into l from ord_po_line z join ord_po_item i on i.id=z.item_id join ord_po o on o.id=i.po_id where z.id=p_id and o.status='발주완료' for update of z;
  if not found then raise exception '발주완료된 발주만 고칠 수 있습니다'; end if;
  m:=coalesce(nullif(p->>'man','')::numeric,0); c:=coalesce((p->>'close')::boolean,false);
  if m<0 or m>l.qty then raise exception '직접 입력한 입고는 0부터 발주 수량(%)까지 적을 수 있습니다',l.qty; end if;
  if c and rs is null then raise exception '잔량을 종결하는 사유를 적어 주세요'; end if;
  update ord_po_line set eta_date=nullif(p->>'eta','')::date,recv_man=m,closed=c,close_reason=case when c then rs end,updated_by=_ord_me(),updated_at=now() where id=p_id; end $$;

-- 발주완료는 이제 이전 발주에 더하지 않는다 (위에서 바로 계산)
create or replace function ord_issue(p_id bigint,p_ver int) returns jsonb language plpgsql security definer set search_path=public as $$   -- 업체에 보낸 뒤
declare o ord_po; begin perform _ord_need('ord','u');
  select * into o from ord_po where id=p_id for update;
  if not found or o.status<>'승인' then raise exception '승인된 발주가 아닙니다'; end if;
  if o.ver<>p_ver then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
  update ord_po set status='발주완료',issued_by=_ord_me(),issued_at=now(),ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  return ord_get(p_id); end $$;
create or replace function ord_reopen(p_id bigint,p_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
declare o ord_po; begin perform _ord_need('ord','u');
  if coalesce(trim(p_reason),'')='' then raise exception '다시 검토하는 사유를 적어 주세요'; end if;
  select * into o from ord_po where id=p_id for update;
  if not found or o.status not in ('결재중','승인','발주완료') then raise exception '검토 완료된 발주만 다시 검토할 수 있습니다'; end if;
  if o.status<>'결재중' then perform _ord_need('ord','f');
    insert into ord_po_hist(po_id,change_no,action,reason,snap,by_name) values(p_id,o.change_no,o.status||' 후 변경',trim(p_reason),ord_get(p_id),_ord_me()); end if;
  if exists(select 1 from ord_po_line l join ord_po_item i on i.id=l.item_id where i.po_id=p_id and (l.recv_man>0 or l.closed)) then raise exception '입고를 직접 입력했거나 잔량을 종결한 발주입니다. 발주 현황에서 먼저 지워 주세요'; end if;
  update ord_po set status='검토중',change_no=change_no+1,change_reason=trim(p_reason),reviewed_by=null,reviewed_at=null,approved_by=null,approved_at=null,issued_by=null,issued_at=null,ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  return ord_get(p_id); end $$;
drop function _ord_prev_add(bigint,int);

-- 품번별 검토 자료: 이전 발주에 자동 입고, 발주완료 잔량(pos), 창고별 품목코드 추가
create or replace function ord_item_info(p_pns text[]) returns jsonb language plpgsql stable security definer set search_path=public set statement_timeout='30s' as $$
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
  wh as (select k,jsonb_agg(jsonb_build_object('w',w,'q',q,'a',a,'s',s,'c',c) order by q desc) j from
     (select cd.k,l.name w,sum(g.qty) q,l.is_shared s,max(zu.a) a,(array_agg(g.c order by g.qty desc))[1] c from cd join lg g on g.c=cd.c join stock_location l on l.id=g.location_id and l.is_active
       left join zu on zu.k=cd.k and zu.w=l.name group by 1,2,4 having sum(g.qty)>0) z group by 1),
  pr as (select k,jsonb_agg(jsonb_build_array(p,c,n) order by p) j from (select ma.k,r.buy_price p,coalesce(r.buy_currency,r.currency) c,count(*) n from ma join price_rule r on upper(r.maker_pn)=upper(ma.maker_pn) and r.entity='KOREA' and r.valid_to is null and r.buy_price>0 group by 1,2,3) z group by 1),
  lb as (select k,j from (select cd.k,jsonb_build_object('d',u.trade_date,'p',u.unit_price,'q',u.qty,'s',u.supplier) j,row_number() over(partition by cd.k order by u.trade_date desc,u.id desc) r from cd join bu u on u.c=cd.c) z where r=1),
  lo as (select k,j from (select p.k,jsonb_build_object('d',o.order_date,'p',i.unit_price,'c',o.currency,'q',(select sum(qty) from ord_po_line where item_id=i.id),'no',o.po_no) j,row_number() over(partition by p.k order by o.order_date desc,o.id desc) r
     from p join ord_po_item i on upper(i.maker_pn)=p.k join ord_po o on o.id=i.po_id and o.status in('결재중','승인','발주완료')) z where r=1),
  op as (select p.k,jsonb_agg(jsonb_build_object('no',o.po_no,'d',o.order_date,'q',(select sum(qty) from ord_po_line where item_id=i.id),'st',o.status,'id',o.id)) j from p join ord_po_item i on upper(i.maker_pn)=p.k join ord_po o on o.id=i.po_id and o.status in('검토중','결재중','승인') group by 1),
  un as materialized (select * from _ord_units((select array_agg(coalesce(upper(trim(ma.maker_pn)),p.k)) from p left join ma on ma.k=p.k))),
  pv as (select p.k,jsonb_agg(jsonb_build_array(to_char(u.od,'YYYY-MM'),u.qty,u.man,to_char(u.eta,'YYYY-MM'),u.auto) order by u.od,u.eta) filter(where u.src='이전') j,
     jsonb_agg(jsonb_build_array(to_char(u.od,'YYYY-MM'),u.qty,u.man+u.auto,to_char(u.eta,'YYYY-MM'),0,u.po_no,u.po_id) order by u.od,u.eta) filter(where u.src='발주' and not u.closed) pj,
     (select max(updated_at) from ord_prev v where v.maker_pn=max(u.k)) u from p left join ma on ma.k=p.k join un u on u.k=coalesce(upper(trim(ma.maker_pn)),p.k) and u.src<>'초과' group by 1),
  pb as (select p.k,jsonb_agg(jsonb_build_array(g.field,g.new_value)) j from p join ord_base_log g on upper(g.maker_pn)=coalesce((select upper(trim(maker_pn)) from ma where ma.k=p.k),p.k) and g.status='확인 대기' group by 1)
  select jsonb_build_object('stock_ym',b,'sales_ym',to_char(d0,'YYYY-MM'),'last_in',(select max(slip_date) from trade_slip where entity='KOREA' and status='확정' and slip_type='매입' and slip_date>=bs),
   'items',(select jsonb_object_agg(p.inp,jsonb_strip_nulls(jsonb_build_object('found',ma.id is not null,'pn',ma.maker_pn,'brand',ma.brand,'ds',ma.description,'moq',ma.moq,'box',ma.box_moq,
      'lg',(select jsonb_agg(lg_pn order by id) from maker_pn_lgpn_map where maker_pn_id=ma.id),'codes',(select jsonb_agg(c order by c) from cd where cd.k=p.k),
      'tg',(select target_months from brand_stock_rule where upper(brand)=any(nm.n) and target_months is not null limit 1),
      'lead',(select to_jsonb(x) from (select days d,prev_days p,valid_from f from maker_pn_leadtime where days is not null and upper(maker_name)=any(nm.n) and upper(ma.maker_pn) like upper(pfx)||'%' order by length(pfx) desc limit 1) x),
      'mlead',(select to_jsonb(x) from (select lead_time_days d,prev_lead_days p,lead_from f from makers where upper(maker_name)=any(nm.n) and lead_time_days>0 limit 1) x),
      'stock',case when ma.id is null then null else coalesce(iv.q,0)+coalesce(mv.q,0) end,'hasstock',iv.q is not null or mv.q is not null,'s12',s12.j,'cu',cu.j,'wh',wh.j,'price',pr.j,'lastbuy',lb.j,'lastord',lo.j,'open',op.j,'prev',pv.j,'pos',pv.pj,'prev_at',pv.u,'pend',pb.j,
      'cand',case when ma.id is null then (select jsonb_agg(jsonb_build_array(maker_pn,brand,lg)) from (select distinct m.maker_pn,m.brand,(select min(lg_pn) from maker_pn_lgpn_map where maker_pn_id=m.id) lg from maker_pn_master m
          where m.id in(select id from best where best.k=p.k) or (length(p.k)>=5 and left(upper(m.maker_pn),5)=left(p.k,5) and abs(length(m.maker_pn)-length(p.k))<=2) limit 200) q) end)))
     from p left join ma on ma.k=p.k left join nm on nm.brand=ma.brand left join s12 on s12.k=p.k left join cu on cu.k=p.k left join iv on iv.k=p.k left join mv on mv.k=p.k left join wh on wh.k=p.k left join pr on pr.k=p.k left join lb on lb.k=p.k left join lo on lo.k=p.k left join op on op.k=p.k left join pv on pv.k=p.k left join pb on pb.k=p.k)) into v;
  return v;
end $$;

do $$ declare f record; begin
 for f in select oid::regprocedure::text s,proname from pg_proc where pronamespace='public'::regnamespace and proname in ('_ord_units','_ord_recv_from','ord_status','ord_line_set','ord_item_info','ord_issue','ord_reopen') loop
  execute 'revoke all on function '||f.s||' from public, anon, authenticated';
  if f.proname not like '\_%' then execute 'grant execute on function '||f.s||' to authenticated'; end if; end loop; end $$;
