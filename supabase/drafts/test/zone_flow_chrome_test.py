import json
from playwright.sync_api import sync_playwright
Z=[('SMART','세영','세영','(주)세영, 행성','행성 2곳은 세영으로 발주',''),('SMART','테크노','테크노','테크노전자제2공장, 나럭스','나럭스는 테크노전자 자회사 — 테크노로 발주·입고',''),('SMART','태국','태국','SMETH','',''),('SMART','위드','위드','위드코리아','',''),('SMART','국내','국내','그 외 업체','다른 구분의 매입가가 빈칸이면 국내 단가 적용',''),('SMART','상위11+VRC','상위11+VRC','스마트 담당자 공용','배병대 책임 일괄 발주, 각 담당자가 필요분을 창고이동','top11vrc'),('SMART',None,'제조팀','제조팀','국내·본사에서 창고이동 또는 제조팀 직접 발주 입고',''),('OTHER',None,'본사','전체','스마트전자 외 메이커는 모두 본사 창고로 입고','')]
D={'stock_zone_rule':[dict(id=i+1,maker_scope=a,order_label=b,warehouse=c,target_text=d,note=e,rule_key=k,partner_ids=[],buy_text='',valid_from='2026-12-21',valid_to=None,sort_no=i) for i,(a,b,c,d,e,k) in enumerate(Z)],
'stock_location':[dict(id=i+1,name=n,division='제조' if n=='제조팀' else '부품',manager_emp=None) for i,n in enumerate(['국내','본사','세영','테크노','태국','위드','상위11+VRC','제조팀'])],'partners':[],'employees':[dict(emp_no=1,name='홍길동',dept='시험')]}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1500,'height':1250});er=[]
    pg.on('pageerror',lambda e:er.append(str(e)))
    def h(r):
        u=r.request.url
        if u.endswith('master.html') or u.endswith('.css') or 'smerp-ui.css' in u: return r.continue_()
        r.fulfill(status=200,content_type='text/javascript',body='')
    pg.route('**/*',h)
    pg.add_init_script("""const D=%s;const q=t=>{const o={};for(const k of ['select','eq','order','gte','lte','is','in','not','neq','limit'])o[k]=()=>o;o.range=()=>Promise.resolve({data:D[t]||[]});o.then=(a,b)=>Promise.resolve({data:D[t]||[],error:null}).then(a,b);return o;};
      window.supabase={createClient:()=>({from:q,rpc:async()=>({data:true}),auth:{getSession:async()=>({data:{}}),onAuthStateChange(){}}})};localStorage.setItem('sme_auth','1');localStorage.setItem('sme_user','홍길동');"""%json.dumps(D,ensure_ascii=False))
    pg.goto('file:///home/claude/smekorea-platform/master.html');pg.wait_for_timeout(600)
    pg.evaluate("document.querySelectorAll('.content').forEach(x=>x.style.display='none');document.getElementById('tab-zone').style.display='block';loadZone()");pg.wait_for_timeout(500)
    print([x[:120] for x in er]);print(pg.locator('#zone-tbody tr').evaluate_all("r=>r.map(x=>[x.children.length,x.children[0].innerText,x.children[4].innerText])"),pg.locator('#zone-table th').count())
    pg.evaluate('window.scrollTo(0,0)');print('icons', any(c in pg.locator('#tab-zone').inner_text() for c in '💡🏢📦🏭'))
    pg.locator('#tab-zone').screenshot(path='/home/claude/out/창고발주구분_흐름도_시험.png');b.close()
