-- 같은 부품인데 BOM 품번과 실제 입고 품번이 다른 경우 연결 (상무님 OK 2026-12-24 22:51)
-- BOM은 그대로 두고, 재고·출하 차감·입출고는 모두 재고 품번(stock_pn) 하나로 계산
create table mfg_part_alias(bom_pn text primary key, stock_pn text not null, note text, created_by text, created_at timestamptz not null default now(), check (bom_pn<>stock_pn));
alter table mfg_part_alias enable row level security;
revoke all on mfg_part_alias from anon,authenticated;
grant select on mfg_part_alias to authenticated;
create policy smerp_hq on mfg_part_alias for select to authenticated using ((select smerp_hq()));

create or replace function _mfg_pn(p text) returns text language sql stable set search_path to 'public' as $$ select coalesce((select stock_pn from mfg_part_alias where bom_pn=p),p) $$;
revoke all on function _mfg_pn(text) from public,anon;
grant execute on function _mfg_pn(text) to authenticated;

create or replace function _mfg_bom(p_model text) returns table(lg_pn text,q numeric,smt boolean) language sql stable set search_path to 'public' as $$
  select coalesce(a.stock_pn,m.lg_pn),sum(m.qty)::numeric,bool_or(coalesce(b.process,'')='SMT') from mfg_bom_model m left join (select distinct on (lg_pn) lg_pn,process from mfg_bom order by lg_pn,id) b using(lg_pn)
  left join mfg_part_alias a on a.bom_pn=m.lg_pn where _mfg_norm(m.model_code)=p_model group by 1 having sum(m.qty)>0 $$;

-- 입출고 등록·재고조사 올리기: 어느 품번으로 넣어도 재고 품번으로 저장 (지금 함수 본문은 그대로, 자리를 못 찾으면 전체 중단)
do $$ declare d text; a text;
begin
  d:=pg_get_functiondef('mfg_stock_post(jsonb)'::regprocedure);
  a:='pn text:=upper(btrim(coalesce(p->>''pn'','''')));';
  if length(d)-length(replace(d,a,''))<>length(a) then raise exception '입출고 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,'pn text:=_mfg_pn(upper(btrim(coalesce(p->>''pn'',''''))));');
  d:=pg_get_functiondef('mfg_stock_seed(jsonb,date,text,bigint)'::regprocedure);
  a:=',upper(btrim(e->>''pn'')),';
  if length(d)-length(replace(d,a,''))<>2*length(a) then raise exception '재고조사 함수에서 자리를 찾지 못했습니다'; end if;
  execute replace(d,a,',_mfg_pn(upper(btrim(e->>''pn''))),');
end $$;

insert into mfg_part_alias(bom_pn,stock_pn,note,created_by) values('BCL-346AF-03','BCL-346AF-04','BOM 기준 -03, 업체 입고 -04 (같은 필름)','박정용');
insert into mfg_part_alias(bom_pn,stock_pn,note,created_by) values('BCL-363N1F-03','BCL-363N1F-04','BOM 기준 -03, 재고 -04 (같은 필름)','박정용');      -- 상무님 OK 2026-12-24 23:17
