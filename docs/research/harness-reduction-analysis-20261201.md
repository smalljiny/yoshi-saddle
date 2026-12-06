# 하네스 제거·축소 대상 분석

*작성: 2026-12-01 (같은 날 재검토 반영) | 대상: yoshi-saddle `src/`와 루트 | 관련: `harness-spec-adoption-20261201.md`(도입 후보 분석)*

## 1. 개요

현재 하네스에서 제거하거나 축소해야 할 것을 찾았다. 1차 분석은 대상을 넓게 잡았으나, 재검토에서 대부분을 철회했다. 보수적으로 판단한 결론은 다음과 같다.

- **제거**: 2건 (`memory-persist` 훅, `.claude/hooks/hooks.json`)
- **축소**: 1건 (가이드의 graphify 절을 참조 문서로 옮김)
- **수정·갱신**: 9건. 고장 났거나 낡았지만 기능 자체는 유지한다
- **철회**: 15건. 1차 분석의 근거가 약했거나 설계 의도를 놓쳤다

이 문서는 분석만 담는다. 파일은 변경하지 않았다.

## 2. 판단 기준

제거·축소는 아래 두 조건을 모두 만족할 때만 권고한다.

1. 고장이나 무효가 직접 확인됐다(스크립트 본문, 실행 결과, 공식 문서).
2. 설계 문서에 그 요소를 두는 이유가 없거나, 있어도 지금 그 이유가 성립하지 않는다.

**사용 기록이 없다는 것은 제거 근거로 쓰지 않는다.** 호출 기록은 2026-11-24 ~ 12-01의 1주일치뿐이고, 그 기간 업무는 하네스 자체 개발이었다. 다른 종류의 업무에서 쓰이는 요소는 이 기록에 나타나지 않는다.

### 확인한 것

| 근거 | 내용 |
|---|---|
| 훅 스크립트 본문 | `src/.claude/scripts/hooks/*.js` 8개 전부 읽음 |
| 세션 로그 | `.claude/sessions/*.jsonl` 2,725줄 전부 `"tool":"unknown"` |
| Claude Code hooks 레퍼런스 | `https://code.claude.com/docs/en/hooks.md`. 하위 에이전트가 문서 앞 100,000자를 읽고 요약했다. 인용은 원문과 글자 단위로 대조하지 않았다 |
| 워크플로우 배선 | 각 에이전트·스킬 이름이 `flow-*`·`wf-*`·커맨드에서 호출되는 위치 |
| `learned/` 본문 | 9개 전부 읽고 상시 규칙과 대조 |
| 설계 문서 | `docs/specs/cross-platform-support.md`, `docs/specs/meta/eval-harness.md`, `docs/specs/graphify-integration.md` |

hooks 레퍼런스에서 확인한 사실은 다음과 같다.

- `CLAUDE_TOOL_NAME`, `CLAUDE_TOOL_INPUT_FILE_PATH`, `CLAUDE_TOOL_INPUT_COMMAND`, `CLAUDE_SESSION_ID` 환경 변수는 문서에 없다. 도구 이름·경로·명령·세션 ID는 stdin JSON(`tool_name`, `tool_input.file_path`, `tool_input.command`, `session_id`)으로 전달된다.
- exit 0으로 끝난 훅의 stderr는 Claude에게 전달되지 않는다.
- 평문 stdout이 컨텍스트에 들어가는 이벤트는 `SessionStart`, `UserPromptSubmit` 등이다. `PreToolUse`, `PostToolUse`, `Stop`은 그 목록에 없다.
- `hooks/hooks.json`은 플러그인용 위치다. 프로젝트 훅은 `.claude/settings.json`에 정의한다.

## 3. 제거

| # | 대상 | 근거 |
|---|---|---|
| R1 | `memory-persist` 훅 | 매 턴 종료마다 `dev-context.json` 전체를 비원자적으로 다시 써서 토픽의 `updatedAt`만 갱신한다. `dev-context.js`가 상태를 바꿀 때마다 같은 필드를 이미 갱신하고, 이 값을 읽는 컴포넌트가 없다. 이득은 없고 상태 파일이 깨질 위험만 있다 |
| R2 | `.claude/hooks/hooks.json` | `settings.json`과 구조가 다른 사본이다. Claude Code는 프로젝트 수준에서 이 파일을 읽지 않는다. 읽는 쪽은 `harness-audit.js`뿐이다. 감사 스크립트를 `settings.json` 기준으로 고친 뒤(F4) 제거한다 |

## 4. 축소

| # | 대상 | 근거와 조치 |
|---|---|---|
| S1 | `harness-guide.md`의 graphify 절(124줄) | 가이드 스스로 "이 호출 형태는 v0.7.11에서 실패한다"고 적어 둔 명령 블록이 매 세션 실린다. 가이드도 graphify를 "분기 전·대규모 리팩토링 전 1회성 빌드"로 규정한다. 포지셔닝 문단과 `config.graphify.targets` 안내만 가이드에 남기고, 호출 형태·설치·gitignore 절은 `docs/specs/graphify-integration.md`로 옮긴다. 내용을 지우는 것이 아니라 위치를 옮기는 것이다 |

가이드는 `AGENTS.md`의 `harness-guide:begin/end` 마커 사이에도 그대로 들어가므로 Codex 쪽 분량도 같이 줄어든다.

## 5. 수정·갱신 (기능은 유지)

| # | 대상 | 상태 | 조치 |
|---|---|---|---|
| F1 | 훅 입력 방식 | `session-logger`, `type-check`, `prettier-format`, `git-push-review`가 없는 환경 변수를 인자로 받아 한 번도 의도대로 동작하지 않았다 | stdin JSON을 읽게 고친다(도입 분석 D1). `type-check`·`prettier-format`은 `Write`도 매처에 넣는다 |
| F2 | `suggest-compact`, `console-log-audit` | 메시지를 stderr에 쓰고 exit 0 한다. 이 출력은 Claude에게 전달되지 않는다. `suggest-compact`는 없는 `CLAUDE_SESSION_ID` 대신 `PPID`로 횟수를 센다 | 전달 경로를 고친다(JSON `additionalContext` 또는 exit 2). `suggest-compact`의 기준 50회는 1M 컨텍스트에 맞는지 다시 정한다 |
| F3 | `git-push-review` | F1을 고쳐도 `PreToolUse`의 평문 stdout은 컨텍스트에 들어가지 않는다 | 안내로 둘지 차단 관문(도입 분석 G2)으로 바꿀지 정한 뒤 다시 쓴다 |
| F4 | `harness-audit.js`와 `/harness:audit` | 훅이 죽어 있는데도 61/70(87%)을 준다. 없어진 `.claude/commands/dev/verify.md`를 만들라고 권한다. 기준표가 2026-04-15다 | 기준표를 `flow-*` 스킬과 `settings.json` 기준으로 갱신한다. 파일 존재만 보지 말고 훅 동작을 본다 |
| F5 | 옛 커맨드 이름 | `/dev:impl` 등이 18개 파일 31곳에 남아 있다. 에이전트 7개의 description 포함 | `flow-*` 이름으로 고친다 |
| F6 | 죽은 `references/` 경로 | 저장소에 `references/` 디렉토리가 없다. 가이드의 `references/` 절과 `planner`, `meta-skill-creator`, `stack-prompt`의 `references/prompt-master/...` 참조가 가리키는 곳이 없다 | 디렉토리를 복원하거나 참조를 지운다 |
| F7 | `performance.md` | 모델 표가 Haiku 4.5 / Sonnet 4.6 / Opus 4.7이고 "31,999 토큰" 설명이 낡았다 | 현재 모델 기준으로 갱신한다 |
| F8 | `stack-*` 16개 | `stack-langchain`의 모델 ID가 `claude-sonnet-4-20250514`다. 다른 스킬의 낡은 정도는 확인하지 않았다 | 내용을 갱신한다. `stack-claude-api`는 Claude Code 내장 `claude-api` 스킬과 겹치는지 검토한다 |
| F9 | `learned/` 9개 | `learned/<이름>/SKILL.md`로 한 단계 더 들어가 있어 이 세션의 스킬 목록에 하나도 나타나지 않았다. 4개에 옛 `/dev:` 표기가 있다 | 스킬 목록에 노출되게 할지 정한다. 컨텍스트 비용이 없으므로 지울 이유는 없다 |

## 6. 철회한 판단

1차 분석에서 제거·축소로 분류했으나 재검토에서 뒤집은 항목이다.

| 대상 | 1차 판단 | 철회 이유 |
|---|---|---|
| `stack-*` 16개 | 선택 설치로 전환 | 미사용은 업무 종류 때문이었다(사용자 확인). 필요할 때만 읽혀 상시 비용이 거의 없다 → F8 |
| `build-error-resolver`, `doc-updater`, `refactor-cleaner` | 호출 0회 | 각각 `wf-verification`(관문 실패 시), `flow-docs`(전면 재작성 시), `flow-impl`(refactor 타입 Story)에 배선돼 있다. 조건이 생기지 않았을 뿐이다 |
| `architect`, `database-reviewer` | 호출 0회 | `architect`는 자동 활성 규칙 대상이다. `database-reviewer`는 `stack-postgres`와 짝이다. 둘 다 하네스 개발 업무에서는 불릴 일이 없다 |
| 검색 어댑터 3종, `skill-registry` | 하나로 축소 | `flow-spec`의 리서치 단계에 배선돼 있다. `docs/research/research-*.md` 8개가 11/17~11/29에 생성됐다 |
| `wf-coding-standards`, `wf-agent-debug` | 삭제 | 참조 0건은 사실이나 `stack-*`와 같은 필요 시 로드형 스킬이다. `wf-coding-standards`는 `coding-style.md`와 내용이 겹치므로 F8 갱신 때 함께 본다 |
| `flow-checkpoint` | 축소 | 근거가 1주일 미사용뿐이었다 |
| `session-logger`, `suggest-compact`, `git-push-review`, `console-log-audit` | 삭제 | 고장이지 불필요가 아니다 → F1~F3 |
| `harness-audit.js`, `harness-optimizer`, `/harness:learn`, `wf-continuous-learning` | 삭제 | 기준이 낡았고 죽은 로그에 기댈 뿐이다. F1·F4를 하면 살아난다 |
| `learned/` 중 6개 | 삭제 | 본문을 대조했다. 핵심 패턴은 상시 규칙에 있지만 `test-guard-precedence`(실패 메시지 단언)와 `prototype-pollution-defense-cli`(두 층이 필요한 이유)에는 규칙에 없는 내용이 있다 → F9 |
| `.claude/evals/*.log`, `graphify-out/` | 추적 해제 | 둘 다 설계다. `eval-harness.md`는 실행 이력을 로그에 누적한다고 정하고, `.gitignore`는 `GRAPH_REPORT.md`·`cost.json`을 의도적으로 추적한다 |
| 가이드의 Codex 스킬 절 | 축소 | 가이드는 `AGENTS.md`에 임베드되어 Codex도 읽는다 |
| `AGENTS.md` | 중복 축소 | `flow-init`이 가이드를 마커 사이에 조립해 넣는 구조다. 중복이 아니라 생성물이다 |
| Message Catalogs 절 분리 | 별도 파일로 | 34개 파일이 이 경로를 참조하고 31개가 절 이름까지 가리킨다. 옮기는 비용이 이득보다 크다 |
| `prompt-authoring.md` | 한 줄 규칙 7개로 | 규칙이 유효하고 Before/After 예시가 규칙의 일부다. 도입부의 "Opus 4.7" 전제만 필요하면 고친다 |
| `agents.md`의 Read-before-Edit 절 | 삭제 | 이 세션 환경에서만 확인한 동작이다. 남겨 두어도 해가 없다 |
| Windows 대응 코드 | 축소 | `cross-platform-support` 토픽으로 의도해서 넣은 기능이다 |
| TS 전용 규칙 | 조건부 `@import` | 배포 템플릿의 기본값이다 |

워크플로우 흐름도가 `harness-guide.md`, `development-workflow.md`, `git-workflow.md` 세 곳에 실리는 것은 사실이다. 세 문서의 독자와 초점이 달라 지금은 그대로 둔다. 한 곳을 고칠 때 나머지가 어긋나지 않는지만 본다.

## 7. 결정이 필요한 것

| # | 대상 | 상황 |
|---|---|---|
| Q1 | 메시지 카탈로그 체계 | 하네스에서 가장 큰 복잡도 승수다. 카탈로그 약 5,200줄, 스크립트·테스트 3,742줄, 토큰 312곳, `lang.js` 호출 지시 56곳. 제거·축소는 권하지 않는다. 새 컴포넌트마다 이 비용이 붙는다는 점만 적어 둔다 |
| Q2 | `docs/specs/` 37개(4,769줄) | 토픽 이름 파일이 쌓이는 구조이고 4개에 옛 `/dev:` 표기가 있다. 문서 체계 재편(도입 분석 P7)과 함께 다룬다 |

## 8. 권장 순서

| 순서 | 묶음 | 포함 | 비고 |
|---|---|---|---|
| 1 | 훅 수정 | F1~F3, R1 | 도입 분석의 hook-input-fix 토픽에 합친다 |
| 2 | 감사 갱신 | F4, R2 | F1 뒤에 한다 |
| 3 | 낡은 표기 정리 | F5~F7, S1 | 서로 독립이라 한 토픽으로 묶을 수 있다 |
| 별도 | 스킬 내용 갱신 | F8, F9 | 축소가 아니라 내용 갱신이다 |

모든 변경은 `src/`에 하고 루트로 동기화한다. 지금 루트에는 로컬 패치(`provision.sh` 등)가 있다. self-sync 전에 그 패치를 `src/`로 먼저 옮긴다(도입 분석 D3).

## 부록: 호출 기록 (참고용)

세션 기록 152개(2026-11-24 ~ 12-01) 집계다. 제거 근거로 쓰지 않았다.

| 종류 | 집계 |
|---|---|
| 슬래시 커맨드 | `/flow-spec` 68, `/flow-worktree` 22, `/flow-impl` 22, `/flow-pr` 15, `/flow-review` 14, `/flow-plan` 14, `/flow-verify` 12, `/flow-docs` 12, `/flow-done` 10, `/codex:setup` 4 |
| 서브에이전트 | code-reviewer 110, general-purpose 46, prompt-engineer 22, planner 16, security-reviewer 14, tdd-specialist 10 |
