-- PSI 관리 1단계: 구매영업2팀(스마트전자) 발주 대비 — 조회 전용 (2026-12-23)
-- 새 표 없음. 화면 권한 psi 가 있는 본사 계정만 자료를 받음. 메이커품번 기준 합산(한 품번에 ERP코드 여러 개 가능)
create or replace function public._psi_smart_order_build()
returns jsonb language plpgsql stable security definer set search_path to 'public' set statement_timeout to '30s'
as $fn$
declare v jsonb; b text; sm text; pm text; om text; prv text; d1 date; ys text[];
begin
  select max(ym) into b from stock_inventory;                                   -- 기준 재고(월말 재고조사)
  select max('20'||left(year,2)||'-'||lpad(replace(month,'월',''),2,'0')) into sm from sales_data where year=(select max(year) from sales_data);
  select max('20'||left(year,2)||'-'||lpad(replace(month,'월',''),2,'0')) into pm from purchase_data where year=(select max(year) from purchase_data);
  select min(target_ym) into om from smart_po where coalesce(status,'')<>'취소';  -- 발주 자료가 시작되는 달
  d1:=to_date(om,'YYYY-MM');
  select array_agg(distinct to_char(d,'YY')||'년') into ys from generate_series(least(d1,to_date(sm,'YYYY-MM')-interval '2 month'),now()+interval '1 month',interval '1 month') d;   -- 읽을 해(색인 사용)
  prv:=to_char(to_date(om,'YYYY-MM')-interval '1 month','YYYY-MM');
  with sl3 as materialized (                                                    -- 최근 3개월 출고
    select item_code c,'20'||left(year,2)||'-'||lpad(replace(month,'월',''),2,'0') ym,brand,customer,qty from sales_data
    where year=any(ys) and (year,month) in (select to_char(d,'YY')||'년',extract(month from d)::int||'월' from generate_series(to_date(sm,'YYYY-MM')-interval '2 month',to_date(sm,'YYYY-MM'),interval '1 month') d)),
  o as (select i.item_code c,max(nullif(upper(trim(i.maker_pn)),'')) pn,p.target_ym ym,sum(i.qty_ordered) q
        from smart_po_item i join smart_po p on p.id=i.po_id where coalesce(p.status,'')<>'취소' group by 1,3),
  cs as materialized (select item_code c from stock_inventory where ym=b and brand='스마트전자' union select c from o union select c from sl3 where brand='SMART'),
  inv as (select item_code c,sum(real_qty) q from stock_inventory where ym=b group by 1),
  nm as (select distinct on(item_code) item_code c,nullif(upper(trim(maker_pn)),'') pn,nullif(trim(lg_pn),'') lg,description ds from stock_inventory
         where item_code in(select c from cs) order by item_code,(nullif(trim(maker_pn),'') is null),ym desc),
  key as materialized (select cs.c,coalesce(nm.pn,op.pn,cs.c) pn,nm.lg,nm.ds from cs left join nm using(c) left join (select c,max(pn) pn from o group by 1) op using(c)),
  sp as materialized (select l.item_code c,s.slip_type ty,s.slip_date d,l.qty from trade_slip s join trade_slip_line l on l.slip_id=s.id
         where s.entity='KOREA' and s.status='확정' and s.slip_date>=(to_date(b,'YYYY-MM')+interval '1 month')::date and l.item_code in(select c from cs)),
  pur as materialized (select p.item_code c,p.qty,'20'||left(p.year,2)||'-'||lpad(replace(p.month,'월',''),2,'0') ym from purchase_data p
          where p.year=any(ys) and p.item_code in(select c from cs) and '20'||left(p.year,2)||'-'||lpad(replace(p.month,'월',''),2,'0')>=om
            -- 앞 달 말(10일 이내) 입고를 취소하고 날짜만 바꿔 다시 올린 줄은 새 입고가 아님
            and not coalesce(p.trade_date<d1+interval '1 month' and exists(select 1 from purchase_data x where x.item_code=p.item_code and x.qty=-p.qty and x.trade_date>=d1-10 and x.trade_date<d1),false)
          union all
          select c,qty,to_char(d,'YYYY-MM') from sp where ty='매입' and to_char(d,'YYYY-MM')>greatest(pm,prv)),
  g as (select k.pn,string_agg(distinct k.c,', ') cs,max(k.lg) lg,max(k.ds) ds,sum(inv.q) q from key k left join inv using(c) group by k.pn),
  mv as (select k.pn,sum(case when ty='매입' then sp.qty else 0 end) i,sum(case when ty='매출' then sp.qty else 0 end) u from sp join key k using(c) group by 1),
  od as (select pn,jsonb_object_agg(ym,q) j from (select k.pn,o.ym,sum(o.q) q from o join key k using(c) group by 1,2) z group by 1),
  rc as (select pn,jsonb_object_agg(ym,q) j from (select k.pn,pur.ym,sum(pur.qty) q from pur join key k using(c) group by 1,2) z group by 1),
  sa as (select pn,jsonb_object_agg(ym,q) j,sum(q) t from (select k.pn,s.ym,sum(s.qty) q from sl3 s join key k using(c) group by 1,2) z group by 1),
  cu as (select pn,count(*) n,jsonb_agg(jsonb_build_array(customer,q) order by q desc) filter(where r<=5) j from
         (select k.pn,s.customer,sum(s.qty) q,row_number() over(partition by k.pn order by sum(s.qty) desc) r from sl3 s join key k using(c) group by 1,2) z group by 1)
  select jsonb_build_object('allowed',true,'today',(now() at time zone 'Asia/Seoul')::date,'stock_ym',b,'sales_ym',sm,'buy_ym',pm,
    'last_out',(select max(slip_date) from trade_slip where entity='KOREA' and status='확정' and slip_type='매출'),
    'last_in',(select max(slip_date) from trade_slip where entity='KOREA' and status='확정' and slip_type='매입' and to_char(slip_date,'YYYY-MM')>pm),
    'order_date',(select max(order_date) from smart_po where coalesce(status,'')<>'취소'),
    'months',(select jsonb_agg(distinct target_ym) from smart_po where coalesce(status,'')<>'취소'),
    'safe',(select target_months from brand_stock_rule where brand='SMART' limit 1),
    'hol',(select jsonb_agg(d) from kr_holidays where d>=(now() at time zone 'Asia/Seoul')::date),
    'rows',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('pn',g.pn,'cs',g.cs,'lg',g.lg,'ds',g.ds,'q',coalesce(g.q,0),'i',mv.i,'u',mv.u,'o',od.j,'r',rc.j,'s',sa.j,'n',cu.n,'cu',cu.j)))
            from g left join mv using(pn) left join od using(pn) left join rc using(pn) left join sa using(pn) left join cu using(pn)
            where coalesce(g.q,0)<>0 or od.j is not null or rc.j is not null or sa.j is not null)) into v;
  return v;
end $fn$;
revoke all on function public._psi_smart_order_build() from public,anon,authenticated;   -- 직접 호출 불가
create or replace function public.psi_smart_order_data()
returns jsonb language plpgsql stable security definer set search_path to 'public' set statement_timeout to '30s'
as $fn$
begin
  if not coalesce(smerp_hq() and smerp_can('psi','v'),false) then return jsonb_build_object('allowed',false); end if;
  return _psi_smart_order_build();
end $fn$;
revoke all on function public.psi_smart_order_data() from public,anon;
grant execute on function public.psi_smart_order_data() to authenticated,service_role;

-- 화면 등록 + 시범 기간에는 박정용(사번 2)만 조회
insert into app_screen(key,grp,label,file,actions,sort_no) values('psi','부품사업부','PSI 관리 (1단계 조회)','psi.html','v',35) on conflict (key) do nothing;
insert into app_user_perm(emp_no,screen_key,v,c,u,d,f,updated_by) values(2,'psi',true,false,false,false,false,'개발') on conflict (emp_no,screen_key) do nothing;
