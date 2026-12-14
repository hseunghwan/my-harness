# 예술의전당 예매창 내부 구조 (2026-11 기준)

사이트가 바뀌어 스크립트가 깨졌을 때 고칠 지점을 찾으려고 읽는 문서. 평소에는 읽을 필요 없음.

## 예매창 여는 법
- 공연 상세 `https://www.sac.or.kr/site/main/show/show_view?SN=<SN>` 의 예매 버튼은 `goTicket('<상품코드>')`.
- `goTicket` → `POST /site/main/common/getTicketParam` (JSON `{product, type:""}`) → `{flag, bp1..bp13, bpk}`.
  `flag:false` 면 비로그인.
- 그 값으로 `https://ticket.interpark.com/Partner/Certify/BizBooking.asp` 에 form POST →
  `https://poticketpartner.interpark.com/PartnerBook/BookMain.asp` (인터파크 파트너 예매창).
- 사이트는 `window.open(..., 'interpark')` 팝업으로 여는데, ego 에서는 팝업이 TaskSpace 탭 목록에 안 잡힌다.
  그래서 스크립트는 관리 탭에서 같은 form 을 `target=_self` 로 제출한다.

## 로그인
- `POST /site/main/membership/loginByPostAjax` (form-urlencoded: `loginId`, `loginPassword`, `returnUrl`)
  → JSON `loginStatus: "true" | "false" | "isLogin"`, `altmsg`. 비밀번호 암호화 없음.
- 로그인 후 일정 시간이 지나면 예술의전당 페이지가 `confirm("로그인 유지 시간이 5분 남았습니다. 연장하시겠습니까?")` 를 띄운다.
  수락하지 않으면 세션이 끊기고 인터파크 예매창도 403 이 된다(실제로 약 3시간 만에 발생). 감시 루프가 sac 탭의 dialog 를 매번 수락한다.
- `credentials: "omit"` 로 보내면 현재 세션을 건드리지 않고 아이디/비밀번호만 검증할 수 있다.

## BookMain.asp 프레임
```
BookMain.asp            전역: nNowBookStep(1~6), fnNextStep('P'|'C'), fnPrevStep(), fnOpenBookSeat(), fnBookNoticeShowHide('')
├ ifrmBookStep          단계별 페이지: BookDatetime → BookPrice → BookDelivery → BookPayment → BookConfirm
├ ifrmSeat              BookSeat.asp: fnSelect()(좌석선택완료), fnInitSeat(), SeatBuffer.index, fnAddSeat
│ ├ ifrmSeatDetail      BookSeatDetail.asp?…&Block=RGN001…  좌석 img.stySeat + SelectSeat(...)
│ ├ ifrmSeatView        미니맵: <area href="javascript:GetBlockSeatList('', '', 'RGN002')">
│ └ ifrmInfo
├ ifrmBookEnd           완료 화면(추정)
└ ifrmBookCertify
```

## 단계별
1. **날짜/회차** (BookDatetime): `<a onclick="fnSelectPlayDate(i,'YYYYMMDD')">`, `<a onclick="fnSelectPlaySeq(i,'010',…)">14시 00분</a>`,
   달력 이동 `href="javascript:fnChangeMonth('YYYYMM')"`. 회차 선택 후 등급별 잔여 "R석 | 1석" 표시. `fnNextStep('P')` → 좌석.
2. **좌석** (layer, nNowBookStep=2): 잔여석은 `BookSeatDetail.asp` 를 `Block=` 만 바꿔 직접 fetch.
   **EUC-KR** 이라 `TextDecoder("euc-kr")` 필요. 예매 가능 좌석만 `<img class="stySeat" alt ="[S석] 1층-A블록 14열-3" onclick="SelectSeat('SID0','2','1층','A블록 14열','3','001')">`.
   오페라극장: RGN001=1층, RGN002=2~4층. 다른 홀은 미니맵 area 에서 Block 코드를 수집.
   선택: 해당 Block 을 `GetBlockSeatList` 로 띄운 뒤 `SelectSeat(...args)` (클라이언트 버퍼에만 추가), `ifrmSeat.fnSelect()` 가 서버 확인 후 가격 단계로.
   **좌석 화면은 자동 갱신되지 않는다.** fetch 로 본 새 취소표가 화면(ifrmSeatDetail)엔 없으므로 선택 전에 반드시 새로 받는다.
   사이트 버튼 "좌석선택 페이지 이동"(좌석 다시 선택) = `ifrmSeat.fnRefresh()` → ifrmSeatDetail reload + `fnInitSeat()`
   (`IsSeatLoading` 이 true 면 무시되므로 그땐 직접 reload). `SelectSeat(me,…)` 의 `me`('SID3' 등)는 문서 안 위치 인덱스라 새 문서 기준으로 다시 읽어야 한다.
   좌석 확보(선점)는 가격 단계 진입 시점. `fnOpenBookSeat()` 로 돌아가면 반납됨(확인함).
3. **가격** (BookPrice): `select[name=SeatCount][seatgrade][pricegradename='일반']` 에 매수 지정 + change 이벤트.
4. **배송/주문자** (BookDelivery): `input[name=Delivery]` 24000=현장수령. `#Email` 비어 있으면 "주문자 정보를 빠짐없이 입력하세요." alert.
5. **결제** (BookPayment): `input[name=Payment]` 22003 카드 / **22004 무통장** / 22036 예매권. 무통장이면 `#BankCode`
   (농협 38052, 국민 38051, 우리 38054, 기업 38057, 신한 38056, 우체국 38058, 하나 38053 — 옵션 텍스트로 매칭).
   `fnNextStep('P')` → 내부 fnSelect 가 2 반환 → 콜백이 `fnNextStep('C')` → BookConfirm.
6. **확정** (BookConfirm): **실제 예매가 생성되므로 시험해 본 적 없음.** 스크립트는 "동의" 문구 체크박스만 체크하고 (2026-11-07 실제 예매로 동작 확인)
   `fnNextStep('P')`, 이후 ifrmBookEnd(BookEnd.asp)에 "예약번호 T…", "입금계좌", "입금마감일시" 가 뜬다. 확정 페이지 안내문에도 "예매번호" 단어가 있으니 완료 판정은 반드시 ifrmBookEnd 로만 한다. 못 찾으면 스크린샷과 함께 확인 요청 알림.

## ego-browser 주의
- alert 가 뜨면 진행 중이던 `page.evaluate` 가 `PageDialogOpenedError` 로 실패 → 페이지 함수는 `setTimeout` 으로 던지고(`fire`) `page.info().dialog` 를 폴링해 accept.
- `page.evaluate` 인자는 JSON 직렬화 가능해야 함(`undefined` 금지 → `null`).
- ego 스크립트는 env/argv 를 못 받음 → run.sh 가 `CONFIG_PATH`, `MODE` 상수를 스크립트 앞에 붙여 실행.
- 스크립트는 ego 의 `ego Helper (Node)` 프로세스 안에서 돈다. `ego-browser nodejs` CLI 를 죽여도 스크립트는 계속 돌 수 있으니
  멈추려면 `.done` 파일을 만들거나 (최후 수단) `pkill -f "ego Helper \(Node\)"` — 다른 ego 스크립트도 같이 죽는다.
