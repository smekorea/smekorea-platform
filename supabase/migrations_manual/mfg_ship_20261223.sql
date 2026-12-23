-- 제조 제품 출하 → BOM대로 제조 재고 차감 (상무님 OK 2026-12-23 19:04 개발)
-- 납품 전표를 확정하면 현장에서 부품이 빠지고, 매입매출관리 제조팀 창고 원장도 같이 줄어듦. LG전자 전표는 금액 마감이라 재고 변동 없음
create table mfg_product(item_code text primary key, model text not null, created_at timestamptz not null default now());
create table mfg_close_partner(partner_id bigint primary key);
create table mfg_ship(
  id bigint generated always as identity primary key, slip_id bigint not null, line_id bigint not null unique, slip_no text, ship_date date not null, partner_name text,
  item_code text, model text not null, qty integer not null, state text not null check (state in ('차감','반품','마감','BOM 없음','조사 이전','취소')),
  parts integer not null default 0, short_parts integer not null default 0, base_id bigint, created_by text, created_at timestamptz not null default now(), cancel_by text, cancel_at timestamptz);
create index mfg_ship_date on mfg_ship(ship_date);
create table mfg_ship_part(ship_id bigint not null references mfg_ship(id) on delete cascade, lg_pn text not null, qty integer not null, room integer not null default 0, short integer not null default 0, took jsonb not null default '{}', primary key(ship_id,lg_pn));
do $$ declare t text; begin foreach t in array array['mfg_product','mfg_close_partner','mfg_ship','mfg_ship_part'] loop
  execute format('alter table %I enable row level security',t); execute format('revoke all on %I from anon,authenticated',t); execute format('grant select on %I to authenticated',t);
  execute format('create policy smerp_hq on %I for select to authenticated using ((select smerp_hq()))',t); end loop; end $$;

create or replace function _mfg_norm(p text) returns text language sql immutable as $$ select regexp_replace(regexp_replace(upper(coalesce(p,'')),'[-_ ]*(TOP|BOT|단면)$',''),'[-_ ]','','g') $$;
create or replace function _mfg_bom(p_model text) returns table(lg_pn text,q numeric,smt boolean) language sql stable set search_path to 'public' as $$
  select m.lg_pn,sum(m.qty)::numeric,bool_or(coalesce(b.process,'')='SMT') from mfg_bom_model m left join (select distinct on (lg_pn) lg_pn,process from mfg_bom order by lg_pn,id) b using(lg_pn)
  where _mfg_norm(m.model_code)=p_model group by 1 having sum(m.qty)>0 $$;

create or replace function _mfg_ship_apply(p_id bigint,p_user text) returns void language plpgsql set search_path to 'public' as $$
declare h mfg_ship; r record; n int; f int; a int; mv int; tk jsonb; sh int; loc bigint; cnt int:=0; sc int:=0;
begin
  select * into h from mfg_ship where id=p_id for update;
  select id into loc from stock_location where entity='KOREA' and division='제조' and is_active order by id limit 1;
  for r in select * from _mfg_bom(h.model) order by lg_pn loop
    n:=round(r.q*h.qty); continue when n=0; mv:=0; tk:='{}'; sh:=0;
    perform pg_advisory_xact_lock(hashtext('mfg_stock:'||r.lg_pn));
    if n>0 then
      select x.a,x.b into a,f from _mfg_st_sum(r.lg_pn) x;
      if not r.smt then                       -- 조립 부품·PCB: 바코드 불출이 없으므로 현장에 모자라는 만큼 자재실에서 자동으로 내보냄
        mv:=least(greatest(a,0),greatest(n-greatest(f,0),0));
        if mv>0 then tk:=_mfg_st_apply('불출',r.lg_pn,'',mv,h.ship_date,p_user); end if;
      end if;
      sh:=greatest(n-greatest(f,0)-mv,0);     -- 현장이 0 아래로 내려간 수량 = 불출 스캔 누락
    end if;
    perform _mfg_st_add('현장',r.lg_pn,'',-n,0,h.ship_date,p_user);
    insert into mfg_ship_part(ship_id,lg_pn,qty,room,short,took) values(h.id,r.lg_pn,n,mv,sh,tk);
    insert into stock_ledger(entity,item_code,location_id,partner_id,qty,reason,slip_id,slip_line_id,created_by,note)
      select 'KOREA',p.item_code,loc,null,-n,case when n<0 then '반품' else '출고' end,h.slip_id,h.line_id,p_user,'제품 '||h.model||' '||h.qty||'대 BOM 차감' from mfg_part_item p where p.lg_pn=r.lg_pn and loc is not null;
    cnt:=cnt+1; if sh>0 then sc:=sc+1; end if;
  end loop;
  update mfg_ship set state=case when h.qty<0 then '반품' else '차감' end,parts=cnt,short_parts=sc,base_id=(select max(id) from mfg_stock_base) where id=h.id;
end $$;

-- 전표 확정이 부름. 제조 제품이면 처리하고 true(제품 코드 자체의 재고는 건드리지 않음), 아니면 false
create or replace function mfg_ship_line(p_line bigint,p_user text) returns boolean language plpgsql security definer set search_path to 'public' as $$
declare l record; s record; k record; md text; st text; i bigint; kn text;
begin
  select * into l from trade_slip_line where id=p_line; select * into s from trade_slip where id=l.slip_id;
  if s.id is null or s.status<>'확정' or s.slip_type<>'매출' or s.entity<>'KOREA' or not smerp_hq() then return false; end if;
  select model into md from mfg_product where item_code=l.item_code;
  if md is null then                          -- 새 제품: 품명·LG품번이 제조 BOM 모델이면 자동 등록
    select m into md from (values(_mfg_norm(l.lg_pn)),(_mfg_norm(l.description))) v(m) where m<>'' and exists(select 1 from mfg_bom_model b where _mfg_norm(b.model_code)=m) limit 1;
    if md is null then return false; end if;
    insert into mfg_product(item_code,model) values(l.item_code,md) on conflict do nothing;
  end if;
  kn:=coalesce(l.trade_kind,'일반');
  select * into k from trade_kind where slip_type='매출' and name=kn;
  if k.stock_dir='없음' and kn<>'제품 마감' then return false; end if;
  if exists(select 1 from mfg_ship where line_id=l.id) then return true; end if;
  st:=case when kn='제품 마감' or (kn in ('일반','반품') and exists(select 1 from mfg_close_partner c where c.partner_id=s.partner_id)) then '마감'
           when s.slip_date<=coalesce((select max(base_date) from mfg_stock_base),'2000-01-01') then '조사 이전'
           when not exists(select 1 from _mfg_bom(md)) then 'BOM 없음' else '차감' end;
  insert into mfg_ship(slip_id,line_id,slip_no,ship_date,partner_name,item_code,model,qty,state,created_by) values(s.id,l.id,s.slip_no,s.slip_date,s.partner_name,l.item_code,md,round(l.qty),st,p_user) returning id into i;
  if st='차감' then perform _mfg_ship_apply(i,p_user); end if;
  return true;
end $$;

-- 전표 취소가 부름(원장은 취소 함수가 되돌림). 그사이 재고조사를 새로 했으면 재고는 이미 맞춰졌으므로 되돌리지 않음
create or replace function mfg_ship_undo(p_slip bigint,p_user text) returns void language plpgsql security definer set search_path to 'public' as $$
declare h record; r record; x record; b bigint:=(select max(id) from mfg_stock_base);
begin
  if not smerp_hq() or not exists(select 1 from trade_slip where id=p_slip and status='취소') then return; end if;
  for h in select * from mfg_ship where slip_id=p_slip and state<>'취소' for update loop
    if h.state in ('차감','반품') and h.base_id is not distinct from b then
      for r in select * from mfg_ship_part where ship_id=h.id order by lg_pn loop
        perform pg_advisory_xact_lock(hashtext('mfg_stock:'||r.lg_pn));
        perform _mfg_st_add('현장',r.lg_pn,'',r.qty-r.room,0,h.ship_date,p_user);
        for x in select key,value::int v from jsonb_each_text(r.took) loop perform _mfg_st_add('자재실',r.lg_pn,x.key,x.v,0,h.ship_date,p_user); end loop;
      end loop;
    end if;
    update mfg_ship set state='취소',cancel_by=p_user,cancel_at=now() where id=h.id;
  end loop;
end $$;

-- 「BOM 없음」으로 남은 출하를 BOM 등록 뒤 차감
create or replace function mfg_ship_retry(p_id bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare h mfg_ship;
begin
  if not smerp_hq() or not smerp_can('mfg_stock','u') then raise exception '권한이 없습니다'; end if;
  select * into h from mfg_ship where id=p_id for update;
  if h.id is null or h.state<>'BOM 없음' then raise exception 'BOM 없음 상태의 출하가 아닙니다'; end if;
  if not exists(select 1 from _mfg_bom(h.model)) then raise exception '아직 BOM이 없습니다: %',h.model; end if;
  if h.ship_date<=coalesce((select max(base_date) from mfg_stock_base),'2000-01-01') then update mfg_ship set state='조사 이전' where id=p_id; return jsonb_build_object('state','조사 이전'); end if;
  perform _mfg_ship_apply(p_id,smerp_emp_name()); select * into h from mfg_ship where id=p_id;
  return jsonb_build_object('state',h.state,'parts',h.parts);
end $$;

-- 매입매출관리 화면용: 제조 제품 목록·마감 거래처·재고조사 기준일
create or replace function mfg_ship_info() returns jsonb language sql stable set search_path to 'public' as $$
  select jsonb_build_object('prod',coalesce((select jsonb_object_agg(item_code,model) from mfg_product),'{}'),'bom',coalesce((select jsonb_agg(distinct _mfg_norm(model_code)) from mfg_bom_model),'[]'),
    'close',coalesce((select jsonb_agg(partner_id) from mfg_close_partner),'[]'),'base',(select max(base_date) from mfg_stock_base)) $$;

revoke all on function _mfg_norm(text),_mfg_bom(text),_mfg_ship_apply(bigint,text),mfg_ship_line(bigint,text),mfg_ship_undo(bigint,text),mfg_ship_retry(bigint),mfg_ship_info() from public,anon;
grant execute on function _mfg_norm(text),_mfg_bom(text),mfg_ship_line(bigint,text),mfg_ship_undo(bigint,text),mfg_ship_retry(bigint),mfg_ship_info() to authenticated;
revoke all on function _mfg_ship_apply(bigint,text) from authenticated;

-- 불출 수정·취소: 출하로 현장 수량이 줄어도 고칠 수 있게, 같은 릴을 뒤에 반납한 경우만 막음
create or replace function mfg_stock_cancel(p_id bigint) returns jsonb language plpgsql set search_path to 'public' as $$
declare m mfg_stock_move; op text:=smerp_emp_name(); a1 int;b1 int;
begin
  m:=_mfg_st_pick(p_id);
  if m.move_type='불출' and exists(select 1 from mfg_stock_move x where x.id>m.id and x.lg_pn=m.lg_pn and x.move_type='반납' and x.status='정상' and x.lot_key=m.lot_key and x.serial is not distinct from m.serial) then raise exception '이 릴은 뒤에 반납되었습니다. 반납을 먼저 취소해 주세요'; end if;
  perform _mfg_st_undo(m,op);
  update mfg_stock_move set status='취소',cancel_by=op,cancel_at=now() where id=p_id;
  select a,b into a1,b1 from _mfg_st_sum(m.lg_pn);
  return jsonb_build_object('code','OK','a1',a1,'b1',b1);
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
    if m.move_type='불출' and exists(select 1 from mfg_stock_move x where x.id>m.id and x.lg_pn=m.lg_pn and x.move_type='반납' and x.status='정상' and x.lot_key=m.lot_key and x.serial is not distinct from m.serial) then raise exception '이 릴은 뒤에 반납되었습니다. 반납을 먼저 취소해 주세요'; end if;
    perform _mfg_st_undo(m,op); select a,b into a0,b0 from _mfg_st_sum(m.lg_pn);
    if m.move_type<>'라인이동' and a0<p_qty and coalesce(p_reason,m.force_reason) is null then raise exception '자재실 재고가 모자랍니다(% 개)',a0; end if;
    tk:=_mfg_st_apply(m.move_type,m.lg_pn,m.lot_key,p_qty,m.move_date,op);
  end if;
  update mfg_stock_move set qty=p_qty,pack=greatest(1,coalesce(p_pack,1)),took=tk,note=btrim(coalesce(note,'')||case when m.pack=p_pack and m.qty<>p_qty then ' [수량 수정 '||m.qty||'→'||p_qty||' '||coalesce(op,'')||']' else '' end) where id=p_id;
  select a,b into a1,b1 from _mfg_st_sum(m.lg_pn);
  return jsonb_build_object('code','OK','id',p_id,'a1',a1,'b1',b1,'took',tk);
end $$;

insert into trade_kind(slip_type,name,grp,stock_dir,is_sample,margin_mode,price_zero,sort_no,is_active) values('매출','제품 마감','부품','없음',false,'포함',false,12,true),('매출','제품 직접출하','부품','정',false,'포함',false,14,true) on conflict do nothing;
insert into mfg_product(item_code,model) select distinct on (item_code) item_code,_mfg_norm(description) from sales_data where brand='SME KOREA' and description ilike 'EBR%' and item_code<>'1000-01' order by item_code,trade_date desc on conflict do nothing;
insert into mfg_close_partner select id from partners where name='LG전자 주식회사' on conflict do nothing;

-- 확정·취소 함수에 한 줄씩 연결 (지금 운영 중인 함수 본문을 그대로 두고 끼워 넣음, 자리를 못 찾으면 전체 중단)
do $$ declare d text; a text;
begin
  d:=pg_get_functiondef('confirm_trade_slip(bigint,text,jsonb)'::regprocedure);
  a:=E'    select * into k from trade_kind where slip_type=s.slip_type and name=coalesce(l.trade_kind,''일반'');\n';
  if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception '확정 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,a||E'    -- (2026-12-23) 제조 제품: 제품 코드가 아니라 BOM 부품을 제조 재고에서 차감\n    if s.slip_type=''매출'' and s.entity=''KOREA'' and mfg_ship_line(l.id,p_user) then continue; end if;\n');
  d:=pg_get_functiondef('cancel_trade_slip(bigint,text,text)'::regprocedure);
  a:=E'  where id=s.id;\n  return jsonb_build_object(''status'',''취소'');\n';
  if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception '취소 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,E'  where id=s.id;\n  perform mfg_ship_undo(s.id,p_user);\n  return jsonb_build_object(''status'',''취소'');\n');
end $$;
