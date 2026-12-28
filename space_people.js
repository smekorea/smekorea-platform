/* 라인 렌더링 작업자 (2026-12-27) — space_render.js 에서 사용. 사람 모양과 서서 일하는 자세. 단위 m, 사람은 +z 를 봄
   실제 직원이 아닌 단순한 인물. 작업복 색은 MT 에서 바꿈. 움직이는 시안 코드는 프로젝트 문서에 보관 */
(function(){
  const V=(x,y,z)=>new THREE.Vector3(x,y,z), DN=V(0,-1,0);
  const mk=(c,r)=>new THREE.MeshStandardMaterial({color:new THREE.Color(c).convertSRGBToLinear(),roughness:r==null?.8:r,metalness:0,envMapIntensity:.35});
  const MT={smock:mk('#A9CBE6'),smock2:mk('#8FB6D6'),pants:mk('#26364F'),shoe:mk('#E9ECEF',.6),sole:mk('#3a4048'),skin:mk('#E6B898',.65),hair:mk('#1f1a18',.7),cap:mk('#1B3A6B'),white:mk('#F5F7F9'),pcb:mk('#0E7A4B',.5),chip:mk('#1c1f24',.45),gold:mk('#D9B65A',.4),bin:mk('#2F6DB5',.6),glove:mk('#F0F2F4',.85),eye:mk('#1d1d20',.4)};
  const mesh=(g,m,p)=>{const q=new THREE.Mesh(g,m);q.castShadow=q.receiveShadow=true;if(p)p.add(q);return q;};
  function limb(r1,r2,len,m){const P=[],n=7;for(let i=0;i<=n;i++){const a=Math.PI/2*i/n;P.push(new THREE.Vector2(Math.max(1e-4,r2*Math.sin(a)),-len-r2*Math.cos(a)));}for(let i=0;i<=n;i++){const a=Math.PI/2*i/n;P.push(new THREE.Vector2(Math.max(1e-4,r1*Math.cos(a)),r1*Math.sin(a)));}return mesh(new THREE.LatheGeometry(P,18),m);}
  const lathe=(a,m)=>{const c=new THREE.CatmullRomCurve3(a.map(p=>V(p[0],p[1],0))).getPoints(30).map(p=>new THREE.Vector2(Math.max(1e-4,p.x),p.y));return mesh(new THREE.LatheGeometry(c,28),m);};
  const HIP=.925,TH=.42,SH=.405,ANK=.085,UA=.285,FA=.255;
  function person(o){
    o=o||{};const R=new THREE.Group(),hips=new THREE.Group(),piv=new THREE.Group(),tor=new THREE.Group(),sk=new THREE.Group();R.add(hips);hips.add(piv,sk);piv.position.y=.07;tor.position.y=-.07;piv.add(tor);
    const b=lathe([[.0,.0],[.1,.0],[.16,.02],[.163,.07],[.158,.15],[.168,.28],[.176,.38],[.165,.455],[.12,.505],[.062,.53],[.0,.535]],MT.smock);b.scale.set(o.fem?.9:1,1,o.fem?.66:.68);tor.add(b);const b2=lathe([[.0,-.1],[.12,-.115],[.186,-.17],[.184,-.08],[.174,.03],[.166,.09],[.150,.14],[.0,.15]],MT.smock);b2.scale.z=.68;b2.scale.x=o.fem?.96:1;sk.add(b2);
    const zip=mesh(new THREE.BoxGeometry(.012,.42,.012),MT.smock2,tor);zip.position.set(0,.25,.112);
    const hem=lathe([[.178,-.182],[.19,-.178],[.19,-.15],[.18,-.145]],MT.smock2);hem.scale.z=.68;hem.scale.x=o.fem?.96:1;sk.add(hem);
    const pk=mesh(new THREE.BoxGeometry(.075,.08,.012),MT.smock2,tor);pk.position.set(-.082,.31,.108);pk.rotation.y=-.3;
    const bd=mesh(new THREE.BoxGeometry(.05,.066,.006),MT.white,tor);bd.position.set(.08,.33,.114);bd.rotation.y=.3;
    const col=mesh(new THREE.TorusGeometry(.062,.017,10,24),MT.smock2,tor);col.rotation.x=Math.PI/2;col.position.y=.528;
    const neck=mesh(new THREE.CylinderGeometry(.05,.054,.1,18),MT.skin,tor);neck.position.y=.565;
    const head=new THREE.Group();head.position.y=.6;tor.add(head);
    const f=mesh(new THREE.SphereGeometry(.1,28,22),MT.skin,head);f.scale.set(.86,1.14,.96);f.position.set(0,.1,.012);
    const no=mesh(new THREE.SphereGeometry(.013,10,8),MT.skin,head);no.position.set(0,.085,.108);
    for(const s of[-1,1]){const e=mesh(new THREE.SphereGeometry(.0085,10,8),MT.eye,head);e.position.set(s*.033,.108,.1);const a=mesh(new THREE.SphereGeometry(.02,10,8),MT.skin,head);a.scale.set(.5,1.2,.8);a.position.set(s*.087,.095,.0);}
    const hr=mesh(new THREE.SphereGeometry(.104,24,18),MT.hair,head);hr.scale.set(.9,1.06,.93);hr.position.set(0,.112,-.012);
    if(o.fem){   // 여성: 뒷머리 + 묶은 머리(말총·쪽 번갈아)
      const bk=mesh(new THREE.SphereGeometry(.1,22,16),MT.hair,head);bk.scale.set(.86,.95,.62);bk.position.set(0,.045,-.042);
      for(const q of[-1,1]){const sd=mesh(new THREE.SphereGeometry(.03,12,10),MT.hair,head);sd.scale.set(.5,1.9,.9);sd.position.set(q*.083,.075,.022);}
      if(o.tail){const kn=mesh(new THREE.SphereGeometry(.026,12,10),MT.cap,head);kn.position.set(0,.075,-.112);const tl=limb(.036,.016,.17,MT.hair);tl.scale.set(1.15,1,.8);tl.position.set(0,.065,-.132);tl.rotation.x=.16;head.add(tl);}
      else{const bun=mesh(new THREE.SphereGeometry(.046,16,12),MT.hair,head);bun.scale.set(1.1,1.05,.9);bun.position.set(0,.055,-.122);}}
    const cap=mesh(new THREE.SphereGeometry(.112,28,14,0,Math.PI*2,0,Math.PI*.5),MT.cap,head);cap.scale.set(.92,.93,1);cap.position.set(0,.13,.0);
    const band=mesh(new THREE.CylinderGeometry(.1035,.1035,.026,28,1,true),MT.cap,head);band.scale.set(1,1,1.085);band.position.set(0,.126,.0);
    const vs=mesh(new THREE.CylinderGeometry(.088,.088,.009,24,1,false,-Math.PI/2,Math.PI),MT.cap,head);vs.scale.set(.95,1,.95);vs.position.set(0,.126,.085);vs.rotation.x=.17;
    const FL=[b2,hem].map(m=>({a:m.geometry.attributes.position,b:m.geometry.attributes.position.array.slice()}));let f0=0,f1=0;
    // 걸을 때 옷자락이 다리를 따라 벌어짐 (허리는 그대로)
    const flare=(k,s)=>{if(Math.abs(k-f0)+Math.abs(s-f1)<.004)return;f0=k;f1=s;FL.forEach(o=>{const A=o.a.array,B=o.b;for(let i=0;i<A.length;i+=3){const w=Math.max(0,Math.min(1,(.08-B[i+1])/.25));A[i+2]=B[i+2]*(1+k*w)+s*w/.68;}o.a.needsUpdate=true;});};
    const A={},Lg={};
    for(const s of[-1,1]){
      const u=limb(.056,.044,UA,MT.smock),w=limb(.045,.035,FA-.03,MT.smock);tor.add(u,w);const cf=mesh(new THREE.CylinderGeometry(.0375,.0375,.024,16),MT.smock2,w);cf.position.y=-FA+.02;
      const hd=new THREE.Group();hd.position.y=-FA;w.add(hd);const pm=mesh(new THREE.SphereGeometry(.036,14,12),MT.glove,hd);pm.scale.set(.95,1.25,.62);pm.position.y=-.035;const fg=limb(.022,.014,.045,MT.glove);fg.scale.set(1.35,1,.75);fg.position.y=-.062;hd.add(fg);const th=limb(.012,.01,.03,MT.glove);th.position.set(-s*.024,-.03,.012);th.rotation.z=-s*.6;hd.add(th);
      A[s]={u,w,s:V(s*(o.fem?.16:.178),.425,0)};
      const th1=limb(.072,.057,TH,MT.pants),k=limb(.06,.043,SH-.03,MT.pants),ft=new THREE.Group();R.add(k,ft);
      const sh=mesh(new THREE.SphereGeometry(.05,18,14),MT.shoe,ft);sh.scale.set(.95,.8,2.45);sh.position.set(0,-.035,.05);const so=mesh(new THREE.SphereGeometry(.05,18,10),MT.sole,ft);so.scale.set(.98,.26,2.5);so.position.set(0,-.069,.05);
      Lg[s]={t:th1,k,ft,h:V(s*.082,-.04,0)};R.add(th1);
    }
    const S=o.h||1;R.scale.setScalar(S);
    const q=new THREE.Quaternion(),v=V(),d=V(),pl=V(),e=V(),iv=new THREE.Matrix4();
    function ik(a,T,l1,l2,pole,m1,m2){d.copy(T).sub(a);let L=d.length();const mx=(l1+l2)*.998;if(L>mx){d.multiplyScalar(mx/L);L=mx;}const n=d.clone().normalize(),x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x));pl.copy(pole).addScaledVector(n,-pole.dot(n)).normalize();e.copy(a).addScaledVector(n,x).addScaledVector(pl,h);
      m1.position.copy(a);m1.quaternion.setFromUnitVectors(DN,v.copy(e).sub(a).normalize());m2.position.copy(e);m2.quaternion.setFromUnitVectors(DN,v.copy(a).add(d).sub(e).normalize());return a.clone().add(d);}
    // 자세: hip 높이·좌우, lean 앞으로 숙임, turn 몸 돌림, hy·hx 고개, hand{±1}(R 기준), foot{±1}=[x,y,z,pitch]
    R.pose=p=>{
      hips.position.set(p.sx||0,HIP+(p.dy||0),p.sz||0);piv.rotation.set(p.lean||0,p.turn||0,p.roll||0,'YXZ');{const fz=Math.max(0,p.foot[1][2],p.foot[-1][2]),bz=Math.min(0,p.foot[1][2],p.foot[-1][2]);flare((fz-bz)*.95,(fz+bz)*.16+(p.foot[1][1]+p.foot[-1][1])*.2);}head.rotation.set(p.hx||0,p.hy||0,0,'YXZ');
      hips.updateMatrix();piv.updateMatrix();tor.updateMatrix();iv.copy(hips.matrix).multiply(piv.matrix).multiply(tor.matrix).invert();
      for(const s of[-1,1]){const T=p.hand[s].clone().applyMatrix4(iv);ik(A[s].s,T,UA,FA,V(s*(p.el||.55),-.75,-.45),A[s].u,A[s].w);
        const f=p.foot[s],a=Lg[s].h.clone().add(hips.position),r=ik(a,V(f[0],f[1]+ANK,f[2]),TH,SH,V(s*.08,0,1),Lg[s].t,Lg[s].k);Lg[s].ft.position.copy(r);Lg[s].ft.rotation.set(f[3]||0,s*.12,0);}
    };
    return R;
  }
  const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);},lp=(a,b,k)=>a+(b-a)*k;
  // 여러 점 사이를 부드럽게 (반복). K=[[초,Vector3],…], T=주기
  function key(K,T,t){t=((t%T)+T)%T;let i=K.length-1;while(i>0&&K[i][0]>t)i--;const a=K[i],b=K[(i+1)%K.length],t1=i+1<K.length?b[0]:T+b[0];const k=sm((t-a[0])/(t1-a[0])),r=a[1].clone().lerp(b[1],k);r.y+=Math.sin(Math.PI*k)*Math.min(.05,a[1].distanceTo(b[1])*.22);return r;}
  const STILL=[.9,3.1,1.7,.2,2.7,4.1];   // 작업자마다 다른 순간의 자세
  const STAND={'-1':[-.115,0,0,0],1:[.115,0,.02,0]};
  function board(p,w,d){const g=new THREE.Group();const m=mesh(new THREE.BoxGeometry(w,.006,d),MT.pcb,g);m.position.y=.003;[[-.3,-.2,.18,.2,.02],[.25,.22,.12,.3,.03],[.3,-.25,.2,.14,.014],[-.2,.28,.24,.12,.024],[.02,0,.1,.12,.01]].forEach((c,i)=>{const q=mesh(new THREE.BoxGeometry(c[2]*w,c[4],c[3]*d),i%2?MT.white:MT.chip,g);q.position.set(c[0]*w,c[4]/2+.006,c[1]*d);});p.add(g);return g;}
  function bin(p,x,y,z){const g=new THREE.Group();for(const a of[[0,.003,0,.13,.006,.17],[-.062,.035,0,.006,.07,.17],[.062,.035,0,.006,.07,.17],[0,.035,.082,.13,.07,.006],[0,.022,-.082,.13,.044,.006]]){const m=mesh(new THREE.BoxGeometry(a[3],a[4],a[5]),MT.bin,g);m.position.set(a[0],a[1],a[2]);}const c=mesh(new THREE.BoxGeometry(.112,.024,.15),MT.gold,g);c.position.y=.02;g.position.set(x,y,z);p.add(g);}

  // 서서 조립하는 사람. edge = 작업대 앞 모서리 z, top = 작업판 높이
  function assembler(par,x,edge,top,i){
    const P=person({fem:true,tail:i%2===0,h:[.95,.97,.93,.96,.94,.98][i%6]});P.position.set(x,0,edge-.17);par.add(P);
    const k=1/P.scale.x,tz=(z)=>(z+.17)*k,ty=y=>(y)*k,px=0,s0=i%2?1:-1; // s0 = 부품 상자 쪽 (사람 기준 +x)
    const pcb=board(par,.2,.15);pcb.position.set(x,top,edge+.17);bin(par,x+s0*.31,top,edge+.17);if(i%2===0)bin(par,x-s0*.31,top,edge+.2);
    const H=(a,y,z)=>V(a*k,ty(top+y),tz(z)),b=H(s0*.285,.115,.09),c1=H(s0*.045,.085,.09),c2=H(s0*.02,.075,.13),c3=H(s0*.075,.08,.06),o=H(-s0*.095,.055,.09),o2=H(-s0*.055,.07,.11),ob=H(-s0*.28,.12,.1);
    const T=[5,6,5,7.5,6,5][i%6],ph=i*1.37;
    const M=i%2===0?[[0,b],[.45,b],[1.2,c1],[1.75,c1],[2.2,c2],[2.8,c3],[3.3,c1],[T-.8,c1]]:[[0,b],[.5,b],[1.3,c2],[1.8,c2],[2.6,b],[3.0,b],[3.8,c3],[T-.8,c1]],N=i%2===0?[[0,o],[T*.55,o],[T*.68,ob],[T*.76,ob],[T*.9,o2]]:[[0,o],[1.2,o2],[2.2,o2],[3.2,o],[T-.6,o]];
    return t0=>{const u=t0+ph,h=key(M,T,u),g=key(N,T,u),far=(h.x+g.x)/k*1.2,jit=Math.sin(u*Math.PI*2*3)*.004;h.y+=jit;
      P.pose({lean:.2+.02*Math.sin(u*Math.PI*2/T),turn:far*.35,sx:.012*Math.sin(u*Math.PI*2/T),dy:-.012,hx:.42,hy:far*.9,hand:{[s0]:h,[-s0]:g},foot:STAND});
      pcb.rotation.y=.05*Math.sin(u*Math.PI*2/T);};
  }
  // 설비 앞에 서서 조작반을 만지는 사람. y = 손 높이, two = 두 손
  function operator(par,x,z,y,two){
    const P=person({h:1.03});P.position.set(x,0,z);par.add(P);
    P.pose({lean:.1,hx:y<1.15?.36:.12,hy:-.1,hand:{'-1':V(-.12,y,.42),1:two?V(.13,y-.05,.4):V(.23,.9,.1)},foot:STAND});
  }
  // 라인에 작업자 배치 (상무님 2026-12-27: 조립라인1 6명·조립라인2 조립 3명+ICT 1명 모두 여성, SMT 라인마다 1명, 코팅라인 1명). a = buildLine 결과. 끈 공정에는 세우지 않음
  function attach(a){
    const g=new THREE.Group(),by=n=>a.tags.filter(q=>q.n[1]===n&&!q.off);
    if(/조립/.test(a.ln)){
      const W=by('조립 작업대').sort((p,q)=>p.x-q.x),X=by('열융착').concat(by('ICT 검사')).slice(0,1);
      if(W.length){const left=/2/.test(a.ln)?3:6-(a.tags.some(q=>q.n[1]==='열융착'||q.n[1]==='ICT 검사')?1:0),tot=W.reduce((s,q)=>s+q.l,0),ns=W.map(q=>Math.round(left*q.l/tot));ns[ns.length-1]+=left-ns.reduce((p,q)=>p+q,0);let i=0;
        W.forEach((q,wi)=>{const x0=q.x-q.l/2;for(let j=0;j<ns[wi];j++)assembler(g,x0+q.l*(j+.5)/ns[wi],-q.w/2,q.top,i++)(STILL[i%6]);
          const nb=Math.max(2,Math.round(q.l/1.15));for(let j=0;j<nb;j++)board(g,.2,.15).position.set(x0+q.l*(j+.5)/nb,q.top-.002,q.belt);});}
      X.forEach(q=>{const P=person({fem:true,tail:true,h:.96}),ex=a.toRight&&q.n[1]==='ICT 검사'?(a.lr?1:-1)*q.l*.42:0;P.position.set(q.x+ex,0,-q.w/2-.3);g.add(P);P.pose({lean:.13,hx:.34,dy:-.01,hand:{'-1':V(-.13,.94,.35),1:V(.13,.94,.35)},foot:STAND});});
    }else if(a.toRight&&by('인로더').length){   // 공정 이름 모양: 조립라인 외에는 인로더 앞 (상무님 2026-12-29)
      const q=by('인로더').sort((m,n)=>m.no-n.no)[0];operator(g,q.x,-q.w/2-.42,1.0,true);
    }else if(/SMT/.test(a.ln)){
      // 라인마다 다른 설비 앞에 서게 함. 그 공정을 껐으면 다음 설비로
      const S=[['칩 마운터',-.55,.45,1.28,false],['스크린 프린터',-.25,.48,1.12,true],['3D AOI 검사',-.35,.5,1.1,true]].map(c=>{const q=by(c[0]).sort((m,n)=>m.no-n.no)[0];return q&&[q.x+(a.lr?-c[1]:c[1]),-q.w/2-c[2],c[3],c[4]];}),k=/2/.test(a.ln)?1:0,c=S[k]||S.find(Boolean);
      if(c)operator(g,c[0],c[1],c[2],c[3]);
    }
    else if(/코팅/.test(a.ln)){const q=by('코팅기')[0]||by('경화 오븐')[0];if(q)operator(g,q.x+.15,-q.w/2-.48,1.15,true);}
    if(g.children.length){merge(g);a.G.add(g);}
    return a;
  }
  // 재질별로 한 덩어리로 합쳐 빠르게 그림
  function merge(G){
    G.updateMatrixWorld(true);const inv=G.matrixWorld.clone().invert(),M=new Map();
    G.traverse(q=>{if(!q.isMesh)return;const ge=q.geometry,mats=Array.isArray(q.material)?q.material:[q.material],ix=ge.index,P=ge.attributes.position,N=ge.attributes.normal,U=ge.attributes.uv,mw=inv.clone().multiply(q.matrixWorld),nm=new THREE.Matrix3().getNormalMatrix(mw),fl=mw.determinant()<0,tot=ix?ix.count:P.count;
      const gr=Array.isArray(q.material)&&ge.groups.length?ge.groups:[{start:0,count:tot,materialIndex:0}];
      gr.forEach(r=>{const m=mats[r.materialIndex]||mats[0];if(!m)return;const k=m.uuid+(q.castShadow?1:0)+(q.receiveShadow?1:0);let e=M.get(k);if(!e)M.set(k,e={m,c:q.castShadow,r:q.receiveShadow,p:[],n:[],u:[]});const v=new THREE.Vector3(),end=Math.min(tot,r.start+r.count);
        for(let i=r.start;i<end;i++){let j=i;if(fl){const o=(i-r.start)%3;j=o===1?i+1:o===2?i-1:i;}const a=ix?ix.getX(j):j;v.fromBufferAttribute(P,a).applyMatrix4(mw);e.p.push(v.x,v.y,v.z);v.fromBufferAttribute(N,a).applyMatrix3(nm).normalize();e.n.push(v.x,v.y,v.z);e.u.push(U?U.getX(a):0,U?U.getY(a):0);}});});
    G.clear();M.forEach(e=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(e.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(e.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(e.u,2));const m=new THREE.Mesh(g,e.m);m.castShadow=e.c;m.receiveShadow=e.r;G.add(m);});
  }
  window.RDPPL={attach};
})();
