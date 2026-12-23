-- V20261223-24 LG전자 직납: 일별 적용환율, 과세구분 미선택 허용(확정은 차단), 확정 경고 종류 보완
create table public.fx_day(
  apply_date date not null, currency text not null check (currency in ('USD','CNY','THB','INR')),
  rate numeric not null check (rate>0), notice_date date not null, note text, updated_by text, updated_at timestamptz not null default now(),
  primary key(apply_date,currency), check (notice_date<apply_date));
comment on table public.fx_day is 'LG전자 매출 적용환율 — apply_date=전표일, 하나은행 전 영업일(notice_date) 최초고시 매매기준율';
alter table public.fx_day enable row level security;
revoke all on public.fx_day from anon;
grant select,insert,update on public.fx_day to authenticated;
create or replace function public.lg_fx_editor() returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists(select 1 from employees where emp_no=smerp_emp() and active and (emp_no=2 or (entity='KOREA' and dept='구매영업1팀'))) $f$;
revoke all on function public.lg_fx_editor() from public,anon;
grant execute on function public.lg_fx_editor() to authenticated;
create policy fx_day_read on public.fx_day for select to authenticated using ((select smerp_hq()));
create policy fx_day_ins on public.fx_day for insert to authenticated with check ((select lg_fx_editor()));
create policy fx_day_upd on public.fx_day for update to authenticated using ((select lg_fx_editor())) with check ((select lg_fx_editor()));
alter table public.trade_slip alter column vat_type drop not null;
alter table public.trade_slip_warning drop constraint trade_slip_warning_warn_type_check;
alter table public.trade_slip_warning add constraint trade_slip_warning_warn_type_check check (warn_type = any (array['출고이상','타고객배정','수량차이','단가차이','재고부족','샘플재고부족','명세서미대조','명세서차이','BOM없음','추정단가']));
do $t$
declare d text; a text:=$n$if s.partner_id is null then raise exception '거래처를 지정해야 확정할 수 있습니다'; end if;$n$;
begin
  d:=pg_get_functiondef('public.confirm_trade_slip'::regproc);
  if (length(d)-length(replace(d,a,'')))<>length(a) then raise exception '바꿀 위치가 1곳이 아닙니다'; end if;
  execute replace(d,a,a||$n$
  if s.vat_type is null then raise exception '과세/영세를 선택해야 확정할 수 있습니다'; end if;$n$);
end $t$;
