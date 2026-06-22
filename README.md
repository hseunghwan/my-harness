# my-harness

내가 주로 쓰는 에이전트 하네스 모음. [Microsoft APM](https://microsoft.github.io/apm/) 패키지.

## 구조

```
.apm/
├── skills/        # 반복 사용 스킬 (각 폴더에 SKILL.md)
├── prompts/       # 재사용 프롬프트 템플릿
├── agents/        # 명명된 에이전트 (@agent-name)
├── instructions/  # 파일 패턴별 상시 규칙
└── mcp/           # MCP 서버 설정
```

(필요한 폴더만 생성. `skills/hello`는 설치 검증용 예시.)

## 하네스 추가

`.apm/<종류>/...`에 파일 추가 → `includes: auto`라 설치 시 자동 배포.
스킬 frontmatter는 `name` + `description`("activate when ..." 패턴) 필수.

## 로컬 적용

```bash
apm install --target claude   # .claude/ 에 반영
```

## 배포

레지스트리 없음. git push + semver 태그가 곧 배포.

```bash
git tag v0.1.0 && git push --tags
```

## 다른 프로젝트에서 소비

```yaml
# 그 프로젝트의 apm.yml
dependencies:
  apm:
    - hseunghwan/my-harness#v0.1.0
```
```bash
apm install
```

apm 없는 환경엔 `apm pack --marketplace claude`로 Claude Code 플러그인 번들 생성.

## 설계 문서

[docs/superpowers/specs/2026-06-20-my-harness-apm-package-design.md](docs/superpowers/specs/2026-06-20-my-harness-apm-package-design.md)
