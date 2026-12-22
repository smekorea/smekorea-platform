/* mfg-prod-calc.js v1 (2026-12-22) — 생산관리 계산 (화면과 분리, 시험 가능)
   기준(상무님 확정): 순서 LG 생산계획 → EMS 업체계획 → SME 계획, 조립 완료 = LG 생산일 7일 전(달력, 쉬는 날이면 앞 근무일)
                     공정 = SMT TOP / SMT BOT / 조립(라인 1개, 코팅 포함), 하루 8시간(잔업 +2.5)
   MfgCalc.schedule({plans,start,...}) → 날짜별 작업 목록. DB를 읽거나 쓰지 않음 */
(function(root){
  var PS=['SMT TOP','SMT BOT','조립'];
  function dt(s){return new Date(s+'T00:00:00Z');}
  function iso(d){return d.toISOString().slice(0,10);}
  function plus(s,n){return iso(new Date(dt(s).getTime()+n*864e5));}
  function gap(a,b){return Math.round((dt(a)-dt(b))/864e5);}
  function isOff(s,hol){var w=dt(s).getUTCDay();return w===0||w===6||!!(hol&&hol.has(s));}
  function back(s,hol){while(isOff(s,hol))s=plus(s,-1);return s;}
  function workdays(from,n,hol){var a=[],s=from;while(a.length<n){if(!isOff(s,hol))a.push(s);s=plus(s,1);}return a;}
  // 모델코드: 하이픈·TOP/BOT 표기를 정리하고 EBR85064985 → EBR850649_85
  function model(v){
    var s=String(v==null?'':v).trim().toUpperCase().replace(/[-\s]/g,'_').replace(/_?(TOP|BOT|단면)$/,'').replace(/_+$/,'');
    var m=s.match(/^(EBR\d{6})(\d{2})$/);return m?m[1]+'_'+m[2]:s;
  }

  /* CAPA 조회: rows = mfg_prod_capa. 조립은 인원별 실측, 없으면 가까운 인원의 값을 인원 비율로 추정 */
  function capaIndex(rows){
    var m={};rows.forEach(function(r){var k=r.process+'|'+r.model_code;(m[k]=m[k]||{})[r.men]={sec:r.sec==null?null:+r.sec,chg:r.change_min==null?null:+r.change_min};});
    return {
      get:function(p,md,men){                                   // {hour:시간당 수량, est:추정 여부} 또는 null
        var e=m[p+'|'+md];if(!e)return null;
        if(p!=='조립')return e[0]&&e[0].sec?{hour:3600/e[0].sec,est:false}:null;
        if(e[men]&&e[men].sec)return {hour:3600/e[men].sec,est:false};
        var best=null;Object.keys(e).forEach(function(k){k=+k;if(k>0&&e[k].sec&&(best===null||Math.abs(k-men)<Math.abs(best-men)))best=k;});
        return best&&men>0?{hour:3600/e[best].sec*men/best,est:true}:null;
      },
      chg:function(p,md){var e=m[p+'|'+md];return e&&e[0]&&e[0].chg?e[0].chg/60:0;}   // 모델 교체(시간)
    };
  }

  function needQty(p){return Math.max(0,(p.ems_qty==null?+p.lg_qty:+p.ems_qty)-(+p.fg_stock||0));}
  function asmDue(p,lead,hol){return back(plus(p.lg_date,-lead),hol);}

  /* o: plans(취소 제외), done{plan_id:{공정:양품}}, kept[{plan_id,process,work_date,qty,good}] (오늘 실적이 들어간 확정 작업),
        start, hol(Set), capa(capaIndex), men, max(하루 시간), asmLead, smtLead */
  function schedule(o){
    var plans=o.plans,hol=o.hol;
    var last=o.start;plans.forEach(function(p){if(p.lg_date>last)last=p.lg_date;if(p.fix_date&&p.fix_date>last)last=p.fix_date;});
    var n=Math.min(420,Math.max(20,Math.ceil(gap(last,o.start)*5/7)+45));
    var DAY=workdays(o.start,n,hol),B=[],L={};
    PS.forEach(function(p){L[p]=DAY.map(function(){return {h:0,m:{}};});});
    var idx=function(s){var k=-1;for(var i=0;i<DAY.length&&DAY[i]<=s;i++)k=i;return k;};
    var rate=function(p,md){var c=o.capa.get(p,md,o.men);return c?c.hour:0;};
    var use=function(p,d,md,q){var x=L[p][d],r=rate(p,md);if(!r)return;if(!x.m[md]){x.m[md]=1;x.h+=o.capa.chg(p,md);}x.h+=q/r;};
    var room=function(p,d,md){var x=L[p][d],r=rate(p,md);if(!r)return Infinity;return Math.max(0,Math.floor((o.max-x.h-(x.m[md]?0:o.capa.chg(p,md)))*r+1e-6));};
    var put=function(p,d,pl,q){var e=B.find(function(b){return b.p===p&&b.d===d&&b.plan===pl.id;});if(e)e.q+=q;else B.push({p:p,d:d,date:DAY[d],plan:pl.id,model:pl.model_code,q:q});use(p,d,pl.model_code,q);};
    (o.kept||[]).forEach(function(k){var pl=plans.find(function(x){return x.id===k.plan_id;}),d=DAY.indexOf(k.work_date);if(pl&&d>=0)use(k.process,d,pl.model_code,k.qty);});
    var got=function(id,p){
      var g=((o.done||{})[id]||{})[p]||0;
      (o.kept||[]).forEach(function(k){if(k.plan_id===id&&k.process===p)g+=Math.max(0,k.qty-k.good);});     // 오늘 진행 중인 작업은 계획 수량만큼 끝나는 것으로 봄
      return g;
    };
    // 앞 공정에서 넘어온 수량을 넘지 않게: lag 0 = 같은 날 가능(TOP→BOT), 1 = 다음 날부터(BOT→조립)
    var place=function(p,pl,q,want,prev,lag,hard){
      var inn=null,base=0;
      if(prev){base=got(pl.id,prev)-got(pl.id,p);inn=DAY.map(function(){return 0;});B.forEach(function(b){if(b.plan===pl.id&&b.p===prev)inn[b.d]+=b.q;});}
      var out=DAY.map(function(){return 0;});
      var gate=function(d){
        if(!inn)return Infinity;var ci=base,co=0,mn=Infinity;
        for(var e=0;e<DAY.length;e++){if(e-lag>=0)ci+=inn[e-lag];co+=out[e];if(e>=d)mn=Math.min(mn,ci-co);}
        return Math.max(0,mn);
      };
      var go=function(d){
        var k=Math.min(q,hard?Infinity:room(p,d,pl.model_code),hard?Infinity:gate(d));
        if(k>0&&(k>=20||k===q)){put(p,d,pl,k);out[d]+=k;q-=k;}
      };
      var w=Math.min(Math.max(0,want),DAY.length-1),d;
      if(hard){go(w);return q;}
      for(d=w;d>=0&&q>0;d--)go(d);
      for(d=w+1;d<DAY.length&&q>0;d++)go(d);
      return q;
    };
    var R={};
    var list=plans.map(function(p){
      var due=asmDue(p,o.asmLead,hol),need=needQty(p),fix=p.fix_date?back(p.fix_date,hol):null;
      return {p:p,need:need,due:due,dueI:idx(due),fixI:fix?Math.max(0,idx(fix)):-1,rem:PS.map(function(s){return Math.max(0,need-got(p.id,s));})};
    });
    var run=function(x){
      var hard=x.fixI>=0,a=hard?x.fixI:x.dueI,w=a-o.smtLead,left=[0,0,0];
      // 같은 모델은 이틀 안쪽이면 앞 작업과 묶어 모델 교체를 줄임
      if(!hard&&w>0&&x.rem[1]>0){
        var s=B.find(function(b){return b.p==='SMT BOT'&&b.model===x.p.model_code&&b.d<=w&&w-b.d<=2&&room('SMT BOT',b.d,x.p.model_code)>=x.rem[1];});
        if(s)w=s.d;
      }
      if(x.rem[0])left[0]=place(PS[0],x.p,x.rem[0],w,null,0,hard);
      if(x.rem[1])left[1]=place(PS[1],x.p,x.rem[1],w,PS[0],0,hard);
      if(x.rem[2])left[2]=place(PS[2],x.p,x.rem[2],a,PS[1],1,hard);
      var span=function(p){var f=null,l=null;B.forEach(function(b){if(b.plan===x.p.id&&b.p===p){if(f===null||b.d<f)f=b.d;if(l===null||b.d>l)l=b.d;}});return f===null?null:[DAY[f],DAY[l]];};
      R[x.p.id]={need:x.need,due:x.due,rem:x.rem,left:left,top:span(PS[0]),bot:span(PS[1]),asm:span(PS[2]),
        done:x.rem[2]===0,nocapa:PS.filter(function(p,i){return x.rem[i]>0&&!rate(p,x.p.model_code);}),
        est:x.rem[2]>0&&(o.capa.get('조립',x.p.model_code,o.men)||{}).est===true,
        inTime:x.need-x.rem[2]+B.filter(function(b){return b.plan===x.p.id&&b.p==='조립'&&b.date<=x.due;}).reduce(function(s,b){return s+b.q;},0)};
    };
    var ord=function(a,b){return a.p.lg_date<b.p.lg_date?-1:a.p.lg_date>b.p.lg_date?1:b.need-a.need||a.p.id-b.p.id;};
    list.filter(function(x){return x.fixI>=0;}).sort(ord).forEach(run);
    list.filter(function(x){return x.fixI<0;}).sort(ord).forEach(run);
    B.sort(function(a,b){return a.d-b.d||PS.indexOf(a.p)-PS.indexOf(b.p)||(a.model<b.model?-1:a.model>b.model?1:a.plan-b.plan);});
    return {days:DAY,jobs:B,load:L,plan:R};
  }

  // 실적 한 줄의 가동시간(분). 종료가 시작보다 빠르면 다음 날로 봄
  function mins(t1){if(!t1)return null;var a=String(t1).split(':');return +a[0]*60+ +a[1];}
  function runMin(r){
    var a=mins(r.start_time),b=mins(r.end_time);if(a===null||b===null)return null;
    var m=b-a;if(m<0)m+=1440;return m-(+r.rest_min||0)-(+r.down_min||0);
  }
  root.MfgCalc={PS:PS,plus:plus,gap:gap,isOff:isOff,back:back,workdays:workdays,model:model,capaIndex:capaIndex,needQty:needQty,asmDue:asmDue,schedule:schedule,runMin:runMin};
})(typeof window!=='undefined'?window:globalThis);
