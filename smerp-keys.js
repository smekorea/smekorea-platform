/* SMERP 공통 단축키 (V20261223-05, 상무님 확정)
   숫자 칸에서 「+」 → 뒤에 000 (5 + → 5,000 / 5 + + → 5,000,000). 키보드 위쪽·숫자판 모두
   대상: type="number", 또는 오른쪽 정렬된 글자 칸에 숫자만 들어 있을 때. 품번·비고·검색·전화·바코드 칸은 「+」 글자 그대로
   제외하려면 입력칸에 data-no000. 새 화면은 <head>의 smerp-ui.css 다음 줄에 연결 */
(function(){
  if(window.__smerpKeys)return;window.__smerpKeys=1;
  function kind(el){
    if(!el||el.tagName!=='INPUT'||el.readOnly||el.disabled||el.hasAttribute('data-no000'))return '';
    if(el.type==='number')return 'number';
    if(el.type!=='text')return '';
    const a=getComputedStyle(el).textAlign;if(a!=='right'&&a!=='end')return '';
    return /^\s*-?[\d,]*\.?\d*\s*$/.test(el.value)?'text':'';
  }
  document.addEventListener('keydown',function(e){
    if(e.key!=='+'||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
    const el=e.target,k=kind(el);if(!k)return;
    e.preventDefault(); // 숫자 칸에는 「+」 글자를 넣지 않음
    const v=el.value.replace(/[,\s]/g,'');
    if(!/^-?\d+$/.test(v)||/^-?0+$/.test(v))return; // 비어 있음·0·소수
    let n=v.replace(/^(-?)0+(?=\d)/,'$1')+'000';
    if(n.replace('-','').length>15)return;
    if(k==='number'&&((el.max!==''&&Number(n)>Number(el.max))||(el.min!==''&&Number(n)<Number(el.min))))return;
    if(k==='text')n=n.replace(/\B(?=(\d{3})+$)/g,',');
    if(k==='text'&&el.maxLength>0&&n.length>el.maxLength)return;
    el.select();
    // 직접 친 것과 같게 넣어야 칸을 벗어날 때 change(합계·저장)가 일어남
    if(!document.execCommand('insertText',false,n)||el.value!==n){
      const was=el.value;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n);
      el.dispatchEvent(new Event('input',{bubbles:true}));
      if(was!==n)el.addEventListener('blur',function(){el.dispatchEvent(new Event('change',{bubbles:true}));},{once:true});
    }
  },true);
})();
