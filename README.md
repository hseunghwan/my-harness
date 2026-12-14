# my-harness

내가 만들어 쓰는 에이전트 스킬 모음. `work`와 `life` 두 묶음으로 나눈다.

## 구조

```
skills/
├── work/<name>/SKILL.md   # 업무·개발
└── life/<name>/SKILL.md   # 생활·개인
.claude-plugin/marketplace.json   # 자동 생성 (scripts/sync-marketplace.py)
docs/external.md                  # skills/ 밖에서 관리되는 것 전체 (누적 기록)
```

`apm.yml`과 `.apm/`은 쓰지 않는다. `skills/` 폴더만으로 아래 세 가지 방법에서 모두 인식된다.

## 스킬 추가

1. `skills/<work|life>/<name>/SKILL.md` 를 만든다. 폴더 이름과 `name`이 같아야 한다.
   - `scripts/`, `references/`, `assets/`는 같은 폴더에 두면 함께 설치된다.
   - frontmatter는 ASCII로 쓰고, `description`은 따옴표로 감싼다.
   - 사람이 직접 부를 때만 쓰는 스킬은 `disable-model-invocation: true`를 넣는다.
2. `python3 scripts/sync-marketplace.py` 로 검사하고 marketplace.json을 다시 만든다.
3. 커밋하고 push한다.

## 설치

```bash
# Claude Code 플러그인 (묶음 단위)
/plugin marketplace add hseunghwan/my-harness
/plugin install work@my-harness
/plugin install life@my-harness

# skills CLI (여러 에이전트, 스킬 단위)
npx skills add hseunghwan/my-harness --skill quiz

# APM
apm install hseunghwan/my-harness
```

## 외부 항목 기록

외부에서 받은 것, 도구가 관리하는 것, 프로젝트에 딸린 것, 공개할 수 없는 것은 `docs/external.md`에 누적 기록한다.

```bash
python3 scripts/scan.py          # 이 PC에서 아직 기록 안 된 항목 확인
python3 scripts/scan.py --write  # 미분류 표에 추가 → 분류 후 섹션 이동
```

## 주의

공개 저장소다. 회사 스킬, 사내 주소, 토큰, 개인 경로는 넣지 않는다.
