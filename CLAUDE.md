# SMERP — Claude Code 프로젝트 규칙

> 이 파일은 Claude Code가 매 대화 시작 시 자동으로 읽습니다.
> 모든 규칙은 예외 없이 적용됩니다.

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|---|---|
| 시스템명 | SMERP (SME Enterprise Resource Platform) |
| 회사 | ㈜에스엠이코리아 (SMEKOREA) |
| 플랫폼 | GitHub Pages: `smekorea.github.io/smekorea-platform/` |
| 백엔드 | Supabase PostgreSQL (project_id: `muxuhrbsbrstmrrvlupw`, region: ap-northeast-2 Seoul) |
| 프론트엔드 | Vanilla HTML / CSS / JavaScript |
| 목적 | iCount ERP 대체 + HQ·해외법인 통합 컨트롤 타워 |
| 해외법인 | GSMEIN(인도/노이다), SMECN(중국/톈진), SMEGLOBAL(태국) |

---

## 2. 🔴 절대 원칙 — 작업 흐름

```
계획 제시 → 상무님 OK 확인 → 그 다음에 실행
```

- **OK 없이 코드 생성·파일 수정·DB 조작 금지** (예외 없음)
- DB 변경(INSERT/UPDATE/DELETE/DDL)도 동일하게 계획→승인→실행
- 수정 범위는 요청된 것만 — 언급되지 않은 부분은 건드리지 않음
- 작업 전 반드시 `node --check` + div 밸런스 검증 후 납품
- **작업 완료(운영 반영) 시 SMERP 개발현황 갱신 필수** — `smerp_module`(버전·단계·진척률·날짜) + `smerp_module_log`(일자·버전·제목·내용). 새 화면이면 모듈 신규 등록(활용도 키 `log_keys` 포함). 누락 시 다른 대화에서도 소급 등록 (2026-10-20 추가)
- **버전 표기 = `V날짜-순번`** (예: `V20261117-04` = 2026-11-17 네 번째 운영 반영). 순번은 같은 날짜 안에서 01부터, 개발현황 이력(`smerp_module_log`)의 그날 마지막 순번 다음 번호. 모듈 버전·이력·컨텍스트 문서명(`SME_context_V20261117-05_additions.md`)에 동일 적용. 2026-11-16 이전 기록은 기존 `v16.xx` 그대로 둠. 개발현황 화면 제목 옆에 최근 버전 자동 표시 (2026-11-17 추가)

---

## 3. 🔴 필수 준수 — 개발 표준 (모든 신규·수정 파일 적용)

### 폰트 표준 (2026-08-11 확정)
```css
font-family: 'Noto Sans KR', sans-serif
```
- **전체 SMERP 통일** — 숫자·코드 포함 예외 없음
- 예외: `ship_lot.html`의 `.brand-badge` / `.clock` 같은 순수 장식(Share Tech Mono 허용)
- Courier New / monospace 신규 사용 **완전 금지**

### 테이블 4대 필수 표준 (④ 틀고정 2026-12-11 추가)

**① 헤더 클릭 정렬**
```javascript
// th 클릭 3단계 (2026-12-11 상무님 확정, 전 화면): 1번 내림차순 ↓ → 2번 오름차순 ↑ → 3번 원래대로(화살표 없음, 그 표의 기본 순서) → 반복
if(sortKey!==k){sortKey=k;sortAsc=false;}else if(!sortAsc)sortAsc=true;else sortKey=null;
```
```css
th.sortable { cursor: pointer; }
th.sortable:hover { background: rgba(26,86,219,.06); }
.sort-icon { margin-left: 3px; font-size: 10px; color: var(--accent); }
```

**② 세로 테두리**
```css
tbody td { border-right: 1px solid #e8edf5; }
tbody td:last-child { border-right: none; }
```

**③ 텍스트 검정**
```css
tbody td { color: #111827; }
/* 상태 배지·강조색 등 예외는 명시적으로 지정 */
```

**④ 헤더 틀고정 (2026-12-11 상무님 확정 — 리사이즈와 함께 기본)**
```css
.tbl-scroll { overflow: auto; max-height: 420px; }        /* 표를 감싸는 스크롤 영역 — 높이는 화면에 맞게 */
.tbl-scroll thead th { position: sticky; top: 0; z-index: 3; }
table { border-collapse: separate; border-spacing: 0; }   /* collapse면 sticky 헤더 경계선이 사라짐 */
```
- 스크롤되는 모든 표에 적용 (목록·집계 패널 표 포함)
- 2026-08 mfg_stock(제조모듈 v9.2)에서 처음 정했으나 이 파일에 없어 새 화면에서 빠진 적 있음(V20261210 출하불일치검토)
- 보류(상무님 확인 후 결정): 목록형 상세의 식별 열(날짜·거래처) 왼쪽 고정, 남색 스크롤바 손잡이 — 출하불일치검토 상세 목록에 시범 적용 중

### 목록 페이지 번호·줄수 선택 표준 `smerp-pager.js` (2026-12-18 상무님 확정)
- **「10개 단위」 = 하단 페이지 번호를 1~10개씩 표시하는 것. 목록을 10줄만 보여 주는 것이 아니다** (2026-12-09에 줄 수로 잘못 적용했던 사례)
- 하단: `« 처음 ‹ 1 2 … 10 › 마지막 »`, 11쪽부터 11~20
- 줄수 선택: 목록 제목·건수 옆 `줄수 [30/50/100/200/전체]`, 기본 50, 화면별로 그 PC에 저장
- 표는 가로·세로 스크롤 + 제목줄 고정이 기본, 페이지 번호는 스크롤 칸 **밖**에 두어 항상 보이게 (`fit:true`)
- 화면마다 따로 만들지 말고 `SmerpPager.size()` / `SmerpPager.render()` 사용 (사용법은 파일 맨 위 주석)

### 공통 UI 스타일 `smerp-ui.css` (2026-12-13 상무님 확정)

- **모든 화면 `<head>`에 각 화면 `<style>`보다 먼저 연결** (새 화면 필수):
  ```html
  <link rel="stylesheet" href="smerp-ui.css?v=20261213">   <!-- mfg 폴더는 ../smerp-ui.css -->
  ```
- **표 제목칸(th) = 글자 가로·세로 가운데** (화면별 설정보다 우선) — 표 본문(td, 자료 리스트)은 각 화면 기준 그대로
- **탭·버튼 = 글자 가운데** (폭이 글자보다 넓어도). 드롭다운 메뉴 항목처럼 왼쪽이 맞는 곳은 그 화면에서 `justify-content:flex-start` / `text-align:left`를 더 구체적인 선택자로 지정
- 화면 공통으로 맞출 규칙은 이 파일에 추가하고 `?v=` 를 올림

### 공통 단축키 `smerp-keys.js` (2026-12-23 상무님 확정)

- **숫자 칸에서 `+` = 뒤에 000** (5 `+` → 5,000). 모든 화면 `<head>`의 `smerp-ui.css` 다음 줄에 연결 (새 화면 필수):
  ```html
  <script src="smerp-keys.js?v=1"></script>   <!-- mfg 폴더는 ../smerp-keys.js -->
  ```
- 대상 = `type="number"` 또는 **오른쪽 정렬**된 글자 칸(숫자만 있을 때). 새 수량·단가·금액 칸은 오른쪽 정렬로 만들 것. 빼려면 `data-no000`
- 끌어서 옮기는 창은 **제목줄이 화면 위로 나가지 않게** 제한하고, 닫으면 원래 자리로 (trade.html 「창 이동」 코드 참고)

### 사용 가이드 `smerp-guide.js` (2026-12-23 상무님 확정)

- **내용이 복잡한 앱에는 가이드를 둔다.** 회색 `GUIDE` 배지 = 상단바 마지막 선택칸(법인·부서) 바로 오른쪽 + 메인 메뉴 이름 옆(자동)
  ```html
  <script src="smerp-guide.js?v=3" data-screen="화면키" defer></script>   <!-- smerp-keys.js 다음 줄 -->
  <span data-guide-slot></span>                                          <!-- 배지 자리. 가이드가 없으면 안 보임 -->
  ```
- 형식: 기본 흐름 | 이럴 때는(예외 갈림길) | 설명 한 줄 + 화면 위치. **짧게** — 단계 6개 안팎, 설명은 한 줄
- 여러 화면·부서를 거치는 업무는 **한 장 흐름도**(`steps=[{t:'map',…}]`)로 두고, 상자를 누르면 상세 가이드로 연결한다 (형식은 `smerp-guide.js` 맨 위 주석. 내용은 DB에만 두고 저장소에 올리지 않음, 2026-12-24)
- 내용은 DB `smerp_guide`(이력 `smerp_guide_log`)에 있고 파일에 넣지 않음. 저장은 함수 `guide_save` 로만, 수정 권한 = 화면키 `guide`의 수정(u)
- **화면 규칙·버튼 이름을 바꾸면 그 화면 가이드도 같은 작업에서 고친다**
- 화면 스타일과 겹치지 않게 클래스는 모두 `sg-` 로 시작

### 독립 컬럼 리사이즈 4원칙 (모든 테이블 필수 — 상세 목록뿐 아니라 집계·패널 표도)

① `initColResize` 진입 시 모든 컬럼 `offsetWidth`를 px로 고정
② `table-layout: fixed` / 테이블 너비 = 컬럼 합산 (절대 `width:100%` 금지)
③ 드래그 시 해당 컬럼만 변경, 나머지 고정, 테이블 총 너비 실시간 재계산
④ `localStorage`에 버전 키로 저장 (컬럼 수·순서 변경 시 버전 bump 필수)

```css
th { position: relative; user-select: none; }
.col-resizer { position: absolute; right: 0; top: 0; bottom: 0; width: 5px; cursor: col-resize; }
```

### 화면이동 네비게이션 표준 (2026-08-21 확정 / 2026-10-20 새창열기 동작 변경)

상단바 우측에 버튼 고정 (순서 불변): `[⧉ 새창열기] [← 뒤로] [⌂ 홈]`
```html
<button class="nav-btn nav-new" onclick="openNewWindow()" title="SMERP 메인을 새 탭으로 엽니다 (현재 화면 유지)">⧉ 새창열기</button>
<button onclick="history.back()">← 뒤로</button>
<button onclick="location.href='index.html'">⌂ 홈</button>
```
- **새창열기 = 현재 화면은 그대로 두고 SMERP 메인(`index.html`)을 새 탭으로 연다** (2026-10-20 확정, 전 화면 통일)
  ```javascript
  function openNewWindow(){
    const w = window.open('index.html', '_blank');
    if(!w) alert('팝업이 차단되어 새 탭을 열 수 없습니다.\n주소창의 팝업 차단 아이콘에서 허용해주세요.');
  }
  ```
  - 예전 방식(같은 화면을 새 탭에 복제 / 현재 화면을 새 탭으로 빼고 원래 탭은 홈) 폐지. `openInNewWindow()`도 같은 동작
  - 예외 아님: `po_master`의 패널 내부 「새 탭에서 열기」(`openPanelNewWindow`)는 선택 PO를 여는 별도 기능으로 유지
- 다국어 파일: `← 返回` / `← Back`, `⌂ 首页` / `⌂ Home`
- 기존 `← 홈으로` / `← 메인으로` / `← MAIN` 등 혼재 형태는 수정 시 통일

### 삭제 확인 문구 표준 (2026-10-08 확정)

데이터를 지우는 모든 버튼(행 삭제·수정창 삭제·표기 ×·매핑 해제·숨김 처리 삭제 포함)은 **반드시 확인 후 실행**. 문구는 한 줄 고정:
```javascript
if(!confirm('정말 삭제하시겠습니까?')) return;
```
- 대상 이름·부가설명을 붙이지 않음 (화면마다 문구 통일)
- 엑셀 업로드의 "기존 전체 삭제" 등 **등록 확인창**은 대상 아님
- 적용 완료: `admin_log.html`, `directive.html` / 나머지 화면은 **수정할 때 함께 적용**
- **예외 (2026-11-21 상무님 결정)**: `workflow.html` 왼쪽 **개인메모** 삭제(선택 시 아래 줄 「삭제」·「⋯」 메뉴·완료 건 삭제)는 확인창 없이 바로 삭제. 메모 모드 **날짜메모** 삭제도 확인창 없음(V20261121-04). **팀별공유메모**·할 일 탭 삭제는 확인창 유지. 왼쪽 메모(개인·팀) **완료**도 확인창 없음(할 일 탭 완료는 유지)
- **예외 (2026-11-30 상무님 결정)**: `workflow.html` 도시락 **손님 도시락 취소**(신청 팝업·내 내역)는 확인창 없이 바로 취소(V20261130-17)

### 다국어 표준 (2026-11-18 확정 / 2026-11-19 사전 DB 이전 — 공용 엔진 `i18n.js` + 공용 사전 DB `smerp_dict`)

새 기능·화면을 만들거나 기존 화면을 고칠 때 **번역까지 한 작업으로 끝낸다**.
1. **새 화면**: `<head>`의 `<meta charset>` 바로 다음에 `<script src="i18n.js?v=현재버전"></script>` 추가 (mfg 폴더는 `../i18n.js`). 제조(`mfg_*`)·경영분석(`hq_analysis`)은 적용 제외
2. **새 한국어 문구**(버튼·라벨·안내문·alert/confirm·placeholder·title)는 **DB `smerp_dict`에 INSERT** (`ko`,`en`,`zh`, `kind='화면문구'`, `origin='개발'`, `created_by/updated_by='개발'`, `on conflict (ko) do nothing`) — 원문은 화면에 보이는 그대로(앞뒤 기호·이모지 제외), 숫자·이름이 들어가는 자리는 `{}`
   - 화면에서도 수정 가능: 커뮤니케이션 > **SMERP 사전**(`smerp_dict.html`, 전원 수정·이력 `smerp_dict_log`·되돌리기)
   - `i18n-dict.js`는 2026-11-19 기준 **비상용(DB·캐시 모두 안 될 때만)** — 더 이상 수정하지 않음
3. 사전을 고쳐도 캐시 버전을 올릴 필요 없음 — DB 트리거가 `smerp_dict_meta.ver`를 올리고 엔진이 30초 안에 확인해 갱신. **`i18n.js` 엔진 코드를 고칠 때만** `VER`와 각 화면 `i18n.js?v=` 를 올림
4. **DB 저장값은 번역하지 않음** — 화면 표시만 엔진이 바꿈. value 없는 `<option>`도 엔진이 원문을 value로 고정하므로 코드에서 한국어 값 비교는 그대로 동작
5. 화면 글자(`textContent`)를 읽어 로직에 쓰지 말 것. 꼭 필요하면 `SMERP_I18N.orig(el)`로 번역 전 원문을 읽음
6. 번역하면 안 되는 영역(엑셀 시트명·양식 코드 등)은 `class="no-i18n"` 또는 `translate="no"`
7. 사전에 없어 한국어로 남은 문구는 en/zh 사용 중 자동으로 `i18n_missing` 테이블에 모임(`status` new→added/ignore). **작업 시작 시 `status='new'` 건을 확인해 `smerp_dict`에 추가하고 `added`로, 이름·데이터는 `ignore`로 정리** (SMERP 사전 화면 「누락 문구」 탭에서 직원도 처리)
8. 개발현황 이력(`smerp_module_log`) 내용에 「사전 추가 N개」 기록
- 전역 `t()`는 만들지 않음 (workflow 자체 `t()`와 충돌) — 엔진 API는 `window.SMERP_I18N`

---

## 4. Supabase 패턴

### 신규 테이블 생성 필수 (2026-12-21 변경 — 로그인한 사람만 접근)
```sql
ALTER TABLE new_table ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON new_table FROM anon;              -- 기본 설정이 anon에도 권한을 주므로 반드시 회수 (시퀀스도 같이)
GRANT ALL ON new_table TO authenticated;
CREATE POLICY smerp_hq ON new_table FOR ALL TO authenticated USING ((select smerp_hq())) WITH CHECK ((select smerp_hq()));  -- 본사 로그인 전체
```
- 해외법인도 쓰는 표는 자기 법인 자료만 보이게 정책을 따로 추가
- **RLS를 끄거나 `anon`에 권한을 주지 않는다** (2026-11-23 전체 차단 이후, 예전 규칙대로 만든 표 20개가 로그인 없이 열려 있어 2026-12-21 차단)
- 만든 뒤 확인: anon은 막히고, 본사 직원 로그인은 읽기·저장이 되는지

### 페이지네이션 (1,000행 제한 우회)
```javascript
let page = 0, all = [];
while (true) {
  const { data } = await supabase.from('table')
    .select('*').range(page * 1000, (page + 1) * 1000 - 1);
  if (!data || data.length === 0) break;
  all = all.concat(data);
  if (data.length < 1000) break;
  page++;
}
```

### 기타 패턴
- 건수만 조회: `count: 'exact', head: true`
- 타임스탬프: 항상 `new Date().toISOString()` (UTC 저장, 브라우저가 KST 변환)
- 대량 DELETE: 배치 ID 기반 반복 (REST API 단일 쿼리 불가)
- Migration 이름: snake_case 서술형 문자열

---

## 5. JS 안전 패턴

```javascript
// ❌ 절대 금지 — 전역 번역함수 t() 와 충돌
let t = someValue;

// ✅ 다른 이름 사용
let tmpVal = someValue;
```

```javascript
// ✅ template literal 내 </script> 이스케이프 필수
`<\/script>`
```

### 납품 전 검증 (필수)
```bash
# 1. script 블록 추출
python3 -c "
import re, sys
s=open('file.html',encoding='utf-8').read()
js=''.join(re.findall(r'<script(?![^>]*src=)[^>]*>(.*?)<\/script>',s,re.S))
open('chk.js','w',encoding='utf-8').write(js)
print('div open', len(re.findall(r'<div\b',s)), 'close', len(re.findall(r'<\/div>',s)))
"

# 2. 문법 검증
node --check chk.js

# 3. 잔여물 확인 (필요시)
grep -n "Courier\|monospace" file.html
```

### Regex 규칙
- 단일행 패턴: `[^\n]*` 사용 (`.` + DOTALL 금지 — 대형 코드블록 소실 위험)

---

## 6. 주요 파일 목록

| 파일 | 설명 |
|---|---|
| `index.html` | 메인 허브 (로그인·메뉴) |
| `shipment.html` | 출하관리 |
| `ship_lot.html` | 바코드 LOT 관리 |
| `po_hub.html` | PO 허브 (법인별 분기) |
| `po_gsmein.html` | GSMEIN PO |
| `po_smecn.html` | SMECN PO |
| `po_master.html` | 본사 HQ PO |
| `po_monitor.html` | PO 모니터 |
| `hq_analysis.html` | HQ 공급분석 |
| `admin_log.html` | 관리자 설정 (11탭) |
| `workflow.html` | 업무 워크플로우 (23명 운영 중 — 수정 주의) |
| `mfg_admin.html` | 제조 관리 |
| `mfg_lot.html` | 제조 LOT |
| `mfg_stock.html` | 제조 재고 |
| `mfg_production.html` | 생산관리 |
| `kpi_shipping.html` | KPI 출하관리 |
| `import.html` | 수입통관 (개발 예정) |
| `psi.html` | PSI 관리 (1단계: 구매영업2팀 스마트전자 발주 대비, 조회) |
| `smerp-guide.js` | 사용 가이드 창·GUIDE 배지 (전 화면 공통) |
| `smerp_dict.html` | SMERP 사전 (한·영·중, 화면 번역 사전·업무 용어) |

---

## 7. 인증 정보

| 항목 | 값 |
|---|---|
| 로그인 | 개인 계정 (공통·관리자 비밀번호는 2026-11-23 폐지) |
| 담당자 (상무) empId | `2` (박정용) |

---

## 8. 주요 Supabase 테이블

`purchase_data` / `sales_data` (+ `_v` 뷰, `brand_std`) / `stock_inventory` /
`po_data` / `shipment_po` / `ship_schedule` / `ship_lot_item` / `ship_lot_log` /
`ship_lot_item_lot` / `maker_pn_master` / `maker_pn_lgpn_map` / `maker_pn_itemcode_map` /
`employees` / `partners` / `export_customers` / `maker_alias` / `brand_stock_rule` /
`work_diary` / `work_diary_confirm` / `cal_todos` / `mfg_*` / `kpi_time_setting` /
`extra_time_reason_master` / `customer_extra_time_rule` / `po_history` /
`lot_force_reason_master` / `extra_category` / `smerp_request` / `i18n_missing` /
`smerp_dict` / `smerp_dict_log` / `smerp_dict_meta` / `smerp_guide` / `smerp_guide_log`

---

## 9. 컨텍스트 문서 (docs 폴더)

> ⚠️ **(2026-10-20) 최신 문서는 claude.ai 프로젝트 「SMERP통합 시스템」에 있다.**
> 아래 docs 폴더 파일은 2026-08-23 기준 사본(SME_context v15.45 / WorkFlow v1.14 / 제조모듈 v9.4)이며 이후 갱신하지 않았다.
> 이력·설계 확인과 문서 갱신은 프로젝트 문서(예: `claude/SME_context_v15_82_20261014.md` — 내용 v15.83)로 한다.

| 파일 | 내용 |
|---|---|
| `docs/SME_컨텍스트_최신.md` | 전체 개발 이력·설계 결정 사항 |
| `docs/SME_WorkFlow_설계구조_최신.md` | WorkFlow 모듈 설계 |
| `docs/SME_제조모듈_설계구조_최신.md` | 제조 모듈 설계 |

**문서 관리 원칙**: 추가만 가능, 삭제 금지. 줄 수 감소 불허.

---

## 10. 핵심 비즈니스 로직 메모

### PO 출하 차감 (ETD 순차)
1. DB 수정 없음 — 화면에서 재계산
2. ETD 오름차순 → 동일 ETD 내 qty 내림차순 정렬
3. `if((po.order_date||'') > date) continue` — 출하일보다 늦은 PO는 차감 제외
4. 그룹핑 키: `entity + maker_pn` (qty 포함 필수)

### 공급유형 정규화
```javascript
// 'LG사급' / 'LG 사급' → 모두 'LG사급' 그룹
normalizeSupplyKey(type)
```

### Excel 날짜 처리
```javascript
// 숫자 시리얼 감지 → YYYY-MM-DD 변환
excelDateToStr(val)
```

### 바코드 스캔 타이머 (제조)
```javascript
// 3초 버퍼 후 일괄 처리 (멀티라인 릴 바코드 대응)
let scanBuffer = [], scanTimer = null;
```

---

## 11. 금지사항 요약

| 금지 | 이유 |
|---|---|
| `width: 100%` on table | 리사이즈 표준 위반 |
| 틀고정 없는 스크롤 표 | 테이블 4대 표준 ④ 위반 |
| `Courier New` / `monospace` 신규 사용 | 폰트 표준 위반 |
| 지역변수 `t` | 전역 번역함수 충돌 |
| DOTALL regex `.*?` + s flag | 대형 코드블록 소실 사고 |
| 새 표에 `anon` 권한 부여 / RLS 끄기 | 로그인 없이 자료가 열림 |
| 비밀번호·회사 자료를 저장소 파일에 넣기 | 공개 저장소라 누구나 볼 수 있음 |
| `node --check` 생략 납품 | JS 오류 배포 위험 |
| OK 전 코드 생성 | 작업 흐름 위반 |
| 확인창 없는 삭제 버튼 | 실수 삭제 방지 — `confirm('정말 삭제하시겠습니까?')` 필수 |
| 새 문구를 사전 없이 배포 | 해외법인 화면에 한국어 노출 — DB `smerp_dict` 추가 필수 |
