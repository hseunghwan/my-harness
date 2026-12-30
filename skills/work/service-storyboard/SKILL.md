---
name: service-storyboard
description: "Explore a web service in a logged-in browser and document its features as a left-to-right tree storyboard in draw.io, where every card has a screenshot with the feature boxed in red plus purpose, description and usage example, with an optional Excel feature matrix. Use this whenever the user wants a feature storyboard, feature map, service teardown, competitor or SaaS feature analysis, screen-by-screen feature inventory, or a feature matrix built from a live product, even if they only say 'record what this service can do' in drawio."
---

# 서비스 기능 스토리보드

웹 서비스를 직접 탐색해 기능을 좌→우 트리로 기록한다. 왼쪽이 큰 단위이고 오른쪽으로 갈수록 세부 기능이다.

결과물:
- `<name>.drawio` — 1페이지는 전체 지도, 이후는 최상위 메뉴당 1페이지
- `<name>-feature-matrix.xlsx` — 사용자가 원할 때

## 1. 작업 폴더

```
<작업 폴더>/storyboard/
├── storyboard.json   # {"output": "../<name>.drawio", "matrix": "../<name>-feature-matrix.xlsx"}
├── BRIEF.md          # 서브에이전트 지침 (references/brief-template.md 를 채운다)
├── cards/*.json      # 카드 데이터
└── images/*.jpg      # 빨간 박스를 친 스크린샷
```

계층은 `루트 → 영역(최상위 메뉴) → 화면 → 세부 기능` 이다. 하위 카드가 없는 영역은 화면 하나로 센다. 메뉴가 적은 작은 서비스라도 영역과 화면을 구분해야 엑셀의 화면·세부 기능 열이 맞게 채워진다.

`storyboard.json` 의 선택 키: `overview`(1페이지 이름), `labels`(카드 항목 이름 `purpose`/`desc`/`example`), `statusLabels`(엑셀 열 이름 `in`/`out`/`info`), `note`(요약 시트 설명).

로그인이나 요금제가 없는 서비스는 `status` 를 모두 `info` 로 두고 `statusLabels` 로 열 이름을 맞춘다.

drawio 는 `cards/` 와 `images/` 로 생성한다. 고칠 때는 drawio 가 아니라 카드를 고치고 다시 생성한다. 여러 에이전트가 같은 drawio 를 동시에 고치면 깨지므로, 에이전트는 자기 카드 파일만 쓴다.

카드 형식은 `references/brief-template.md` 에 있다. `parent: null` 인 카드가 루트 1장이고, 루트의 자식이 페이지가 된다. 루트의 자식에는 `order` 를 넣어 화면의 메뉴 순서를 지킨다. 한 페이지가 100장을 크게 넘을 것 같으면 메뉴 그룹을 루트의 자식으로 두어 페이지를 나눈다.

## 2. 조사 전 확인

1. 브라우저에서 로그인 상태와 **요금제·권한**을 계정 화면에서 확인한다. 카드 배지에 "포함/별도 결제"를 추측 없이 적기 위해서다.
2. 사용량 한도(프로젝트 수, 조회 횟수, 크레딧 등)가 보이면 **수치를 적어 둔다.** 끝난 뒤 대조해 계정에 남긴 것이 없는지 확인한다.
3. 메뉴 구조를 수집한다. 항목 수를 세어 작업량을 가늠한다.

## 3. 1 depth 예시를 먼저 보여준다

루트와 최상위 메뉴만 카드로 만들어 drawio 를 생성하고 사용자에게 보여준다. 형식을 고칠 때 10장을 다시 만드는 것이 300장을 다시 만드는 것보다 싸다. 이때 함께 묻는다:

- 조사 범위: 구독하지 않은 영역은 끝까지 볼지, 메뉴당 1장만 만들지
- 페이지 구성
- 직접 써 볼 때 어디까지 허용하는지 (한도 소모, 등록, 생성)
- 문체, 카드 분량, 활용 예시를 누구 기준으로 쓸지

사용자가 이미 답한 것은 다시 묻지 않는다. 물을 수 없는 상황이면 가장 덜 건드리는 쪽(조회만, 생성 없음)으로 정하고 보고에 적는다.

## 4. 화면 조사 (병렬)

화면이 몇 개 안 되면 직접 조사하고 `BRIEF.md` 는 만들지 않아도 된다. 많으면 화면 하나에서 파생되는 세부 기능을 서브에이전트에게 맡긴다. 모델·effort 는 사용자가 정한 값을 쓴다.

- 깊게 볼 화면: 화면당 에이전트 1개
- 얕게 볼 영역(미구독 등): 메뉴 묶음당 1개
- **먼저 1개만 돌려** 카드와 스크린샷을 확인하고, 지침의 허점을 고친 뒤 전체를 돌린다
- 동시 실행은 6개 안팎. 한 로그인 세션을 함께 쓰고 브라우저 부담도 크다
- 각 에이전트는 자기 브라우저 작업 공간을 쓰고, 사용자의 탭은 건드리지 않는다

### 실계정 안전

대부분 사용자의 실제 계정이다. "저장 금지"처럼 결과로만 적으면 지켜지지 않는다. 버튼 이름만으로는 누르는 즉시 저장되는지 알 수 없기 때문이다(확인 창 없이 빈 목록이 만들어진 적이 있다). 그래서 지침에 **누르지 않는 버튼**을 적는다: 생성, 추가, 저장, 등록, 발행, 발송, 삭제, 공유, 내보내기, 업그레이드, 체험 시작. 버튼은 박스로 표시만 하고 "누르지 않았습니다"라고 적는다.

## 5. 스크린샷

`scripts/capture.mjs` 의 `shot()` 을 쓴다. 대상 요소 좌표에 빨간 박스를 DOM 으로 얹고 캡처하므로 눈대중 배치보다 정확하고, 모든 에이전트의 결과가 같은 모양이 된다. 카드 폭이 약 600px 이라 링크 하나 같은 작은 대상은 안 보인다. 그럴 때는 `{ crop: true }` 로 주변만 찍는다. 이 모듈은 `page.evaluate` / `page.cdp` 를 주는 도구(ego-browser 등) 기준이다. 다른 브라우저 도구면 같은 방식으로 옮긴다.

## 6. 생성과 검증

아래 `scripts/` 는 이 스킬 폴더 기준이므로 절대경로로 실행한다.

```bash
python scripts/build.py  <storyboard 폴더>   # drawio
python scripts/check.py  <storyboard 폴더>   # 데이터 검사 + 모아 보기 시트
python scripts/matrix.py <storyboard 폴더>   # 엑셀 (요청 시)
```

필요 패키지는 `pillow`, `openpyxl`. Windows 에서는 `python` 대신 `py -3`.

에이전트 보고를 그대로 믿지 않는다:
- `check.py` 의 누락 이미지·고아 카드·박스 없는 이미지를 고친다. `--formal-ko` 를 주면 합니다체가 아닌 문장도 찾는다
- 모아 보기 시트(`sheets/`)를 열어 박스가 대상을 감싸는지, 로딩 화면이나 팝업이 찍히지 않았는지 본다
- draw.io 데스크톱이 있으면 `drawio -x -f png -p <1부터 페이지 번호> -o page.png <파일>` 로 내보내 배치를 확인한다 (Windows 는 `C:/Program Files/draw.io/draw.io.exe`. 캐시 접근 오류가 떠도 PNG 는 나온다)
- 에이전트 보고에서 "생성·저장·삭제"를 찾아보고, 한도 수치를 처음과 대조한다

## 7. 보고

결과 파일 경로와 페이지별 카드 수를 알리고, 다음을 분명히 적는다: 계정에 생긴 변화(되돌렸어도 알린다), 누르지 않아 확인하지 못한 동작, 잠겨서 샘플로 대신한 화면, 직접 대조하지 않은 범위.
