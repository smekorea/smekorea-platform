# 통합 자재관리 ① 종합: 파이썬으로 따로 계산해 대조 (가상 자료)
import json,random,os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'));random.seed(5);L=2026*12+11;K=[]
C=['가상국내','가상세영','가상테크노'];MK=['SMART','AAA','테크샤인','BBB','CCC'];RULE=[['SMART',2.15],['AAA',1.5],['TECHSHINE',1.5],['BBB',.5]]
GO=[['SMART','직거래품',2.15,6e7],['AAA','직거래품',1.5,2e7],['TECHSHINE','LG사급품',1.5,3e7],['BBB','LG사급품',.5,1e7],['CCC','LG사급품',None,None]]
for i in range(300):
    m=MK[i%5];q=random.choice([0,500,3000,9000]);g=random.choice([1,1,.3,2]);u=random.choice([3,40,300])
    a={str(j):int(q*random.uniform(.5,1.5)*(g if j>20 else 1)) for j in range(24)} if q else {}
    hq=random.choice([None,0,200,4000,20000,60000]);pv=random.choice([None,0,3000,25000]) if hq else None
    ss=[[0,{str(j):int(q*random.choice([.5,1,1.6])) for j in range(12,24)}]] if q else []
    ls=None;lo=None
    if m=='SMART' and hq is not None: x=random.randint(0,hq);ls={'1':x,'2':hq-x}
    if m=='SMART' and i%2==0: lo=[[1,'2026-11',1000],[1,'2027-01',random.choice([500,30000])],[2,'2027-02',2000]]
    sj={};  sj.update({'23':hq} if hq is not None else {});sj.update({'22':pv} if pv is not None else {})
    K.append([f'm{i}',m,f'PN-{i:03}',f'E{i}',f'LG{i}',100,1000,56,None,'LG사급' if m in('테크샤인','BBB','CCC') else '직거래',hq,(hq or 0)*u,sum(a.get(str(j),0) for j in range(12,24))*u*2,[[i%3,1000,a]] if q else [],ss,u,sj,ls,lo,None,0,0])
YM=['2025-12']+[f'2026-{m:02}' for m in range(1,13)];TR=[[y,t,random.randint(3,9)*1e7] for y in YM for t in('LG사급','직거래')]
KD=dict(allowed=True,L=L,SL='2026-12',CL='2026-12',TP=0,TD=None,rules=RULE,C=C,S=['가상매입'],wh=[[8,'본사'],[1,'국내'],[2,'세영']],OW=8,SH=[],CW=[1,2,1],TR=TR,GO=GO,K=K)
TG=dict(SMART=2.15,AAA=1.5,테크샤인=1.5,BBB=.5)
def calc():
    A={k:{} for k in('over','up','po','buy','need','idle','rule')}
    for r in K:
        j=r[13][0][2] if r[13] else {};s=[j.get(str(k),0) for k in range(12,24)];f=[max(0,(s[m]+sum(s[6:])/6)/2) for m in range(5)];a=sum(f)/5;tg=TG.get(r[1]);hq=r[10];u=(r[11]/hq) if hq else r[15]
        b=r[14][0][1] if r[14] else {};p3=sum(b.get(str(k),0) for k in(21,22,23))/3;s3=sum(s[9:])/3;id=r[0]
        st=('재고 기록 없음' if a>0 else '사용 없음') if not hq else '사용 없음' if not a else '기준 없음' if tg is None else '부족' if hq/a<tg*.7 else '과잉' if hq/a>tg*1.3 else '적정'
        if st=='과잉': A['over'][id]=(hq-a*tg)*u
        if st=='과잉' and p3>s3: A['buy'][id]=(p3-s3)*u
        d=(hq or 0)-(r[16].get('22') or 0)
        if d>0: A['up'][id]=d*u
        fu=sum(x[2] for x in r[18] if x[1]>'2026-12') if r[18] else 0
        if fu and tg is not None: A['po'][id]=min(fu,max(0,(hq or 0)+fu-a*(2+tg)))*u
        if st=='부족' and hq/a<.5: A['need'][id]=r[12]/12
        if st=='사용 없음' and hq: A['idle'][id]=r[11]
        if st=='기준 없음': A['rule'][id]=r[11]
    return {k:{i:x for i,x in v.items() if x>=1} for k,v in A.items()}
R=[]
def eq(n,a,b): R.append(a==b);print('OK  ' if a==b else 'FAIL',n,'' if a==b else (str(a)[:300],str(b)[:300]))
num=lambda s:float(s.replace(',','').replace('+',''))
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
    g.route('**/*',rt);g.goto('http://t/material_process.html');g.wait_for_selector('.say');E=calc()
    t=sum(x[2] for x in TR if x[0]=='2026-12');q=sum(x[2] for x in TR if x[0]=='2026-11');go=sum(x[3] or 0 for x in GO);e=lambda v:f'{abs(v)/1e8:.1f}억' if abs(v)>=1e8 else f'{round(abs(v)/1e4):,}만';s=g.inner_text('.say');eq('결론 문장',[x in s for x in(e(t),e(go),e(t-go),e(t-q),'늘' if t>q else '줄')],[True]*5)
    T=g.locator('table[data-k=ka] tbody tr').evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))");eq('조치 8가지',len(T),8);tm={r[0]:'1팀' if r[9]=='LG사급' else '2팀' for r in K}
    for k,i in(('over',0),('up',1),('po',2),('buy',3),('need',4),('idle',6),('rule',7)):
        x=E[k];r=T[i];eq('조치 '+r[0].strip(),(num(r[1]),abs(num(r[2])-sum(x.values()))<2,abs(num(r[4])-sum(v for a,v in x.items() if tm[a]=='1팀'))<2,abs(num(r[5])-sum(v for a,v in x.items() if tm[a]=='2팀'))<2),(len(x),True,True,True))
        g.click(f'.lk[data-v={k}]');rows=g.locator('table[data-k=kp] tbody tr').evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))");o=sorted(x.values(),reverse=True);eq('  품번 목록',(max(abs(num(z[3])-v) for z,v in zip(rows,o))<=.51,len(rows),rows[0][4]),(True,min(50,len(o)),f'{o[0]/sum(o)*100:.0f}%'))
    g.click('.lk[data-v=mv]');eq('창고이동 목록',g.locator('table[data-k=kp] tbody tr').count()>0,True);g.click('.lk[data-v=over]')
    M=g.locator('table[data-k=km] tbody tr').evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))");eq('메이커별',sorted((m[0],round(num(m[2])),m[3]) for m in M),sorted((m,sum(r[11] for r in K if r[1]==m),next((f'{int(x[3]):,}' if x[3] else '없음') for x in GO if x[0]==('TECHSHINE' if m=='테크샤인' else m))) for m in MK))
    eq('차트 12개월',g.locator('.bar1').count(),12);g.screenshot(path='/tmp/sm1.png',full_page=True);g.locator('.bar1').last.hover();eq('툴팁','2팀' in g.inner_text('#tip'),True)
    g.select_option('select[id=mk]','AAA') if g.locator('select#mk').count() else None
    if g.locator('select#mk').count(): eq('메이커 고르면 목표 문장 빠짐','목표' in g.inner_text('.say'),False);g.select_option('select#mk','')
    eq('제목 잘림',g.evaluate("()=>[...document.querySelectorAll('.tw th')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText)"),[]);g.set_viewport_size({'width':390,'height':800});g.wait_for_timeout(100);g.screenshot(path='/tmp/sm2.png');eq('휴대폰 폭',g.evaluate('document.documentElement.scrollWidth')<=390,True);eq('오류 없음',er,[]);print(len(R),'개 중 실패',R.count(False));b.close()
