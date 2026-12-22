-- 되돌리기: 새 기타 항목은 전표에서 쓰지 않았을 때만 삭제(쓴 것이 있으면 사용중지)
begin;
update trade_kind k set is_active=false where k.name in ('물류비','포장비','소모품','금형·지그','재작업비','할인·소급','개발비','물류비 청구')
  and k.id>10 and exists(select 1 from trade_slip_line l join trade_slip s on s.id=l.slip_id where s.slip_type=k.slip_type and l.trade_kind=k.name);
delete from trade_kind k where k.id>10 and k.name in ('물류비','포장비','소모품','금형·지그','재작업비','할인·소급','개발비','물류비 청구')
  and not exists(select 1 from trade_slip_line l join trade_slip s on s.id=l.slip_id where s.slip_type=k.slip_type and l.trade_kind=k.name);
update trade_kind set stock_dir='정', is_sample=(name='샘플(무상)'), margin_mode='제외' where slip_type='매입' and name in ('샘플(무상)','샘플(유상)');
commit;  -- grp·item_codes 칸은 남겨 둠(이전 화면은 읽지 않음)
