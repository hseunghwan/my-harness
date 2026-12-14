# 네이버 예약 화면 흐름 메모 (2026-12 확인, 우모크 [홀] 상품 기준)

## 잔여 API
- `POST https://m.booking.naver.com/graphql` operationName `hourlySchedule`, variables.scheduleParams =
  `{businessId, bizItemId, businessTypeId, startDateTime: "D T00:00:00+09:00", endDateTime: 같은 값}`.
- 잔여 = `unitStock - unitBookingCount` (stock 이 있으면 그것도 min). 단위는 인원으로 보인다(5석에 4 예약 → 1 남음).
- `saleStartDateTime/saleEndDateTime` 은 null 일 수 있다 → 판매 여부는 `isUnitSaleDay && isUnitBusinessDay` 로 본다.
- API 상 남아도 화면에서 회차가 안 보일 때가 있다(예: 런치 12:00, minBookingCount 등). 그때 스크립트는 `time_unavailable`.
- 인원별 가격 ID(prices=...)는 공개 API로 얻기 어려워, 폼 URL을 직접 만들지 않고 화면 흐름을 따라간다.

## 예약 시트 (상품 페이지 → "예약하기")
- 인원 버튼 `N명` → 달력(`span[class*=_day_]` 텍스트가 날짜) → 시간 버튼(12시간 표기 "5:00", "7:30") → "다음".
- `gbwState` 쿼리로 단계를 건너뛰려 하면 상품 페이지로 리다이렉트된다(쓸 수 없음).
- DOM `click()` 은 일부 버튼에 안 먹고, 셀렉터 `text=` 매칭도 불안정 → 좌표를 구해 `page.mouse.click`.

## 예약 폼 (`/request/link?...`)
- 필수 드롭다운: 버튼 "선택해 주세요." → `[role=listbox] [role=option]` (대개 "네, 확인하였습니다." 하나).
- 메모 textarea 라벨은 가게마다 다르다(알러지, 레터링, 요청사항…). 라벨 정규식으로 매핑.
- 약관 체크박스 3개(전체동의/개인정보/취소환불). "결제하기" 클릭은 **실제 마우스 클릭**이어야 한다
  — DOM click 이면 주문서 팝업이 차단되고 "브라우저에서 팝업이 차단되어…" 알림 후 업체 홈으로 튕긴다.

## 네이버페이 주문서 (`orders.pay.naver.com/order/checkout/easybooking/<id>`)
- 팝업 탭으로 열린다. 가끔 로드 직후 "주문 정보 조회실패" → 다시 시도하면 된다.
- 결제수단은 "다른 결제수단 보기" 를 눌러야 전부 보인다: 네이버페이 머니 / 계좌 간편결제 / 카드 간편결제 / 일반결제 / SAMSUNG Pay.
- 라디오는 텍스트 클릭이 `<path>` 에 가로막힘 → 라디오 부모 박스 좌상단 근처 좌표 클릭 후 `checked` 확인.
- "100,000원 결제하기" → 삼성페이는 `kr.mpay.samsung.com/onlinepay/pc_mpi/payRequestSms.do` 팝업.
  팝업 허용이 없으면 "팝업 차단 설정 해제 후 다시 결제를 진행해주세요." (서버 응답 후 비동기로 열려 사용자 제스처 만료).
  `chrome://settings/content/popups` 허용 목록에 `[*.]naver.com` 추가로 해결. `window.open` 래핑 우회는 실패(다른 경로로 연다).

## 삼성페이 창
- 탭: "전화번호 입력"(생년월일/번호/통신사/성별/이름 → 인증코드) · "QR 스캔"(유효 3분, 휴대폰 스캔 후 본인인증).
