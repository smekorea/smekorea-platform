-- 품목별 비고(거래명세서 표시용). 기존 note는 「요구 N」·「검수 미확인」 시스템 표시와 내부 메모로 계속 사용
alter table trade_slip_line add column if not exists memo text;
comment on column trade_slip_line.memo is '품목별 비고 — 거래명세서에 표시 (note는 내부용)';
-- 되돌리기: 화면을 먼저 되돌린 뒤 alter table trade_slip_line drop column memo; (적은 비고가 지워짐)
