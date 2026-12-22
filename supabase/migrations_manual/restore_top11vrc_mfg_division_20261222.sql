-- V20261222-08 (운영 적용) 상무님 결정 22:57
-- ① 상위11+VRC 창고 다시 적용: V20261222-04 통합분 중 상위11+VRC → 국내 이동 줄 삭제, 창고 사용, 창고·발주 구분 'top11vrc' 줄 추가 (나럭스→테크노는 유지)
-- ② stock_location.division (부품/제조), 제조팀 = 제조. stock_balance_v / stock_alloc_v / stock_sample_v 는 제조사업부 창고 제외
delete from stock_ledger where entity='KOREA' and created_by='박정용(창고 통합)' and note='창고 통합: 상위11+VRC → 국내 (2026-12-22)';
update stock_location set is_active=true, sort_no=8 where id=6 and entity='KOREA';
insert into stock_zone_rule(entity,rule_key,maker_scope,order_label,partner_ids,target_text,is_rest,warehouse,buy_text,note,valid_from,sort_no,updated_by)
values('KOREA','top11vrc','SMART','상위11+VRC','{}','스마트 담당자 공용',false,'상위11+VRC','국내 (기준단가)','배병대 책임 일괄 발주, 각 담당자가 필요분을 창고이동. 향후 담당자별 발주로 개선(2027 재고목표금액 개선)','2026-12-21',55,'박정용');
alter table stock_location add column if not exists division text not null default '부품' check (division in ('부품','제조'));
update stock_location set division='제조' where entity='KOREA' and name='제조팀';
create or replace view stock_balance_v as select entity,item_code,location_id,sum(qty) as qty from stock_ledger g where not is_sample and not exists(select 1 from stock_location l where l.id=g.location_id and l.division='제조') group by entity,item_code,location_id;
create or replace view stock_alloc_v as select entity,item_code,partner_id,sum(qty) as qty from stock_ledger g where not is_sample and not exists(select 1 from stock_location l where l.id=g.location_id and l.division='제조') group by entity,item_code,partner_id;
create or replace view stock_sample_v as select entity,item_code,sum(qty) as qty from stock_ledger g where is_sample and not exists(select 1 from stock_location l where l.id=g.location_id and l.division='제조') group by entity,item_code;
