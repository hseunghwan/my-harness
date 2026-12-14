# my-harness — APM 패키지 설계

> **2026-12-14: 대체됨.** APM 패키지(`.apm/`) 방식을 버리고 `skills/<work|life>/` 스킬 컬렉션 구조로 바꿨다. README.md 참고.

- 작성일: 2026-06-20
- 작성자: hseunghwan (cycle1223@synapsoft.co.kr)
- 상태: 승인 대기 (사용자 리뷰)

## 목적

내가 주로 쓰는 **에이전트 컨텍스트**(스킬 / 프롬프트 / 에이전트 / instructions / MCP 설정)를
한 저장소(`my-harness`)에 모아두고, [Microsoft APM (Agent Package Manager)](https://microsoft.github.io/apm/)으로
버전 관리하며 어느 프로젝트·도구(Claude Code / Copilot / Cursor)에서든 재사용한다.

> 범위 명확화: 여기서 "하네스"는 React 앱·API 서버 같은 **실행 코드 보일러플레이트가 아니라**,
> Claude Code 등에서 반복 사용하는 **에이전트 컨텍스트**를 의미한다. APM은 정확히 이 용도를 위한 도구다.

## 접근법

선택: **A — `my-harness`를 정식 APM 패키지로 직접 구성** (생산자 워크플로우).
- 대안 B(외부 패키지만 모으는 큐레이션 메타 패키지), C(APM 없이 폴더 정리)는 기각.
- 단, A는 추후 `dependencies.apm`에 외부 패키지를 의존성으로 섞는 것(B의 장점)을 막지 않는다.

## 패키지 정체성 — `apm.yml`

```yaml
name: my-harness
version: 0.1.0
description: 내가 주로 쓰는 에이전트 하네스 모음 (스킬/프롬프트/에이전트/instructions)
author: hseunghwan
type: hybrid
includes: auto
dependencies:
  apm: []
  mcp: []
scripts: {}
```

- `includes: auto` — `.apm/` 안의 모든 primitive가 설치 시 자동 배포.
- `type: hybrid` — 스킬·프롬프트·instructions 등 여러 종류를 한 패키지에 혼합.
- `version: 0.1.0` — 첫 배포 전 초기 버전. 변경 시 semver 태그로 릴리스.

## 디렉토리 구조

```
my-harness/
├── apm.yml
├── README.md            # 사용법 + 패키지 목록
├── .gitignore           # apm install 생성물 제외
├── docs/superpowers/specs/   # 설계 문서
└── .apm/
    ├── skills/          # 반복 사용 스킬 (각 폴더에 SKILL.md)
    ├── prompts/         # 재사용 프롬프트 템플릿
    ├── agents/          # 명명된 에이전트 (@agent-name)
    ├── instructions/    # 파일 패턴별 상시 규칙
    └── mcp/             # (선택) MCP 서버 설정
```

### `.gitignore`에 제외할 APM 생성물
- `apm.lock.yaml` — 단, 재현성을 위해 커밋하는 선택지도 있음. 본 설계는 **커밋하지 않음**(개인 하네스 저장소이므로 lock 불요). 추후 필요 시 정책 변경.
- `apm_modules/` — 다운로드된 의존성
- 런타임 생성 폴더: `.claude/`, `.github/`, `.cursor/`, `.codex/`

> 주의: 생성된 산출물은 직접 편집하지 않는다. 항상 `.apm/` 소스를 수정하고 재설치한다.

## 워크플로우 (생산자 = 본인)

1. **작성**: `.apm/skills/<name>/SKILL.md` 등에 하네스를 추가.
   - 스킬 frontmatter는 `name` + `description`(패턴: "activate when [상황]") 필수.
2. **로컬 테스트**: `apm install --target claude` → `.claude/`에 반영되는지 확인.
3. **배포**: GitHub push + `git tag v0.1.0`. (APM은 레지스트리가 없고, git push가 곧 배포.)
4. **소비**: 다른 프로젝트 `apm.yml`에 의존성 추가 후 `apm install`:
   ```yaml
   dependencies:
     apm:
       - hseunghwan/my-harness#v0.1.0
   ```
   - apm 미설치 환경 배포가 필요하면 `apm pack`으로 플러그인 번들 생성.

## 플러그인 관리

APM은 플러그인을 양방향으로 다룬다.

### 소비 (외부 플러그인 가져오기)
- `apm.yml` 의존성에 직접 선언:
  ```yaml
  dependencies:
    apm:
      - github/awesome-copilot/plugins/context-engineering
  ```
- 마켓플레이스 경유:
  ```bash
  apm marketplace add github/awesome-copilot
  apm install azure-cloud-development@awesome-copilot
  ```

### 생산 (플러그인으로 내보내기)
- 모든 APM 패키지는 기본적으로 플러그인 호환. `apm pack`이 번들 루트에 `plugin.json`을
  생성하여 Claude Code 등 플러그인 호스트가 **apm 없이도** 네이티브 로드 가능.
- 대상 지정: `apm pack --marketplace claude,codex`(또는 `all` / `none`).

> 초기 범위에서는 외부 플러그인 의존성은 비워두고(`dependencies.apm: []`),
> 필요해지면 위 방식으로 추가한다. `apm pack` 내보내기는 배포 옵션으로 보유.

## 초기 작업 범위

1. apm CLI 설치: `curl -sSL https://aka.ms/apm-unix | sh` → `apm --version` 확인.
2. `apm init -y my-harness`(또는 수동)으로 스캐폴드 후 위 구조로 정리.
3. `apm.yml` 위 내용으로 작성.
4. `.apm/` 하위 디렉토리 생성.
5. **시드 콘텐츠**: 빈 골격 + 동작 확인용 **예시 스킬 1개**(`.apm/skills/hello/SKILL.md`).
6. `.gitignore` 추가, `README.md` 갱신(설치/사용/배포 방법).
7. `apm install --target claude`로 로컬 동작 검증.
8. 커밋.

## 성공 기준

- `apm install --target claude` 실행 시 예시 스킬이 `.claude/`에 정상 배포된다.
- 다른 프로젝트에서 `hseunghwan/my-harness`를 의존성으로 추가해 설치할 수 있다.
- README만 보고도 새 하네스를 추가/배포하는 절차를 따라 할 수 있다.

## 비범위 (YAGNI)

- 실행 코드 보일러플레이트(앱/서버 템플릿) — APM 대상 아님.
- 외부 패키지 큐레이션(B) — 추후 필요 시 의존성으로 추가.
- CI 자동 릴리스(apm-action) — 초기 범위 제외, 수동 태그로 시작.

## 참고

- [APM 홈](https://microsoft.github.io/apm/)
- [Package anatomy](https://microsoft.github.io/apm/concepts/package-anatomy/)
- [Your First Package](https://microsoft.github.io/apm/getting-started/first-package/)
- [Quickstart](https://microsoft.github.io/apm/quickstart/)
- [microsoft/apm (GitHub)](https://github.com/microsoft/apm)
