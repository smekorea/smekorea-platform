# 통합 자재관리: 탭 위치·PSI 분석 삭제·종합 표·과잉 금액·정렬 3단계 (가상 자료)
import json,random,os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'));random.seed(3);L=2026*12+11;K=[]
for i in range(160):
    q=random.choice([0,800,1000,1500]);a={str(j):int(q*random.uniform(.3,1.7)) for j in range(26)} if q else {}
    if i%5==0: a={str(j):(q if j<20 else q//4) for j in range(26)} if q else {}
    hq=random.choice([0,300,2000,9000,20000]);cs=[[i%3,q*12000,a]] if q else [];ss=[[i%2,{str(j):int(q*random.choice([.5,1,2])) for j in range(26)}]] if q else []
    K.append([('m' if i%9 else 'i')+str(i),['SMART','AAA','BBB'][i%3],f'PN-{i:03}',f'E{i}',f'LG{i}',100,1000,56,60 if i%4 else None,'부품',hq,hq*12,q*12000,cs,ss,10,None,None,[['1','2026-11',500],['1','2027-01',900]] if i%3==0 else None,None,0,0])
KD=dict(allowed=True,L=L,SL='2026-12',CL='2026-12',TP=1,TD='2026-12-20',rules=[],C=['가상처A','가상처B','가상처C'],S=['매입A','매입B'],wh=[[8,'본사'],[1,'국내']],OW=8,SH=[],CW=[1,1,1],K=K)
R=[]
def eq(n,a,b): R.append(a==b);print('OK  ' if a==b else 'FAIL',n,'' if a==b else (a,b))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':1660,'height':1000});er=[];g.on('pageerror',lambda e:er.append(str(e)))
    def rt(r):
        u=r.request.url
        if u.startswith('http://t/'):
            f=os.path.join(ROOT,u[9:].split('?')[0])
            if any(x in u for x in('smerp-auth','smerp-session','i18n','smerp-mobile')) or not os.path.isfile(f): return r.fulfill(body='',content_type='text/javascript')
            return r.fulfill(path=f)
        if 'supabase-js' in u: return r.fulfill(body='window.supabase={createClient:()=>({rpc:async()=>({data:'+json.dumps(KD)+'})})}',content_type='text/javascript')
        return r.fulfill(body='')
    g.route('**/*',rt);g.goto('http://t/material_process.html');g.wait_for_selector('.cards');Y=lambda s:g.locator(s).first.bounding_box()
    tabs=g.locator('#tabs button').all_inner_texts();eq('탭 9개, PSI 분석 없음',(len(tabs),'PSI 분석' in tabs),(9,False))
    t=Y('.top');eq('탭이 제목 바로 아래',abs(Y('#tabs')['y']-t['y']-t['height'])<2,True);eq('탭 → 안내문 → 조건',Y('#tabs')['y']<Y('#inf')['y']<Y('.ctl')['y'],True)
    g.screenshot(path='/tmp/mp1.png',full_page=True)
    for k in('kz','ky'):
        w=g.evaluate("k=>{const t=document.querySelector(`table[data-k=${k}]`);return[t.offsetWidth,t.parentNode.clientWidth,t.querySelectorAll('thead .gr').length]}",k);eq(k+' 테두리=표 폭, 제목 1단',(abs(w[0]-w[1])<=1,w[2]),(True,0))
    x=g.evaluate("()=>{const A=__t.klist();return[A.filter(o=>o.st==='과잉').reduce((a,o)=>a+o.exa,0),A.filter(o=>o.st!=='과잉').reduce((a,o)=>a+o.exa,0)]}")
    card=g.locator('.st',has_text='재고 과잉');txt=card.inner_text();fm=lambda v:f'{v/1e8:.2f}억' if v>=1e8 else f'{round(v/1e4):,}만';eq('과잉 카드',(fm(x[0])+'원' in txt,fm(x[1])+'원 별도' in txt,x[1]>0),(True,True,True))
    card.click();tot=g.evaluate("()=>{const t=document.querySelector('table[data-k^=k3]');return t.querySelector('.to td:last-child').innerText.replace(/,/g,'')}");eq('누른 목록 합계와 같음',abs(int(tot)-x[0])<1,True)
    g.click('#tabs [data-v=sum]');col=lambda:g.locator('table[data-k=kz] tbody tr td:nth-child(3)').all_inner_texts();h=lambda:g.locator('table[data-k=kz] th').nth(2);n=lambda a:[int(v.replace(',','')) for v in a]
    o=col();eq('처음 화살표 없음','↓' in g.locator('table[data-k=kz] thead').inner_text(),False)
    h().click();eq('1번 내림',(n(col()),'↓' in h().inner_text()),(sorted(n(o),reverse=True),True));h().click();eq('2번 오름',(n(col()),'↑' in h().inner_text()),(sorted(n(o)),True));h().click();eq('3번 원래대로',(col(),h().inner_text()),(o,'품번 수'))
    g.select_option('#ent','TH');eq('SMETH에서도 탭 유지',g.locator('#tabs button').count(),9);g.select_option('#ent','KR')
    for v in['det','dem','ord','opn','io','inv','sma','map']: g.click(f'#tabs [data-v={v}]');g.wait_for_timeout(80);g.screenshot(path=f'/tmp/u_{v}.png');eq('탭 '+v,g.locator('#m table').count()>0,True);eq(v+' 제목 잘림 없음',g.evaluate("()=>[...document.querySelectorAll('.tw th')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText)"),[]);eq(v+' 색 종류',g.evaluate("()=>new Set([...document.querySelectorAll('.tw thead td,.tw thead th')].map(x=>getComputedStyle(x).backgroundColor)).size")<=3,True);v=='det' and (eq('상세는 묶음 제목 유지',g.locator('.gr').count(),1),g.screenshot(path='/tmp/mp2.png'))
    g.click('#tabs [data-v=det]');g.select_option('[data-sel=jump]','재고');eq('항목으로 이동',g.evaluate("()=>document.querySelector('.tw').scrollLeft")>500,True);g.screenshot(path='/tmp/u_jump.png')
    c0=g.locator('.tw th').count();g.select_option('[data-sel=ym]','y');eq('1~12월',g.locator('.tw th').count()>c0,True);g.select_option('[data-sel=um]','qa');eq('수량+금액',g.input_value('[data-sel=um]'),'qa');g.select_option('[data-sel=ym]','s');g.select_option('[data-sel=um]','q')
    g.click('#fx');eq('고정 풀기',g.locator('tbody .fx').count(),0);g.click('#fx');eq('다시 고정',g.locator('tbody .fx').count()>0,True)
    g.click('#hp');g.click('[data-hd="g:발주"]');eq('묶음 숨기기','발주' in [x.strip() for x in g.locator('.gr td').all_inner_texts()],False);g.click('[data-hd="g:발주"]');g.click('#hp')
    g.click('.chs [data-v=과잉]');eq('판정 거르기',set(g.evaluate("()=>{const i=[...document.querySelectorAll('.tw th')].findIndex(x=>x.dataset.t==='판정');return[...document.querySelectorAll('.tw tbody tr')].map(r=>r.children[i].innerText)}")),{'과잉'})
    g.click('#tabs [data-v=sum]');g.set_viewport_size({'width':390,'height':800});g.screenshot(path='/tmp/mp3.png');eq('휴대폰 폭',g.evaluate('document.documentElement.scrollWidth')<=390,True)
    eq('오류 없음',er,[]);print(len(R),'개 중 실패',R.count(False));b.close()
