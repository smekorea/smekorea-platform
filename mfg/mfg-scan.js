/* mfg-scan.js v1 (2026-12-23) — 제조 자재 바코드 읽기 (화면과 분리, 시험 가능)
   MfgScan.read([찍은 값…최대 4], BOM 줄들) → {pn,mpn,qty,lot,ser,done,many}
     lot = 박스·릴이 함께 쓰는 LOT (박스로 입고, 릴로 불출해도 같은 값) / ser = 릴 고유번호(같은 릴 두 번 등록 막기)
     done = 한 번에 품번·수량·LOT가 다 읽힘 → 기다리지 않고 등록 / many = 서로 다른 부품이 섞임 */
(function(root){
  // 한글 입력 상태로 찍힌 값을 영문으로 되돌림
  var C1='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',E1=['r','R','s','e','E','f','a','q','Q','t','T','d','w','W','c','z','x','v','g'];
  var C2='ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ',E2=['k','o','i','O','j','p','u','P','h','hk','ho','hl','y','n','nj','np','nl','b','m','ml','l'];
  var E3=['','r','R','rt','s','sw','sg','e','f','fr','fa','fq','ft','fx','fv','fg','a','q','qt','t','T','d','w','c','z','x','v','g'];
  var C3=' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  function eng(s){
    if(!/[\u3131-\u3163\uAC00-\uD7A3]/.test(s))return s;
    return s.replace(/[\u3131-\u3163\uAC00-\uD7A3]/g,function(c){
      var n=c.charCodeAt(0)-0xAC00;
      if(n>=0&&n<11172)return E1[Math.floor(n/588)]+E2[Math.floor(n%588/28)]+E3[n%28];
      var i=C1.indexOf(c);if(i>=0)return E1[i];i=C2.indexOf(c);if(i>=0)return E2[i];i=C3.indexOf(c);return i>0?E3[i]:c;
    }).toUpperCase();
  }
  var clean=function(s){return eng(String(s==null?'':s)).replace(/[\r\n\t]+/g,' ').trim().toUpperCase();};
  var num=function(s){s=String(s||'').replace(/,/g,'').replace(/(PCS|EA)$/,'');return /^\d+$/.test(s)?+s:0;};
  var isQty=function(n){return n===520||(n>=100&&n<=200000&&n%100===0);};
  var isPlace=function(s){return /^[A-Z0-9]{2,3}-[A-Z]-?\d+[A-Z]?$/.test(s)||/^PSS\d+-\d+$/.test(s);};       // 설비 위치 바코드(M1-F-14L 등)는 부품이 아님

  function find(s,bom){                       // 가장 길게 맞는 품번(짧은 품번이 다른 값에 우연히 들어가는 것을 막음)
    var best=null;
    bom.forEach(function(b){[b.lg_pn,b.maker_pn1,b.maker_pn2,b.maker_pn3].forEach(function(p){p=String(p||'').trim().toUpperCase();if(p.length<5)return;var at=s.indexOf(p);if(at>=0&&(!best||p.length>best.key.length))best={b:b,key:p,at:at};});});
    return best;
  }
  function one(s,bom){
    var o={raw:s,hit:find(s,bom),qty:0,lot:'',ser:'',form:''},a;
    if(s.indexOf('!')>=0){
      a=s.split('!').map(function(x){return x.trim();});
      var seq=a.findIndex(function(x,i){return i>0&&/^\d{3}$/.test(x);});
      if(seq>0&&a.length>=4){o.form='seq';o.ser=a[seq];o.lot=a[seq+2]||'';o.qty=num(a[seq+3]);}          // 품번!순번!메이커품번!LOT!수량 (삼영·삼화 등)
      else{var L=a.findIndex(function(x){return /^\d{3}-\d{4,5}$/.test(x);});                          // 품번!수량!LOT!릴번호 (스마트전자). 박스는 릴번호가 없음
        if(L>=0){o.form='smart';o.lot=a[L];o.ser=a[L+1]||'';o.qty=L>0?num(a[L-1]):0;}}
    }else if(s.indexOf(';')>=0){
      a=s.split(';').map(function(x){return x.trim();});
      var k=a.findIndex(function(x){return /^\d{9,11}$/.test(x);});
      if(k>=0){o.form='lite';o.lot=a[k];o.qty=num(a[k+1]);o.ser=a.find(function(x){return /^[RB]LC\d+/.test(x);})||'';}
    }else if((a=s.match(/^(\w+?)I(.+?)I(\w+?)I([\d,]+)PCS$/))&&o.hit){o.form='i';o.lot=a[3];o.qty=num(a[4]);}
    else if(o.hit){
      var rest=(s.slice(0,o.hit.at)+' '+s.slice(o.hit.at+o.hit.key.length)).replace(/\s+/g,' ').trim(),n=num(rest);
      if(isQty(n))o.qty=n;else if(rest.length>=6&&!/^[-\/A-Z]{0,6}$/.test(rest))o.lot=rest;
    }else if(isQty(num(s.replace(/^Q/,'')))&&s.replace(/^Q/,'').length<=7)o.qty=num(s.replace(/^Q/,''));
    else if(/^\d{1,4}$/.test(s)||s.length<4)o.form='';                       // 주차(2528)·한 글자 등은 버림
    else if((a=s.match(/^(\S{6,})\s+(\d{3,6})$/))){o.lot=a[1];o.qty=+a[2];}
    else if(!isPlace(s))o.lot=s.replace(/^1T(?=[A-Z0-9]{6})/,'').replace(/'$/,'');
    return o;
  }
  function read(scans,bom){
    var S=[];scans.map(clean).forEach(function(s){if(s&&S.indexOf(s)<0)S.push(s);});
    var P=S.filter(function(s){return !isPlace(s);}).map(function(s){return one(s,bom);}),hits=P.filter(function(p){return p.hit;});
    var pns=hits.map(function(p){return p.hit.b.lg_pn;}).filter(function(v,i,a){return a.indexOf(v)===i;});
    var full=P.filter(function(p){return p.hit&&p.form&&p.lot&&p.qty;})[0]||P.filter(function(p){return p.form&&p.lot;})[0];
    var pick=function(k){if(full&&full[k])return full[k];var x=hits.concat(P.filter(function(p){return !p.hit;})).filter(function(p){return p[k];})[0];return x?x[k]:'';};
    var b=hits.length?(full&&full.hit?full.hit.b:hits.slice().sort(function(x,y){return y.hit.key.length-x.hit.key.length;})[0].hit.b):null;
    if(b)P.forEach(function(p){if(!p.hit&&p.lot&&[b.maker_pn1,b.maker_pn2,b.maker_pn3].some(function(m){return m&&String(m).toUpperCase().indexOf(p.lot)>=0;}))p.lot='';});      // 메이커품번 일부를 LOT로 읽지 않게
    var q=+pick('qty')||0,moq=b?+b.moq||0:0;
    return {pn:b?b.lg_pn:'',mpn:b?b.maker_pn1||'':'',qty:q||moq,read:!!q,lot:pick('lot'),ser:pick('ser'),done:!!(b&&full&&full.hit&&full.qty&&full.lot&&pns.length===1),many:pns.length>1?pns:null,raw:S.join(' / '),only:S.length&&!P.length};
  }
  root.MfgScan={read:read,eng:eng,clean:clean};
  if(typeof module!=='undefined')module.exports=root.MfgScan;
})(typeof window!=='undefined'?window:globalThis);
