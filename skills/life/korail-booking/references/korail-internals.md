# 코레일 웹 내부 구조 (2026-12 기준)

스크립트가 깨졌거나 처음 보는 코드값이 나왔을 때 읽는다.

## 페이지
- 메인 `https://www.korail.com/ticket/main` — 진입 시 공지 팝업("창닫기"). 출발역·도착역·날짜·인원 입력칸은 `#labelstart`, `#labelend`, `#labelday`, `#labelple`(readonly). 그 위를 버튼이 덮고 있어 입력칸을 직접 클릭하면 "intercepts pointer events" 오류 → 중심점의 최상단 요소를 클릭한다.
- 역 선택 레이어: `input[name=searchTxt]`에 역 이름 입력 → 결과 `<a>` 텍스트가 역 이름과 같다.
- 날짜 달력은 클릭이 까다롭다. 열차목록에서 "이전날"/"다음날"로 옮기고 응답의 `txtGoAbrdDt`로 맞았는지 확인한다.
- 열차목록 `https://www.korail.com/ticket/search/list` — 새로고침하면 마지막 조회 조건으로 다시 조회된다(같은 탭 기준). 새 탭에서 이 URL을 바로 열면 조건이 없어 빈 화면.
  - 행: `li.tckList`, 열차번호 `.num`, 시간 `h3` "풍기(15:00) → 청량리(17:06)"
  - 좌석칸: 행 안 `.price_box` 2개. 0=일반실, 1=특실/우등실. 상태 클래스 예: `gen`, `spe`, `sold_out`, `sold_out_soon`(매진임박, 예약 가능), `wait`(예약대기), `yms_wait`(입석+좌석 예약대기). 매진이면 `gen` 없이 `sold_out`만 붙는다.
  - 칸을 누르면 아래 고정 바에 `button.reservbtn`: "예매", "예약대기신청", "입석+좌석 예매"(`btn-disabled`일 수 있음).
  - 일부 열차는 칸을 누를 때 안내 레이어(예: "서울역까지 운행하는 열차입니다")가 뜬다 → "확인".
- 예매 성공 → `/ticket/reservation/detail` + "환불(반환) 위약금 안내" 레이어("확인"). 실패 시 목록에 남고 "안내 메시지 잔여석없음".
- 예약목록 `/ticket/reservation/list` — 항목 텍스트(공백 정규화): `ITX-마음 1614 2026년12월11일(금) 풍기 → 청량리 (15:00 ~ 17:06) 결제기한: 2026. 12. 10. 10:51 예약취소 예약변경 결제/발권`. 결제기한이 지나면 자동 삭제.
- 발권(결제 완료) 목록 `/ticket/myticket/list` — 호차·좌석번호·승차권 번호.
- 예약 취소: 예약목록의 "예약취소" → "예약을 취소 하시겠습니까?" "확인" → "예약이 취소되었습니다."
- 예약대기 신청 레이어 "예약대기 신청": `#phoneNumberNo1..3`(등록 번호 자동 입력), `#agreePersonnelInfoChecked`, `#specialSeatChecked`, 버튼 "취소"/"대기신청". **이 레이어의 "대기신청"을 누르면 즉시 신청된다.** 레이어를 닫을 때는 레이어 안의 "취소" 버튼을 정확히 눌렀는지 확인할 것(전역 `text=취소` 같은 선택자는 다른 요소를 누를 수 있다).

## 조회 API
- 요청: `POST https://www.korail.com/web_s/<DynaPath 암호화 경로>?wl_=<일회용 토큰>` (FormData). 평문 필드 예:
  `txtGoStart=풍기, txtGoEnd=청량리, txtGoStartCode=0097, txtGoEndCode=0090, txtGoAbrdDt=20261211, txtGoHour=000000, txtPsgFlg_1=1(어른 수), txtSeatAttCd_4=015, txtMenuId=11, nfKey=<netfunnel>, Device=BH, Version=999999999`
- 앞뒤로 `/classes/com.korail.mobile.schedule.clearRunDt`, `.runDt`(운행 달력), netfunnel `nf.letskorail.com/ts.wseq` 호출이 있다.
- 응답(평문 JSON): `h_msg_cd`(정상 `IRG000000`), `trn_infos.trn_info[]`. 열차별 주요 필드:

| 필드 | 의미 |
|---|---|
| `h_trn_no`, `h_trn_clsf_nm` | 열차번호, 종류("ITX-마음") |
| `h_dpt_dt`, `h_dpt_tm`(HHMMSS), `h_dpt_tm_qb`(HH:MM), `h_arv_tm_qb` | 출발일·시각 |
| `h_dpt_rs_stn_nm`, `h_arv_rs_stn_nm` | 출발·도착역 |
| `h_gen_rsv_cd` / `h_gen_rsv_nm` | 일반실: `11`=가능("좌석많음"/"매진임박"), `13`=매진 |
| `h_spe_rsv_cd` / `h_spe_rsv_nm` | 특실: `11`=가능, `13`=매진, `00`=특실 없음 |
| `h_rsv_psb_flg` | 예약 가능 `Y`/`N` |
| `h_wait_rsv_flg` | 예약대기: `9`=신청 가능(화면 확인 필수, `yms_wait`일 수 있음), `-1`/`-2`/`0`=불가 |
| `h_rsv_wait_ps_cnt` | 대기 인원 관련 값 |

## DynaPath / 분석 메모
- `https://cdn.korail.com/dyna/dp.helper.js`, `https://www.korail.com/dynaPath.do` — obfuscator.io 스타일 난독화. URL 경로를 암호화해 XHR을 보낸다. rea `analyze_javascript_application`으로 정적 분석했으나 경로 생성 로직은 복원되지 않았다.
- ego lite는 외부 CDP 포트를 열지 않아 rea의 브라우저 연결 도구(`list_browser_targets` 등)는 못 쓴다. 대신 `page.cdp("Page.addScriptToEvaluateOnNewDocument")`로 `korail-hook.js`를 주입해 응답을 읽는다. 이 주입은 해당 nodejs 프로세스(CDP 세션)가 살아 있는 동안만 유효하다.
- 화면 번들: `/bundle/PageTicketInquire.bundle.*.js`(조회 화면 React 번들).

## 겪은 문제
- `sold_out_soon` 부분 일치로 빈자리를 매진으로 오판 → 클래스 토큰 비교로 수정.
- 감시를 재시작할 때 이전 ego 스크립트가 계속 돌아 두 개가 동시에 돌았다 → `.lock` RUN_ID.
- 새로고침 직후 `document.body`가 null이라 evaluate 오류가 가끔 난다 → 일시 오류로 재시도.
- 몇 시간 뒤 로그아웃되는 경우가 있다(카카오 로그인 세션) → 감지 시 알림·중단.
- 흐름 탐색 중 다른 열차(12/14 KTX-이음 702)에 예약대기가 실제로 걸렸다 → 탐색 금지, 결과는 목록으로 확인.
