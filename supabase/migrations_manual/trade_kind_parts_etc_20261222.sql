-- 거래구분 부품/기타 (초안 · 운영 미적용, 상무님 결정 2026-12-22)
-- 부품 = 단가표·재고·마진 연동 / 기타 = 재고 변동 없음·단가표 연동 없음·금액만 따로 집계(마진 '기타')
begin;
alter table trade_kind add column if not exists grp text not null default '부품';
alter table trade_kind add constraint trade_kind_grp_ck check (grp in ('부품','기타'));
alter table trade_kind add column if not exists item_codes text[] not null default '{}';
-- 기존 구분 중 기타로 옮기는 것 (사용 0건 확인 2026-12-22: 매입 일반 1줄, 매출 일반 9,400줄만 사용)
update trade_kind set grp='기타', stock_dir='없음', is_sample=false where slip_type='매입' and name in ('샘플(무상)','샘플(유상)');
update trade_kind set grp='기타', margin_mode='기타' where slip_type='매입' and name in ('샘플(무상)','샘플(유상)');
update trade_kind set grp='기타' where slip_type='매출' and name in ('샘플비','재작업비','임가공비');
-- 새 기타 항목 (자동 선택 품목코드는 2026년 이카운트 자료 기준, 기준정보 › 거래구분에서 수정)
insert into trade_kind(slip_type,name,grp,stock_dir,is_sample,margin_mode,price_zero,sort_no,item_codes) values
 ('매입','물류비','기타','없음',false,'기타',false,40,'{1000-01,1000-200,9001-386,959,906}'),
 ('매입','포장비','기타','없음',false,'기타',false,41,'{9001-1106,9001-343}'),
 ('매입','소모품','기타','없음',false,'기타',false,42,'{}'),
 ('매입','금형·지그','기타','없음',false,'기타',false,43,'{9001-1307,965-070}'),
 ('매입','재작업비','기타','없음',false,'기타',false,44,'{}'),
 ('매입','할인·소급','기타','없음',false,'기타',false,45,'{9001-058}'),
 ('매출','개발비','기타','없음',false,'기타',false,60,'{1000-01}'),
 ('매출','물류비 청구','기타','없음',false,'기타',false,61,'{9001-386}'),
 ('매출','소모품','기타','없음',false,'기타',false,62,'{}'),
 ('매출','할인·소급','기타','없음',false,'기타',false,63,'{9001-058}');
commit;
