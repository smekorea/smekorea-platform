-- 제조 자재 입출고 개편 (상무님 요청 2026-12-23)
-- 제조 재고 = 자재실(박스 LOT별) + 현장(한 묶음). 불출은 같은 LOT 박스 → 없으면 먼저 들어온 박스에서 뺌. 등록·수정·취소는 함수 하나로 한 번에 처리
alter table mfg_stock_current add column if not exists lot_in date, add column if not exists in_qty integer;
alter table mfg_stock_move
  add column if not exists lot_key text, add column if not exists serial text, add column if not exists took jsonb,
  add column if not exists unit_qty integer, add column if not exists pack integer, add column if not exists status text not null default '정상',
  add column if not exists force_reason text, add column if not exists cancel_by text, add column if not exists cancel_at timestamptz, add column if not exists created_by text;
create index if not exists mfg_stock_move_pn on mfg_stock_move(lg_pn, lot_key, serial);
create index if not exists mfg_stock_move_date on mfg_stock_move(move_date);

-- 재고조사 기준(교체 직전 재고 백업 포함)
create table mfg_stock_base(
  id bigint generated always as identity primary key, base_date date not null, file_name text, old_rows jsonb not null, new_rows jsonb not null,
  last_move bigint not null default 0, created_by text, created_at timestamptz not null default now());
alter table mfg_stock_base enable row level security;
revoke all on mfg_stock_base from anon; grant select on mfg_stock_base to authenticated;
create policy smerp_hq on mfg_stock_base for select to authenticated using ((select smerp_hq()));

-- 제조 품번 ↔ ERP 품목 (BOM 엑셀을 다시 올려도 지워지지 않게 따로 둠)
create table mfg_part_item(lg_pn text primary key, item_code text not null, base_price numeric, updated_at timestamptz not null default now());
alter table mfg_part_item enable row level security;
revoke all on mfg_part_item from anon; grant select on mfg_part_item to authenticated;
create policy smerp_hq on mfg_part_item for select to authenticated using ((select smerp_hq()));

create or replace function _mfg_st_add(p_loc text,p_pn text,p_lot text,p_q integer,p_new integer,p_in date,p_op text) returns void language sql set search_path to 'public' as $$
  insert into mfg_stock_current as c(location,lg_pn,lot_no,qty,in_qty,lot_in,operator,updated_at) values(p_loc,p_pn,p_lot,p_q,p_new,p_in,p_op,now())
  on conflict(location,lg_pn,lot_no) do update set qty=c.qty+excluded.qty,in_qty=coalesce(c.in_qty,0)+coalesce(excluded.in_qty,0),
    lot_in=case when c.qty=0 and p_new>0 then excluded.lot_in else coalesce(c.lot_in,excluded.lot_in) end,operator=excluded.operator,updated_at=now() $$;

create or replace function _mfg_st_sum(p_pn text,out a integer,out b integer) language sql stable set search_path to 'public' as $$
  select coalesce(sum(qty) filter(where location='자재실'),0)::int, coalesce(sum(qty) filter(where location<>'자재실'),0)::int from mfg_stock_current where lg_pn=p_pn $$;

-- 재고에 반영하고, 어느 박스에서 뺐는지 돌려줌
create or replace function _mfg_st_apply(p_type text,p_pn text,p_lot text,p_q integer,p_date date,p_op text) returns jsonb language plpgsql set search_path to 'public' as $$
declare r record; rest int:=p_q; k int; tk jsonb:='{}';
begin
  if p_type in ('불출','반품') then
    for r in select id,lot_no,qty from mfg_stock_current where location='자재실' and lg_pn=p_pn and qty>0
             order by (lot_no=p_lot and p_lot<>'') desc, coalesce(lot_in,(updated_at at time zone 'Asia/Seoul')::date), id for update loop
      exit when rest<=0; k:=least(r.qty,rest);
      update mfg_stock_current set qty=qty-k,operator=p_op,updated_at=now() where id=r.id;
      tk:=tk||jsonb_build_object(coalesce(r.lot_no,''),k); rest:=rest-k;
    end loop;
    if rest>0 then perform _mfg_st_add('자재실',p_pn,'입고 누락',-rest,0,p_date,p_op); tk:=tk||jsonb_build_object('입고 누락',rest); end if;
    if p_type='불출' then perform _mfg_st_add('현장',p_pn,'',p_q,0,p_date,p_op); end if;
  elsif p_type='입고' then perform _mfg_st_add('자재실',p_pn,p_lot,p_q,p_q,p_date,p_op);
  elsif p_type='반납' then perform _mfg_st_add('자재실',p_pn,p_lot,p_q,0,p_date,p_op); perform _mfg_st_add('현장',p_pn,'',-p_q,0,p_date,p_op);
  end if;
  return tk;
end $$;

create or replace function _mfg_st_undo(m mfg_stock_move,p_op text) returns void language plpgsql set search_path to 'public' as $$
declare r record; q int;
begin
  if m.move_type in ('불출','반품') then
    for r in select key,value::int v from jsonb_each_text(coalesce(m.took,'{}')) loop perform _mfg_st_add('자재실',m.lg_pn,r.key,r.v,0,m.move_date,p_op); end loop;
    if m.move_type='불출' then perform _mfg_st_add('현장',m.lg_pn,'',-m.qty,0,m.move_date,p_op); end if;
  elsif m.move_type in ('입고','반납') then
    select qty into q from mfg_stock_current where location='자재실' and lg_pn=m.lg_pn and lot_no=m.lot_key for update;
    if coalesce(q,0)<m.qty then raise exception '이미 이 박스에서 불출된 수량이 있습니다(남은 수량 %). 그 불출을 먼저 취소하거나 수량을 고쳐 주세요',coalesce(q,0); end if;
    perform _mfg_st_add('자재실',m.lg_pn,m.lot_key,-m.qty,case when m.move_type='입고' then -m.qty else 0 end,m.move_date,p_op);
    if m.move_type='반납' then perform _mfg_st_add('현장',m.lg_pn,'',m.qty,0,m.move_date,p_op); end if;
  end if;
end $$;

-- 등록. 사용자가 판단할 상황은 오류가 아니라 code 로 돌려줌: DUP 이미 찍은 릴 / SHORT 재고 부족
create or replace function mfg_stock_post(p jsonb) returns jsonb language plpgsql set search_path to 'public' as $$
declare ty text:=p->>'type'; pn text:=upper(btrim(coalesce(p->>'pn',''))); q int:=(p->>'qty')::int; lot text:=btrim(coalesce(p->>'lot','')); ser text:=nullif(btrim(coalesce(p->>'ser','')),'');
  d date:=coalesce((p->>'date')::date,(now() at time zone 'Asia/Seoul')::date); op text:=btrim(coalesce(p->>'op','')); why text:=nullif(btrim(coalesce(p->>'reason','')),'');
  f text:=p->>'from'; g text:=p->>'to'; ln text[]:=array['1라인','2라인','3라인','조립라인']; a0 int;b0 int;a1 int;b1 int; tk jsonb; l record; i bigint;
begin
  if not smerp_can('mfg_stock','c') then raise exception '등록 권한이 없습니다'; end if;
  if ty is null or ty not in ('입고','불출','반납','반품','라인이동') then raise exception '이동 유형을 확인해 주세요'; end if;
  if pn='' then raise exception '품번이 없습니다'; end if;
  if q is null or q<=0 then raise exception '수량은 1 이상이어야 합니다'; end if;
  if op='' then raise exception '작업자를 선택해 주세요'; end if;
  if d>(now() at time zone 'Asia/Seoul')::date then raise exception '앞날 날짜로는 등록할 수 없습니다'; end if;
  if d<=(select max(base_date) from mfg_stock_base) and d<(now() at time zone 'Asia/Seoul')::date then raise exception '재고조사 날짜(%) 이전으로는 등록할 수 없습니다',(select max(base_date) from mfg_stock_base); end if;
  f:=case ty when '입고' then coalesce(nullif(f,''),'부품업체') when '불출' then '자재실' when '반품' then '자재실' else f end;
  g:=case ty when '입고' then '자재실' when '반납' then '자재실' when '반품' then coalesce(nullif(g,''),'부품업체') else g end;
  if (ty in ('불출','라인이동') and not (g=any(ln))) or (ty in ('반납','라인이동') and not (f=any(ln))) or g is null or f is null then raise exception '라인을 선택해 주세요'; end if;
  if f=g then raise exception '출발 라인과 도착 라인이 같습니다'; end if;
  perform pg_advisory_xact_lock(hashtext('mfg_stock:'||pn));
  if ser is not null and ty<>'라인이동' then
    select move_type,move_date,move_time into l from mfg_stock_move where lg_pn=pn and lot_key=lot and serial=ser and status='정상' and move_type<>'라인이동' order by id desc limit 1;
    if found and l.move_type=ty then return jsonb_build_object('code','DUP','when',to_char(l.move_date,'MM-DD')||' '||left(coalesce(l.move_time,''),5)); end if;
  end if;
  select a,b into a0,b0 from _mfg_st_sum(pn);
  if why is null and ((ty in ('불출','반품') and a0<q) or (ty='반납' and b0<q)) then return jsonb_build_object('code','SHORT','a0',a0,'b0',b0); end if;
  tk:=_mfg_st_apply(ty,pn,lot,q,d,op);
  insert into mfg_stock_move(move_date,move_time,move_type,from_loc,to_loc,lg_pn,maker_pn,lot_no,qty,reel_scan,operator,note,lot_key,serial,took,unit_qty,pack,force_reason,created_by)
  values(d,to_char(now() at time zone 'Asia/Seoul','HH24:MI:SS'),ty,f,g,pn,nullif(p->>'mpn',''),nullif(p->>'raw',''),q,nullif(p->>'raw',''),op,nullif(p->>'note',''),lot,ser,tk,coalesce((p->>'unit')::int,q),coalesce((p->>'pack')::int,1),why,smerp_emp_name()) returning id into i;
  select a,b into a1,b1 from _mfg_st_sum(pn);
  return jsonb_build_object('code','OK','id',i,'a0',a0,'b0',b0,'a1',a1,'b1',b1,'took',tk);
end $$;

create or replace function _mfg_st_pick(p_id bigint) returns mfg_stock_move language plpgsql set search_path to 'public' as $$
declare m mfg_stock_move;
begin
  select * into m from mfg_stock_move where id=p_id;
  if not found then raise exception '기록을 찾을 수 없습니다'; end if;
  perform pg_advisory_xact_lock(hashtext('mfg_stock:'||m.lg_pn));
  select * into m from mfg_stock_move where id=p_id for update;
  if m.status<>'정상' then raise exception '이미 취소된 기록입니다'; end if;
  if m.lot_key is null then raise exception '예전 방식으로 등록한 기록은 고치거나 취소할 수 없습니다'; end if;
  if m.id<=coalesce((select max(last_move) from mfg_stock_base),0) then raise exception '재고조사 이전 기록은 고치거나 취소할 수 없습니다'; end if;
  if not (smerp_can('mfg_stock','u') or (smerp_can('mfg_stock','c') and m.created_by=smerp_emp_name() and (m.created_at at time zone 'Asia/Seoul')::date=(now() at time zone 'Asia/Seoul')::date)) then raise exception '오늘 본인이 등록한 것만 고칠 수 있습니다'; end if;
  return m;
end $$;

create or replace function mfg_stock_edit(p_id bigint,p_qty integer,p_pack integer default 1,p_reason text default null) returns jsonb language plpgsql set search_path to 'public' as $$
declare m mfg_stock_move; c mfg_stock_move; op text:=smerp_emp_name(); tk jsonb; a0 int;b0 int;a1 int;b1 int;
begin
  if p_qty is null or p_qty<=0 then raise exception '수량은 1 이상이어야 합니다'; end if;
  m:=_mfg_st_pick(p_id);
  if m.move_type in ('입고','반납') then        -- 이미 일부 불출된 박스도 남은 만큼은 줄일 수 있게 차이만 반영
    if p_qty<m.qty then c:=m; c.qty:=m.qty-p_qty; perform _mfg_st_undo(c,op);
    elsif p_qty>m.qty then
      if m.move_type='반납' and (select b from _mfg_st_sum(m.lg_pn))<p_qty-m.qty and p_reason is null then return jsonb_build_object('code','SHORT'); end if;
      perform _mfg_st_apply(m.move_type,m.lg_pn,m.lot_key,p_qty-m.qty,m.move_date,op);
    end if; tk:=m.took;
  else
    select b into b0 from _mfg_st_sum(m.lg_pn);
    if m.move_type='불출' and p_qty<m.qty and b0<m.qty-p_qty then raise exception '현장에 남은 수량(%)보다 많이 줄일 수 없습니다. 뒤에 한 반납을 먼저 확인해 주세요',b0; end if;
    perform _mfg_st_undo(m,op); select a,b into a0,b0 from _mfg_st_sum(m.lg_pn);
    if m.move_type<>'라인이동' and a0<p_qty and coalesce(p_reason,m.force_reason) is null then raise exception '자재실 재고가 모자랍니다(% 개)',a0; end if;
    tk:=_mfg_st_apply(m.move_type,m.lg_pn,m.lot_key,p_qty,m.move_date,op);
  end if;
  update mfg_stock_move set qty=p_qty,pack=greatest(1,coalesce(p_pack,1)),took=tk,note=btrim(coalesce(note,'')||case when m.pack=p_pack and m.qty<>p_qty then ' [수량 수정 '||m.qty||'→'||p_qty||' '||coalesce(op,'')||']' else '' end) where id=p_id;
  select a,b into a1,b1 from _mfg_st_sum(m.lg_pn);
  return jsonb_build_object('code','OK','id',p_id,'a1',a1,'b1',b1,'took',tk);
end $$;

create or replace function mfg_stock_cancel(p_id bigint) returns jsonb language plpgsql set search_path to 'public' as $$
declare m mfg_stock_move; op text:=smerp_emp_name(); a1 int;b1 int;
begin
  m:=_mfg_st_pick(p_id);
  select b into b1 from _mfg_st_sum(m.lg_pn);
  if m.move_type='불출' and b1<m.qty then raise exception '현장에 남은 수량(%)이 불출 수량보다 적습니다. 뒤에 한 반납을 먼저 취소해 주세요',b1; end if;
  perform _mfg_st_undo(m,op);
  update mfg_stock_move set status='취소',cancel_by=op,cancel_at=now() where id=p_id;
  select a,b into a1,b1 from _mfg_st_sum(m.lg_pn);
  return jsonb_build_object('code','OK','a1',a1,'b1',b1);
end $$;

-- 재고조사로 교체: 백업 → 전부 교체. p_rows [{pn,a:자재실,b:현장}] 같은 품번의 자재실은 lot 을 붙여 여러 줄 가능
create or replace function mfg_stock_seed(p_rows jsonb,p_date date,p_file text,p_last bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare i bigint; lm bigint; n int; op text:=smerp_emp_name();
begin
  if not smerp_hq() or not smerp_can('mfg_stock','d') then raise exception '재고조사를 올릴 권한이 없습니다'; end if;
  lock table mfg_stock_current,mfg_stock_move in share row exclusive mode;
  select coalesce(max(id),0) into lm from mfg_stock_move;
  if lm<>p_last then raise exception '확인하는 사이에 입출고가 등록되었습니다. 다시 올려 주세요'; end if;
  if jsonb_array_length(p_rows)=0 then raise exception '올릴 자료가 없습니다'; end if;
  if exists(select 1 from jsonb_array_elements(p_rows) e where coalesce(btrim(e->>'pn'),'')='' or coalesce((e->>'a')::numeric,0)<0 or coalesce((e->>'a')::numeric,0)<>trunc(coalesce((e->>'a')::numeric,0)) or coalesce((e->>'b')::numeric,0)<>trunc(coalesce((e->>'b')::numeric,0))) then raise exception '품번이 없거나 수량이 잘못된 줄이 있습니다'; end if;
  insert into mfg_stock_base(base_date,file_name,old_rows,new_rows,last_move,created_by)
  select p_date,p_file,coalesce((select jsonb_agg(to_jsonb(c)) from mfg_stock_current c),'[]'),p_rows,lm,op returning id into i;
  delete from mfg_stock_current where id>0;
  insert into mfg_stock_current(location,lg_pn,lot_no,qty,in_qty,lot_in,operator)
  select '자재실',upper(btrim(e->>'pn')),coalesce(nullif(btrim(e->>'lot'),''),'재고조사'),sum((e->>'a')::int),sum((e->>'a')::int),p_date,op from jsonb_array_elements(p_rows) e where coalesce((e->>'a')::int,0)<>0 group by 2,3
  union all select '현장',upper(btrim(e->>'pn')),'',sum((e->>'b')::int),0,p_date,op from jsonb_array_elements(p_rows) e where coalesce((e->>'b')::int,0)<>0 group by 2;
  get diagnostics n=row_count;
  return jsonb_build_object('id',i,'rows',n);
end $$;

-- 창고이동·매입 전표로 제조팀 창고에 들어온 수량과 바코드 입고 비교 (마지막 재고조사 이후)
create or replace function mfg_stock_due() returns table(lg_pn text,item_code text,slip_qty numeric,scan_qty numeric) language sql stable set search_path to 'public' as $$
  with b as (select coalesce(max(created_at),'2099-01-01') t,coalesce(max(last_move),0) m from mfg_stock_base),
  s as (select l.item_code,sum(l.qty) q from stock_ledger l join stock_location w on w.id=l.location_id,b where w.division='제조' and l.created_at>b.t and l.reason not in ('기초','출고') group by 1),
  k as (select v.lg_pn,sum(case v.move_type when '입고' then v.qty else -v.qty end) q from mfg_stock_move v,b where v.id>b.m and b.t<'2099-01-01' and v.status='정상' and v.move_type in ('입고','반품') group by 1),
  x as (select coalesce(p.lg_pn,s.item_code) lg_pn,s.item_code,s.q from s left join mfg_part_item p on p.item_code=s.item_code)
  select coalesce(x.lg_pn,k.lg_pn),coalesce(x.item_code,p.item_code),coalesce(x.q,0),coalesce(k.q,0) from x full join k on k.lg_pn=x.lg_pn left join mfg_part_item p on p.lg_pn=k.lg_pn $$;

-- 연결 품목: 품명, 지금 재고가 가장 많은 부품사업부 창고, 단가(최근 매입가, 없으면 제조팀 조사 단가 — 제조 관리자를 볼 수 있는 사람에게만)
create or replace function mfg_part_price() returns table(lg_pn text,item_code text,name text,src_id bigint,src text,src_qty numeric,price numeric) language sql stable security definer set search_path to 'public' as $$
  with w as (select distinct on (z.item_code) z.* from (select l.item_code,l.location_id,sum(l.qty) q from stock_ledger l join mfg_part_item p on p.item_code=l.item_code group by 1,2) z join stock_location s on s.id=z.location_id and s.division='부품' where z.q>0 order by z.item_code,z.q desc)
  select p.lg_pn,p.item_code,i.description,w.location_id,s.name,w.q,case when smerp_can('mfg_admin','v') then coalesce(b.unit_price,p.base_price) end
  from mfg_part_item p left join items i on i.item_code=p.item_code left join w on w.item_code=p.item_code left join stock_location s on s.id=w.location_id
  left join lateral (select unit_price from purchase_data d where d.item_code=p.item_code and d.unit_price>0 order by d.trade_date desc,d.id desc limit 1) b on true where smerp_hq() $$;

revoke all on function _mfg_st_add(text,text,text,integer,integer,date,text),_mfg_st_sum(text),_mfg_st_apply(text,text,text,integer,date,text),_mfg_st_undo(mfg_stock_move,text),_mfg_st_pick(bigint),
  mfg_stock_post(jsonb),mfg_stock_edit(bigint,integer,integer,text),mfg_stock_cancel(bigint),mfg_stock_seed(jsonb,date,text,bigint),mfg_stock_due(),mfg_part_price() from public,anon;
grant execute on function _mfg_st_add(text,text,text,integer,integer,date,text),_mfg_st_sum(text),_mfg_st_apply(text,text,text,integer,date,text),_mfg_st_undo(mfg_stock_move,text),_mfg_st_pick(bigint),
  mfg_stock_post(jsonb),mfg_stock_edit(bigint,integer,integer,text),mfg_stock_cancel(bigint),mfg_stock_seed(jsonb,date,text,bigint),mfg_stock_due(),mfg_part_price() to authenticated;
