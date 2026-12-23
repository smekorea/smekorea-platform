-- 되돌리기: 견적가를 먼저 내려받을 것(소수점 이하는 반올림됨)
drop trigger if exists t_stamp on mfg_model_price;
drop function if exists mfg_model_price_stamp();
alter table mfg_model_price drop constraint if exists mfg_model_price_uq, drop constraint if exists mfg_model_price_pos,
  drop column if exists note, drop column if exists created_by, drop column if exists updated_at,
  alter column unit_price drop not null, alter column model_code drop not null, alter column customer drop not null, alter column effective_date drop not null,
  alter column unit_price type integer using round(unit_price)::integer;
