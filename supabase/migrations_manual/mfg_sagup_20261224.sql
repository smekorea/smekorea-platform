-- 제조 제품을 LG사급과 같은 구조로: 협력사 납품(수량만) → 잔량 → LG전자 주문처리 (상무님 OK 2026-12-24 23:41)
-- 1) 제조 제품 공급구분 기본값 = LG사급. 납품처에 직접 파는 제품(direct)만 직거래
alter table public.mfg_product add column if not exists direct boolean not null default false;
comment on column public.mfg_product.direct is 'true = LG 마감 없이 납품처에 직접 파는 제품 → 공급구분 직거래';
update public.mfg_product set direct=true where item_code='9001-1407';
create or replace function public.item_supply_kinds(p_items text[]) returns table(item_code text, kind text, src text)
language sql stable set search_path to 'public' as $f$
  with r as (select distinct unnest(p_items) ic),
  inv as (select distinct on (s.item_code) s.item_code, case when replace(coalesce(s.supply_type,''),' ','')='LG사급' then 'LG사급' else '직거래' end k from stock_inventory s join r on r.ic=s.item_code order by s.item_code, s.ym desc),
  prv as (select distinct on (l.item_code) l.item_code, l.supply_kind k from ship_lot_item l join r on r.ic=l.item_code where l.supply_kind is not null order by l.item_code, l.id desc)
  select r.ic, case when m.item_code is not null then case when m.direct then '직거래' else 'LG사급' end else coalesce(inv.k, prv.k) end,
    case when m.item_code is not null then '제조 제품' when inv.k is not null then '재고조사' else '이전 선택' end
  from r left join inv on inv.item_code=r.ic left join prv on prv.item_code=r.ic left join mfg_product m on m.item_code=r.ic
  where inv.k is not null or prv.k is not null or m.item_code is not null $f$;

-- 2) LG전자 주문처리·직거래 마감 전표 = 금액 마감으로 기록 / 4) 출하지시로 LG전자에 바로 나간 제품 = 부품 차감
do $$ declare d text; a text; b text;
begin
  d:=pg_get_functiondef('public.mfg_ship_line(bigint,text)'::regprocedure);
  a:='st:=case when kn=''제품 마감'' or (kn in (''일반'',''반품'') and exists(';
  b:='st:=case when kn=''제품 마감'' or s.source_type in (''LG주문'',''직거래마감'') or (s.source_type is distinct from ''출하'' and kn in (''일반'',''반품'') and exists(';
  if length(d)-length(replace(d,a,''))<>length(a) then raise exception '제품 차감 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,b);
  d:=pg_get_functiondef('public.confirm_trade_slip(bigint,text,jsonb)'::regprocedure);
  a:=E'      raise exception ''전표 수량이 처리 이력의 수량과 다릅니다. 전표를 삭제하고 다시 처리하세요.'';\n    end if;\n';
  if length(d)-length(replace(d,a,''))<>length(a) then raise exception '확정 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,a||E'    -- (2026-12-24) 제조 제품: 납품·마감 비교에 「마감」으로 기록 (재고 변동 없음)\n    for l in select * from trade_slip_line where slip_id=s.id and item_code is not null and qty<>0 order by line_no loop perform mfg_ship_line(l.id,p_user); end loop;\n');
end $$;

-- 3) 제조 제품의 LG전자·직거래 마감 전표 부서 = 납품 전표의 제조 부서 (제조사업부 매출로 집계)
create or replace function public._mfg_sagup_dept(p_slip bigint) returns void language plpgsql set search_path to 'public' as $f$
declare a int; m int;
begin
  select count(*),count(*) filter (where exists(select 1 from mfg_product p where p.item_code=l.item_code)) into a,m from trade_slip_line l where l.slip_id=p_slip;
  if m=0 then return; end if;
  if m<a then raise exception '제조 제품과 부품은 전표를 나눠서 처리하세요'; end if;
  update trade_slip set dept=coalesce((select s.dept from sagup_settle t join trade_slip s on s.id=t.src_slip_id where t.slip_id=p_slip and s.dept like '%제조%' order by t.id desc limit 1),'제조팀') where id=p_slip;
end $f$;
revoke all on function public._mfg_sagup_dept(bigint) from public,anon;
grant execute on function public._mfg_sagup_dept(bigint) to authenticated;
do $$ declare d text; a text:=E'  perform sagup_sync(src);\n  return sid;\n'; f regprocedure;
begin
  foreach f in array array['public.lg_order_process(bigint,date,jsonb,text,text,integer)'::regprocedure,'public.sagup_direct_process(bigint,date,jsonb,text,text,text,integer)'::regprocedure] loop
    d:=pg_get_functiondef(f);
    if length(d)-length(replace(d,a,''))<>length(a) then raise exception '% 에서 자리를 찾지 못했습니다',f; end if;
    execute replace(d,a,E'  perform _mfg_sagup_dept(sid);\n'||a);
  end loop;
end $$;
