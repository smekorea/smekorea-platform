-- 되돌리기 (화면을 먼저 이전 버전으로 되돌린 뒤 실행)
drop function if exists public.item_supply_kinds(text[]);
alter table public.ship_lot_item drop column if exists supply_kind;
