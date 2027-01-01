# AGENTS.md

Codex CLI가 이 저장소에서 작업할 때의 안내 파일. Claude Code는 `CLAUDE.md`를 사용한다.

## 프로젝트 개요

이 저장소는 **Claude Code 기반 개발을 위한 하네스**다. **프로젝트 템플릿**으로 기능하며 — 새 프로젝트를 시작할 때 `src/` 디렉토리를 복사해 개발 환경으로 사용한다. `scripts/deploy-harness.sh`로 대상 프로젝트에 배포하거나, 인자 없이 실행하면 `src/` → 루트 자기 동기화를 수행한다.

## 기술 스택

- **Bash** — 배포 스크립트 (`scripts/deploy-harness.sh`)
- **Node.js** — 훅 스크립트, `dev-context.js` 상태 관리자 (`.harness/scripts/`, `.claude/scripts/`)
- **Markdown** — 에이전트, 스킬, 커맨드, 규칙 컴포넌트 파일

## Language

Replies to the user follow the Claude Code `language` setting.

<!-- harness-language:begin -->
- docs: ko
- commit: ko
- comments: ko
- code identifiers: en
- component files: en (executable instructions only; translation catalogs are data)
<!-- harness-language:end -->

<!-- harness-guide:begin -->
# 하네스 가이드

Claude Code 기반 개발 하네스의 구조·워크플로우·에이전트·훅·Codex 스킬을 한 곳에서 참조하는 문서다.

## .claude/ 구조

```
.claude/
├── agents/          전문 서브에이전트 (planner, tdd-specialist, code-reviewer 등)
├── commands/        슬래시 커맨드 (/harness:audit, /harness:learn)
│   └── harness/     하네스 관리 커맨드
├── rules/           개발 규칙
│   └── common/      Claude 전용 운영 규칙
├── scripts/         훅 구현 Node.js 스크립트
│   └── hooks/       (lib/ 공통 입출력 모듈 포함)
├── sessions/        세션 로그 (git-ignored, .jsonl 형식)
├── skills/          5-tier 스킬 (flow-/wf-/adapter-/stack-/meta-)
│   ├── flow-spec/          /flow-spec 진입점 (user-invocable: true)
│   ├── flow-plan/          /flow-plan 진입점
│   ├── flow-impl/          /flow-impl 진입점
│   ├── flow-review/        /flow-review 진입점
│   ├── flow-verify/        /flow-verify 진입점
│   ├── flow-docs/          /flow-docs 진입점
│   ├── flow-pr/            /flow-pr 진입점
│   ├── flow-done/          /flow-done 진입점
│   ├── flow-topic/         /flow-topic 진입점
│   ├── flow-checkpoint/    /flow-checkpoint 진입점
│   ├── flow-setup/         /flow-setup 진입점
│   ├── flow-init/          /flow-init 진입점
│   ├── flow-worktree/      /flow-worktree 진입점 (토픽 격리 worktree 생애주기)
│   ├── wf-brainstorming/   flow-spec이 스펙 초안 작성 시 로드
│   ├── wf-show-then-ask/   본문을 모두 보여 준 뒤 다음 턴에서 질문하는 절차
│   ├── wf-worktree-context/  worktree 프로비저닝·teardown (flow-worktree가 위임)
│   ├── wf-tdd/             TDD 사이클 단위 로직
│   ├── wf-verification/    검증 게이트 체크리스트
│   ├── wf-*/               그 외 wf-* 단위 로직
│   ├── adapter-review-cli/      선택 엔진(codex·antigravity·claude) spec/plan 리뷰 어댑터
│   ├── adapter-deep-research/     다중 검색 어댑터 조합 워크플로우
│   ├── adapter-dependency-analysis/  JS/TS 의존성 분석 어댑터
│   ├── adapter-exa/        Exa REST 검색 어댑터
│   ├── adapter-firecrawl/  Firecrawl REST 검색 어댑터
│   ├── stack-*/            기술 스택 패턴 가이드 (stack-postgres 등)
│   ├── skill-registry/     capabilities 발견 허브 (tier-less 인프라)
│   ├── meta-skill-creator/ 신규 스킬 작성 인프라
│   ├── meta-dev-context/   dev-context.json 상태 관리 인프라
│   └── learned/     /harness:learn 커맨드가 자동 저장하는 패턴
└── settings.json    권한 + 훅 설정 (유일한 훅 정의)
```

## .harness/ 디렉토리

`.harness/`는 Claude Code와 Codex가 공유하는 인프라를 담는다.

| 경로 | 역할 |
|------|------|
| `.harness/rules/` | **공유 규칙** (Claude + Codex). `coding-style.md`, `git-workflow.md`, `testing.md`, `security.md`, `typescript/`. Claude 전용 규칙은 `.claude/rules/common/`에 유지. |
| `.harness/commit-scopes.md` | **프로젝트별 커밋 스코프 목록**. `plan-review`가 Commit 필드 검증에 사용 (경고 수준). 다른 프로젝트에 하네스를 복사할 때 이 파일을 대상 프로젝트 스코프 표로 교체. |
| `.harness/contracts/` | Claude↔Codex 교환 문서 형식 명세 (spec-review, plan-review, implementation-plan). |
| `.harness/templates/` | 재사용 가능한 템플릿 (예: `/flow-pr`용 `pr-body.md`). |
| `.harness/scripts/` | CLI 스크립트 (`dev-context.js` — 토픽 라이프사이클 상태 관리자, `lang.js` — 대화·문서·커밋 언어 결정: `node .harness/scripts/lang.js resolve --kind=conversation\|docs\|commit` → `ko`/`en` 한 줄). |
| `.harness/runtime/` | **하네스 전용 Python 환경**. `run.sh`(실행: `bash .harness/runtime/run.sh <script> [args...]`)와 `setup.sh`(설치·복구). 배포와 worktree 준비가 `setup.sh`를 자동으로 실행하며, 설치에 [uv](https://docs.astral.sh/uv/)가 필요하다. 설치하지 못하면 원인과 복구 명령을 경고로 알리고 배포는 끝까지 진행한다. 프로젝트의 Python 환경과 분리돼 있고, 지금 이 환경을 쓰는 하네스 기능은 없다. |

## 플랫폼 지원 범위

기준 플랫폼은 macOS다. 새 기능은 macOS에서 동작하면 된다. Windows(Windows 11 + Git Bash + Node) 지원은 동결한다. 지금 있는 배포·훅·상태줄·경로 검증의 Windows 대응 코드와 테스트는 깨뜨리지 않고 유지하되, Windows 동작을 새 기능의 필수 조건으로 삼지 않는다. worktree 기능은 Windows를 지원하지 않는다. Linux는 검증하지 않았고 WSL은 지원 범위 밖이다.

## 개발 워크플로우

```
/flow-spec → /flow-plan → /flow-impl (반복) → /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

| 스킬 | 역할 |
|------|------|
| `/flow-spec <name>` | 스펙 초안 작성 (brainstorming 스킬) → 추적 폴더 `docs/topics/<topic>/`에 저장(리뷰 보고서는 로컬 `docs/_local/topics/<topic>/`), 선택 엔진 리뷰 루프 실행, 확정 시 `spec.md`·`spec-decisions.md`를 기준 브랜치에 커밋·push |
| `/flow-plan [<name>]` | 스펙 확정 토픽 선택 또는 토픽 지정 (폴더 이동 없음) → planner 에이전트 → `docs/topics/<topic>/implementation-plan.md` 생성 (`**Commit**` 필드 포함), 계획 리뷰, 확정 시 계획을 기준 브랜치에 커밋·push |
| `/flow-impl` | Story 하나 실행 (tdd-specialist + code-reviewer 자동 호출). 각 Story 완료 후 플랜의 `**Commit**` 필드로 커밋. |
| `/flow-review` | 최종 전체 리뷰 (code-reviewer + security-reviewer 병렬). 리뷰 수정은 별도 커밋. |
| `/flow-verify` | 검증 게이트 (build → type-check → lint → test → security) |
| `/flow-docs` | 구현된 하네스 파일로 참조 문서(`docs/specs/<name>.md`) 생성·갱신, 유효한 결정 이전, 같은 커밋에서 `docs/topics/<topic>/` 삭제. `/flow-pr` 전에 실행. |
| `/flow-pr` | 브랜치 Push + GitHub PR 생성 (퍼블리시 전용). PR 제목/본문은 플랜 Commit 필드 + `.harness/templates/pr-body.md`. |
| `/flow-done` | 로컬 토픽 폴더 `docs/_local/topics/<topic>/` 삭제(아카이브 없음, 이력은 git), dev-context.json에서 토픽 제거. `pr:created` 상태 필요. |
| `/flow-init` | CLAUDE.md·AGENTS.md 프로젝트 섹션 초기화·업데이트 |
| `/flow-topic` | 등록 토픽 + `docs/topics/`의 미등록 토픽 목록 확인, 또는 등록 토픽 전환 (`/flow-topic switch <name>`) |
| `/flow-worktree <topic>` | 계획 확정(`plan:confirmed` 이상)·문서 커밋 확인 뒤 토픽을 격리 sibling worktree 로 프로비저닝 + cmux 세션 기동 (start), 또는 worktree `dev-context.json` 에서 토픽이 제거됐는지 확인 뒤 worktree 제거 (`teardown`, sync-back 없음). `/flow-impl` 이후 flow 는 worktree 세션에서 실행해 main dev-context 격리. `wf-worktree-context` 에 위임. |
| `/harness:learn` | 세션 패턴 추출 → skills/learned/에 저장 |

## 업그레이드: 토픽 문서 구조 이전

토픽 문서는 추적 폴더 `docs/topics/<topic>/`(`spec.md`·`spec-decisions.md`·`implementation-plan.md`)와 로컬 폴더 `docs/_local/topics/<topic>/`(리뷰 보고서·`story-reports/`·`review-report-*`, git-ignored)에 둔다. 스펙은 `spec:confirmed`, 계획은 `plan:confirmed` 때 기준 브랜치에 커밋·push되고, `/flow-docs`가 참조 문서 갱신 커밋에서 추적 폴더를 지우며, `/flow-done`이 로컬 폴더를 지운다(아카이브 없음).

옛 구조는 모든 토픽 문서를 git-ignored 단계 폴더(`docs/_local/backlog/<topic>/`·`docs/_local/active/<topic>/`)에 두고 단계마다 옮겼다. 이 구조로 진행 중인 토픽이 있으면 하네스 변경을 병합한 뒤 다음 순서로 옮긴다.

1. **self-sync**: 저장소 루트에서 `bash scripts/deploy-harness.sh`(인자 없이)를 실행해 `src/`의 새 스킬·스크립트를 루트에 반영한다. 배포 대상 프로젝트는 평소처럼 하네스를 다시 배포한다.
2. **이전**: `node .harness/scripts/dev-context.js migrate-layout`을 실행한다. `docs/_local/backlog/<topic>/`·`docs/_local/active/<topic>/`의 각 토픽에서 세 문서를 `docs/topics/<topic>/`로, 나머지 파일을 `docs/_local/topics/<topic>/`로 옮기고 `dev-context.json`의 경로 필드(`spec`·`plan`·`specReview`·`planReview`)를 고치고 `localDir`를 기록한다. 충돌이나 링크가 있으면 아무것도 옮기지 않고 멈춘다. 커밋하지 않으며, 두 번 실행해도 결과가 같다.
3. **커밋**: 이전 명령은 커밋하지 않는다. 옮긴 뒤 상태별로 이어 간다.
   - `spec:*`: 스펙 확정(`/flow-spec`) 때 스펙이, `/flow-plan`에서 계획이 커밋된다. `spec:confirmed`는 `/flow-plan`이 시작할 때 스펙을 먼저 커밋한다.
   - `plan:ready`·`plan:reviewing`·`plan:confirmed`: `/flow-plan` 재진입은 계획만 커밋하므로, 기준 브랜치 체크아웃에서 스펙을 먼저 커밋한다 — `node .harness/scripts/topic-docs.js commit --topic=<topic> --kind=spec`(stdin으로 커밋 메시지). 그다음 `/flow-plan`을 다시 실행해 계획을 커밋한 뒤 `/flow-worktree start`·`/flow-impl`로 진행한다.
   - `impl:*` 이후: 기준 브랜치에 따로 커밋하지 않는다. 옮겨진 추적 문서는 다음 Story 커밋과 함께 토픽 브랜치에 들어간다. 남은 Story가 없으면(`review:*` 이후) `/flow-docs`가 커밋되지 않은 폴더를 지워 문서가 git 이력에 남지 않으므로, `/flow-docs` 전에 토픽 브랜치에 `docs/topics/<topic>/`를 따로 커밋한다.
4. **worktree 토픽**: worktree에서 진행 중인 토픽은 그 worktree의 `dev-context.json`이 상태를 가지므로 그 worktree 루트에서 `migrate-layout`을 실행한다. 기존 worktree의 하네스는 hub를 self-sync해도 바뀌지 않으니 먼저 갱신한다(하네스 원본 저장소는 토픽 브랜치에 기준 브랜치를 병합한 뒤 worktree에서 `bash scripts/deploy-harness.sh`, 배포 프로젝트는 하네스 재배포). 갱신하지 않으려면 그 토픽은 옛 하네스로 끝까지 진행한다. hub에서 실행하면 hub의 `docs/_local/`과 `dev-context.json`만 바뀐다.
5. **시점**: Story 진행 도중(기준선 기록 뒤, 커밋 전)에는 실행하지 않는다. Story와 Story 사이, 작업 트리가 깨끗할 때 실행한다.

`docs/_local/done/`의 기존 아카이브는 이전 대상이 아니며 그대로 남는다.

## 에이전트

| 에이전트 | 모델 | 사용 시점 |
|---------|------|------------|
| planner | opus | 복잡한 기능 요청 시 |
| tdd-specialist | opus | /flow-impl 중 |
| code-reviewer | opus | 코드 작성 직후, /flow-impl Story 완료마다 |
| security-reviewer | sonnet | /flow-review 중, 커밋 전 |
| architect | opus | 아키텍처 결정 시 |
| build-error-resolver | sonnet | 빌드 실패 시 |
| doc-updater | sonnet | 구현 완료 후 |
| doc-reviewer | opus | 리뷰 엔진이 `claude`이거나 한 회차만 Claude로 전환할 때 (읽기 전용) |
| refactor-cleaner | sonnet | 코드 유지보수 중 |

## 자동화 훅

| 타이밍 | 훅 | 동작 |
|--------|-----|------|
| 세션 시작 | SessionStart | dev-context.json 로드, 이전 컨텍스트 복원. 하네스 원본 저장소에서는 루트 사본이 `src/`와 다르면 알림 |
| `.ts`·`.tsx` 파일 편집 후 (`Edit\|Write`) | PostToolUse (async) | 프로젝트 타입 체크 (`tsconfig.json`과 로컬 `node_modules/.bin/tsc`가 있을 때만). 연속 편집은 마지막 요청 하나로 묶고, 오류가 있으면 다음 턴에 모델에 알림 |
| JS/TS 파일(`.ts`·`.tsx`·`.js`·`.jsx`·`.mjs`·`.cjs`) 편집 후 (`Edit\|Write`) | PostToolUse | Prettier 포맷 (Prettier 설정 파일과 로컬 `node_modules/prettier`가 있을 때만) |
| 모든 도구 사용 후 | PostToolUse (async) | 세션 로그 기록 (sessions/<date>.jsonl) |
| `git push` 전 (Bash) | PreToolUse | 체크리스트를 사용자에게만 표시 (모델 컨텍스트에는 넣지 않음) |
| `gh pr merge` 전 (Bash) | PreToolUse | PR base가 `feature/*`(토픽 브랜치)일 때만 통과. develop·main 병합, 연결·루프·키워드·접두 명령·치환·래퍼·인터프리터 형태, `gh api` 병합 엔드포인트(`pulls/<n>/merge`·`merges`) 쓰기 요청과 GraphQL 병합 mutation(파일·stdin 질의 포함), base 조회 실패는 거부(fail-closed). 명령 단어는 따옴표·백슬래시·경로를 풀어 비교하고, 리다이렉션의 fd 번호·대상 단어는 명령에서 뺀다. 언급은 주석을 뺀 목록 항목(`&&`·`;`·줄바꿈으로 나뉜 파이프라인) 단위로 본다 — 병합을 언급한 항목에 치환·래퍼가 있을 때만 거부한다. heredoc·here-string 본문, 큰따옴표 안 `$(cat <<'X' … X)` 본문 속 언급은 데이터로 보되, 그 본문을 받는 항목의 모든 세그먼트가 cat·git·gh·echo 같은 데이터 명령일 때만 통과. 병렬 Story PR을 토픽 브랜치에 병합하는 용도 |
| 턴 종료 | Stop | console.log 감사. 위반 목록이 바뀔 때만 모델에 알림 |

훅은 `.claude/settings.json`에만 정의하고 command에 인자를 넘기지 않는다. SessionStart를 뺀 훅 스크립트는 이벤트 정보를 stdin JSON으로 받는다.

하네스 원본 저장소의 세션 시작 알림은 체크아웃한 브랜치의 `scripts/check-root-drift.mjs`와 `src/.harness/scripts/deploy-manifest.js`를 실행한다. 새 세션뿐 아니라 세션을 이어서 열 때, `/clear`, 대화 압축 때도 실행한다. 믿지 않는 PR은 내용을 확인하기 전에 세션이 열린 폴더에 체크아웃하지 않고, 체크아웃한 폴더에서 세션을 열거나 self-sync를 실행하지 않는다. 모두 그 PR의 코드를 실행할 수 있고 자동으로 막는 장치는 없다. self-sync가 복사한 루트 사본은 브랜치를 바꿔도 남는다.

## 컴포넌트 추가 방법

- **에이전트**: `.claude/agents/<name>.md` — YAML frontmatter (version, name, description, tools, model) + 지침
- **스킬**: `.claude/skills/<name>/SKILL.md` — YAML frontmatter (version, name, description, origin) + 내용. 신규 스킬은 5-tier prefix(`flow-`/`wf-`/`adapter-`/`stack-`/`meta-`) 중 하나를 선택해 명명한다. tier 판별 기준은 `.claude/rules/common/component-boundaries.md` 참조. **`flow-*` 스킬은 frontmatter에 `user-invocable: true`를 명시**한다 — 슬래시 커맨드 노출의 단일 진실 원천이며, 그 외 tier(`wf-/adapter-/stack-/meta-`)는 미명시 (오케스트레이터·스킬 Load 또는 capabilities 발견으로만 호출). 되돌리기 어려운 부작용(push·PR 생성, 산출물 이동·토픽 제거, worktree 제거)이 있는 `flow-pr`·`flow-done`·`flow-worktree`는 `disable-model-invocation: true`를 함께 명시해 사용자가 직접 호출할 때만 실행되게 한다. 배포 설정(`settings.json`)의 `permissions.deny`는 강제 push(`git push --force`·`-f`)를 막는다 — 접두 일치라 `git push origin x --force` 같은 형태는 통과하는 보조 방어다. `gh pr merge`는 deny 대신 PreToolUse 훅 `pr-merge-guard.js`가 PR base로 판정해 토픽 브랜치(`feature/*`)로 가는 병합만 허용한다. 훅은 Bash 도구에 넘긴 명령만 보므로 스크립트 파일 안에서 부르는 `gh pr merge`와 `gh` alias는 검사하지 못한다 — 병합은 단독 명령으로 실행한다.
- **공유 규칙**: `.harness/rules/<name>.md` 또는 `.harness/rules/typescript/<name>.md` — YAML frontmatter (version) + 규칙 (Claude + Codex 공유; coding-style, git-workflow, testing, security, typescript)
- **Claude 규칙**: `.claude/rules/common/<name>.md` — YAML frontmatter (version) + 규칙 (Claude Code 운영 규칙: agents, performance, development-workflow, component-boundaries, command-safety. Codex가 맥락 파악 목적으로 일부 참조 가능)
- **프롬프트 작성 규칙**: 모든 컴포넌트 작성·수정 시 `.claude/rules/common/prompt-authoring.md`의 7가지 규칙을 따른다.

항상 frontmatter에서 `version: 1`로 시작한다.

## 문서 버전 관리

모든 컴포넌트 파일(에이전트, 스킬, 커맨드, 규칙)은 YAML frontmatter에 정수형 `version` 필드를 포함한다.

```yaml
---
version: 1          # 정수, 1에서 시작, 각 편집마다 1씩 증가
---
```

컴포넌트 파일을 수정할 때마다 저장 전에 `version`을 1 증가시킨다.

## 질문 처리 규칙

사용자에게 질문할 때 — 명확화, 승인, 탐색 목적에 관계없이 — 항상 `AskUserQuestion` 도구를 사용한다. 첫 번째 옵션에 반드시 권장 항목을 `(Recommended)` 레이블로 포함한다.

- 확인, 접근 방식 선택, 명확화 등 모든 질문 유형에 적용
- 질문 창 밖의 내용을 읽어야 답할 수 있으면 길이와 관계없이 `.claude/skills/wf-show-then-ask/SKILL.md`를 로드해 그 절차를 따르고, 질문과 선택지만으로 답할 수 있으면 바로 묻는다
- 선택이 포함된 경우 일반 텍스트로 질문하지 않음. 예외: 백그라운드 명령을 실행하지 못할 때만 `wf-show-then-ask`에 따라 글로 묻는다
- 자연스러운 답변이 하나뿐인 경우에도 권장 옵션으로 제시하고 간략한 대안을 함께 제공

## 리뷰 엔진 스킬

리뷰 엔진 스킬(`spec-review`·`plan-review`·`eval-harness`)은 `.agents/skills/`에 위치한다. Codex CLI와 Antigravity CLI가 이 경로를 자동 탐색한다. 각 스킬은 다음을 포함한다:
- `SKILL.md` — 상세 지침 및 워크플로우
- `references/` — 지원 템플릿 및 입력 정의

두 CLI는 `.agents/skills/`의 스킬을 자동으로 찾는다. 프롬프트에 사용할 스킬 이름을 지정하여 호출한다. 어느 엔진으로 리뷰할지는 `config.review.engine`(`codex`·`antigravity`·`claude`)이 정한다. `claude` 엔진은 외부 CLI 대신 읽기 전용 에이전트 `doc-reviewer`가 같은 스킬 기준으로 리뷰한다.

### 사용 가능한 스킬

| 스킬 | 경로 | 사용 시점 |
|------|------|----------|
| `spec-review` | `.agents/skills/spec-review/` | 플래닝 시작 전 스펙 문서 리뷰 |
| `plan-review` | `.agents/skills/plan-review/` | 구현 시작 전 구현 계획 리뷰 |

### 스킬 호출 방법 (수동 리뷰)

엔진별 수동 명령(경로 명시, 권장). `/flow-spec`·`/flow-plan`이 자동 리뷰를 끈 상태에서 선택 엔진의 명령을 안내한다:

```
codex "spec-review 스킬로 docs/topics/<topic>/spec.md를 리뷰해줘"
agy -p "plan-review 스킬로 docs/topics/<topic>/implementation-plan.md를 리뷰해줘" --settings .harness/review/antigravity-settings.json
```

`claude` 엔진은 수동 명령이 없다. 자동 리뷰(`config.<spec|plan>.auto_review=true`)로 실행한다.

경로 없이 호출 — 리뷰 엔진이 `dev-context.json`에서 경로를 자동 해결:

```
codex "spec-review 스킬을 실행해줘"
codex "plan-review 스킬을 실행해줘"
```

경로를 주면 `dev-context.json`에서 찾은 경로 대신 그 경로를 쓴다. 대상 토픽과 멈추는 조건은 스킬마다 다르다.

- **plan-review**: 계획이 든 폴더의 이름을 대상 토픽으로 삼고, 그 토픽에만 기록한다. `current_topic`은 바꾸지 않는다. 토픽이 등록되지 않았거나, 등록된 경로가 다르거나, 상태가 `plan:reviewing`이 아니면 아무것도 쓰지 않고 멈춘다. 상태는 경로를 주지 않아도 확인하고, 기록하기 직전에 다시 확인한다.
- **spec-review**: 준 경로를 그대로 리뷰하고, 등록된 경로와 다르면 기록할 토픽을 묻는다. 상태는 확인하지 않는다.

### 보장 범위

자동 리뷰는 어댑터가 검증(`review-guard.js verify`)을 마친 실행에 한해 승인을 보장한다. 아래는 2026-11-30–12-01 실측(codex-cli 0.172.0, agy 1.5.20) 결과다.

- **쓰기 경계**: Codex `exec -s workspace-write`는 `$HOME/.cache/harness-review-guard/`(실행 기록 포함) 쓰기를 셸·`apply_patch` 모두 거부하고, `/tmp`·`$TMPDIR` 쓰기는 허용한다. agy 설정 프로필(`.harness/review/antigravity-settings.json`)은 세 경로 모두 셸 쓰기를 allowlist로 거부한다. agy의 파일 편집 도구 쓰기와 터미널 샌드박스 임시 디렉토리 쓰기는 1.5.20에서 미확인이다(1.5.18에서는 `$HOME` 아래 워크스페이스 밖 쓰기를 셸·파일 도구 모두 거부). 기록 보호는 이 결과에 의존하지 않는다 — 실행 기록이 바뀌면 기록 해시 불일치로 변조 의심이 되고, 상태는 메인 세션이 보관한 실행 전 값으로 복구된다(stub 재현).
- **세션 설정과 전역 allow**: agy 세션 `--settings`의 `permissions`는 사용자 전역 allow 규칙을 대체한다(전역 `command(cmux)`가 세션에서 자동 거부됨).
- **명령 실행 규칙**: 리뷰 스킬은 스킬이 지정한 셸 명령만 하나씩 실행한다(`&&`·`;`·`|` 연결 금지, 파일 목록·읽기는 파일 도구 또는 스킬의 `grep` 형식). 이 규칙을 넣기 전에는 agy spec-review가 2회 모두 자동 거부로 끝났다(연산자로 이은 명령은 `agy_tool_safety` 모니터가, 단독 `ls`는 allowlist 밖으로 거부). 규칙을 넣은 뒤 3회 모두 발행까지 끝났다.
- **잔여 위험**: 리뷰어가 `DEV_CONTEXT_PATH`를 무시하고 실제 `dev-context.json`에 `plan:confirmed`를 직접 쓴 뒤 어댑터가 검증 전에 중단되면, 검증되지 않은 승인이 남고 `/flow-impl` 게이트가 진입을 허용한다(stub 리뷰어로 재현). 어댑터가 검증까지 마치면 `plan:reviewing`으로 복구된다(stub 재현).
- **잔여 위험 (검증 뒤 쓰기, 미측정)**: 엔진 프로세스가 끝난 뒤에도 리뷰어가 띄운 백그라운드 프로세스가 남아 있으면, 검증·발행이 끝난 뒤에 실제 `dev-context.json`에 쓸 수 있다(예: 발행 뒤 `plan:confirmed` 기록). 검증은 실행 시점의 상태만 보고, 이 경우를 막는 장치는 없다. 엔진의 샌드박스 쓰기 경계(위 쓰기 경계)가 1차 방어선이다. 근본 대책(발행만 쓰는 승인 원장과 `/flow-impl` 게이트의 원장 확인)은 후속 과제다.
- **보호 대상**: 검증은 누가 썼는지 알 수 없으므로 무엇이 바뀌었는지로 판정한다. 다음이 바뀌면 변조 의심이다. 경로는 대소문자를 구분하지 않고 비교하며, 보호 경로의 상위 경로가 파일이나 링크로 바뀐 경우도 포함한다. git이 무시하는 파일은 보호 경로 안에 있어도 검사하지 않는다. 예외는 세 가지다: 첫 항목의 네 가지와 루트 지침 파일은 무시 여부와 관계없이 직접 검사하고, 숨은 `.gitignore`는 아래 규칙으로 검사한다.
  - 읽기 전용 입력, 리뷰 디렉토리, 실행 기록, 실제 `dev-context.json`의 대상 토픽
  - 대상 토픽 폴더 `docs/topics/<topic>/`의 모든 파일(새 파일 포함)
  - 저장소 루트의 폴더 `.claude/`, `.agents/`, `.harness/`, `.codex/`, `.gemini/`, `.agent/`, `_agents/`, `_agent/`
  - 저장소 루트의 지침 파일 `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `AGENTS.override.md`, `GEMINI.md`, `.mcp.json`. 디스크에서 직접 비교하므로 무시되거나 인덱스 표시로 숨겨도 검사한다
  - 모든 깊이의 `.gitattributes`, `.gitignore`, `.gitmodules` 가운데 `git status`나 커밋에 나오는 것
  - 숨은 `.gitignore`(내용이 `*`여서 자신까지 무시하는 등 `git status`에 나오지 않는 것). 든 폴더가 저장소 루트이거나, 위의 루트 경로·대상 토픽 폴더와 같거나 그 안이거나 그 상위이면 변조 의심이다. 그 밖의 폴더이면 알림만 남기고, 폴더 자체가 무시되면(예: `node_modules/`) 비교하지 않는다
  - gitlink 항목, 추적되지 않는 새 중첩 저장소
  - 아래 예외를 뺀 git 메타데이터와 HEAD
- **대상 토픽 밖 변경 (알림)**: 보호 대상이 아닌 변경은 다른 세션의 정상 쓰기와 구분할 수 없어 성공 판정에 쓰지 않는다. 대신 `changedOutsideTopic`에 넣고, 어댑터가 발행에 성공한 회차에도 출력하니 사용자가 확인한다. 형식은 `dev-context.json`의 다른 토픽·`config`는 바뀐 경로, 저장소 파일은 상대 경로, git 설정은 `.git/config: <키>`, 커밋은 `HEAD: <이전 7자리>..<이후 7자리>`다. 저장소 변경(파일·설정·커밋) 알림은 20개까지 넣고, 넘으면 마지막에 `(+<남은 개수> more)`를 붙인다. `dev-context.json` 알림과 변조 사유는 줄이지 않는다.
- **공용 git 설정의 예외**: 공용 `config`는 항목 단위로 비교한다. 리뷰하는 체크아웃의 현재 브랜치가 아닌 브랜치의 다음 세 키만 바뀌어도 통과하고 알린다. 나머지 항목의 키·값·순서가 달라지거나, 설정이 일반 파일이 아니거나, 해석되지 않으면 변조 의심이다. 실행 기록에는 원격 URL 같은 값을 해시로만 남긴다.
  - `branch.<이름>.remote`: 값이 실행 전 설정에 `url`이 있는 원격 이름이거나 `.`일 때
  - `branch.<이름>.merge`: 값이 `refs/heads/`로 시작할 때
  - `branch.<이름>.vscode-merge-base`: 값은 제한하지 않는다
- **커밋 허용 조건**: 리뷰 중 HEAD 커밋이 바뀌면 다음을 모두 만족할 때만 통과하고 커밋 범위를 알린다. 하나라도 어긋나거나 확인하지 못하면 변조 의심이다.
  - `.git/HEAD` 파일이 그대로다(브랜치를 바꾸지 않았다).
  - 기록한 커밋이 새 커밋의 조상이다. `git replace`는 무시하고, 비교에 쓰는 커밋과 트리 객체의 해시를 다시 계산해 확인한다.
  - 두 커밋의 최종 차이에 보호 대상이 없다. 보호 대상을 바꾼 커밋을 뒤 커밋이 그대로 되돌렸으면 통과하고 커밋 범위만 알린다.
- **권한 거부 검사**: 표준 오류의 `auto-denied` 검사는 antigravity 엔진에만 적용한다. codex의 표준 오류에는 읽은 파일의 내용이 섞여 글자만으로는 거부를 구분할 수 없다.
- **잔여 위험 (일반 파일 변경)**: 리뷰어가 보호 대상이 아닌 파일을 고치거나 커밋해도 회차는 실패하지 않고 알림만 남는다. 다른 브랜치의 추적 대상을 바꾼 경우도 같으며, 이후 그 브랜치의 `git pull`·`git push`가 다른 브랜치를 향할 수 있다. git이 무시하는 파일의 변경은 알림에도 나오지 않는다. 루트 지침 파일과 숨은 `.gitignore`는 예외다("보호 대상").
- **잔여 위험 (git 상태로 숨긴 변경)**: 추적 파일에 `--skip-worktree`나 `--assume-unchanged`를 걸고 고치면 보호 대상이어도 드러나지 않는다. 디스크에서 직접 비교하는 루트 지침 파일은 예외다. 추적되는 `.gitignore`에 걸고 고치면 그 규칙이 숨기는 보호 경로의 새 파일도 드러나지 않고 알림도 없다. 보호 경로에 새 파일을 만들고 `git add -N`으로 인덱스에 올린 뒤 두 표시 중 하나를 걸어도 같다(숨은 `.gitignore`와 대상 토픽 폴더 포함). `git symbolic-ref`로 현재 브랜치의 ref를 다른 브랜치에 연결하면 `.git/HEAD`가 그대로라 브랜치 전환으로 잡히지 않는다.
- **잔여 위험 (검사하지 않는 지침과 무시 파일)**: 다음 변경은 변조로 판정하지 않는다.
  - 보호 폴더나 대상 토픽 폴더 안에서 실행 전부터 있던 규칙이 무시하는 경로(예: `.claude/settings.local.json`, `.claude/sessions/`). 새 파일도 같고 알림도 없다. 폴더는 무시되지 않고 파일만 숨은 `.gitignore`는 "보호 대상"의 규칙을 따른다.
  - 보호 대상 밖 하위 폴더의 지침 파일(예: `sub/AGENTS.md`, `sub/CLAUDE.md`). `git status`에 보이면 알림만 남고, 무시되면 알림도 없다.
  - 지침·설정 파일이 가리키는 다른 파일(예: `@path`로 가져오는 파일, 심볼릭 링크의 대상, `.gemini/config.json`이 지정한 폴더, Codex 사용자 설정의 `project_doc_fallback_filenames`에 적은 이름).
  - 홈 폴더의 설정. 사용자 전역 git 무시 파일을 리뷰 중에 바꿔 숨기는 경우를 포함하며, 엔진의 쓰기 경계가 막는 범위로 본다.
- **잔여 위험 (숨기는 다른 방법)**: 2026-12-24에 임시 저장소에서 재현했다. 다음 방법으로 숨기면 보호 대상의 변경도 변조로 판정하지 못한다.
  - 보호 경로와 무관한 폴더에 숨은 `.gitignore`를 두고 그 안에 `.gitattributes`, `.gitmodules`나 새 중첩 저장소를 만드는 경우. 새로 만들거나 바꾼 `.gitignore`만 알림에 나오고, 전부터 있던 것이거나 폴더가 이미 무시되면 알림도 없다.
  - 실행 전부터 저장소의 무시 규칙(`core.excludesFile`, `.git/info/exclude` 링크)이 작업 트리 안의 파일을 가리킬 때 그 파일을 바꾸는 경우. 루트 지침 파일은 예외다.
  - 보호 폴더의 읽기 권한을 없애 git이 새 파일을 나열하지 못하게 하는 경우. 알림도 없다.
- **알려진 오탐**: 리뷰 중 `git gc`가 `.git/info/refs`를 만들거나 바꾸면 정상 회차도 변조 의심이 된다.
- **시작하지 못하는 저장소**: 공용 `config`가 심볼릭 링크 등 일반 파일이 아니거나 해석되지 않으면, 비교할 기준이 없어 `snapshot`이 오류로 끝난다.
- **git 메타데이터**: snapshot은 리뷰어 실행 전에 git 위치(`.git` 포인터, `commondir`·`gitdir`·`HEAD`, 공용 `config`·`info/`·`hooks/`, `config.worktree`, 저장소 설정의 include 파일과 include가 가리키는 경로)의 상태를 기록한다. 검증은 git을 실행하기 전과 후에 이를 다시 비교하고, 실행 전에 허용하지 않는 변경이 있으면 저장소에서 git을 실행하지 않고 변조 의심으로 끝낸다. 바뀐 공용 `config`는 저장소 밖에서 표준 입력으로만 해석한다. snapshot 이후의 git 호출은 기록된 위치(`GIT_DIR`·`GIT_COMMON_DIR`·`GIT_WORK_TREE`)로 고정하고 외부 diff·textconv·fsmonitor·전역 attributes를 끈다. 공용 `config`와 HEAD 커밋은 위의 예외를 적용하고, 나머지 메타데이터는 조금이라도 바뀌면 변조 의심이다. git 호출은 서브모듈 안으로 들어가지 않고(`--ignore-submodules=all`, `submodule.recurse=false`) 인덱스 갱신 쓰기도 하지 않으며(`GIT_OPTIONAL_LOCKS=0`), 인덱스의 gitlink 항목(경로·커밋)이 추가·변경되면 변조 의심이다. 서브모듈 작업 트리 안의 변경은 검사하지 않는다(gitlink 변경이나 추적되지 않는 새 중첩 저장소는 잡힌다). 실행 전부터 있던 사용자 설정(전역 `~/.gitconfig`에 정의된 필터 등)은 신뢰하며, 워크스페이스의 `.gitattributes`가 그런 필터를 발동시킬 수 있다.
- **agy 질문 분기**: 호출자 기록 모드 프롬프트에 대상 경로가 빠지고 `dev-context.js`로도 경로를 해결하지 못하면 리뷰 스킬은 질문하지 않고 멈춘다(plan-review 1회 실측). 보고서 발행과 상태 변경은 없다(헤드리스 빈 답 버그가 발현될 질문 호출 자체가 일어나지 않음).
- **시간 제한**: agy는 `--print-timeout 600s`다. 120s에서는 실제 스펙의 spec-review가 시간 초과로 끝났다(60KB 스펙은 113.6s로 여유가 작았다). 어댑터의 Bash 호출 제한도 도구 최대치인 600000ms라, agy가 600s를 다 쓰면 Bash 호출이 먼저 끝나 `exit=` 줄이 없는 시간 초과로 처리될 수 있다. 넘으면 변조 신호가 없는 한 전환 가능한 실패로 분류되어 그 회차만 Claude 전환을 묻는다(발행 없음, 설계 동작이며 미측정).
- **agy 할당량 초과 문구**: 미확인. 확인 전까지 "그 밖의 비-0 종료"로 처리한다.
- **앵커 검사 명령**: spec-review의 결정 기록 앵커 검사는 `node .harness/scripts/spec-anchor-check.js`로 실행하며, 이 명령은 agy allowlist에 있다. 이전의 `node -e` 형식은 결정 행이 있는 토픽에서 3회 모두 자동 거부됐다(2026-12-24, agy 1.6.4). 지금 형식은 `accepted` 행과 `rejected` 행이 있는 토픽에서 발행까지 끝났다(2026-12-28, agy 1.6.4, 3회).

### spec-review 스킬

8개 품질 게이트 기준으로 스펙 문서를 리뷰하고 리뷰 보고서를 생성한다.

**실행 시점**: `/flow-spec`이 스펙 초안을 생성한 후, `/flow-plan` 전.

**검토 항목**:
1. 목표 명확성 — 목표가 구체적이고 검증 가능한지
2. Non-goals 명시 — 범위 경계가 명확히 정의됐는지
3. 아키텍처 충분성 — 플래닝에 충분한 아키텍처가 포함됐는지
4. 의사결정 근거 — 설계 결정에 근거가 있는지
5. Open Questions — 미결 결정이 문서화됐는지
6. 내부 일관성 — 섹션 간 모순이 없는지
7. 구현 가능성 — 구현 시작에 충분히 구체적인지
8. 범위 적정성 — 너무 크거나 작지 않은지

**출력**: `docs/_local/topics/<topic>/spec-review-<yymmddhhmmss>.md`

**결정**: `READY` | `READY WITH NOTE` | `NOT READY`

### plan-review 스킬

8개 품질 게이트 기준으로 구현 계획을 리뷰하고 리뷰 보고서를 생성한다.

**실행 시점**: `/flow-plan`이 `implementation-plan.md`를 생성한 후, `/flow-impl` 전.

**검토 항목**:
1. 목표 커버리지 — 모든 스펙 목표가 최소 하나의 Story로 커버되는지
2. Non-goals 준수 — 플랜이 스펙 Non-goals를 구현하지 않는지
3. Story 독립성 — 각 Story가 독립적으로 실행 가능한지
4. 완료 기준 명확성 — 완료 기준이 객관적으로 검증 가능한지
5. Story 타입 정확성 — Story 타입이 작업 항목과 일치하는지
6. Story 규모 적정성 — 각 Story가 단일 커밋 단위에 맞는지
7. 구현 순서 타당성 — Story 순서가 의존 관계를 따르는지
8. 범위 초과 없음 — 스펙 범위를 벗어난 Story가 없는지

**출력**: `docs/_local/topics/<topic>/plan-review-<yymmddhhmmss>.md`

**결정**: `READY` | `READY WITH NOTE` | `NOT READY`

## dev-context.json 설정 키

| 키 | 기본값 | 동작 |
|----|--------|------|
| `config.spec.auto_review` | `false` | `/flow-spec` Step 4에서 `adapter-review-cli` 스킬을 "Run Review"로 자동 실행(선택 엔진으로 리뷰하고 검증한 보고서만 발행) (최대 3회 루프, READY/READY WITH NOTE 시 종료). `false` 또는 빈 출력이면 기존 수동 안내를 출력하고 정지. |
| `config.plan.auto_review` | `false` | `/flow-plan` Step 7에서 `adapter-review-cli` 스킬을 "Run Review"로 자동 실행(선택 엔진으로 리뷰하고 검증한 보고서만 발행) (최대 3회 루프, READY/READY WITH NOTE 시 종료). `false` 또는 빈 출력이면 기존 수동 안내를 출력하고 정지. |
| `config.review.engine` | `codex` (빈 값) | spec·plan 리뷰 엔진: `codex`·`antigravity`·`claude`. 허용 밖 값이면 리뷰를 시작하지 않고 정지한다. 자동 실행에서는 어댑터가 리뷰 상태(`specReview`·`planReview`·`plan:confirmed`/`plan:ready`)를 기록하고, 수동 실행에서는 리뷰 스킬이 기록한다. 외부 엔진이 전환 가능한 실패로 멈추면 그 회차만 Claude로 바꿀지 묻는다. |
| `config.graphify.targets` | `[]` (빈 배열) | graphify 분석 대상 디렉토리 배열. 미설정·빈 배열이면 풀 빌드를 거부하고 사용자에게 명시 설정을 요구(hard error). 본 하네스 권장값 `["./src", "./docs/specs", "scripts"]`. |

**관례**: 빈 출력(`""`)은 `false`로 처리한다. `true` 문자열과 정확히 일치할 때만 자동 루프가 실행된다.

```bash
# 조회
node .harness/scripts/dev-context.js read --field=config.spec.auto_review
node .harness/scripts/dev-context.js read --field=config.plan.auto_review
node .harness/scripts/dev-context.js read --field=config.graphify.targets

# 활성화 (로컬 dev-context.json)
node .harness/scripts/dev-context.js set-field --field=config.spec.auto_review --value=true
node .harness/scripts/dev-context.js set-field --field=config.plan.auto_review --value=true
node .harness/scripts/dev-context.js set-field --field=config.graphify.targets --value='["./src","./docs/specs","scripts"]'
```

## Codex CLI와의 차이점

| 기능 | Claude Code | Codex CLI |
|------|------------|-----------|
| 컨텍스트 파일 | `CLAUDE.md` | `AGENTS.md` |
| 스킬 | `.claude/skills/` (관례 기반, 자동 로드) | `.agents/skills/` (Codex·Antigravity 자동 탐색) |
| 훅 | 지원됨 | 미지원 |
| 커맨드 | `/slash` 커맨드 | 지침 기반 |

## graphify 사용 가이드

graphify는 코드베이스·문서·연구 자료를 지식 그래프로 변환해 god nodes·surprising connections·community 구조를 시각화하는 Stage 1 평가 도구다. 본 하네스에서는 시범 빌드(Stage 1)로 채택 여부를 판단하며, 통과 시 Stage 2 spec을 별도로 작성한다.

### 포지셔닝: 네비게이션은 LSP, graphify는 on-demand 아키텍처 조감

graphify는 코드 네비게이션 도구가 아니다. 심볼 정의 찾기·참조 추적·파일 구조 파악 같은 일상 네비게이션은 LSP 기반 도구(serena 등)가 라이브로 처리한다 — 항상 최신·타입 인지·정확하며, precomputed 그래프보다 신선도·정확도에서 우위다. 배포 대상 프로젝트가 LSP 기반 의미 검색 도구를 이미 쓰면 graphify를 그 위에 자동 갱신으로 얹지 않는다. 중복이며, LSP가 라이브로 답하는 것을 매 턴/커밋 리빌드로 근사하는 비용만 든다.

graphify의 고유 가치는 LSP가 못 하는 **전체 코드베이스 조감**이다 — god nodes(중심성 높은 추상), community 구조, 의외의 결합. 이건 **on-demand 1회성 빌드**로 얻는다. 분기 전·대규모 리팩토링 전 아키텍처 점검 시점에 한 번 돌린다. 상시 자동 갱신(커밋 훅·턴 종료 훅) 통합은 본 하네스 기본값이 아니다.

### 분석 대상 설정 (config.graphify.targets)

graphify 빌드의 분석 대상은 `dev-context.json`의 `config.graphify.targets` 배열에 정의한다. 미설정·빈 배열이면 풀 빌드를 거부하고 사용자에게 명시 설정을 요구한다 (hard error). 본 하네스(prose 중심 메타 저장소) 권장값은 `["./src", "./docs/specs", "scripts"]`다.

배포 대상 프로젝트는 실제 코드 디렉토리(`./src`, `./packages`, `./apps` 등 해당 프로젝트의 소스 루트)를 targets로 지정한다 — AST 채널이 주축이 되어야 빌드 비용이 통제된다. 하네스 인프라 디렉토리(`./.claude`, `./.harness`)는 마크다운 중심이라 graphify 빌드가 LLM 추출 의존(고비용)으로 기울고, 그 구조 정보는 LSP 도구·`harness-guide.md`가 이미 더 싸게 제공하므로 targets에서 제외한다. 코드가 거의 없는 마크다운 중심 프로젝트는 빌드 비용 대비 효용이 낮으니 도입 전 비용을 가늠한다.

```bash
# 조회
node .harness/scripts/dev-context.js read --field=config.graphify.targets

# 설정 (본 하네스 예시)
node .harness/scripts/dev-context.js set-field --field=config.graphify.targets --value='["./src","./docs/specs","scripts"]'
```

### 권장 호출 형태

`config.graphify.targets` 배열의 길이에 따라 호출 형태가 달라진다. `graphify <path>`를 셸에서 직접 부르는 형태는 쓰지 않는다(v0.7.11에서 `error: unknown command '<path>'`로 실패).

**targets 1개**: 에이전트 세션에서 슬래시 커맨드로 빌드한다.

```
/graphify ./src
```

**targets 2개 이상 (본 하네스 — `["./src", "./docs/specs", "scripts"]`)**: 디렉토리별로 `graphify extract`를 실행한 뒤 `merge-graphs`로 결합한다. `extract`는 결과를 대상 디렉토리 안의 `graphify-out/`에 쓴다. `<backend>`는 API 키를 설정한 백엔드다.

```
uv run graphify extract ./src --backend <backend>
uv run graphify extract ./docs/specs --backend <backend>
uv run graphify extract scripts --backend <backend>
uv run graphify merge-graphs ./src/graphify-out/graph.json ./docs/specs/graphify-out/graph.json scripts/graphify-out/graph.json --out graphify-out/graph.json
```

하위 디렉토리의 `graphify-out/`은 아래 gitignore 정책(루트 경로 기준)에 걸리지 않으므로 병합 뒤 커밋하지 않는다.

배포 프로젝트도 같은 패턴을 쓰고, 자신의 소스 루트를 `targets`에 직접 명시한다 (`./src` 단일 구조든 모노레포 `./apps`·`./packages`든). 마크다운 중심 인프라 디렉토리(`./.claude`, `./.harness`)는 제외한다.

### 출력 위치

실행 디렉토리 기준 `graphify-out/`에 산출물이 생성된다:

- `GRAPH_REPORT.md` — 사람이 읽는 요약 (god nodes, surprising connections, community 구조)
- `cost.json` — 빌드 사용량 (input/output token, 비용 추이)
- `graph.json`, `graph.html` — 시각화·기계 처리용 그래프 데이터
- `manifest.json` — incremental update(`graphify update <path>`) 기준이 되는 파일 매니페스트
- `cache/`, `.graphify_*` — 내부 캐시·메타데이터

### gitignore 정책 요약

루트 `.gitignore`에 다음 정책이 적용돼 있다:

```
graphify-out/*
!graphify-out/GRAPH_REPORT.md
!graphify-out/cost.json
```

`graphify-out/` 디렉토리 내부는 모두 ignore되며, `GRAPH_REPORT.md`(사람용 요약)와 `cost.json`(사용량 추이)만 tracked로 노출된다. graph.json·graph.html·cache·메타파일은 PR diff에 포함되지 않는다.

### user-level 사전 조건

graphify CLI는 사용자 환경에 1회 설치한다:

```
pip install graphifyy
graphify install
```

uv 환경(권장 — 시스템 Python 오염 방지)에서는 동등한 명령으로 프로젝트 한정 가상 환경에 설치한다:

```
uv venv .venv
uv pip install graphifyy
uv run graphify install
```

이후 호출은 `uv run graphify ...` 형태를 사용한다 (또는 `.venv` 활성화). Claude Code subagent 경유로 동작하므로 별도 API 키는 불필요하다. 설치는 사용자 책임이며 본 하네스 저장소에는 의존성을 추가하지 않는다.

**배포된 하네스 프로젝트의 추가 사전 조건**: 위 gitignore 정책(`graphify-out/*` + `!GRAPH_REPORT.md` + `!cost.json`)과 `.venv/` ignore는 **본 하네스 저장소의 루트 `.gitignore`에만 적용**된다. `deploy-harness.sh`는 `.gitignore`를 동기화 대상에서 제외하므로, 배포된 하네스를 사용하는 프로젝트는 graphify를 실행하기 전에 자신의 `.gitignore`에 다음 4줄을 직접 추가한다:

```
.venv/
graphify-out/*
!graphify-out/GRAPH_REPORT.md
!graphify-out/cost.json
```

추가하지 않으면 `graph.json`, `graph.html`, `cache/`, `manifest.json`, `.venv/` 같은 산출물이 커밋 대상으로 노출된다.

### 갱신 (uv run graphify update)

코드·문서 변경 후 `graphify-out/`을 갱신할 때는 다음 명령을 사용한다. AST-only 분석이므로 LLM 호출이 없고 비용이 발생하지 않는다.

```
uv run graphify update "<path>"
```

`<path>`는 변경된 파일 또는 디렉토리. 공백이나 특수 문자가 포함된 경로는 따옴표로 감싼다. v1에서 새 파일 추가 시 manifest 갱신 동작은 미확정(Open Question 2)이므로, 신뢰할 수 있는 갱신이 필요하면 풀 빌드(`### 권장 호출 형태` 절차 재실행)로 폴백한다.

### graphify CLI 미설치·호출 실패 시 fallback

`uv run graphify ...` 호출이 실패하거나 graphify CLI가 설치되지 않은 환경에서는 grep/glob/Read 도구로 회귀해 작업을 진행한다. CLI 설치는 위 `### user-level 사전 조건` 섹션의 `pip install graphifyy` (또는 `uv pip install graphifyy`) 절차를 참고한다. 풀 빌드는 사용자에게 명시 안내한 뒤 실행한다.

### Stage 2 진행 조건

spec §4의 5개 검증 기준(시범 빌드 성공·god nodes 4개 이상 + 기대-외 1개 이상·surprising connections 1개 이상 + 미인지-관계 1개 이상·빌드 시간 < 10분·input token < 1M) 중 4개 이상을 충족하면 Stage 2 spec 작성을 권고한다. 기준 미달 시 평가 보고서에 보류 사유를 기록한다.
<!-- harness-guide:end -->
