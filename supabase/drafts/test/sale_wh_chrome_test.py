import json,re,urllib.parse
from playwright.sync_api import sync_playwright
R='/home/claude/smekorea-platform/'
K=[(1,'매출','일반','부품','정','포함'),(2,'매출','재작업비','기타','없음','기타'),(3,'매출','반품','부품','역','포함'),(6,'매출','제품 마감','부품','없음','포함'),(7,'매출','제품 직접출하','부품','정','포함'),(4,'매입','일반','부품','정','포함'),(5,'매입','소모품','기타','없음','기타')]
items=[('3000-2083','RC-80TRF4K70 칩저항 1608 1% 4.7K','SMART','RC-80TRF4K70','0RH4701C422'),('5000-1','TPS54331 DC-DC IC','TI','TPS54331','EAB2'),('7000-2','CAP 10uF 16V','MURATA','GRM21','EAC2')]
DB={'org_entity':[{'entity':'KOREA','code':'SMEKR','name':'본사','sort_no':1}],
'trade_setting':[{'entity':'KOREA','default_vat_pct':10,'default_currency':'KRW','company_name':'㈜에스엠이코리아','slip_prefix':'SK','biz_no':'000-00-00000','ceo':'홍길동'}],
'stock_location':[{'id':1,'name':'국내','entity':'KOREA','division':'부품'},{'id':8,'name':'본사','entity':'KOREA','division':'부품'},{'id':2,'name':'세영','entity':'KOREA','division':'부품'},{'id':3,'name':'테크노','entity':'KOREA','division':'부품'},{'id':4,'name':'태국','entity':'KOREA','division':'부품'},{'id':7,'name':'위드','entity':'KOREA','division':'부품'},{'id':9,'name':'제조팀','entity':'KOREA','division':'제조'},{'id':6,'name':'상위11+VRC','entity':'KOREA','division':'부품'}],
'stock_location_partner':[{'id':1,'location_id':2,'partner_id':10}],
'partners':[{'id':10,'name':'시험거래처','type':'매출처','entity':'KOREA','currency':'KRW','address':'시험 주소'},{'id':11,'name':'국내거래처','type':'매출처','entity':'KOREA','currency':'KRW'}],
'employees':[{'name':'홍길동','dept':'구매영업1팀','emp_no':10,'entity':'KOREA'}],'item_warn_rule':[],
'trade_kind':[dict(id=a,slip_type=b,name=c,grp=d,stock_dir=e,margin_mode=f,is_sample=False,price_zero=False,sort_no=a,item_codes=[],is_active=True) for a,b,c,d,e,f in K],
'stock_zone_rule':[{'warehouse':w,'maker_scope':m,'valid_from':'2026-01-01'} for w,m in (('국내','SMART'),('본사','OTHER'),('세영','SMART'),('테크노','SMART'),('태국','SMART'),('위드','SMART'),('제조팀','SMART'),('상위11+VRC','SMART'))],
'item_lookup_mv':[dict(item_code=a,description=b,brand=c,maker_pn=d,lg_pn=e) for a,b,c,d,e in items],
'stock_balance_v':[{'item_code':'3000-2083','location_id':2,'qty':30},{'item_code':'3000-2083','location_id':1,'qty':500},{'item_code':'5000-1','location_id':8,'qty':1200}]}
P={'3000-2083':(0.42,0.5),'5000-1':(500,450)}
posts=[];ACC=[True]
def h(route):
    q=route.request;u=urllib.parse.unquote(q.url)
    if re.search(r'smerp-(session|auth|mobile)\.js|i18n\.js',u): return route.fulfill(status=200,content_type='text/javascript',body='')
    if u.startswith('file:') : return route.continue_()
    if '/rest/v1/' not in u: return route.fulfill(status=200,content_type='text/javascript',body='')
    tb=u.split('/rest/v1/')[1].split('?')[0];out=[]
    if tb=='rpc/price_lookup':
        out=[dict(item_code=c,buy_price=P[c][0],sell_price=P[c][1],src='매출처') for c in json.loads(q.post_data)['p_items'] if c in P]
    elif tb=='rpc/stock_flow': out=[dict(item_code='5000-1',opening=0,in_qty=100,out_qty=30,etc_qty=1200,closing=1270,last_date='2026-12-25')]
    elif tb=='rpc/smerp_is_admin': out=False
    elif q.method=='POST' and not tb.startswith('rpc'):
        b=json.loads(q.post_data);b=b if isinstance(b,list) else [b];out=[dict(x,id=len(posts)*10+i+1) for i,x in enumerate(b)];posts.append((tb,b))
    elif q.method=='GET' and tb in DB: 
        out=DB[tb]
        m=re.search(r'item_code=in\.\(([^)]*)\)',u)
        if m: out=[r for r in out if '"'+r['item_code']+'"' in m.group(1)]
    route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps(out))
n=bad=0
def ok(c,t,x=''):
    global n,bad;n+=1;bad+=not c;print('OK ' if c else 'NG ',t,'' if c else x)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);pg=b.new_page(viewport={'width':1720,'height':860})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:(errs.append('dlg '+d.message),(d.accept() if ACC[0] else d.dismiss())))
    pg.add_init_script("localStorage.setItem('sme_user','홍길동');localStorage.setItem('sme_auth','1');localStorage.setItem('sme_entity','KOREA');localStorage.setItem('sme_emp_no','10');window.SmerpPager={render(){},size(){return 50}}")
    pg.route('**/*',h);pg.goto('file://'+R+'trade.html');pg.wait_for_timeout(1200)
    O=lambda:pg.locator('#fLoc option').all_inner_texts();V=lambda:pg.locator('#fLoc').input_value()
    WANT=['본사 (스마트 외)','국내 (스마트)','세영 (스마트)','테크노 (스마트)','태국 (스마트)','위드 (스마트)','상위11+VRC (스마트 공용)','제조팀 (제조)']
    pg.evaluate("openNewSlip('매입')");pg.wait_for_timeout(200);ok(O()==['창고 선택']+WANT and V()=='','매입 순서·표시, 처음 값 비어 있음',(O(),V()));pg.evaluate("closeSlip()")
    pg.evaluate("openNewSlip('매출')");pg.wait_for_timeout(200);ok(O()==WANT and V()=='1','매출 순서·표시, 처음 값은 국내 그대로',(O(),V()))
    def new(pid,L,loc=None):
        pg.evaluate("closeSlip()");pg.evaluate("openNewSlip('매출')");pg.evaluate(f"pickPartner(PBYID[{pid}])");pg.wait_for_timeout(150)
        pg.evaluate("L=>{curLines=L.map(x=>{const it=IBYCODE[x[0]];return {item_code:x[0],description:it.description,brand:it.brand,maker_pn:it.maker_pn,lg_pn:it.lg_pn,qty:x[1],unit_price:1,trade_kind:x[2]||'일반',_kind:'직거래'}});renderSlip()}",L)
        if loc: pg.select_option('#fLoc',str(loc))
        errs.clear();posts.clear()
    def save(): pg.evaluate("saveSlip(true)");pg.wait_for_timeout(500);hd=[b[0] for t,b in posts if t=='trade_slip'];return (hd[0]['location_id'] if hd else None,[e for e in errs if e.startswith('dlg')])
    S,T1='3000-2083','5000-1'
    new(10,[[S,10]]);r=save();ok(r==(2,[]),'세영 거래처 스마트 → 세영, 묻지 않음',r)
    new(10,[[S,10]],3);ACC[0]=False;r=save();ok(r[0] is None and '세영' in r[1][0] and '테크노' in r[1][0],'테크노를 고르면 묻고, 아니오면 저장 안 됨',r);ACC[0]=True;errs.clear();r=save();ok(r[0]==3 and len(r[1])==1,'예면 저장',r);errs.clear();pg.evaluate("saveSlip(true)");pg.wait_for_timeout(300);ok(errs==[],'같은 창고로 다시 저장하면 또 묻지 않음',errs)
    new(11,[[S,10]]);r=save();ok(r==(1,[]),'연결 없는 거래처 스마트 → 국내',r)
    for l,nm in((8,'본사'),(9,'제조팀')): new(11,[[S,10]],l);r=save();ok(r[0] is None and nm in r[1][0],'스마트 매출 '+nm+' 막힘',r)
    new(11,[[T1,10]]);r=save();ok(r==(1,[]),'다른 메이커 매출은 그대로(DB가 본사에서 뺌)',r)
    new(10,[[S,10],[T1,5]]);r=save();ok(r==(2,[]),'섞인 매출도 그대로 저장',r)
    new(11,[[T1,-5,'반품']]);r=save();ok(r[0] is None and '본사로만' in r[1][0],'다른 메이커 반품 국내 막힘',r);pg.select_option('#fLoc','8');errs.clear();r=save();ok(r==(8,[]),'본사로 바꾸면 저장',r)
    new(10,[[S,-5,'반품']]);r=save();ok(r==(2,[]),'스마트 반품은 거래처 창고로',r)
    new(11,[[T1,1,'재작업비']],9);r=save();ok(r==(9,[]),'기타 항목은 창고와 상관없음',r)
    pg.evaluate("MPROD.prod={'5000-1':'EBR1'};MPROD.bom=new Set(['EBR1'])")
    new(11,[[T1,-5,'반품']]);r=save();ok(r==(1,[]),'제조 제품 반품은 창고와 상관없음',r)
    new(11,[[T1,5]]);ok(pg.locator('#tLines select[data-f=trade_kind] option').all_inner_texts()==['일반','반품','제품 마감 (금액만)','제품 직접출하 (LG로 바로 나감)'],'제품 거래구분 설명',pg.locator('#tLines select[data-f=trade_kind] option').all_inner_texts())
    pg.select_option('#tLines select[data-f=trade_kind]','제품 직접출하');pg.wait_for_timeout(200);save();ln=[b for t,b in posts if t=='trade_slip_line'];ok(ln and ln[0][0]['trade_kind']=='제품 직접출하','저장값은 이름 그대로',ln);pg.evaluate("MPROD.prod={};MPROD.bom=new Set()")
    def bulk(L):
        posts.clear();pg.evaluate("async L=>{await saveBulkGroup(L.map(x=>({tp:'매출',p:PBYID[10],it:IBYCODE[x[0]],q:x[1],pr:1,tk:x[2]||'일반',kd:'직거래',date:today()})))}",L);h=[b[0]['location_id'] for t,b in posts if t=='trade_slip'];n=[len(b) for t,b in posts if t=='trade_slip_line'];return h,n
    ok(bulk([[S,5],[T1,3]])==([2],[2]),'업로드 매출 그대로');ok(bulk([[T1,3,'반품']])==([8],[1]),'업로드 반품 다른 메이커 → 본사');r=bulk([[S,5],[S,2,'반품'],[T1,3,'반품']]);ok(r==([2,8],[2,1]),'업로드 섞인 반품은 전표 나눔',r)
    pg.evaluate("closeSlip()");pg.evaluate("()=>{const e=document.querySelector('#flowTbl');let x=e;while(x&&x!==document.body){x.style.display='block';x=x.parentElement}document.getElementById('flowFrom').value='2026-12-01';document.getElementById('flowTo').value='2026-12-31';return loadFlow()}");pg.wait_for_timeout(300)
    tt=pg.locator('#tFlow th').evaluate_all("a=>a.map(h=>h.title)");ok(len(tt)==9 and '시작 재고' in tt[6] and '기초 + 입고' in tt[7],'수불 제목 설명',tt)
    pg.evaluate("openNewSlip('매출')");pg.wait_for_timeout(200);pg.screenshot(path='/tmp/w1.png')
    ok(not[e for e in errs if not e.startswith('dlg')],'화면 오류 없음',errs);print(n,'개 중 실패',bad);b.close()
