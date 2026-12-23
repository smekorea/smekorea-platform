-- 제조 마스터 「제품견적가」: 비어 있던 mfg_model_price(0건)를 모델·마감처·적용일별 견적가 표로 사용 (상무님 요청 2026-12-23)
-- 재료비·가공비 항목은 견적서 양식을 받은 뒤 추가
alter table mfg_model_price
  alter column unit_price type numeric(14,2),
  alter column unit_price set not null,
  alter column model_code set not null,
  alter column customer set not null,
  alter column effective_date set not null,
  add column note text,
  add column created_by text,
  add column updated_at timestamptz not null default now(),
  add constraint mfg_model_price_pos check (unit_price>0 and model_code<>'' and customer<>''),
  add constraint mfg_model_price_uq unique (model_code,customer,effective_date);
comment on table mfg_model_price is '제조 제품견적가(원/대, 부가세 별도) — 모델·마감처·적용일별';
create or replace function mfg_model_price_stamp() returns trigger language plpgsql set search_path to 'public' as $$
begin
  new.updated_by:=smerp_emp_name(); new.updated_at:=now();
  if tg_op='INSERT' then new.created_by:=new.updated_by; new.created_at:=now();
  else new.created_by:=old.created_by; new.created_at:=old.created_at; end if;
  return new;
end $$;
create trigger t_stamp before insert or update on mfg_model_price for each row execute function mfg_model_price_stamp();
revoke all on function mfg_model_price_stamp() from public, anon;
