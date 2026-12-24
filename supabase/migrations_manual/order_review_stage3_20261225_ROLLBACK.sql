-- 발주검토 3단계 되돌리기 (2단계 상태로). 발주완료된 발주가 있으면 미입고 잔량을 옮길 수 없어 멈춘다
do $$ begin if exists(select 1 from ord_po where status='발주완료') then raise exception '발주완료된 발주가 있어 되돌릴 수 없습니다'; end if; end $$;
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
revoke all on function _ord_prev_add(bigint,int) from public, anon, authenticated;
create or replace function ord_issue(p_id bigint,p_ver int) returns jsonb language plpgsql security definer set search_path=public as $$   -- 업체에 보낸 뒤
declare o ord_po; begin perform _ord_need('ord','u');
  select * into o from ord_po where id=p_id for update;
  if not found or o.status<>'승인' then raise exception '승인된 발주가 아닙니다'; end if;
  if o.ver<>p_ver then raise exception '다른 사람이 먼저 고쳤습니다. 다시 열어 주세요'; end if;
  update ord_po set status='발주완료',issued_by=_ord_me(),issued_at=now(),ver=ver+1,updated_by=_ord_me(),updated_at=now() where id=p_id;
  perform _ord_prev_add(p_id,1);
  return ord_get(p_id); end $$;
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
drop function if exists ord_status(), ord_line_set(bigint,jsonb), _ord_units(text[]), _ord_recv_from();
alter table ord_po_line drop column if exists eta_date, drop column if exists recv_man, drop column if exists closed, drop column if exists close_reason, drop column if exists updated_by, drop column if exists updated_at;
