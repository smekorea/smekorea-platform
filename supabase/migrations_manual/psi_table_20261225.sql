-- PSI 관리 2단계: 가로 일자형 통합 PSI (V20261225) — 조회 전용. 새 표 없음, 기존 함수·자료 변경 없음
-- 품번 묶음은 통합 자재관리(_mat_process_build)와 같음: 품번마스터 연결 품목은 'm'+id, 연결 안 된 것은 'i'+ERP코드
-- 날짜는 d0(기준 재고 달의 두 달 전 1일)부터 센 날수. 현재고 기준 = 마지막 월말 재고조사
create or replace function public._psi_table_build() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '64MB' set statement_timeout to '30s'
as $fn$
declare v jsonb; bm text; be date; d0 date; ls date; lp date; td date:=(now() at time zone 'Asia/Seoul')::date; om date; ys text[];
begin
 select max(ym) into bm from stock_inventory; be:=(to_date(bm,'YYYY-MM')+interval '1 month -1 day')::date; d0:=(to_date(bm,'YYYY-MM')-interval '2 month')::date;
 select array_agg(distinct to_char(x,'YY')||'년') into ys from generate_series(d0,be+interval '12 month',interval '1 month') x;
 select (date_trunc('month',max(trade_date))+interval '1 month -1 day')::date into ls from sales_data where year=any(ys);      -- 이카운트 판매 자료가 있는 마지막 달 말
 select (date_trunc('month',max(trade_date))+interval '1 month -1 day')::date into lp from purchase_data where year=any(ys);
 select to_date(min(target_ym),'YYYY-MM') into om from smart_po where coalesce(status,'')<>'취소';
 with mp as materialized (select item_code,max(maker_pn_id) mid from maker_pn_itemcode_map group by 1),
 pm as materialized (select upper(trim(maker_pn)) pn,min(id) id from maker_pn_master group by 1),
 sp as materialized (select l.item_code c,s.slip_type ty,s.slip_date d,coalesce(s.partner_name,'') p,case when tk.stock_dir='역' then -l.qty else l.qty end q
   from trade_slip s join trade_slip_line l on l.slip_id=s.id left join trade_kind tk on tk.slip_type=s.slip_type and tk.name=coalesce(nullif(l.trade_kind,''),'일반')
   where s.entity='KOREA' and s.status='확정' and s.slip_type in('매입','매출') and s.source_type not in('LG주문','LG마감','직거래마감') and coalesce(tk.stock_dir,'정')<>'없음'
    and s.slip_date<=td and s.slip_date>case when s.slip_type='매입' then lp else ls end),
 so as materialized (select coalesce('m'||mp.mid,'i'||x.item_code) k,x.item_code c,x.d,x.p,x.q,x.a,x.b,x.ds from (
    select item_code,trade_date d,coalesce(customer,'') p,qty q,supply_amt a,brand b,description ds from sales_data where year=any(ys) and trade_date>=d0
    union all select c,d,p,q,null,null,null from sp where ty='매출') x left join mp using(item_code)),
 si as materialized (select coalesce('m'||mp.mid,'i'||x.item_code) k,x.item_code c,x.d,x.p,x.q,x.b,x.ds,x.u,x.dup from (
    select p.item_code,p.trade_date d,coalesce(p.supplier,'') p,p.qty q,p.brand b,p.description ds,p.unit_price u,
      -- 발주 시작 달 직전 10일 입고를 취소하고 날짜만 바꿔 다시 올린 줄 = 발주 차감에서 뺌
      p.trade_date>=om and p.trade_date<om+interval '1 month' and exists(select 1 from purchase_data z where z.item_code=p.item_code and z.qty=-p.qty and z.trade_date>=om-10 and z.trade_date<om) dup
      from purchase_data p where p.year=any(ys) and p.trade_date>=d0
    union all select c,d,p,q,null,null,null,false from sp where ty='매입') x left join mp using(item_code)),
 st as materialized (select coalesce('m'||mp.mid,'i'||v.item_code) k,v.ym,v.item_code c,coalesce(v.real_qty,v.erp_qty,0) q,v.stock_amount a,replace(v.supply_type,' ','') t,v.brand b,v.description ds,nullif(trim(v.lg_pn),'') lg from stock_inventory v left join mp using(item_code) where v.ym>=to_char(d0,'YYYY-MM')),
 sm as materialized (select coalesce('m'||mp.mid,'i'||i.item_code) k,i.item_code c,(to_date(h.target_ym,'YYYY-MM')+interval '1 month -1 day')::date d,i.qty_ordered q,i.maker_pn ds from smart_po h join smart_po_item i on i.po_id=h.id left join mp using(item_code) where coalesce(h.status,'')<>'취소'),
 un as materialized (select coalesce('m'||pm.id,'i'||u.k) k,u.k ds,u.eta d,u.qty q,case when u.closed then 0 else greatest(0,u.qty-u.man-u.auto) end l from _ord_units((select array_agg(distinct z) from (select upper(trim(i.maker_pn)) z from ord_po o join ord_po_item i on i.po_id=o.id where o.status='발주완료' and o.kind not in('소모품','기타') union select maker_pn from ord_prev) y)) u left join pm on pm.pn=u.k where u.src<>'초과'),
 pd as materialized (select coalesce('m'||pm.id,'p'||upper(trim(d.maker_pn))) k,d.id,d.entity e,d.etd_request t,d.qty q,upper(coalesce(d.transport,'')) tr,d.maker b,trim(d.maker_pn) ds,nullif(trim(d.lg_pn),'') lg from po_data d left join pm on pm.pn=upper(trim(d.maker_pn)) where coalesce(d.action_type,'')<>'취소' and d.etd_request is not null),
 sh as materialized (select pd.k,pd.e,pd.tr,h.ship_date t,sum(h.ship_qty) q from shipment_po h join pd on pd.id=h.po_id where h.ship_date is not null group by 1,2,3,4),
 -- 이름: 거래처 번호표
 cn as materialized (select p,row_number() over(order by p)-1 i from (select distinct p from so) z), sn as materialized (select p,row_number() over(order by p)-1 i from (select distinct p from si) z),
 js as (select k,jsonb_agg(jsonb_build_array(i,d-d0,q) order by d) j from (select so.k,cn.i,so.d,round(sum(so.q)) q from so join cn using(p) group by 1,2,3) z where q<>0 group by 1),
 ji as (select k,jsonb_agg(case when dup then jsonb_build_array(i,d-d0,q,1) else jsonb_build_array(i,d-d0,q) end order by d) j from (select si.k,sn.i,si.d,coalesce(si.dup,false) dup,round(sum(si.q)) q from si join sn using(p) group by 1,2,3,4) z where q<>0 group by 1),
 jt as (select k,jsonb_object_agg(ym,q) j from (select k,ym,round(sum(q)) q from st group by 1,2) z group by 1),
 -- 발주: 발주검토·이전 발주에 등록된 품번은 그 자료를, 없으면 스마트전자 10/30 이월 발주를 씀 (두 번 세지 않게)
 jo as (select k,jsonb_agg(jsonb_build_array(d-d0,q) order by d) j from (select k,d,round(sum(q)) q from sm where k not in(select k from un) group by 1,2) z group by 1),
 ju as (select k,jsonb_agg(jsonb_build_array(d-d0,q,l) order by d) j from (select k,d,round(sum(q)) q,round(sum(l)) l from un group by 1,2) z group by 1),
 jp as (select k,jsonb_agg(jsonb_build_array(e,tr,t-d0,q) order by t) j from (select k,e,tr,t,sum(q) q from pd group by 1,2,3,4) z group by 1),
 jh as (select k,jsonb_agg(jsonb_build_array(e,tr,t-d0,q) order by t) j from sh group by 1),
 jl as (select k,jsonb_agg(jsonb_build_array(l,q) order by q desc) j from (select coalesce('m'||mp.mid,'i'||d.item_code) k,d.location_id l,round(sum(d.real_qty)) q from stock_count_detail d left join mp using(item_code) where d.entity='KOREA' and d.ym=bm and d.location_id is not null group by 1,2) z where q<>0 group by 1),
 nm as (select k,max(z.b) filter(where z.b<>'') b,max(ds) ds,max(lg) lg,string_agg(distinct c,', ') c from (select k,c,st.b,ds,lg from st union all select k,c,so.b,ds,null from so union all select k,c,si.b,ds,null from si union all select k,c,'SMART',ds,null from sm union all select k,null,null,ds,null from un union all select k,null,pd.b,ds,lg from pd) z group by 1),
 ty as (select distinct on(k) k,t from st order by k,ym desc,q desc),
 up as (select k,sum(a)/nullif(sum(q),0) u from st where ym=bm and q>0 group by 1),
 bu as (select k,(array_agg(u order by d desc) filter(where u>0 and q>0))[1] u from si group by 1),
 ll as (select 'm'||maker_pn_id k,string_agg(lg_pn,', ' order by r) lg from (select maker_pn_id,lg_pn,row_number() over(partition by maker_pn_id order by id) r from maker_pn_lgpn_map) z where r<=3 group by 1),
 ks as (select k from st where ym=bm and q<>0 union select k from js union select k from ji union select k from jo union select k from ju union select k from jp)
 select jsonb_build_object('allowed',true,'today',td,'d0',d0,'base',bm,'sales_to',ls,'sales_last',(select max(d) from so),'buy_last',(select max(d) from si),
  'order_date',(select max(order_date) from smart_po where coalesce(status,'')<>'취소'),'om',om,'hol',(select jsonb_agg(d) from kr_holidays where d>=d0),
  'C',(select jsonb_agg(p order by i) from cn),'S',(select jsonb_agg(p order by i) from sn),'W',(select jsonb_agg(jsonb_build_array(id,name) order by (name<>'본사'),sort_no) from stock_location where entity='KOREA' and is_active),
  'rules',(select jsonb_agg(jsonb_build_array(brand,target_months)) from brand_stock_rule where target_months is not null),
  'rows',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k',ks.k,'m',coalesce(al.standard_name,m.brand,nm.b),'pn',coalesce(m.maker_pn,nm.ds),'c',nm.c,'lg',coalesce(ll.lg,nm.lg),'t',ty.t,'u',round(coalesce(up.u,bu.u),4),'mq',m.moq,'bx',m.box_moq,
     'lt',case when m.id is not null then maker_lead_days(m.brand,m.maker_pn,td) end,'sd',m.stock_std_days,'q',jt.j,'s',js.j,'i',ji.j,'o',jo.j,'n',ju.j,'p',jp.j,'h',jh.j,'w',jl.j)))
    from ks left join maker_pn_master m on ks.k='m'||m.id left join nm using(k) left join ty using(k) left join up using(k) left join bu using(k) left join ll using(k) left join jt using(k) left join js using(k) left join ji using(k) left join jo using(k) left join ju using(k) left join jp using(k) left join jh using(k) left join jl using(k)
      left join lateral (select standard_name from maker_alias where alias=coalesce(m.brand,nm.b) limit 1) al on true)) into v;
 return v;
end $fn$;
revoke all on function public._psi_table_build() from public,anon,authenticated;   -- 직접 호출 불가
create or replace function public.psi_table_data() returns jsonb language plpgsql stable security definer set search_path to 'public' set statement_timeout to '30s'
as $fn$ begin
 if not coalesce(smerp_hq() and smerp_can('psi','v'),false) then return jsonb_build_object('allowed',false); end if;
 return _psi_table_build();
end $fn$;
revoke all on function public.psi_table_data() from public,anon;
grant execute on function public.psi_table_data() to authenticated,service_role;
