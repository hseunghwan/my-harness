---
name: naver-booking
description: 네이버 예약(m.booking.naver.com / 네이버 플레이스 "예약" 탭)의 빈자리를 감시하다가 원하는 날짜·시간·인원 자리가 나면 ego 브라우저로 예약 폼(필수 확인 항목, 레터링·알러지 같은 메모, 약관)을 채우고 네이버페이 주문서에서 삼성페이 등으로 결제 요청까지 보낸 뒤, 삼성페이 QR을 텔레그램/잔디로 보내 휴대폰으로 승인하게 하는 스킬. 사용자가 m.place.naver.com/.../booking 이나 m.booking.naver.com 링크를 주며 "빈자리 나면 예약", "취소석 잡아줘", "레스토랑/오마카세/파인다이닝 예약 감시", "네이버 예약 자동으로", "자리 나면 삼성페이로 결제" 같이 말하면 반드시 이 스킬을 사용할 것. 네이버 예약 기반 식당·체험·전시·클래스 예약의 잔여 확인, 감시 상태 확인·중지·조건 변경 요청에도 사용한다.
---

# 네이버 예약 빈자리 감시 · 자동 예약

네이버 예약은 회차별 잔여를 공개 GraphQL(`m.booking.naver.com/graphql`, `hourlySchedule`)로 내려준다. 감시는 이 API를
로그인·브라우저 없이 20초 간격으로 조회하고(가볍고 차단 위험 낮음), 자리가 나면 그때만 사용자가 로그인해 둔 ego 브라우저로
실제 화면 흐름을 따라 예약한다. 결제 승인은 항상 사용자 몫이다 — 스크립트는 승인 직전(삼성페이 QR)까지만 간다.

구성:
- `scripts/watch.py <config.json> [check|probe|book|watch]` — 조회·감시·실행기 (표준 라이브러리 + curl)
- `scripts/naver_book.js` — 예약 본체 (ego-browser nodejs). 인원→날짜→시간→다음→폼→결제하기→주문서→결제수단→최종 결제
- `assets/config.example.json` — 설정 예시
- `references/flow-notes.md` — 화면/팝업 구조와 함정. 스크립트가 깨졌거나 결과 status 가 낯설 때 읽는다

## 1. 대상 식별 (링크 → ID)

사용자가 준 링크가 `m.place.naver.com/restaurant/<placeId>/booking` 이면 ego로 열어 예약 상품 링크를 뽑는다:
`https://m.booking.naver.com/booking/<businessTypeId>/bizes/<businessId>/items/<bizItemId>`.
상품이 여러 개(홀/룸, 런치/디너 등)면 이름·인원 범위를 보여주고 사용자 조건에 맞는 것을 고른다. 모호하면 묻는다.

## 2. 설정 파일

`assets/config.example.json` 을 복사해 작업 폴더(기본 `~/naver-booking/<slug>.json`)에 만든다.

| 키 | 의미 |
|---|---|
| `businessTypeId`, `businessId`, `bizItemId` | 위 링크의 숫자 |
| `dates` | 감시할 날짜 목록 `YYYY-MM-DD` |
| `times` | 허용 시작 시각 `HH:MM`(24h). 비우면 모든 회차. "저녁" 같은 말은 `check` 결과로 회차를 보고 정한다 |
| `people` | 인원 |
| `memo` | 메모란 라벨 정규식 → 값. 예 `{"레터링": "Happy Christmas", "알러지": "-"}` |
| `requiredMemoDefault` | 라벨에 *필수 가 붙었는데 `memo`에 없는 칸의 값 (기본 `-`) |
| `selectAnswers` | 필수 드롭다운 옵션 선호 정규식. 없으면 첫 옵션("네, 확인하였습니다." 류) |
| `payment` | `samsungpay`(기본) / `npay` / `card` / `account` / `general` |
| `space` | 재사용할 ego TaskSpace id (없으면 새로 만듦) |
| `envFile` | `TG_TOKEN`, `TG_CHAT`, `JANDI_URL` 이 있는 .env |

레터링 등 문구는 사용자가 준 표기 그대로 쓴다. 가게가 안내한 예시 문구(happy birthday 등)로 바꾸지 않는다.

## 3. 실행 순서

1. **check** — `python3 watch.py cfg.json check` : 회차별 `time / left / open / match` 출력. 조건과 실제 회차 시각이 맞는지 확인한다.
2. **probe (권장, 한 번)** — 지금 열린 아무 회차로 주문서까지 가 보고 멈춘다. 결제는 일어나지 않는다.
   `python3 watch.py cfg.json probe --date <가용날짜> --time <HH:MM>`
   결과의 `filled`(어느 메모에 무엇을 넣었나), `amount`, `methods`(결제수단 목록에 원하는 수단이 있는지)를 사용자에게 보여준다.
   probe 는 예약 홀드를 잠깐 잡을 수 있으니 끝나면 주문서 탭을 닫는다(스크립트 출력의 `page` 라벨).
3. **팝업 허용** — 삼성페이 결제창은 팝업이다. ego 기본 설정은 결제 직전 비동기 `window.open`을 막아
   "팝업 차단 설정 해제 후…" 알림만 뜬다(`status: popup_blocked`). 한 번만 설정하면 된다:
   ego로 `chrome://settings/content/popups` 를 열고 "허용 목록에 사이트 추가" → `[*.]naver.com` 추가.
   이미 목록에 있으면 생략. (스크립트 안에서 `window.open` 을 가로채는 우회는 통하지 않았다)
4. **watch** — 백그라운드 상시 실행. launchd(맥) 권장:
   ```
   ProgramArguments: /usr/bin/python3 <skill>/scripts/watch.py <cfg.json> watch
   KeepAlive.SuccessfulExit=false, StandardOutPath=<workDir>/<slug>.log
   ```
   간단히는 `nohup python3 watch.py cfg.json watch >> slug.log 2>&1 &`.
   자리가 나면 즉시 예약을 진행하고, 성공하면 `<cfg>.done` 을 만들고 종료한다. 대상 날짜가 모두 지나도 종료.
   같은 회차에서 실패하면 5분간 그 회차는 건너뛰고 실패 사유를 알린다.
5. **book** — 사용자가 "지금 이 회차로 바로" 라고 하면 `book --date --time`. 실제 결제 요청이 나가므로 사용자 확인 후에만.

## 4. 사용자 승인 안내 (삼성페이)

결제 요청이 나가면 삼성페이 "간편결제" 창이 뜬다. 탭이 두 개다:
- **QR 스캔** (스크립트가 선택): QR + 유효시간 3분. 휴대폰 카메라로 스캔 → 삼성페이 앱에서 지문/PIN 승인.
- 전화번호 입력: PC 첫 결제 시 생년월일·번호·통신사·성별·이름 입력 후 인증코드. 개인정보가 필요해 자동화하지 않는다.

watch 는 QR 캡처를 텔레그램 사진으로 보낸다(캡션에 날짜·시간·금액). 사용자에게 미리 알려줄 것:
QR은 다른 화면(PC/태블릿의 텔레그램 등)에 띄워 놓고 휴대폰으로 찍어야 하므로 알림을 받을 두 번째 화면을 준비해 두라고.
3분 안에 승인하지 않으면 주문이 풀린다 — 그때는 감시를 다시 켠다(`.done` 삭제 후 재시작).

## 5. 상태/결과 코드

`naver_book.js` 마지막 줄 JSON 의 `status`:
- `probe` — 주문서까지 정상. `approval_needed` — 결제 요청 완료, 사용자 승인 대기. `booked_no_payment` — 결제 없는 상품 예약 완료
- `time_unavailable` / `date_cell_missing` / `people_button_missing` — 화면에 그 회차가 없음(그새 마감됐거나 UI 변경)
- `form_incomplete` — 미선택 드롭다운/미동의 약관 남음 (`labels` 확인 후 config 보완)
- `popup_blocked` — 3번 팝업 허용 안 됨. `payment_method_not_selected` — `methods` 에 원하는 수단 없음
- `browser_needs_user` — 로그인 만료·캡차. 사용자에게 ego에서 네이버 로그인을 요청

## 주의

- 예약금·취소 규정(예: 방문 1일 전 50%, 당일 환불 불가)은 폼 화면에 있다. probe 결과나 폼 텍스트에서 읽어 사용자에게 한 번 알린다.
- 감시 중 Ego Lite 업데이트(`ego-browser upgrade`)는 진행 중인 예약을 끊을 수 있으니 사용자에게 시점을 묻는다.
- Mac 화면 잠금과 무관하게 ego 스크립트는 동작한다(computer use 는 잠금 시 불가).
