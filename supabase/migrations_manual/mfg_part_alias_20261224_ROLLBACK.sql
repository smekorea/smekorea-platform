-- 되돌리기: 이미 -04로 처리된 재고·차감 기록은 그대로 둠
create or replace function _mfg_bom(p_model text) returns table(lg_pn text,q numeric,smt boolean) language sql stable set search_path to 'public' as $$
  select m.lg_pn,sum(m.qty)::numeric,bool_or(coalesce(b.process,'')='SMT') from mfg_bom_model m left join (select distinct on (lg_pn) lg_pn,process from mfg_bom order by lg_pn,id) b using(lg_pn)
  where _mfg_norm(m.model_code)=p_model group by 1 having sum(m.qty)>0 $$;
do $$ begin
  execute replace(pg_get_functiondef('mfg_stock_post(jsonb)'::regprocedure),'_mfg_pn(upper(btrim(coalesce(p->>''pn'',''''))))','upper(btrim(coalesce(p->>''pn'','''')))');
  execute replace(pg_get_functiondef('mfg_stock_seed(jsonb,date,text,bigint)'::regprocedure),'_mfg_pn(upper(btrim(e->>''pn'')))','upper(btrim(e->>''pn''))');
end $$;
drop function _mfg_pn(text);
drop table mfg_part_alias;
