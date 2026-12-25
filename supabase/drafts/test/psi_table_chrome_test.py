# 통합 PSI: 계산을 파이썬으로 따로 해서 화면 계산과 대조 + 조건·묶음·표시 시험 (가상 자료)
import json,random,os
from datetime import date,timedelta as td
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'));random.seed(7)
d0=date(2026,10,1);today=date(2026,12,25);base=date(2026,12,31);hol=['2026-10-05','2026-10-09','2026-12-25','2027-01-01','2027-02-08','2027-03-01']
ix=lambda d:(d-d0).days;off=lambda d:d.weekday()>4 or d.isoformat() in hol
C=['(주)가나전자','다라테크','GSMEIN ELECTRONICS','SME GLOBAL CO.,LTD.','SME(TIANJIN) ELECTRONICS'];SP=['스마트상사','매입상사','포산상사'];MK=['SMART','AAA','BBB']
bd=[d0+td(i) for i in range(85) if not off(d0+td(i)) or i%5==0];rows=[]
for i in range(140):
    a=random.choice([0,2000,8000,30000,90000]);r=dict(k=f'm{i}',m=MK[i%3],pn=f'RC-{i:03}TRJ',lg=f'EBC{60000+i}',c=f'3000-{i}',t='LG사급' if i%3==1 else '직거래',u=round(random.uniform(.5,9),2),mq=5000,bx=300000,lt=70)
    r['q']={'2026-10':a*3,'2026-11':a*2,'2026-12':int(a*random.choice([0,.4,1,2.5,6]))}
    if a: r['s']=[[c,ix(d),int(a/8*random.uniform(.5,1.5))] for c in random.sample(range(5),2) for d in random.sample(bd,12)]
    if a: r['i']=[[i%3,ix(d),int(a*random.uniform(.6,1.2))] for d in random.sample(bd,3)]
    if i%3==0 and a: r['o']=[[ix(date(2026,11,30)),a*2],[ix(date(2026,12,31)),a],[ix(date(2027,1,31)),a],[ix(date(2027,2,28)),a]]
    if i%10==4 and a: r.pop('o',0);r['n']=[[ix(date(2027,1,15)),a*2,a]]
    if i%4==0: r['p']=[['GSMEIN','VSL',ix(date(2026,9,10)),4000],['GSMEIN','AIR',ix(date(2026,12,10)),6000],['GSMEIN','VSL',ix(date(2027,1,20)),9000]];r['h']=[['GSMEIN','VSL',ix(date(2026,9,20)),4000],['GSMEIN','AIR',ix(date(2026,12,12)),random.choice([2000,6000,8000])]]
    if i%7==0: r.setdefault('p',[]).append(['SMETH','VSL',ix(date(2027,1,12)),50000])
    r['w']=[[1,r['q']['2026-12']//2],[2,r['q']['2026-12']-r['q']['2026-12']//2]];rows.append(r)
KD=dict(allowed=True,today=str(today),d0=str(d0),base='2026-12',sales_to='2026-12-31',sales_last='2026-12-24',buy_last='2026-12-23',order_date='2026-10-30',om='2026-11-01',hol=hol,C=C,S=SP,W=[[8,'본사'],[1,'국내'],[2,'세영']],rules=[['SMART',2.15],['AAA',1.5]],rows=rows)
ENT={2:'GSMEIN',3:'SMETH',4:'SMECN'}
def calc(r):   # 화면과 다른 방식(날짜 사전)으로 다시 계산
    F=base+td(1);end=date(2027,6,30);days=[d0+td(i) for i in range((end-d0).days+1)];P={d:0 for d in days};I=dict(P);av={}
    for c,d,q in r.get('s',[]): P[d0+td(d)]+=q;av[c]=av.get(c,0)+q/3
    got=0
    for s,d,q in r.get('i',[]): I[d0+td(d)]+=q;got+=q if d>=ix(date(2026,11,1)) else 0
    fut=[]
    for e in {p[0] for p in r.get('p',[])}:
        s=sum(h[3] for h in r.get('h',[]) if h[0]==e)
        for p in [p for p in r['p'] if p[0]==e]:
            u=min(s,p[3]);s-=u
            if p[3]-u and d0+td(p[2])>=F: fut.append((e,d0+td(p[2]),p[3]-u))
    for d in days:
        if d<F or off(d): continue
        m=(d.year,d.month);es={e for e,x,q in fut if (x.year,x.month)==m};n=sum(1 for x in days if x>=F and (x.year,x.month)==m and not off(x))
        P[d]+=max(0,sum(v for c,v in av.items() if ENT.get(c) not in es))/n
    for e,d,q in fut: P[d]+=q
    lb=lambda y,m:max(x for x in days if (x.year,x.month)==(y,m) and not off(x))
    opn=0
    for d,q in r.get('o',[]):
        u=min(q,got);got-=u;x=d0+td(d);l=q-u;opn+=l;I[lb(2027,1) if lb(x.year,x.month)<F else lb(x.year,x.month)]+=l
    for d,q,l in r.get('n',[]): I[d0+td(d)]+=l;opn+=l
    cum={base:r['q']['2026-12']};x=base
    while x<end: x+=td(1);cum[x]=cum[x-td(1)]+I[x]-P[x]
    x=base
    while x>d0: cum[x-td(1)]=cum[x]-I[x]+P[x];x-=td(1)
    sh=next((ix(d) for d in days if d>=F and cum[d]<-.5),-1);return cum,P,I,opn,sh
R=[]
def eq(n,a,b): R.append(a==b);print('OK  ' if a==b else 'FAIL',n,'' if a==b else (str(a)[:300],str(b)[:300]))
num=lambda s:int(s.replace(',','').replace('+','') or 0)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');x=b.new_context(viewport={'width':1660,'height':950},accept_downloads=True);g=x.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)))
    def rt(r):
        u=r.request.url
        if u.startswith('http://t/'):
            f=os.path.join(ROOT,u[9:].split('?')[0])
            if any(z in u for z in('smerp-auth','smerp-session','i18n','smerp-mobile')) or not os.path.isfile(f): return r.fulfill(body='',content_type='text/javascript')
            return r.fulfill(path=f)
        if 'supabase-js' in u: return r.fulfill(body='window.supabase={createClient:()=>({rpc:async()=>({data:'+json.dumps(KD)+'})})}',content_type='text/javascript')
        if 'xlsx' in u: return r.fulfill(body="window.XLSX={utils:{aoa_to_sheet:a=>(window.__x=a,{}),book_new:()=>({}),book_append_sheet(){}},writeFile(w,n){window.__f=n}}",content_type='text/javascript')
        return r.fulfill(body='')
    g.route('**/*',rt);g.goto('http://t/psi.html');g.wait_for_selector('.psi table');g.wait_for_timeout(200)
    J=g.evaluate("()=>Object.fromEntries(__p.R.map(r=>[r.k,{C:[...r.C],P:[...r.P],I:[...r.I],o:r.open,sh:r.sh}]))");bad=[]
    for r in rows:
        cum,P,I,o,sh=calc(r);j=J[r['k']]
        if max(abs(cum[d]-j['C'][ix(d)]) for d in cum)>.01 or max(abs(P[d]-j['P'][ix(d)])+abs(I[d]-j['I'][ix(d)]) for d in P)>.01 or abs(o-j['o'])>.01 or sh!=j['sh']: bad.append(r['k'])
    eq('140품번 × 273일 계획·입고·누적·미입고·부족일 = 따로 계산한 값',bad,[]);print('     부족 예상',sum(1 for j in J.values() if j['sh']>=0),'품번')
    g.screenshot(path='/tmp/ps_d.png');lab=lambda:g.locator('.psi tbody tr .gb').all_inner_texts()[:3]
    eq('줄 순서',lab(),['P 입고','S 출고','I 재고'])
    def grid(): return g.evaluate("()=>[...document.querySelectorAll('.psi tbody tr')].map(r=>[...r.children].map(c=>c.innerText))")
    def same(un):
        q=g.evaluate("()=>__p.view.slice(0,50).map(r=>r.k)");G=grid();H=g.evaluate("()=>[...document.querySelectorAll('.psi thead tr:nth-child(2) th')].map(t=>t.dataset.r.split('-').map(Number))");e=0
        for i,k in enumerate(q):
            cum,P,I,_,_=calc(next(r for r in rows if r['k']==k));A=G[i*3:i*3+3]
            if un=='m': rg=[(date(2026,12,1),base),(date(2027,1,1),date(2027,1,31)),(date(2027,2,1),date(2027,2,28))]
            else: rg=[(d0+td(h[0]),d0+td(h[1])) for h in H]
            for j,(a,z) in enumerate(rg):
                s=lambda D:sum(v for d,v in D.items() if a<=d<=z)
                if abs(num(A[1][4+j])-s(P))>1 or abs(num(A[0][4+j])-s(I))>1 or abs(num(A[2][4+j])-cum[z])>1: e+=1
        return e
    eq('일 단위 화면 숫자',same('d'),0)
    hd=lambda:g.locator('.psi thead tr:nth-child(2) th').all_inner_texts();rr=lambda:g.evaluate("()=>[...document.querySelectorAll('.psi thead tr:nth-child(2) th')].map(t=>t.dataset.r.split('-').map(Number))")
    wk=lambda:sum(1 for x in hd() if x.strip().rstrip('+')[-1] in '토일');s0=[x[3] for x in grid()];eq('토·일 숨김(처음)',wk(),0);R0=rr();eq('빠지거나 겹친 날 없음',[z for a,z in zip(R0,R0[1:]) if z[0]!=a[1]+1]+([] if (R0[0][0],R0[-1][1])==(ix(date(2026,12,1)),ix(date(2027,2,28))) else ['끝']),[])
    eq('달을 넘겨 합치지 않음',all((d0+td(a)).month==(d0+td(z)).month for a,z in R0),True)
    g.uncheck('[data-b=we]');eq('토·일 보이기',wk()>=24,True);eq('보일 때도 숫자 맞음',same('d'),0);eq('기간 합계 그대로',[x[3] for x in grid()],s0);g.uncheck('[data-b=ho]');eq('전부 보이면 90일',len(hd()),90);eq('공휴일도 숫자 맞음',same('d'),0);g.check('[data-b=ho]');g.check('[data-b=we]')
    eq('숫자 크기',g.evaluate("()=>getComputedStyle(document.querySelector('.psi td.n')).fontSize"),'11px')
    eq('억 단위도 안 잘림',g.evaluate("()=>{const c=[...document.querySelectorAll('.psi .li td.n')].pop();const o=c.textContent;c.textContent='-123,456,789';const r=c.scrollWidth<=c.clientWidth;c.textContent=o;return r}"),True);g.click('[data-s=un][data-v=w]');eq('주 단위 화면 숫자',same('w'),0);g.screenshot(path='/tmp/ps_w.png');g.click('[data-s=un][data-v=m]');eq('월 단위 화면 숫자',same('m'),0);g.screenshot(path='/tmp/ps_m.png')
    n=lambda:num(g.inner_text('#cnt').replace('품번','').replace('곳',''));n0=n()
    g.select_option('[data-k=team]','1');eq('구분',g.evaluate("()=>[...new Set(__p.view.map(r=>r.x.t))]"),['LG사급']);g.select_option('[data-k=team]','')
    g.select_option('[data-k=mk]','AAA');eq('메이커',g.evaluate("()=>[...new Set(__p.view.map(r=>r.mk))]"),['AAA']);g.select_option('[data-k=mk]','')
    g.select_option('[data-k=su]','1');eq('매입처',g.evaluate("()=>__p.view.every(r=>r.sp[1]>0)"),True);g.select_option('[data-k=su]','')
    g.select_option('[data-k=wh]','2');eq('창고',0<n()<n0,True);g.select_option('[data-k=wh]','')
    g.select_option('[data-k=cu]','0');eq('매출처를 고르면 그 몫의 줄',g.locator('.psi tbody tr .gb').all_inner_texts()[:4],['P 입고','S 출고','(주)가나전자','I 재고']);g.select_option('[data-k=cu]','')
    g.click('[data-b=sp]');t=g.evaluate("()=>{const r=[...document.querySelectorAll('.psi tbody tr')],o=[];let p=null,s=0;for(const x of r){const v=+x.children[5].innerText.replace(/,/g,'');if(x.children[2].innerText==='S 출고'){if(p!=null)o.push(Math.abs(p-s));p=v;s=0}else if(x.classList.contains('cu'))s+=v}return Math.max(...o)}");eq('매출처별 합 = 계획',t<=3,True);g.screenshot(path='/tmp/ps_c.png');g.click('[data-b=sp]')
    g.click('[data-s=fl][data-v=sh]');eq('부족 예상만',n(),sum(1 for r in rows if (r.get('s') or r['q']['2026-12'] or r.get('o') or r.get('n') or any(z[2]>=92 for z in r.get('p',[]))) and calc(r)[4]>=0));g.click('.chs [data-v=""]')
    g.fill('#q','RC-007');g.wait_for_timeout(350);eq('품번 찾기',n(),1);g.fill('#q','');g.wait_for_timeout(350)
    q=sum(num(v[5]) for v in grid() if v[2]=='S 출고') if n0<=50 else None;tot=round(sum(sum(v for d,v in calc(r)[1].items() if date(2027,1,1)<=d<=date(2027,1,31)) for r in rows))
    for gr in('mk','su','cu'): g.select_option('[data-k=gr]',gr);v=sum(num(v[5]) for v in grid() if v[2]=='S 출고');eq('묶어 보기 '+gr+' 1월 계획 합계',abs(v-tot)<=200,True);gr=='mk' and g.screenshot(path='/tmp/ps_g.png')
    g.select_option('[data-k=gr]','pn');a=num(grid()[1][5]);g.click('[data-s=am][data-v=a]');u=g.evaluate("()=>__p.view[0].u");eq('금액 표시',abs(num(grid()[1][5])-a*u)<=u+1,True);g.click('[data-s=am][data-v=q]')
    g.check('[data-r=O]');eq('발주 줄 켜기',g.locator('.psi tbody tr .gb').all_inner_texts()[:4],['P 입고','발주','S 출고','I 재고']);g.screenshot(path='/tmp/ps_o.png');g.uncheck('[data-r=O]');g.click('#xl');eq('엑셀 줄 수',g.evaluate("()=>__x.length-1"),n0*3)
    g.locator('.pn').first.click();eq('품번 상세',g.locator('#dlg h3').count()>=4,True);g.screenshot(path='/tmp/ps_x.png');g.click('#cl')
    g.click('[data-s=tab][data-v=en]');eq('법인 줄',lab(),['P 법인 PO','S 출하','I 누적']);k=g.evaluate("()=>__p.view.map(r=>[r.k,r.e.un,r.e.dl,r.e.ov])");e=0
    for kk,un,dl,ov in k:
        r=next(r for r in rows if r['k']==kk);Pq=[z for z in r['p'] if z[0]=='GSMEIN'];H=sum(h[3] for h in r['h']);e+=(un,dl,ov)!=(max(0,sum(z[3] for z in Pq)-H),max(0,sum(z[3] for z in Pq if z[2]<ix(today))-H),max(0,H-sum(z[3] for z in Pq)))
    eq('법인 미출하·지연·초과',(len(k),e),(35,0));q=g.evaluate("()=>__p.view[0].k");r=next(r for r in rows if r['k']==q);H=sum(h[3] for h in r['h']);eq('법인 누적(월)',[num(v) for v in grid()[2][4:7]],[H-10000,H-19000,H-19000]);g.screenshot(path='/tmp/ps_e.png')
    g.select_option('[data-k=tr]','AIR');eq('운송',g.evaluate("()=>__p.view.every(r=>r.e.p.every(a=>a[1]==='AIR'))"),True);g.select_option('[data-k=tr]','');g.select_option('[data-k=ent]','SMETH');eq('법인 바꾸기',n(),20)
    g.click('[data-s=tab][data-v=ls]');h=lambda:g.locator('.lst th[data-o=now]');v=lambda:[num(z.replace('-','0') if z=='-' else z) for z in g.locator('.lst tbody tr td:nth-child(4)').all_inner_texts()];o=v();h().click();eq('요약 내림',v(),sorted(v(),reverse=True));h().click();eq('요약 오름',v(),sorted(v()));h().click();eq('요약 원래대로',v(),o);g.screenshot(path='/tmp/ps_l.png')
    g.click('[data-s=tab][data-v=hq]');g.click('[data-s=un][data-v=d]');bx=g.locator('.psi th.f1').bounding_box();g.mouse.move(bx['x']+bx['width']-2,bx['y']+20);g.mouse.down();g.mouse.move(bx['x']+bx['width']+58,bx['y']+20);g.mouse.up();g.wait_for_timeout(100);eq('칸 폭 조절',abs(g.locator('.psi th.f1').bounding_box()['width']-bx['width']-60)<4,True)
    eq('잘린 칸 제목',g.evaluate("()=>[...document.querySelectorAll('.tw th:not(.mo)')].filter(t=>t.scrollWidth>t.clientWidth+1).map(t=>t.innerText)"),[]);g.set_viewport_size({'width':390,'height':800});g.wait_for_timeout(100);g.screenshot(path='/tmp/ps_p.png');eq('휴대폰 폭',g.evaluate('document.documentElement.scrollWidth')<=390,True)
    eq('오류 없음',er,[]);print(len(R),'개 중 실패',R.count(False));b.close()
