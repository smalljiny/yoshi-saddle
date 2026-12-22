# 편집 관문 최소 설계

*작성: 2026-12-01 | 정리: 2026-12-22 | 관련 이슈: #77(도입 판단), #125(관측 모드)*

`PreToolUse`에서 단계에 맞지 않는 편집을 감지하는 관문의 설계 초안이다. 구현하지 않았다. 이슈에 없는 경로 분류, 단계별 판정표, 잘못 막히는 흐름 17건을 담고 있어 #125를 구현할 때 출발점으로 쓴다.

**쓰기 전에 고칠 것**

- 토픽 문서 위치가 바뀌었다. `docs/_local/backlog/`·`active/`는 이제 `docs/topics/<topic>/`(추적)과 `docs/_local/topics/<topic>/`(로컬)이다. TOPIC_DOC 분류와 "넘김" 판정을 새 경로로 다시 정한다.
- `.codex/`는 `.agents/`로 옮겨졌다.
- 줄 번호는 2026-12-01 기준이라 지금 코드와 다르다.
- 1차 분석 번호(D1, S1, N1 등)는 `git show 6e9ebe4:docs/research/harness-spec-adoption-appendix/matrix-gates.md`와 같은 폴더의 `first-pass-20261201.md`에 있다. 훅 입력·출력 결함(D1·N1·N2)은 #58에서 고쳤다.

경로 약어: `SK/` = `src/.claude/skills/`, `DC` = `src/.harness/scripts/dev-context.js`, `PROV` = `src/.claude/skills/wf-worktree-context/scripts/provision.sh`. SOURCE는 비교 대상인 harness 저장소, TARGET은 이 저장소다.

## 1. 범위

- PreToolUse 훅 하나(`edit-gate.js`), 매처 `Edit|Write|MultiEdit|NotebookEdit`.
- 막는 실수는 넷이다: ① spec·plan 단계의 코드 편집 ② 다른 worktree 편집 ③ 하네스 저장소의 루트 생성 사본 편집 ④ `dev-context.json` 직접 편집.
- 셸을 통한 쓰기(`mv`, `cp`, `sed`, self-sync)는 대상이 아니다. flow-plan의 backlog→active 이동, flow-done의 아카이브, provision·teardown은 Bash라서 영향이 없다.
- Codex가 쓰는 리뷰 보고서와 상태 전이는 Claude Code 훅을 거치지 않는다. 영향이 없다.
- 서브에이전트(planner, tdd-specialist, build-error-resolver)의 편집도 같은 훅을 거친다고 본다(추정, 시험 필요).

## 2. 경로 분류 (위에서부터 처음 맞는 것)

판정 전에 대상 경로를 `cwd` 기준 절대 경로로 만든다. 현재 worktree 루트는 `CLAUDE_PROJECT_DIR`이다. 다른 worktree 목록은 `git` 실행 없이 `<공용 .git>/worktrees/*/gitdir` 파일에서 읽는다. worktree의 `.git`은 파일이고 그 안에 `gitdir:` 줄이 있다(확인).

| 순서 | 분류 | 조건 | 실제 경로 예 |
|---|---|---|---|
| 1 | OUT | 저장소의 어느 worktree에도 속하지 않음 | `~/.claude/projects/…/memory/`, scratchpad |
| 2 | SHARED | 현재 worktree 안의 **주입 심링크**(`.claude`, `.codex`, `.agents`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `.serena` — `PROV:90`)를 거쳐 hub로 풀리는 경로 | 배포 프로젝트 worktree의 `.claude/skills/learned/x.md` |
| 3 | OTHER_WT | realpath가 같은 저장소의 다른 worktree(또는 hub) 안 | worktree 세션에서 `/…/yoshi-saddle/src/…` |
| 4 | STATE | `docs/_local/dev-context.json`, `…json.tmp` | |
| 5 | RUNTIME | `.claude/sessions/**`, `.claude/settings.local.json`, `.claude/checkpoints.log`, `.claude/skills/learned/**` | |
| 6 | ROOT_COPY | **하네스 저장소일 때만**(`scripts/deploy-harness.sh`와 `src/.claude/`가 있음 — flow-init의 감지 조건 `SK/flow-init/SKILL.md:342`와 같음): 루트 `/.claude/**`, `/.harness/**`, `/.codex/**`, `/.agents/**`, `/AGENTS.md` | `.claude/skills/wf-worktree-context/scripts/provision.sh` |
| 7 | TOPIC_DOC | `docs/_local/**` (4 제외) | `backlog/<topic>/spec.md`, `active/<topic>/implementation-plan.md`, `review-report-*.md` |
| 8 | REF_DOC | `docs/specs/**` | |
| 9 | FREE_DOC | `docs/research/**`, 루트 `CLAUDE.md` | 조사 보고서, flow-init 대상 |
| 10 | CODE | 그 밖의 모든 것 | `src/**`, `scripts/**`, `README.md`, 배포 프로젝트의 소스 |

## 3. 판정표 (phase × 분류)

phase는 `current_topic`의 `phase:status`다. "토픽 없음"은 `current_topic`이 비었거나 등록 전인 경우다. "넘김"은 hub 세션인데 `<repo>.worktrees/<current_topic>`이 있는 경우다(§4-9).

분류와 무관한 고정 판정: OUT·SHARED·RUNTIME·FREE_DOC = 항상 허용. OTHER_WT·STATE·ROOT_COPY = 항상 거부.

| phase:status | TOPIC_DOC | REF_DOC | CODE | 근거가 되는 TARGET 흐름 |
|---|---|---|---|---|
| 토픽 없음 | 허용 | 허용 | 허용 | flow-spec은 등록 전에 `backlog/<topic>/spec.md`를 쓴다(`SK/flow-spec/SKILL.md:145` → `:165`). 토픽 없는 작업은 통제하지 않는다 |
| 넘김 (hub) | **거부**(그 토픽 폴더만), 나머지 허용 | 허용 | 허용 | hub에 남은 핸드오프 원본은 낡았다. teardown이 지운다(`SK/flow-worktree/SKILL.md:161`) |
| `spec:drafting` | 허용 | 거부 | **거부** | 스펙 초안 |
| `spec:reviewing` | 허용 | 거부 | **거부** | 리뷰 반영이 `spec.md`·`spec-decisions.md`를 고친다(`SK/flow-spec/SKILL.md:214,234`) |
| `spec:confirmed` | 허용 | 거부 | **거부** | planner는 이 상태에서 `implementation-plan.md`를 쓴다. `plan:ready` 전이는 그 뒤다(`SK/flow-plan/SKILL.md:120` → `:136`) |
| `plan:ready` | 허용 | 거부 | **거부** | 재계획 |
| `plan:reviewing` | 허용 | 거부 | **거부** | |
| `plan:confirmed` | 허용 | 거부 | **거부** | `/flow-impl`이 편집 전에 `impl:in-progress`로 옮긴다(`SK/flow-impl/SKILL.md:92`). 거부 안내: "/flow-impl을 실행하라" |
| `impl:in-progress` | 허용 | 허용 | 허용 | Story 구현, plan 체크박스 갱신(`SK/flow-impl/SKILL.md:334-337`) |
| `review:in-progress` | 허용 | 허용 | 허용 | review-fix(`SK/flow-review/SKILL.md:116`), build-error-resolver(`SK/wf-verification/SKILL.md:39`), flow-docs의 `spec.md` 정합화와 `docs/specs` 갱신(`SK/flow-docs/SKILL.md:115,218`) |
| `docs:generated` | 허용 | 허용 | 허용 (v1은 로그에 `would_warn`) | flow-docs 재진입. PR 뒤의 코드 수정은 `review:in-progress`로 되돌아가는 것이 원칙이지만(`DC:23`) v1은 막지 않는다 |
| `pr:created` | 허용 | 허용 | 허용 (v1은 로그에 `would_warn`) | PR 피드백 수정. 막으면 가장 자주 걸린다 |

실제로 거부가 나오는 칸은 "spec·plan 여섯 상태 × CODE·REF_DOC", "넘김 × 그 토픽 폴더", 고정 거부 셋이다.

## 4. 잘못 막히는 TARGET 흐름과 예외

| # | 잘못 막히는 흐름 | 막히는 이유 | 예외 처리 |
|---|---|---|---|
| 1 | flow-spec이 등록 전에 `backlog/<topic>/`에 쓰기 | 토픽이 없는 worktree를 막는 규칙(REQ-GATE-013)을 그대로 가져오면 | 토픽 없음 = 전부 허용 |
| 2 | 토픽 A가 impl인 동안 다음 토픽 B의 스펙 작성 | TOPIC_DOC을 "현재 토픽 폴더"로 좁히면 | TOPIC_DOC은 `docs/_local/**` 전체. 토픽 이름으로 좁히지 않는다(넘김만 예외) |
| 3 | planner가 `spec:confirmed`에서 plan 작성 | "plan 문서는 plan 단계에서만"으로 하면 | spec·plan 여섯 상태 모두 TOPIC_DOC 허용 |
| 4 | flow-docs가 `review:in-progress`에서 `spec.md` 수정 | "확정된 spec은 편집 금지"로 하면 | TOPIC_DOC은 모든 phase에서 허용. 변경 감지는 관문이 아니라 문서 해시(1차 S1)가 맡는다 |
| 5 | flow-spec Step 2.5의 조사 보고서 `docs/research/research-*.md`. 이번 분석 문서도 hub 토픽이 `spec:confirmed`인 동안 `docs/research/`에 쓰였다(git status의 untracked 파일) | CODE로 분류되면 spec 단계에서 거부 | FREE_DOC = 항상 허용 |
| 6 | `/flow-init`이 루트 `CLAUDE.md`·`AGENTS.md`를 어느 phase에서든 수정("항상 루트 대상" `SK/flow-init/SKILL.md:488`) | `CLAUDE.md`는 CODE, 하네스 저장소의 `AGENTS.md`는 ROOT_COPY | 루트 `CLAUDE.md` = FREE_DOC. 하네스 저장소의 루트 `AGENTS.md`는 ROOT_COPY 거부를 유지한다. `src/AGENTS.md`가 원본이므로 flow-init을 하네스 저장소 루트에서 실행하는 것 자체가 표류를 만든다(확인 필요, 추정) |
| 7 | `/harness:learn`이 `.claude/skills/learned/`에 쓰기(`src/.claude/commands/harness/learn.md:9`) | 하네스 저장소에서는 ROOT_COPY, 다른 곳에서는 spec 단계의 CODE | RUNTIME에 `skills/learned/**` 포함 |
| 8 | `update-config`·`fewer-permission-prompts`가 `.claude/settings.json`·`settings.local.json` 수정 | 하네스 저장소에서 ROOT_COPY | `settings.local.json`은 RUNTIME. `settings.json`은 거부하고 "`src/.claude/settings.json`을 고친 뒤 self-sync" 안내 |
| 9 | 토픽을 worktree로 넘긴 뒤 hub에서 하는 다른 작업. hub의 dev-context는 `spec:confirmed`로 남는다(실측) | hub의 phase로 판정하면 teardown까지 hub의 모든 코드 편집이 거부된다 | "넘김" 행: `<repo>.worktrees/<current_topic>/`이 있으면 hub의 phase를 쓰지 않는다. 그 토픽의 `docs/_local/{backlog,active}/<topic>/`만 거부하고 "worktree에서 편집하라" 안내 |
| 10 | 루트 사본의 로컬 패치(#49 때 루트 `provision.sh`를 직접 고침) | ROOT_COPY 고정 거부 | 탈출구 `config.gate.rootCopy=allow`(dev-context config). 기본은 거부. 이 거부가 1차 D3(루트 표류)을 예방한다 |
| 11 | 배포 프로젝트의 worktree에서 `.claude/**` 편집. `.claude`가 hub로 가는 심링크(`PROV:87,90`) | realpath로만 판정하면(REQ-GATE-010 그대로) OTHER_WT | SHARED 분류를 OTHER_WT보다 먼저 판정 |
| 12 | 토픽이 여럿이고 `current_topic`이 spec 단계의 B를 가리키는데 impl인 A의 코드를 고침 | 판정이 `current_topic` 기준 | 거부 안내에 `/flow-topic switch A`. 등록된 토픽 가운데 하나라도 impl 이후면 허용하는 방법도 있다(더 느슨함). v1은 앞의 것 |
| 13 | spec 단계에서 README 오타 같은 사소한 수정 | CODE 거부 | 탈출구 `config.gate.mode=warn`. 받아들일 불편이다. 하네스 저장소에서는 README도 산출물이다 |
| 14 | `dev-context.json`을 직접 고치도록 지시하는 스킬: `/flow-topic switch`(`SK/flow-topic/SKILL.md:45`) | STATE 고정 거부 | 예외를 두지 않는다. 스킬을 `set-field --field=current_topic`으로 고친다(N9). 거부 안내에 그 명령을 적는다 |
| 15 | `/flow-checkpoint`가 `.claude/checkpoints.log`에 기록 | 하네스 저장소에서 ROOT_COPY | RUNTIME |
| 16 | `dev-context.json`이 없거나 파싱 실패 | fail-closed면 모든 편집 거부 | 파일 없음 = 토픽 없음(허용). 파싱 실패 = v1은 허용+로그+SessionStart 주의 항목 |
| 17 | `MultiEdit`·`NotebookEdit`의 경로 필드 차이 | `file_path`만 읽으면 판정 실패 | `tool_input.file_path ?? tool_input.notebook_path`. 둘 다 없으면 허용+로그 |

## 5. 거부 출력

stderr 한 덩어리, exit 2. 예:

```text
[harness gate] 편집 거부: src/.claude/skills/flow-pr/SKILL.md
  분류: CODE | 토픽: review-engine-select | 단계: spec:confirmed | 규칙: G-PHASE
  다음: /flow-plan 으로 계획을 확정한 뒤 /flow-impl 에서 편집한다.
  끄기: node .harness/scripts/dev-context.js set-field --field=config.gate.mode --value=warn
```

규칙 ID는 다섯: `G-PHASE`, `G-OTHER-WT`, `G-ROOT-COPY`, `G-STATE`, `G-HANDED-OFF`. 로그에는 ID만 남긴다(REQ-OBS-006·011).

## 6. 도입 순서

1. **관측만(mode=observe, 기본).** 판정을 계산해 로그에 `would_deny`·`rule`·`class`·`phase`를 남기고 항상 허용한다. 1~2개 토픽을 돌려 §4에 없는 오탐을 찾는다. 전제: D1·N1·N2 수정, N9의 `status --json`.
2. **고정 거부 셋만 집행**(OTHER_WT, STATE, ROOT_COPY). phase와 무관해서 오탐이 적다.
3. **G-PHASE 집행.** 탈출구 `config.gate.mode=warn|enforce`.
4. 판정 실패의 fail-closed 전환(REQ-GATE-008)은 3이 안정된 뒤에 정한다.

SOURCE와 다른 점: 토픽 없음 허용(GATE-013 불채택), TOPIC_DOC의 세부 파일 제한 없음(GATE-016), `docs/specs` 직접 편집 허용(GATE-019), 초기 fail-open(GATE-008), 점유 없음(GATE-021).
