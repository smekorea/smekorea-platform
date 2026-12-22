import json,re,urllib.parse
from playwright.sync_api import sync_playwright
R='/home/claude/smekorea-platform/'
K=[(1,'매출','일반','부품','정','포함'),(2,'매출','재작업비','기타','없음','기타'),(3,'매출','반품','부품','역','포함'),(4,'매입','일반','부품','정','포함'),(5,'매입','소모품','기타','없음','기타')]
items=[('3000-2083','RC-80TRF4K70 칩저항 1608 1% 4.7K','SMART','RC-80TRF4K70','0RH4701C422'),('5000-1','TPS54331 DC-DC IC','TI','TPS54331','EAB2'),('7000-2','CAP 10uF 16V','MURATA','GRM21','EAC2')]
DB={'org_entity':[{'entity':'KOREA','code':'SMEKR','name':'본사','sort_no':1}],
'trade_setting':[{'entity':'KOREA','default_vat_pct':10,'default_currency':'KRW','company_name':'㈜에스엠이코리아','slip_prefix':'SK','biz_no':'000-00-00000','ceo':'홍길동'}],
'stock_location':[{'id':1,'name':'국내','entity':'KOREA','division':'부품'},{'id':8,'name':'본사','entity':'KOREA','division':'부품'},{'id':2,'name':'세영','entity':'KOREA','division':'부품'}],
'stock_location_partner':[{'id':1,'location_id':2,'partner_id':10}],
'partners':[{'id':10,'name':'시험거래처','type':'매출처','entity':'KOREA','currency':'KRW','address':'시험 주소'}],
'employees':[{'name':'홍길동','dept':'구매영업1팀','emp_no':10,'entity':'KOREA'}],'item_warn_rule':[],
'trade_kind':[dict(id=a,slip_type=b,name=c,grp=d,stock_dir=e,margin_mode=f,is_sample=False,price_zero=False,sort_no=a,item_codes=[],is_active=True) for a,b,c,d,e,f in K],
'stock_zone_rule':[{'warehouse':w,'maker_scope':m,'valid_from':'2026-01-01'} for w,m in (('국내','SMART'),('본사','OTHER'),('세영','SMART'))],
'item_lookup_mv':[dict(item_code=a,description=b,brand=c,maker_pn=d,lg_pn=e) for a,b,c,d,e in items],
'stock_balance_v':[{'item_code':'3000-2083','location_id':2,'qty':30},{'item_code':'3000-2083','location_id':1,'qty':500},{'item_code':'5000-1','location_id':8,'qty':1200}]}
P={'3000-2083':(0.42,0.5),'5000-1':(500,450)}
posts=[]
def h(route):
    q=route.request;u=urllib.parse.unquote(q.url)
    if re.search(r'smerp-(session|auth|mobile)\.js|i18n\.js',u): return route.fulfill(status=200,content_type='text/javascript',body='')
    if u.startswith('file:') : return route.continue_()
    if '/rest/v1/' not in u: return route.fulfill(status=200,content_type='text/javascript',body='')
    tb=u.split('/rest/v1/')[1].split('?')[0];out=[]
    if tb=='rpc/price_lookup':
        out=[dict(item_code=c,buy_price=P[c][0],sell_price=P[c][1],src='매출처') for c in json.loads(q.post_data)['p_items'] if c in P]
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
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:(errs.append('dlg '+d.message),d.accept()))
    pg.add_init_script("localStorage.setItem('sme_user','홍길동');localStorage.setItem('sme_auth','1');localStorage.setItem('sme_entity','KOREA');localStorage.setItem('sme_emp_no','10');window.SmerpPager={render(){},size(){return 50}}")
    pg.route('**/*',h);pg.goto('file://'+R+'trade.html');pg.wait_for_timeout(1200)
    pg.evaluate("openNewSlip('매출')");pg.evaluate("pickPartner(PBYID[10])");pg.wait_for_timeout(200)
    def setv(i,f,v):
        e=pg.locator(f'#tLines input[data-i="{i}"][data-f="{f}"]');e.fill(v);e.press('Tab');pg.wait_for_timeout(350)
    setv(0,'item_code','3000-2083');setv(0,'qty','100');setv(0,'memo','1월 초 납품분 / 긴급')
    setv(1,'item_code','5000-1');setv(1,'qty','10')
    setv(2,'item_code','7000-2');setv(2,'qty','5');setv(2,'unit_price','20')
    T=lambda s:pg.locator(s).inner_text()
    ok(T('#mgA0')=='8' and T('#mgR0')=='16.0%','품목 마진: (0.5-0.42)×100=8, 16%',(T('#mgA0'),T('#mgR0')))
    ok(T('#mgA1')=='-500' and T('#mgR1')=='-11.1%','손해 품목 -500, -11.1%',(T('#mgA1'),T('#mgR1')))
    ok('원가 미확인' in T('#mgA2'),'원가 없는 품목',T('#mgA2'))
    ok('-492' in T('#slipMg') and '-10.8%' in T('#slipMg') and '원가 미확인 1' in T('#slipMg'),'전표 합계 마진 -492 / -10.8%',T('#slipMg'))
    ok(T('#stk0')=='30 / 530' and pg.locator('#stk0 .stk-low').count()==1,'스마트 현재고 세영 30 / 전체 530 빨강',T('#stk0'))
    ok(T('#stk1')=='1,200' and pg.locator('#stk1 .stk-low').count()==0,'그 외 본사 1,200',T('#stk1'))
    pg.select_option('#fLoc','1');pg.wait_for_timeout(200);ok(T('#stk0')=='500 / 530','보관위치 국내로 바꾸면 500 / 530',T('#stk0'));pg.select_option('#fLoc','2');pg.wait_for_timeout(200)
    pg.screenshot(path='/tmp/s1.png')
    w0=pg.locator('#slipMd').bounding_box()['width'];ok(1590<w0<=1602,'창 너비 1600',w0)
    r=pg.locator('#tLines th').nth(12).locator('.col-resizer') if False else pg.locator('#tLines th',has_text='비고').locator('.col-resizer')
    c0=pg.locator('#tLines th',has_text='비고').bounding_box()['width'];q=r.bounding_box();pg.mouse.move(q['x']+2,q['y']+8);pg.mouse.down();pg.mouse.move(q['x']+62,q['y']+8);pg.mouse.up()
    setv(1,'qty','11');c1=pg.locator('#tLines th',has_text='비고').bounding_box()['width'];ok(abs(c1-c0-60)<3,'칸 너비 +60 유지(다시 그려도)',(c0,c1))
    q=pg.locator('#slipRz').bounding_box();pg.mouse.move(q['x']+4,q['y']+100);pg.mouse.down();pg.mouse.move(q['x']-96,q['y']+100);pg.mouse.up();w1=pg.locator('#slipMd').bounding_box()['width'];ok(abs(w0-w1-200)<6,'창 너비 끌어서 조절',(w0,w1))
    fr=pg.frame_locator('#pvFrame')
    pg.evaluate("previewCurrent()");pg.wait_for_timeout(500);t=fr.locator('body').inner_text()
    ok('비고' in t and '1월 초 납품분' in t and '마진' not in t,'명세서: 비고 자동 표시, 마진 없음')
    pg.screenshot(path='/tmp/s2.png')
    fr.locator('.page').first.screenshot(path='/tmp/p1.png')
    for k in('price','supply'): pg.locator(f'#pvCols input[value="{k}"]').uncheck()
    pg.wait_for_timeout(300);t=fr.locator('body').inner_text();ok('단가' not in t and '공급가액' not in t and '합계' not in t and 'VAT' not in t,'단가·공급가액 끄면 금액 합계도 숨김',t[:400])
    ok(pg.evaluate("PV_COLS.join()")=='description,item_code,spec,brand,-price,-supply','저장 형식',pg.evaluate("PV_COLS.join()"))
    fr.locator('.page').first.screenshot(path='/tmp/p2.png')
    # 긴 비고 쪽 나눔
    r=pg.evaluate("""()=>{const s={id:1,partner_id:10,partner_name:'시험거래처',slip_date:'2026-12-22',currency:'KRW',supply_kind:'직거래'};
      const ls=[...Array(13)].map((_,i)=>({slip_id:1,item_code:'A'+i,description:'품목 '+i,qty:1,unit_price:1,supply_amt:1,vat_amt:0,memo:i<6?'고객 요청으로 1월 초 분할 납품 예정이며 나머지는 2월에 납품합니다':''}));
      const f=document.createElement('iframe');f.style.cssText='width:900px;height:1300px';document.body.appendChild(f);f.srcdoc=statementHtml([s],ls,'ko',true,{},['description','item_code'],'pair');return new Promise(z=>f.onload=()=>{const d=f.contentDocument;const pgs=[...d.querySelectorAll('.page')];z([pgs.length,pgs.map(p=>p.offsetHeight),d.querySelectorAll('.cp.buy .lt2 tbody tr').length])})}""")
    print('긴 비고 쪽:',r)
    ok(r[0]==2 and max(r[1])<=1124,'긴 비고 6줄이면 2쪽, 쪽 높이 A4 이내',r)
    pg.evaluate("closePreview()");pg.evaluate("saveSlip(true)");pg.wait_for_timeout(500)
    L=[x for t,x in posts if t=='trade_slip_line'][0];ok(L[0]['memo']=='1월 초 납품분 / 긴급' and len(L)==3,'저장: 비고 memo',L)
    pg.evaluate("openNewSlip('매입')");pg.wait_for_timeout(300);setv(0,'item_code','5000-1');h1=pg.locator('#tLines thead').inner_text();ok('마진' not in h1 and '현재고' in h1 and '비고' in h1 and T('#stk0')=='1,200','매입 전표: 마진 없음·현재고·비고',(h1,T('#stk0')))
    ok(not errs,'화면 오류 없음',errs)
    b.close()
print(n,'개 중 실패',bad)
