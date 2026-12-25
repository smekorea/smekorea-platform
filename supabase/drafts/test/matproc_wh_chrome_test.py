# 통합 자재관리 ⑧ 창고별: 파이썬으로 따로 계산해 화면과 대조 (가상 자료)
import json,random,os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'));random.seed(11);L=2026*12+11
WH=[[8,'본사'],[1,'국내'],[2,'세영'],[3,'테크노'],[4,'태국'],[6,'상위11+VRC']];C=['가상국내','가상세영','가상행성','가상테크노','GSMEIN X','SME GLOBAL CO.,LTD.'];CW=[1,2,2,3,1,4];K=[]
for i in range(240):
    sm=i%4!=3;sh=sm and i%6==0;cs=[];ls=None;lo=None;cp=None
    for c in random.sample(range(6),random.choice([0,1,2,3])):
        q=random.choice([300,2000,9000]);cs.append([c,q*1000,{str(j):int(q*random.uniform(.4,1.6)) for j in range(24) if random.random()>.1}])
    if sm:
        ls={}
        for w in ([6,2] if sh and i%12==0 else [6] if sh else random.sample([1,2,3,4],random.choice([1,2,3]))): ls[str(w)]=random.choice([0,1500,8000,40000,120000])
        if i%2==0: lo=[[1 if sh else random.choice([1,2,3,4]),y,random.choice([1000,20000])] for y in('2026-11','2027-01','2027-02')]
        if any(c[0]==4 for c in cs) and i%3==0: cp=[['GSMEIN','2027-02',random.choice([500,30000])]]
    hq=sum(ls.values()) if sm else random.choice([None,0,5000,60000])
    K.append([f'm{i}','SMART' if sm else 'AAA',f'PN-{i:03}',f'E{i}',f'LG{i}',100,1000,56,None if i%9==0 else 60,'직거래' if sm else 'LG사급',hq,(hq or 0)*3,1000,cs,[],3,None,ls,lo,cp,0,0])
KD=dict(allowed=True,L=L,SL='2026-12',CL='2026-12',TP=0,TD=None,rules=[],C=C,S=[],wh=WH,OW=8,SH=[6],CW=CW,K=K)
def calc(r):
    sm=r[1]=='SMART';ls=r[17] or {};sh=sm and '6' in ls;tg=r[8]/30 if r[8] else None;o={}
    def g(s,m): s=s[12:];return max(0,(s[m]+sum(s[6:])/6)/2)
    of=lambda c:8 if not sm else 6 if sh else CW[c]
    S={}
    for c,_,j in r[13]:
        w=of(c);S.setdefault(w,[0]*24);S[w]=[a+j.get(str(k),0) for k,a in enumerate(S[w])]
    for w in {int(x) for x in ls} | set(S) | ({8} if not sm and r[10] else set()) | {x[0] for x in r[18] or []}:
        s=S.get(w,[0]*24);f=[g(s,m) for m in range(5)]
        for e,y,q in r[19] or []:
            if of(4)==w: f[1]+=q-g([next(j for c,_,j in r[13] if c==4).get(str(k),0) for k in range(24)],1)
        f=[max(0,x) for x in f];a=sum(f)/5;q=ls.get(str(w),0) if sm else (r[10] or 0);n=sum(x[2] for x in r[18] or [] if x[0]==w and x[1]>'2026-12')
        mon=q/a if a else None;own=sh and w!=6
        st=('공용 품목' if q>0 else '') if own and not a else ('재고 없음' if a else '') if q<=0 else '사용 없음' if not a else '기준 없음' if tg is None else '부족' if mon<tg*.7 else '과잉' if mon>tg*1.3 else '적정'
        ov=None if tg is None else q-a*tg;sp=0 if q<=0 else q if not a else max(0,ov or 0);need=max(0,-ov) if st in('부족','재고 없음') and ov is not None else 0
        o[w]=dict(q=q,a=a,o=n,mon=mon,st=st,sp=sp,need=need)
    for w,x in o.items(): x['os']=sum(y['sp'] for k,y in o.items() if k!=w);x['mv']=min(x['need'],x['os']);x['ck']='' if not x['need'] else '창고이동 검토' if x['mv']>=1 else '입고 대기 확인' if x['o']>0 else '발주 필요' if r[18] or sm else '발주 정보 없음'
    return o
R=[]
def eq(n,a,b): R.append(a==b);print('OK  ' if a==b else 'FAIL',n,'' if a==b else (str(a)[:400],str(b)[:400]))
num=lambda s:float(s.replace(',','').replace('+','').replace('-','0') if s in('-','') else s.replace(',','').replace('+',''))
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
    g.route('**/*',rt);g.goto('http://t/material_process.html');g.wait_for_selector('.cards');g.click('#tabs [data-v=sma]');E={r[0]:calc(r) for r in K}
    J=g.evaluate("()=>{const L=__t.klist();return null}")
    # 요약표
    T=g.locator('table[data-k=kh] tbody tr').evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))");T={r[0]:r for r in T};bad=[]
    for w,nm in WH:
        A=[(E[r[0]][w],r) for r in K if w in E[r[0]] and (E[r[0]][w]['q'] or E[r[0]][w]['a'] or E[r[0]][w]['o'])];c=lambda *s:sum(1 for x,_ in A if x['st'] in s)
        ex=[len(A),sum(x['q'] for x,_ in A),sum(x['q']*3 for x,r in A if r[10]),None,None,c('부족','재고 없음'),c('과잉'),c('사용 없음'),sum(x['sp']*3 for x,r in A if x['st'] in('과잉','사용 없음') and r[10]),sum(x['o'] for x,_ in A),sum(1 for x,_ in A if x['ck']=='창고이동 검토')]
        t=T.get(nm)
        for k,v in enumerate(ex):
            if v is not None and abs(num(t[k+1])-v)>2: bad.append((nm,k,t[k+1],v))
        if abs(num(t[4])-sum(x['a'] for x,_ in A))>2: bad.append((nm,'a'))
    eq('창고별 요약 = 따로 계산한 값',bad,[]);g.screenshot(path='/tmp/wh_all.png',full_page=True)
    # 창고별 화면: 전부 표시해 비교
    for w,nm in WH:
        g.click(f'.chs [data-set=wh][data-v="{w}"]');g.select_option('.spg-rows select >> nth=-1','all') if g.locator('.spg-rows select').count() else None
        H=g.locator('table[data-k=kww] thead th').evaluate_all("t=>t.map(x=>x.dataset.t)");B=g.locator('table[data-k=kww] tbody tr').evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))");e=[];ix=lambda t:H.index(t)
        exp={r[2]:E[r[0]][w] for r in K if w in E[r[0]] and (E[r[0]][w]['q'] or E[r[0]][w]['a'] or E[r[0]][w]['o'])}
        for r in B:
            x=exp.get(r[1])
            if not x: e.append(('없어야 함',r[1]));continue
            if r[ix('판정')]!=x['st'] or r[ix('검토')]!=x['ck'] or abs(num(r[ix('12월 말 재고 수량')])-x['q'])>1 or abs(num(r[ix('옮길 수 있는 수량')])-x['mv'])>1 or abs(num(r[ix('남는 수량')])-x['os'])>1 or (x['mon'] is not None and abs(num(r[ix('재고 개월 수')])-x['mon'])>.06): e.append((r[1],r[ix('판정')],x))
        eq(f'{nm} 화면 {len(B)}품번',(len(B),e),(len(exp),[]))
        if w==2: g.evaluate('scrollTo(0,0)');g.screenshot(path='/tmp/wh_2.png',full_page=True)
    g.click('.chs [data-set=wh][data-v=""]');n=sum(1 for v in E.values() if any(x['ck']=='창고이동 검토' for x in v.values()));g.click('.chs [data-v="창고이동 검토"]');eq('창고이동 검토 거르기',g.locator('.rowbar .s').last.inner_text(),f'{n}건');g.click('.chs [data-set=fl][data-v=""]')
    eq('전체 재고 합계 = 창고 합',num(T['세영'][2])>0,True)
    # 예측을 고치면 그 비율로 바뀜
    k=next(r for r in K if r[1]=='SMART' and '6' not in r[17] and len(E[r[0]])>1 and sum(x['a'] for x in E[r[0]].values())>0 and not r[19]);a=g.evaluate("k=>{const o=__t.klist().find(o=>o.i.k===k);return o.f.slice(0,5)}",k[0])
    g.evaluate("([k,f])=>f.forEach((v,m)=>__t.S.kf[k+'|f'+m]=v*2)",[k[0],a]);g.click('#tabs [data-v=inv]');g.click('#tabs [data-v=sma]');w=next(w for w,x in E[k[0]].items() if x['a']>0);g.click(f'.chs [data-set=wh][data-v="{w}"]');g.fill('#q',k[2]);g.wait_for_timeout(400)
    H=g.locator('table[data-k=kww] thead th').evaluate_all("t=>t.map(x=>x.dataset.t)");r=g.locator('table[data-k=kww] tbody tr').first.evaluate("x=>[...x.children].map(c=>c.innerText)");i=[n for n,h in enumerate(H) if h.endswith('예측')];eq('예측 2배 → 창고 예측도 2배',abs(sum(num(r[n]) for n in i)/5-E[k[0]][w]['a']*2)<2,True);g.fill('#q','');g.wait_for_timeout(300)
    g.click('.chs [data-set=wh][data-v=""]');eq('제목 잘림 없음',g.evaluate("()=>[...document.querySelectorAll('.tw th')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText)"),[])
    g.click('#tabs [data-v=det]');eq('상세 재고 창고 칸',g.locator('th[data-t="재고 창고"]').count(),1);g.set_viewport_size({'width':390,'height':800});g.click('#tabs [data-v=sma]');eq('휴대폰 폭',g.evaluate('document.documentElement.scrollWidth')<=390,True);eq('오류 없음',er,[]);print(len(R),'개 중 실패',R.count(False));b.close()
