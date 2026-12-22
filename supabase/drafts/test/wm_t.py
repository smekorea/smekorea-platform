import subprocess,json,sys
R=[]
def q(emp,sql):
    pre="begin; set local role authenticated; set local request.jwt.claims='%s';"%json.dumps({"sub":"00000000-0000-0000-0000-%012d"%emp,"session_id":"00000000-0000-0000-0000-%012d"%emp})
    p=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-d","wm","-At","-c",pre+sql+"; commit;"],capture_output=True,text=True)
    out=[l for l in p.stdout.strip().split("\n") if l and l not in("BEGIN","SET","COMMIT","ROLLBACK")]
    err="\n".join(x for x in p.stderr.split("\n") if x.startswith("ERROR"));return (out[-1] if out else ''),err
def chk(name,emp,sql,want):
    v,e=q(emp,sql);ok=(e!='' and (want[4:] in e)) if str(want).startswith('ERR:') else (v==str(want) and not e)
    R.append(ok);print(('OK ' if ok else 'NG ')+name+'  → '+(e[:110] if e else v))
BAE,CHOI,PARK,ADMIN=10,11,2,2
bal="select string_agg(location_id||':'||q,',' order by location_id) from (select location_id,sum(qty) q from stock_ledger where item_code='IC-1' group by 1) x"
chk('세영 담당(최혜영)이 국내 창고에서 직접 이동 → 막힘',CHOI,"select move_stock('KOREA',1,3,'[{\"item_code\":\"IC-1\",\"qty\":10}]','','최혜영')",'ERR:담당자만 이동')
chk('세영 담당이 국내에 이동 요청',CHOI,"select create_move_req('KOREA',1,3,'[{\"item_code\":\"IC-1\",\"qty\":10},{\"item_code\":\"IC-1\",\"qty\":5}]','세영 부족','매출전표',null,'최혜영')->>'n'",2)
chk('요청만으로는 재고 그대로',BAE,bal,'1:300,3:2')
chk('요청자(세영 담당)가 스스로 확정 → 막힘',CHOI,"select decide_move_req(array(select id from stock_move_req where status='요청'),true,'','최혜영')",'ERR:담당자만 확정')
chk('국내 담당(배병대)이 확정 → 이동',BAE,"select decide_move_req(array(select id from stock_move_req where status='요청' order by id limit 1),true,'빌려줌','배병대')->>'n'",1)
chk('재고: 국내 290 · 세영 12, 전체 302 그대로',BAE,bal,'1:290,3:12')
chk('이동 기록: 이동자 = 빌려준 사람, 요청 번호',BAE,"select created_by||' / '||note from stock_move order by id desc limit 1",'배병대 / 요청 #1 최혜영 · 세영 부족 · 빌려줌')
chk('요청 상태 확정·이동 연결',BAE,"select status||':'||decided_by||':'||(move_id is not null) from stock_move_req order by id limit 1",'확정:배병대:true')
chk('남은 요청 거절',BAE,"select decide_move_req(array(select id from stock_move_req where status='요청'),false,'재고 필요','배병대')->>'n'",1)
chk('이미 처리된 요청 다시 확정 → 막힘',BAE,"select decide_move_req(array(select id from stock_move_req),true,'','배병대')",'ERR:이미 처리된')
chk('재고보다 많이 요청 후 확정 → 재고 부족으로 막힘',BAE,"select create_move_req('KOREA',1,3,'[{\"item_code\":\"IC-1\",\"qty\":999}]','','',null,'최혜영'); select decide_move_req(array(select id from stock_move_req where status='요청'),true,'','배병대')",'ERR:재고 부족')
q(CHOI,"select cancel_move_req(array(select id from stock_move_req where status='요청'),'최혜영')")
q(CHOI,"select create_move_req('KOREA',1,3,'[{\"item_code\":\"IC-1\",\"qty\":1}]','','',null,'최혜영')")
chk('다른 사람의 요청 취소 → 막힘',BAE,"select cancel_move_req(array(select id from stock_move_req where status='요청'),'배병대')",'ERR:취소할 수 있는')
chk('요청한 사람이 취소',CHOI,"select cancel_move_req(array(select id from stock_move_req where status='요청'),'최혜영')->>'n'",1)
chk('담당자 본인 직접 이동(국내→세영)',BAE,"select move_stock('KOREA',1,3,'[{\"item_code\":\"IC-1\",\"qty\":3}]','','배병대')->>'n'",1)
q(ADMIN,"select move_stock('KOREA',3,4,'[{\"item_code\":\"IC-1\",\"qty\":2}]','','박정용')")
chk('담당자 없는 창고(테크노)에서는 누구나 직접 이동',BAE,"select move_stock('KOREA',4,3,'[{\"item_code\":\"IC-1\",\"qty\":1}]','','배병대')->>'n'",1)
chk('관리자(상무님)는 어느 창고든 직접 이동',ADMIN,"select move_stock('KOREA',3,4,'[{\"item_code\":\"IC-1\",\"qty\":1}]','','박정용')->>'n'",1)
chk('이동 취소는 보낸 창고 담당자만 (세영 담당이 국내발 취소 → 막힘)',CHOI,"select cancel_stock_move((select max(id) from stock_move where from_id=1),'최혜영')",'ERR:보낸 창고 담당자만')
chk('보낸 창고 담당자가 취소',BAE,"select cancel_stock_move((select max(id) from stock_move where from_id=1),'배병대')->>'ok'",'true')
chk('최종 재고 합계 그대로 302',BAE,"select sum(qty) from stock_ledger where item_code='IC-1'",302)
chk('해외(태국) 로그인: 본사 요청 안 보임',200,"select count(*) from stock_move_req",0)
sys.exit(0 if all(R) else 1)
