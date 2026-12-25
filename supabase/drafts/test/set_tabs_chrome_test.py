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
    tb=[z.strip() for z in pg.locator('.tab-btn').evaluate_all("a=>a.map(b=>b.firstChild.textContent)")];ok(tb[4:]==['⑤ 재고·수불','⑥ LG 마감','⑦ 설정','⑧ 이카운트 비교'],'큰 탭 순서',tb)
    pg.locator('#tabbtn-lg').click();pg.wait_for_timeout(200);ok(pg.locator('#tab-lg').is_visible(),'LG 마감 열림');errs.clear()
    pg.evaluate("switchTab('set')");pg.wait_for_timeout(400)
    vis=lambda:pg.locator('#tab-set .box-h:visible').evaluate_all("a=>a.map(x=>x.firstChild.textContent.trim())");tab=lambda x:(pg.locator('#setTabs button',has_text=x).click(),pg.wait_for_timeout(250))
    ok(pg.locator('#setTabs button').all_inner_texts()==['기본 설정','보관위치','환율','거래구분','출고이상 기준'],'탭 5개');ok(vis()==['법인 기본 설정'],'처음은 기본 설정만',vis());ok('총재고' not in pg.inner_text('#tab-set'),'총재고 부족 기준 없음');pg.screenshot(path='/tmp/st1.png')
    pg.fill('#set_default_dev_pct','33');tab('보관위치');ok(vis()==['보관위치 · 연결 고객'] and '세영' in pg.inner_text('#locBox'),'보관위치',vis())
    tab('환율');ok(vis()==['LG전자 적용환율','월별 평균환율','외화 거래처 · 환율 기준'] and pg.inner_text('#fxBox')!='','환율 3가지',vis());pg.screenshot(path='/tmp/st2.png')
    tab('거래구분');ok(vis()==['거래구분'] and '재작업비' in pg.inner_text('#tkTbl'),'거래구분',vis());tab('출고이상 기준');ok(vis()==['품목별 출고이상 기준'] and pg.inner_text('#ruleTbl')!='','출고이상',vis())
    tab('기본 설정');ok(pg.input_value('#set_default_dev_pct')=='33','탭을 옮겨도 저장 전 입력 유지');posts.clear();pg.evaluate("saveSetting()");pg.wait_for_timeout(300);ok(not[e for e in errs],'저장·오류 없음',errs)
    tab('환율');pg.evaluate("switchTab('new')");pg.evaluate("switchTab('set')");pg.wait_for_timeout(300);ok(len(vis())==3,'다시 와도 보던 탭',vis());pg.set_viewport_size({'width':390,'height':800});pg.wait_for_timeout(200);pg.screenshot(path='/tmp/st3.png');print(n,'개 중 실패',bad);b.close()
