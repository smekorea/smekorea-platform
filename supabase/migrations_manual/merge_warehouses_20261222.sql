-- V20261222-04 (운영 적용) 상무님 결정: 나럭스 → 테크노, 상위11+VRC → 국내. 장부 잔량을 품목·배정고객·샘플 단위로 '위치이동' 두 줄씩 옮기고 두 창고 is_active=false
-- 결과: 국내 85,886,041 → 509,521,891 / 테크노 151,879,228 → 154,479,228 / 나럭스·상위11+VRC 0 / 전체 600,335,263 그대로, 430줄
-- 되돌리기: delete from stock_ledger where note like '창고 통합:%' and created_by='박정용(창고 통합)'; update stock_location set is_active=true where id in (5,6);
insert into stock_ledger(entity,item_code,location_id,partner_id,qty,reason,note,created_by,is_sample)
select g.entity,g.item_code,g.loc,g.partner_id,g.q,'위치이동',g.note,'박정용(창고 통합)',g.is_sample from (
  select entity,item_code,location_id loc,partner_id,is_sample,-sum(qty) q,
    case location_id when 5 then '창고 통합: 나럭스 → 테크노 (2026-12-22)' else '창고 통합: 상위11+VRC → 국내 (2026-12-22)' end note
  from stock_ledger where entity='KOREA' and location_id in (5,6) group by 1,2,3,4,5 having sum(qty)<>0
  union all
  select entity,item_code,case location_id when 5 then 3 else 1 end,partner_id,is_sample,sum(qty),
    case location_id when 5 then '창고 통합: 나럭스 → 테크노 (2026-12-22)' else '창고 통합: 상위11+VRC → 국내 (2026-12-22)' end
  from stock_ledger where entity='KOREA' and location_id in (5,6) group by entity,item_code,location_id,partner_id,is_sample having sum(qty)<>0
) g;
update stock_location set is_active=false where id in (5,6) and entity='KOREA';
