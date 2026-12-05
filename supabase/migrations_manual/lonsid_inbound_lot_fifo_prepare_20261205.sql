-- ════════════════════════════════════════════════════════════════════════
-- 입출고LOT관리 (론시드 FIFO) — DB 준비본  2026-12-05 작성 / ⚠ 아직 미적용
-- 상무님 결정: 운영 중이라 적용하지 않고 준비만 → 지시 시 이 파일 그대로 적용
-- 적용: Supabase migration lonsid_inbound_lot_fifo_20261205 (apply_migration 1회)
--
-- 기존 데이터·기존 화면 동작에는 영향 없음
--   · 신규 테이블 3개(inbound_lot_receipt / inbound_lot_scan / lot_stock)
--   · 기존 테이블은 null 허용 컬럼 추가만 (scan_required_makers, ship_lot_item_lot)
--   · trade_slip.source_type 허용값에 '입고LOT' 추가 (기존 값 유지)
--   · LOT 재고(lot_stock)는 트리거가 자동 계산 → 화면의 어떤 삭제·수정 경로로도 어긋나지 않음
--   · 켐트로스 수기 LOT(ship_lot_item_lot, maker_pn_id 없음)는 재고 계산 대상 아님 → 기존과 동일
-- 되돌리기: 파일 맨 아래 참고
-- ════════════════════════════════════════════════════════════════════════

-- ── 1. LOT관리업체등록 확장 ──────────────────────────────────────────────
alter table public.scan_required_makers
  add column if not exists inbound_lot_required boolean not null default false,  -- 입고LOT관리 대상
  add column if not exists fifo_check boolean not null default false,            -- 출고 FIFO 검사
  add column if not exists purchase_slip_mode text not null default '명세서대사', -- 매입전표 방식
  add column if not exists qr_sep text not null default '!',                     -- QR 구분자
  add column if not exists qr_order text not null default 'PN,QTY,LOT';          -- QR 항목 순서
alter table public.scan_required_makers drop constraint if exists scan_required_makers_purchase_slip_mode_check;
alter table public.scan_required_makers add constraint scan_required_makers_purchase_slip_mode_check
  check (purchase_slip_mode in ('명세서대사','엑셀업로드','직접입력'));

-- ── 2. LOT 재고풀 (품번+LOT 합산, FIFO 기준일 고정) ────────────────────────
create table if not exists public.lot_stock (
  id             bigserial primary key,
  entity         text not null default 'KOREA',
  maker          text,
  maker_pn_id    bigint not null,            -- maker_pn_master.id (LG품번이 여러 개여도 하나로 묶임)
  maker_pn       text,
  lg_pn          text,
  lot_no         text not null,
  location_id    bigint references public.stock_location(id),
  first_in_date  date not null,              -- 최초 입고일 = FIFO 기준 (이후 추가입고와 무관하게 고정)
  qty_in         numeric not null default 0, -- 누적 입고
  qty_out        numeric not null default 0, -- 누적 출고
  qty_remain     numeric generated always as (qty_in - qty_out) stored,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (entity, maker_pn_id, lot_no)
);
create index if not exists lot_stock_fifo_idx on public.lot_stock (entity, maker_pn_id, first_in_date, id);

-- ── 3. 입고 건(헤더) ───────────────────────────────────────────────────────
create table if not exists public.inbound_lot_receipt (
  id             bigserial primary key,
  entity         text not null default 'KOREA',
  receipt_no     text not null unique,       -- IN-20261205-001
  receipt_date   date not null,
  maker          text not null,
  partner_id     bigint references public.partners(id),
  partner_name   text,
  location_id    bigint references public.stock_location(id),
  supply_kind    text not null default '직거래' check (supply_kind in ('직거래','LG사급')),
  status         text not null default '입고중' check (status in ('입고중','입고마감','차이보류','매입확정','취소')),
  invoice_no     text,                       -- 업체 거래명세서 번호
  invoice_lines  jsonb,                      -- 업체 명세서 붙여넣기 [{pn, qty, price}]
  diff_note      text,                       -- 차이 보류 사유
  trade_slip_id  bigint references public.trade_slip(id) on delete set null,
  note           text,
  closed_by      text, closed_at    timestamptz,
  confirmed_by   text, confirmed_at timestamptz,
  created_by     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists inbound_lot_receipt_date_idx on public.inbound_lot_receipt (entity, receipt_date desc);

-- ── 4. 입고 스캔 (1스캔 = 1행) ─────────────────────────────────────────────
create table if not exists public.inbound_lot_scan (
  id               bigserial primary key,
  receipt_id       bigint not null references public.inbound_lot_receipt(id) on delete cascade,
  maker_pn_id      bigint not null,
  maker_pn         text,
  lg_pn            text,
  item_code        text,                     -- ERP 품목코드 (매입전표용, 여러 개면 첫 번째)
  lot_no           text not null,
  qty              numeric not null check (qty > 0),
  raw_scan         text,
  scan_type        text not null default 'QR' check (scan_type in ('QR','예외수기')),
  exception_reason text,
  lot_stock_id     bigint references public.lot_stock(id),
  scanned_by       text,
  scanned_at       timestamptz not null default now()
);
create index if not exists inbound_lot_scan_receipt_idx on public.inbound_lot_scan (receipt_id);

-- ── 5. 출고 LOT 기록 확장 (기존 ship_lot_item_lot) ─────────────────────────
alter table public.ship_lot_item_lot
  add column if not exists ship_lot_log_id bigint,   -- 바코드검수 스캔 기록과 연결 (스캔 삭제 시 함께 삭제)
  add column if not exists maker_pn_id     bigint,
  add column if not exists lot_stock_id    bigint references public.lot_stock(id),
  add column if not exists fifo_ok         boolean,  -- true=순서 맞음 / false=위반(사유 입력) / null=검사 안 함
  add column if not exists fifo_reason     text,
  add column if not exists fifo_reason_by  text,
  add column if not exists fifo_expected_lot text,   -- 위반 당시 먼저 나가야 했던 LOT
  add column if not exists raw_scan        text;
create index if not exists ship_lot_item_lot_log_idx on public.ship_lot_item_lot (ship_lot_log_id) where ship_lot_log_id is not null;

-- ── 6. 매입전표 출처에 '입고LOT' 추가 ──────────────────────────────────────
alter table public.trade_slip drop constraint if exists trade_slip_source_type_check;
alter table public.trade_slip add constraint trade_slip_source_type_check
  check (source_type = any (array['출하','스마트입고','직접','경유','LG마감','입고LOT']));

-- ── 7. LOT 재고 자동 계산 트리거 ───────────────────────────────────────────
-- 7-1. 입고 스캔 → lot_stock 누적입고
create or replace function public._lot_in_apply() returns trigger language plpgsql as $$
declare rc record; sid bigint;
begin
  if tg_op in ('UPDATE','DELETE') and old.lot_stock_id is not null then
    update lot_stock set qty_in = qty_in - old.qty, updated_at = now() where id = old.lot_stock_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  select entity, maker, receipt_date, location_id into rc from inbound_lot_receipt where id = new.receipt_id;
  insert into lot_stock (entity, maker, maker_pn_id, maker_pn, lg_pn, lot_no, location_id, first_in_date, qty_in)
  values (rc.entity, rc.maker, new.maker_pn_id, new.maker_pn, new.lg_pn, new.lot_no, rc.location_id, rc.receipt_date, new.qty)
  on conflict (entity, maker_pn_id, lot_no) do update
    set qty_in = lot_stock.qty_in + excluded.qty_in,
        first_in_date = least(lot_stock.first_in_date, excluded.first_in_date),
        updated_at = now()
  returning id into sid;
  new.lot_stock_id := sid;
  return new;
end $$;
drop trigger if exists trg_lot_in_apply on public.inbound_lot_scan;
create trigger trg_lot_in_apply before insert or update of qty, lot_no, maker_pn_id or delete on public.inbound_lot_scan
  for each row execute function public._lot_in_apply();

-- 7-2. 출고 LOT 기록 → lot_stock 누적출고 (maker_pn_id 있는 행만 = LOT관리 대상)
create or replace function public._lot_out_apply() returns trigger language plpgsql as $$
declare sid bigint;
begin
  if tg_op in ('UPDATE','DELETE') and old.lot_stock_id is not null then
    update lot_stock set qty_out = qty_out - old.qty, updated_at = now() where id = old.lot_stock_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.maker_pn_id is null then new.lot_stock_id := null; return new; end if;
  select id into sid from lot_stock where entity = 'KOREA' and maker_pn_id = new.maker_pn_id and lot_no = new.lot_no;
  new.lot_stock_id := sid;   -- 미입고 LOT이면 null (재고 차감 없이 기록만, 화면에서 사유 입력)
  if sid is not null then
    update lot_stock set qty_out = qty_out + new.qty, updated_at = now() where id = sid;
  end if;
  return new;
end $$;
drop trigger if exists trg_lot_out_apply on public.ship_lot_item_lot;
create trigger trg_lot_out_apply before insert or update of qty, lot_no, maker_pn_id or delete on public.ship_lot_item_lot
  for each row execute function public._lot_out_apply();

-- 7-3. 바코드검수 스캔 기록(ship_lot_log) 삭제·수정 → 연결된 출고 LOT도 따라감
create or replace function public._lot_out_follow_log() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    delete from ship_lot_item_lot where ship_lot_log_id = old.id;
    return old;
  end if;
  if new.parsed_qty is distinct from old.parsed_qty or new.parsed_lot is distinct from old.parsed_lot then
    update ship_lot_item_lot
       set qty = coalesce(new.parsed_qty, qty), lot_no = coalesce(new.parsed_lot, lot_no),
           fifo_ok = null, fifo_reason = trim(coalesce(fifo_reason,'') || ' [스캔값 수정]')
     where ship_lot_log_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_lot_out_follow_log on public.ship_lot_log;
create trigger trg_lot_out_follow_log after update of parsed_qty, parsed_lot or delete on public.ship_lot_log
  for each row execute function public._lot_out_follow_log();

-- ── 8. 권한 (현행 RLS 패턴: 본사 로그인 사용자) ───────────────────────────
alter table public.lot_stock enable row level security;
alter table public.inbound_lot_receipt enable row level security;
alter table public.inbound_lot_scan enable row level security;
drop policy if exists smerp_hq on public.lot_stock;
drop policy if exists smerp_hq on public.inbound_lot_receipt;
drop policy if exists smerp_hq on public.inbound_lot_scan;
create policy smerp_hq on public.lot_stock           for all to authenticated using ((select smerp_hq())) with check ((select smerp_hq()));
create policy smerp_hq on public.inbound_lot_receipt for all to authenticated using ((select smerp_hq())) with check ((select smerp_hq()));
create policy smerp_hq on public.inbound_lot_scan    for all to authenticated using ((select smerp_hq())) with check ((select smerp_hq()));
grant select, insert, update, delete on public.lot_stock, public.inbound_lot_receipt, public.inbound_lot_scan to authenticated;
grant usage, select on sequence public.lot_stock_id_seq, public.inbound_lot_receipt_id_seq, public.inbound_lot_scan_id_seq to authenticated;

-- ── 9. 화면 문구 사전 (한·영·중) ───────────────────────────────────────────
insert into public.smerp_dict (ko, en, zh, kind, origin, created_by, updated_by) values
 ('입출고LOT관리 프로세스','Inbound/Outbound LOT Management','出入库LOT管理流程','화면문구','개발','개발','개발'),
 ('출하','Outbound','出库','화면문구','개발','개발','개발'),
 ('입고','Inbound','入库','화면문구','개발','개발','개발'),
 ('입고등록','Inbound Registration','入库登记','화면문구','개발','개발','개발'),
 ('매입대사·확정','Purchase Reconcile/Confirm','采购核对·确认','화면문구','개발','개발','개발'),
 ('LOT 재고현황','LOT Stock Status','LOT库存现状','화면문구','개발','개발','개발'),
 ('예외·FIFO 이력','Exception/FIFO History','例外·FIFO记录','화면문구','개발','개발','개발'),
 ('입고건','Inbound Lot','入库单','화면문구','개발','개발','개발'),
 ('신규 입고건','New Inbound','新建入库单','화면문구','개발','개발','개발'),
 ('입고일','Inbound Date','入库日','화면문구','개발','개발','개발'),
 ('메이커','Maker','厂家','화면문구','개발','개발','개발'),
 ('매입처','Supplier','采购处','화면문구','개발','개발','개발'),
 ('창고','Warehouse','仓库','화면문구','개발','개발','개발'),
 ('공급구분','Supply Type','供应区分','화면문구','개발','개발','개발'),
 ('작업자','Worker','作业者','화면문구','개발','개발','개발'),
 ('QR 스캔 대기','Waiting for QR scan','等待QR扫描','화면문구','개발','개발','개발'),
 ('예외 수기입력','Manual Exception Entry','例外手工录入','화면문구','개발','개발','개발'),
 ('예외 사유','Exception Reason','例外原因','화면문구','개발','개발','개발'),
 ('입고 마감','Close Inbound','入库关闭','화면문구','개발','개발','개발'),
 ('마감 취소','Cancel Close','取消关闭','화면문구','개발','개발','개발'),
 ('스캔 내역','Scan History','扫描记录','화면문구','개발','개발','개발'),
 ('품번·LOT별 합산','Total by P/N·LOT','按品号·LOT合计','화면문구','개발','개발','개발'),
 ('추가입고','Additional Inbound','追加入库','화면문구','개발','개발','개발'),
 ('예외','Exception','例外','화면문구','개발','개발','개발'),
 ('업체 거래명세서 붙여넣기','Paste Supplier Statement','粘贴供应商交易明细','화면문구','개발','개발','개발'),
 ('업체 명세서번호','Supplier Statement No.','供应商明细单号','화면문구','개발','개발','개발'),
 ('비교하기','Compare','比较','화면문구','개발','개발','개발'),
 ('입고 스캔','Inbound Scan','入库扫描','화면문구','개발','개발','개발'),
 ('업체 명세서','Supplier Statement','供应商明细','화면문구','개발','개발','개발'),
 ('차이','Difference','差异','화면문구','개발','개발','개발'),
 ('차이 보류','Hold (Difference)','差异保留','화면문구','개발','개발','개발'),
 ('매입등록확정','Confirm Purchase','确认采购登记','화면문구','개발','개발','개발'),
 ('매입 미확정','Purchase Unconfirmed','采购未确认','화면문구','개발','개발','개발'),
 ('최초입고일','First Inbound Date','首次入库日','화면문구','개발','개발','개발'),
 ('누적입고','Total In','累计入库','화면문구','개발','개발','개발'),
 ('누적출고','Total Out','累计出库','화면문구','개발','개발','개발'),
 ('잔여','Remaining','剩余','화면문구','개발','개발','개발'),
 ('회계 재고','Book Stock','账面库存','화면문구','개발','개발','개발'),
 ('미확정 입고분','Unconfirmed Inbound','未确认入库','화면문구','개발','개발','개발'),
 ('FIFO 순서 아님','Not in FIFO order','非先进先出顺序','화면문구','개발','개발','개발'),
 ('먼저 나가야 할 LOT','LOT to ship first','应先出库的LOT','화면문구','개발','개발','개발'),
 ('미입고 LOT','LOT not received','未入库LOT','화면문구','개발','개발','개발'),
 ('잔여 초과','Exceeds remaining','超出剩余','화면문구','개발','개발','개발'),
 ('사유 저장 후 진행','Save reason and continue','保存原因后继续','화면문구','개발','개발','개발'),
 ('사유를 입력해주세요','Please enter a reason','请输入原因','화면문구','개발','개발','개발'),
 ('입고LOT관리','Inbound LOT','入库LOT管理','화면문구','개발','개발','개발'),
 ('FIFO검사','FIFO Check','FIFO检查','화면문구','개발','개발','개발'),
 ('매입전표방식','Purchase Slip Mode','采购单方式','화면문구','개발','개발','개발'),
 ('QR규칙','QR Rule','QR规则','화면문구','개발','개발','개발')
on conflict (ko) do nothing;

-- ════════════════════════════════════════════════════════════════════════
-- 적용 후 확인
--   select column_name from information_schema.columns where table_name='scan_required_makers';
--   select count(*) from lot_stock;   -- 0
-- 적용 후 화면 사용 시작: 출하LOT관리 > LOT관리업체등록 > 론시드 등록 → 「입고LOT관리」「FIFO검사」 체크, QR규칙 입력
--
-- 되돌리기 (사용 전일 때만)
--   drop trigger if exists trg_lot_out_follow_log on public.ship_lot_log;
--   drop trigger if exists trg_lot_out_apply on public.ship_lot_item_lot;
--   drop trigger if exists trg_lot_in_apply on public.inbound_lot_scan;
--   drop function if exists public._lot_out_follow_log(), public._lot_out_apply(), public._lot_in_apply();
--   alter table public.ship_lot_item_lot drop column if exists ship_lot_log_id, drop column if exists maker_pn_id,
--     drop column if exists lot_stock_id, drop column if exists fifo_ok, drop column if exists fifo_reason,
--     drop column if exists fifo_reason_by, drop column if exists fifo_expected_lot, drop column if exists raw_scan;
--   drop table if exists public.inbound_lot_scan, public.inbound_lot_receipt, public.lot_stock;
--   alter table public.scan_required_makers drop constraint if exists scan_required_makers_purchase_slip_mode_check,
--     drop column if exists inbound_lot_required, drop column if exists fifo_check, drop column if exists purchase_slip_mode,
--     drop column if exists qr_sep, drop column if exists qr_order;
--   (trade_slip_source_type_check 는 '입고LOT' 전표가 없을 때만 원복)
-- ════════════════════════════════════════════════════════════════════════
