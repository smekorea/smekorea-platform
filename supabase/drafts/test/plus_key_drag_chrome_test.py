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
    L=lambda i,f:pg.locator(f'#tLines input[data-i="{i}"][data-f="{f}"]')
    e=L(0,'item_code');e.fill('5000-1');e.press('Tab');pg.wait_for_timeout(400)
    e=L(0,'qty');e.click();e.press('Control+a');e.type('5');e.press('+');ok(e.input_value()=='5,000','5 + → 5,000',e.input_value())
    e.press('NumpadAdd');ok(e.input_value()=='5,000,000','숫자판 + 한 번 더 → 5,000,000',e.input_value())
    e.press('Tab');pg.wait_for_timeout(300);ok(pg.evaluate("curLines[0].qty")==5000000 and pg.evaluate("curLines[0].supply_amt")==2250000000,'칸을 벗어나면 수량·공급가 반영',pg.evaluate("curLines[0]"))
    e=L(0,'unit_price');e.click();e.press('Control+a');e.type('0.5');e.press('+');ok(e.input_value()=='0.5','소수는 그대로',e.input_value())
    e.press('Control+a');e.press('Delete');e.press('+');ok(e.input_value()=='','빈칸 그대로',e.input_value());e.fill('450')
    e=L(0,'memo');e.click();e.type('상위11+VRC');ok(e.input_value()=='상위11+VRC','비고는 + 글자 그대로',e.input_value());e.press('Tab')
    e=L(1,'item_code');e.click();e.type('A+B');ok(e.input_value()=='A+B','품번 칸 그대로',e.input_value());e.fill('')
    pg.evaluate("""()=>{const d=document.createElement('div');d.id='tt';d.style.cssText='position:fixed;left:0;top:0;z-index:9999;background:#fff';d.innerHTML='<input id=n1 type=number><input id=n2 type=number max=100><input id=n3 type=tel><input id=n4 type=number data-no000>';document.body.appendChild(d);window._c=0;document.getElementById('n1').addEventListener('change',()=>window._c++)}""")
    for k,w in(('n1','12000'),('n2','50'),('n3','82+')):
        e=pg.locator('#'+k);e.click();e.type({'n1':'12','n2':'50','n3':'82'}[k]);e.press('+');ok(e.input_value()==w,'숫자형 '+k,e.input_value())
    e.press('Tab');ok(pg.evaluate('_c')==1,'숫자형 칸 change 1번',pg.evaluate('_c'));pg.evaluate("document.getElementById('tt').remove()")
    # 창 끌기
    H=lambda:pg.locator('#slipMd .md-h').bounding_box()
    def drag(dx,dy):
        q=H();x=min(max(q['x']+60,20),1700);y=q['y']+15;pg.mouse.move(x,y);pg.mouse.down();pg.mouse.move(x+dx/2,y+dy/2);pg.mouse.move(x+dx,y+dy);pg.mouse.up()
    drag(0,-400);ok(abs(H()['y'])<2,'위로 400 끌어도 제목줄은 맨 위',H())
    drag(0,200);ok(195<H()['y']<205,'다시 내려짐',H())
    drag(0,3000);ok(H()['y']<=860-38,'아래로 끌어도 제목줄 남음',H())
    drag(3000,-300);ok(H()['x']<=1720-138,'오른쪽 끝',H())
    pg.evaluate("closeSlip()");pg.wait_for_timeout(100);pg.evaluate("openNewSlip('매출')");pg.wait_for_timeout(200);ok(28<H()['y']<33,'닫고 다시 열면 원래 자리',H())
    q=H();pg.mouse.move(q['x']+700,q['y']+15);pg.mouse.down();pg.mouse.move(q['x']-3000,q['y']+15);pg.mouse.up();ok(H()['x']+H()['width']>=138,'왼쪽 끝',H())
    ok(not errs,'화면 오류 없음',errs)
    b.close()
print(n,'개 중 실패',bad)
