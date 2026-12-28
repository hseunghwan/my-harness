# 외부 관리 목록

`skills/`에 넣지 않은 것, 즉 다른 곳에서 받았거나 다른 도구가 관리하는 스킬·플러그인·마켓플레이스·rule·MCP·프로젝트를 모두 여기에 적는다. 새 PC에서 환경을 재현할 때 이 문서를 체크리스트로 쓴다.

## 쓰는 법

1. `python3 scripts/scan.py`로 이 PC에서 아직 기록되지 않은 항목을 본다.
2. `python3 scripts/scan.py --write`를 실행하면 새 항목이 아래 **미분류** 표에 추가된다.
3. 추가된 행의 `분류`와 `관리`를 채우고 알맞은 섹션으로 옮긴다. 직접 만든 범용 스킬이면 `skills/<work|life>/`로 옮긴다.

행의 키는 **이름 + 종류**다. 같은 이름이 여러 위치에 있으면 위치 열에 함께 적는다. 표 형식(`| 이름 | 종류 | …`)은 scan.py가 읽으므로 유지한다.

| 관리 값 | 의미 |
|---|---|
| 참조 | 외부 저장소나 마켓플레이스에서 받음. 새 PC에서 같은 출처로 다시 설치 |
| 도구 | 다른 앱이나 도구가 설치·갱신함(Orca, ego, claude.ai, Codex). 손대지 않음 |
| 프로젝트 | 그 프로젝트 저장소에 커밋되어 있어 clone하면 재현됨 |
| 보류 | 직접 만들었지만 공개 저장소에 넣을 수 없는 내용이 있음 |
| 미분류 | scan으로 추가되고 아직 정리하지 않음 |

공개 저장소다. 회사 저장소 주소, 사내 경로, IP, 토큰은 적지 않는다.

## 외부 스킬

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `find-skills` | skill | work | vercel-labs/skills | 참조 | ~/.agents/skills (+ ~/.claude/skills 링크) | `npx skills add vercel-labs/skills --skill find-skills` |
| `cad-viewer` | skill | life | 출처 미상 (LICENSE 포함) | 참조 | ~/.codex/skills | 출처 확인 필요 |
| `dxf` | skill | life | 출처 미상 (LICENSE 포함) | 참조 | ~/.codex/skills | 출처 확인 필요 |

## 도구가 관리하는 스킬

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `orca-cli` | skill | work | stablyai/orca | 도구 | ~/.agents/skills (+ ~/.claude/skills 링크) | Orca 앱이 설치 |
| `orchestration` | skill | work | stablyai/orca | 도구 | ~/.agents/skills (+ 링크) | Orca 앱이 설치 |
| `orca-computer-use` | skill | work | stablyai/orca | 도구 | ~/.agents/skills (+ 링크) | Orca 앱이 설치 |
| `computer-use` | skill | work | stablyai/orca, claude.ai | 도구 | ~/.agents/skills (orca-computer-use 링크), claude.ai 동기화 | 같은 이름이 두 곳에 있음 |
| `ego-browser` | skill | work | ego lite 앱 | 도구 | ~/.claude/skills, ~/.agents/skills | 앱 번들로 링크 |
| `reverse-engineer-anything` | skill | work | REA | 도구 | ~/.claude/skills | REA MCP와 함께 설치 |
| `docs` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `docx` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `pdf` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `pptx` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `xlsx` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `google-workspace` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `built-in-browser` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `chrome-browser` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `deep-research` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `import-memory` | skill | work | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `morning` | skill | life | claude.ai (anthropic) | 도구 | claude.ai 동기화 | |
| `skill-creator` | skill | work | claude.ai, Codex 내장, anthropics/skills | 도구 | claude.ai 동기화, ~/.codex/skills/.system | 같은 이름의 플러그인도 있음 |
| `create-statusline` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |
| `imagegen` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |
| `match-settings-to-the-task` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |
| `openai-docs` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |
| `review-agent` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |
| `skill-installer` | skill | work | Codex 내장 | 도구 | ~/.codex/skills/.system | |

## 보류 (직접 만들었지만 공개 불가)

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `obsidian-adr-logger` | skill | life | 직접 제작 (claude.ai 업로드) | 보류 | claude.ai 동기화 | 회사 프로젝트 vault 경로가 본문에 있음. 비공개 저장소가 생기면 이동 |

## Claude 플러그인

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `compound-engineering@compound-engineering-plugin` | plugin | work | EveryInc/compound-engineering-plugin | 참조 | user | |
| `codex@openai-codex` | plugin | work | openai/codex-plugin-cc | 참조 | user | |
| `pstack@cursor-plugins` | plugin | work | cursor/plugins | 참조 | user | |
| `context7@claude-plugins-official` | plugin | work | anthropics/claude-plugins-official | 참조 | user | |
| `frontend-design@claude-plugins-official` | plugin | work | anthropics/claude-plugins-official | 참조 | user | |
| `skill-creator@claude-plugins-official` | plugin | work | anthropics/claude-plugins-official | 참조 | user | |
| `claude-hud@claude-hud` | plugin | work | jarrodwatts/claude-hud | 참조 | user | |
| `context-mode@context-mode` | plugin | work | mksglu/context-mode | 참조 | user | 긴 도구 출력을 로컬 색인에 두는 MCP+훅 플러그인 |
| `humanizer-ko@humanizer-ko` | plugin | life | choconyam/humanizer-ko | 참조 | user | |
| `llmwiki@llmwiki` | plugin | work | hseunghwan/llmwiki-app (직접 제작) | 참조 | user | 별도 저장소로 관리 |
| `humanize-korean@im-not-ai` | plugin | life | epoko77-ai/im-not-ai | 프로젝트 | ~/workspace/Jinsei | 프로젝트 스코프 |
| `bento-slides@bento` | plugin | life | nyblnet/bento | 프로젝트 | ~/workspace/Jinsei | 프로젝트 스코프 |
| `orca-typescript@orca-agent-plugins` | plugin | work | orca 저장소 로컬 마켓플레이스 | 프로젝트 | ~/workspace/orca (+ worktree) | |
| `typescript-lsp@claude-plugins-official` | plugin | work | anthropics/claude-plugins-official | 프로젝트 | ~/workspace/orca (+ worktree) | |
| `obsidian-adr-logger@claude.ai` | plugin | life | 직접 제작 | 보류 | claude.ai 동기화 | 위 보류 항목의 플러그인 형태 |
| `cowork-plugin-management@claude.ai` | plugin | work | claude.ai | 도구 | claude.ai 동기화 | |
| `signoz@claude.ai` | plugin | work | claude.ai | 도구 | claude.ai 동기화 | |

`installed_plugins.json`에는 user 스코프 플러그인 여러 개가 홈 디렉터리(`~`) 프로젝트 스코프로도 중복 등록되어 있다. 정리해도 된다.

## 마켓플레이스

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `claude-plugins-official` | marketplace | work | anthropics/claude-plugins-official | 참조 | user | |
| `compound-engineering-plugin` | marketplace | work | EveryInc/compound-engineering-plugin | 참조 | user | |
| `openai-codex` | marketplace | work | openai/codex-plugin-cc | 참조 | user | |
| `cursor-plugins` | marketplace | work | cursor/plugins | 참조 | user | |
| `claude-hud` | marketplace | work | jarrodwatts/claude-hud | 참조 | user | |
| `context-mode` | marketplace | work | mksglu/context-mode | 참조 | user | |
| `llmwiki` | marketplace | work | hseunghwan/llmwiki-app | 참조 | user | |
| `humanizer-ko` | marketplace | life | choconyam/humanizer-ko | 참조 | user | |
| `im-not-ai` | marketplace | life | epoko77-ai/im-not-ai | 참조 | user | |
| `bento` | marketplace | life | nyblnet/bento | 참조 | user | |
| `caveman` | marketplace | work | juliusbrussee/caveman | 참조 | user | 설치된 플러그인 없음 |
| `ponytail` | marketplace | work | DietrichGebert/ponytail | 참조 | user | 설치된 플러그인 없음 |
| `orca-agent-plugins` | marketplace | work | ~/workspace/orca/config/agent-plugins | 프로젝트 | user | orca 저장소 안의 디렉터리 |

## Rule, MCP

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `pstack-models` | rule | work | 직접 작성 (pstack 설정) | 보류 | ~/.claude/rules | 공개해도 되지만 PC별 설정이라 보류 |
| `orca-remote-environments` | rule | work | 직접 작성 | 보류 | ~/.claude/rules | 내부 IP 포함, 공개 불가 |
| `rea` | mcp | work | REA | 도구 | ~/.claude.json | |
| `cycle1223-blog` | mcp | life | 직접 제작 | 보류 | ~/.claude.json | |
| `its-mcp` | mcp | work | 회사 저장소 | 보류 | ~/.claude.json | 회사 것, 공개 불가 |

## 프로젝트 고유 스킬

스킬 목록은 각 저장소와 그 저장소의 `skills-lock.json`이 원본이다. 여기에는 프로젝트 단위로만 적는다.

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
| `kms` | project | work | 회사 저장소 | 프로젝트 | ~/workspace/kms | 스킬 약 30개와 에이전트 3개. `.claude/skills`와 `.agents/skills`에서 같은 이름인데 내용이 다른 스킬이 12개 |
| `Jinsei` | project | life | hseunghwan/Jinsei | 프로젝트 | ~/workspace/Jinsei | 직접 만든 jobdoc-* 등 10개 + ResumeSkills 등 외부 24개. 플러그인 2개 |
| `obsidian-google-drive-editor` | project | work | hseunghwan/obsidian-google-drive-editor | 프로젝트 | ~/workspace/obsidian-google-drive-editor | obsidian-drive-cso-checklist + caveman 7종 |
| `buzz` | project | work | block/buzz (업스트림) | 프로젝트 | ~/workspace/buzz | 업스트림 소유 스킬 2개 |
| `orca` | project | work | stablyai/orca의 포크 | 프로젝트 | ~/workspace/orca | `skills/`는 제품 소스. 플러그인 2개 |
| `orca-wt/pane-move-desktop-host` | project | work | orca worktree | 프로젝트 | ~/workspace/orca-wt/pane-move-desktop-host | orca와 같음 |
| `orca-wt/tab-into-pane` | project | work | orca worktree | 프로젝트 | ~/workspace/orca-wt/tab-into-pane | orca와 같음 |
| `subtube` | project | work | hseunghwan/SubTube | 프로젝트 | ~/workspace/subtube | 직접 만든 스킬 copy-review(codex 문구 검수 절차) 1개 |

## 미분류

| 이름 | 종류 | 분류 | 출처 | 관리 | 위치 | 비고 |
|---|---|---|---|---|---|---|
