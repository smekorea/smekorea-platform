-- BOM 모델별 점수: 화면에서 바로 수정 + 변경 기록 (상무님 요청 2026-12-23)
create table mfg_bom_point_log(id bigint generated always as identity primary key, lg_pn text not null, model_code text not null, old_qty integer not null, new_qty integer not null, note text, by_name text, at timestamptz not null default now());
create index mfg_bom_point_log_pn on mfg_bom_point_log(lg_pn,id desc);
alter table mfg_bom_point_log enable row level security;
revoke all on mfg_bom_point_log from anon,authenticated; grant select on mfg_bom_point_log to authenticated;
create policy smerp_hq on mfg_bom_point_log for select to authenticated using ((select smerp_hq()));
-- p_rows [{m:모델코드, o:화면에서 본 점수, n:새 점수}]. 그사이 다른 사람이 바꿨으면 전체 취소. 0이면 그 모델에서 뺌
create or replace function mfg_bom_point_save(p_pn text,p_rows jsonb,p_note text) returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; cur int; n int:=0;
begin
  if not smerp_hq() or not smerp_can('mfg_admin','u') then raise exception 'BOM을 수정할 권한이 없습니다'; end if;
  if not exists(select 1 from mfg_bom where lg_pn=p_pn) then raise exception 'BOM에 없는 품번입니다: %',p_pn; end if;
  for r in select e->>'m' m,(e->>'o')::int o,(e->>'n')::int n from jsonb_array_elements(p_rows) e loop
    if r.n is null or r.n<0 or r.n>9999 then raise exception '점수는 0~9999 사이 정수로 입력하세요: %',r.m; end if;
    if not exists(select 1 from mfg_bom_model where model_code=r.m) then raise exception '등록되지 않은 모델입니다: %',r.m; end if;
    select qty into cur from mfg_bom_model where lg_pn=p_pn and model_code=r.m for update;
    if coalesce(cur,0)<>r.o then raise exception '그사이 %의 점수가 %로 바뀌었습니다. 창을 닫고 다시 열어 주세요',r.m,coalesce(cur,0); end if;
    continue when r.n=r.o;
    if r.n=0 then delete from mfg_bom_model where lg_pn=p_pn and model_code=r.m;
    else insert into mfg_bom_model(lg_pn,model_code,qty) values(p_pn,r.m,r.n) on conflict(lg_pn,model_code) do update set qty=excluded.qty; end if;
    insert into mfg_bom_point_log(lg_pn,model_code,old_qty,new_qty,note,by_name) values(p_pn,r.m,r.o,r.n,nullif(btrim(p_note),''),smerp_emp_name()); n:=n+1;
  end loop;
  return n;
end $$;
revoke all on function mfg_bom_point_save(text,jsonb,text) from public,anon; grant execute on function mfg_bom_point_save(text,jsonb,text) to authenticated;
