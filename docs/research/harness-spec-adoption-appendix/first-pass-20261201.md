# harness 요구사항 명세 → yoshi-saddle 도입 분석

*작성: 2026-12-01 | 대상: `/Users/mario/Workspace/mario/harness`(명세 19영역, 약 9,500줄, 결정 기록 4건, 로드맵) | 비교: yoshi-saddle `src/`와 루트*

## 1. 개요

harness 저장소는 "Claude Code가 작성하고 Codex가 리뷰하는" 하네스를 새로 만들기 위한 요구사항 명세다. 같은 문제(LLM 작업 흐름을 상태·리뷰·관문으로 통제)를 다루지만, yoshi-saddle과 설계 철학이 다르다.

| 관점 | harness 명세 | yoshi-saddle 현재 |
|---|---|---|
| 통제 수단 | 결정적 CLI와 훅이 집행한다(fail-closed) | 스킬 본문 지시를 모델이 따른다 |
| 상태 | 토픽별 상태 파일, 잠금, `.bak`, 문서 해시 결합 | `dev-context.json` 하나, 임시 파일 rename만 사용 |
| 리뷰 | 리뷰어는 읽기 전용 JSON만 내고 판정은 CLI가 계산한다 | Codex가 보고서·판정·상태 전이를 직접 쓴다 |
| 증거 | 트리 해시에 묶인 검증 기록, 증거 파일 커밋 | 세션 맥락에서 "통과했는지" 찾는다 |
| 스택 | Python(uv), AGENTS.md 단일, Windows 포함 | Node·Bash, CLAUDE.md 중심, macOS |

분석은 4개 영역(상태·생애주기 / 리뷰·검증 / 훅·컨텍스트·관측 / git·배포)으로 나눠 병렬로 했다. yoshi-saddle의 공백은 파일과 실행 결과로 확인한 것만 적었고, 확인하지 못한 판단은 "추정"으로 표시했다.

## 2. 핵심 결론

1. **훅 대부분이 동작하지 않는다(확인).** `settings.json`의 훅이 Claude Code가 제공하지 않는 `${CLAUDE_TOOL_NAME}`·`${CLAUDE_TOOL_INPUT_FILE_PATH}`·`${CLAUDE_TOOL_INPUT_COMMAND}`를 인자로 넘긴다. 그 결과 세션 로그 2,364줄이 모두 `"tool":"unknown"`이다. type-check, prettier, push 체크리스트 훅은 사실상 한 번도 실제로 동작하지 않았다. 이 결함은 모든 관문 도입의 전제 조건이다.
2. **리뷰가 수렴하지 않는 구조적 원인이 명세에 답으로 있다.** harness 명세에도 리뷰어가 새 엣지 케이스를 찾는 것 자체를 막는 장치는 없다. 수렴은 다음 세 가지에서 나온다.
   - ① 결정이 필요한 지적을 사용자 질문으로 넘긴다(`questions_for_user`).
   - ② 판정은 하네스가 지적 목록에서 계산한다.
   - ③ 재리뷰는 바뀐 부분(diff)과 그 영향만 보고, 상한에 닿으면 사람이 개입한다.

   yoshi-saddle에는 ③의 일부만 있다. 그래서 "에이전트가 결정을 대신 써 넣으면 스펙이 커지고, 리뷰어가 그 결정의 엣지 케이스를 다시 찾는" 순환이 생긴다. 실제 기록이 이를 보여 준다(NOT READY 횟수: flow-init-language-block 30, message-catalogs 21, review-engine-select 9).
3. **리뷰 결과가 대상 문서 버전에 묶여 있지 않다.** 재진입할 때 "파일명이 가장 늦은 리뷰"를 읽는다. confirmed 이후에 문서를 고쳐도 감지하지 못하고, `/flow-impl`은 phase와 status만 확인한다. harness는 실행 번호와 문서 해시로 결과를 묶고, 문서가 바뀌면 상태를 읽을 때 자동으로 강등한다.
4. **배포본(루트)이 원본(src)에서 조용히 표류한다.** 루트 `.claude`가 PR #55 이후로 동기화되지 않았다(`flow-done`의 spec-decisions 줄 누락). 동시에 루트에는 로컬 패치가 들어 있다(provision.sh 등). 그래서 다음 self-sync 때 패치가 경고 없이 사라진다. harness의 해시 매니페스트와 `check` 모드가 정확히 이 문제를 다룬다.

## 3. 즉시 고칠 결함 (모두 확인함)

| # | 결함 | 근거 | 조치 |
|---|---|---|---|
| D1 | 훅이 없는 환경 변수를 인자로 받아 무동작 | `.claude/settings.json:41,50,58,89`, `.claude/sessions/*.jsonl` 2,364줄 전부 `unknown` | 훅 스크립트가 stdin JSON(`tool_name`, `tool_input.file_path`, `tool_input.command`, `session_id`)을 읽게 공통 모듈화한다. 실제 훅 입력 fixture로 시험한다 |
| D2 | `config.docs.sourceFilter`가 git-ignored 루트 경로뿐이라, 이 저장소의 커밋 diff가 전부 걸러진다 | 현재 값 `.claude/ .codex/ .harness/ CLAUDE.md AGENTS.md`, `.claude`는 git-ignored. 감지 로직은 `flow-init/SKILL.md:338-361` | 하네스 저장소 감지값에 `src/`를 넣는다(review-engine-select G4의 `.codex/`→`.agents/` 치환과 함께 처리) |
| D3 | 루트가 src보다 뒤처졌고 동시에 로컬 패치를 품음 | `flow-done/SKILL.md`의 spec-decisions 언급: src 2곳, 루트 0곳. `provision.sh`가 src와 다름 | 로컬 패치(#49)를 src로 옮긴 뒤 self-sync한다 |
| D4 | 비기본 브랜치로 병합한 PR의 이슈가 닫히지 않음 | PR #55(base `experiment/harness-v2`, `Refs #47`) 병합 뒤 #47이 OPEN | 지금은 손으로 닫는다. 구조적 해결은 §4.5 B |
| D5 | 기준 브랜치 기본값이 파일마다 다름 | flow-pr·flow-docs·git-workflow는 `main`, provision·flow-worktree(src)는 `develop`, 실제 설정은 `experiment/harness-v2` | 기본값을 `dev-context.js` 한 곳에서 정한다 |

추가로 확인한 것이 있다. 이번 review-engine-select 스펙 리뷰(1–9회차)는 루트 스킬로 실행됐다. 루트가 PR #55 이전 상태라, PR #55에서 넣은 수렴 장치(`spec-decisions.md`, 조기 경보)가 적용되지 않았을 가능성이 있다(추정).

## 4. 도입 후보

가치와 비용은 상·중·하로 매겼다. 권고는 도입 / 부분 도입 / 보류다.

### 4.1 리뷰 수렴 (최우선)

| ID | 후보 | harness 근거 | yoshi-saddle 현재 | 가치/비용 | 권고 |
|---|---|---|---|---|---|
| R1 | **질문 채널**: 결정형 지적은 Required Fix가 아니라 `## Questions for User`로 낸다. flow-spec이 AskUserQuestion으로 사용자에게 묻고, 답을 spec-decisions에 기록한다. 질문만 있는 회차는 상한 계수에서 뺀다 | REQ-REVIEW-014·023·028 | B2("결정이 스펙에 없음")가 Required Fix로만 나온다(`contracts/spec-review.md:52-64`). 반영은 accept가 기본(`review-reflection.md:101-103`)이라 에이전트가 답을 정한다 | 상/하~중 | 도입 |
| R2 | **판정 재계산**: 리뷰어는 지적 목록만 내고, 스크립트가 B 코드 유무로 Decision을 계산한다. 불일치(B 코드가 있는데 READY)를 검출한다 | REQ-REVIEW-005·018·019·044 | 어댑터가 `- Decision:` 줄을 grep만 한다(`adapter-codex-review/SKILL.md:217`) | 상/중 | 부분 도입 |
| R3 | **리뷰어는 상태를 쓰지 않는다**: 결과 적용은 하네스 CLI 하나로만 한다 | REQ-STATE-027, REQ-SPEC-028, REQ-PLAN-041 | plan-review가 `update-state --status=confirmed`를 직접 실행한다(`plan-review/SKILL.md:125-130`) | 상/중 | 도입(review-engine-select G2에 이미 포함) |
| R4 | **결과를 실행 번호와 문서 해시에 묶기**: 리뷰를 시작할 때 실행 번호와 sha256을 기록하고, 둘이 같을 때만 결과를 적용한다 | REQ-STATE-026·027·045·053 | 파일명 정렬로 "최신 리뷰"를 고른다(`flow-spec/SKILL.md:62,230`). 해시 필드가 없다(`dev-context.js:145-155`) | 상/중 | 도입 |
| R5 | **재리뷰는 diff와 그 영향만 본다**: 1회차는 전체, 2회차부터는 직전 리뷰 이후 변경분과 영향 범위만 본다 | REQ-PLAN-028, REQ-SPEC-019, REQ-VERIFY-022 | 매 회차 "현재 스펙 전체로 판정"(`spec-review/SKILL.md:42`) | 상/중 | 도입 |
| R6 | **plan-review에도 같은 수렴 장치를 적용**한다 | REQ-REVIEW 공통 | B1~B5, spec-decisions, 조기 경보가 spec 쪽에만 있다(`contracts/plan-review.md:51-77`) | 상/중 | 도입 |
| R7 | **상한 도달 시 반복 지적 보고**: 같은 절이나 같은 요구사항을 반복해서 가리키는 지적을 묶어 보여 준다 | REQ-REVIEW-031 | 조기 경보가 횟수와 줄 수만 본다(`review-reflection.md:42,88`) | 중/하 | 부분 도입 |
| R8 | **리뷰 엔진 기록** `- Reviewer:` | REQ-REVIEW-007·021·043 | 계약에 필드가 없다 | 중/하 | 도입(review-engine-select G5의 `- Engine:`) |
| R9 | **flow-review의 지적 ID, 수정 확인, 재리뷰 상한** | REQ-REVIEW-020·025, verify 상한 3 | 새 커밋이 있기만 하면 CRITICAL·HIGH를 `fixed`로 표시한다(review-report Resolution 3) | 중/중 | 부분 도입 |
| R10 | 리뷰어 시간 상한 상향과 재시도 | REQ-REVIEW-010·035·036(20분, 재시도 2) | 120초, 재시도 없음 | 하~중/하 | 도입 |

### 4.2 상태 무결성

| ID | 후보 | harness 근거 | 현재 | 가치/비용 | 권고 |
|---|---|---|---|---|---|
| S1 | **문서가 바뀌면 상태를 읽을 때 강등 + `/flow-impl` 게이트 강화**: confirmed 시점의 spec·plan 해시를 기록하고, 다르면 정지한다 | REQ-STATE-030, REQ-PLAN-024·025 | 게이트가 phase와 status만 본다(`flow-impl/SKILL.md:82-96`) | 상/하(R4가 있으면) | 도입 |
| S2 | **`.bak` + 파싱 폴백 + 잠금** | REQ-STATE-006·007 | rename 원자성만 있다(`dev-context.js:96-104`). `JSON.parse` 예외를 처리하지 않는다(`:71`) | 중/하 | 도입(`mkdir` 잠금 + stale 판정) |
| S3 | **완료 기록을 plan 밖으로 옮기거나 해시에서 체크박스를 뺀다** | REQ-PLAN-012·013, REQ-IMPL-022·046 | plan의 체크박스로 완료를 표시한다. S1과 충돌한다 | 중/중 | 부분 도입(해시 정규화부터) |
| S4 | **force-state에 사유 필수 + 이력** | REQ-STATE-012·020·022 | 사유와 이력이 없고, 앞으로 점프하는 플래그가 있다(`dev-context.js:310-360`) | 중/하 | 부분 도입 |
| S5 | **종료 코드 구분**(거부 3 / 오류 1 / 사용법 2) + `--json` + 스킬 처리 표 | REQ-STATE-049·050, REQ-CMD-017 | `die()`는 항상 1이다(`dev-context.js:120-123`) | 중/하 | 도입 |
| S6 | reviewed와 confirmed 분리 / 사용자 승인 게이트(승인 요청 자료 제시 → 명시적 승인) | REQ-STATE-025·028, REQ-APPROVAL-021~024, REQ-VERIFY-039 | READY면 곧바로 confirmed가 된다(`flow-spec/SKILL.md:246-255`). NOTE 반영은 에이전트가 고른다 | 중/중 | 부분 도입(AskUserQuestion 승인 단계부터) |

### 4.3 결정적 관문과 컨텍스트 (D1 수정이 전제)

| ID | 후보 | harness 근거 | 현재 | 가치/비용 | 권고 |
|---|---|---|---|---|---|
| G1 | **편집 관문**: 훅이 단계 × 경로 표로 판정한다. spec·plan 단계의 코드 편집, 다른 worktree 편집, main hub의 토픽 파일 편집을 거부하고 다음 할 일을 안내한다 | REQ-GATE-012·014·017·022 | PreToolUse에는 `suggest-compact`만 있다. hub/worktree 분리는 문서에 적힌 규칙뿐이다(`flow-worktree/SKILL.md:198-200`) | 상/중 | 부분 도입(최소 표부터) |
| G2 | **셸 관문**: `push --force`, `--amend`, `gh pr merge`, impl 밖의 commit을 차단한다 | REQ-GATE-023~029·041 | `git-push-review.js`는 `startsWith('git push')` 안내만 하고, 그마저 D1 때문에 무동작이다 | 상/중~상 | 부분 도입(조건부 차단) |
| G3 | **SessionStart 개편**: `additionalContext`, 20줄 이하, hub/worktree 표시, 손상 시 한 줄 오류, 설치 점검(훅 고장 감지 포함), stale 배치 알림 | REQ-CTX-001·004·012·017 | 토픽과 phase만 출력하고 오류는 조용히 무시한다(`session-start.js:25-39`) | 상/하~중 | 도입 |
| G4 | **상시 컨텍스트 축소**: `harness-guide.md`(약 23KB, 대부분 graphify 절)를 짧은 안내로 줄이고, 본문은 필요할 때 읽게 한다 | REQ-CTX 목적·010·026 | `CLAUDE.md`가 매 세션 `@import`한다 | 중/하 | 도입 |
| G5 | **Stop 훅으로 배치 무단 정지 차단**(`stop_hook_active` 존중) + `memory-persist`를 원자적 쓰기로 바꾼다 | REQ-GATE-037·038 | 배치 플래그는 있으나 Stop 훅이 보지 않는다. `memory-persist.js:29`는 원자적 쓰기가 아니다 | 중/하 | 도입 |
| G6 | UserPromptSubmit에서 상태 요약이 바뀌었을 때만 한 줄 알림 | REQ-CTX-019~021 | 없다. 다른 세션의 상태 변경을 모른다 | 중/중 | 부분 도입 |
| G7 | 실행 로그 재설계: session_id, 판정, `duration_ms`, 전이 사건, 주 worktree에 모으기 | REQ-OBS-004·006·009·011·012 | `ts/tool/file/topic`만 기록하고 worktree마다 흩어진다 | 중/중 | 부분 도입 |
| G8 | statusline에 phase와 상황 하나 표시 | REQ-OBS-018·019·021 | 모델, 토픽, 컨텍스트만 표시한다 | 하~중/하 | 부분 도입 |

### 4.4 검증 증거와 추적

| ID | 후보 | harness 근거 | 현재 | 가치/비용 | 권고 |
|---|---|---|---|---|---|
| V1 | **검증 실행 기록**: `config.verify.checks`(인자 배열) → `verify-run.js`가 실행해 HEAD·clean·검사별 pass/fail/missing을 기록한다. 모든 검사를 실행하고 결손은 실패로 본다. flow-docs와 flow-pr은 HEAD와 일치하는 통과 기록을 대조한다 | REQ-VERIFY-003·006·011·012, REQ-CHECKS-014·017 | 증거를 "세션 맥락에서 찾는다"(`flow-docs/SKILL.md:67`). 첫 실패에서 멈추고 `pnpm`이 하드코딩돼 있다. 이 저장소에는 `package.json`이 없어 관문이 공허하다 | 상/중 | 부분 도입 |
| V2 | **리뷰 전 결정적 검사**(spec/plan lint): 필수 절, 미결 질문 상태, Goal↔Story 매핑을 검사한다 | REQ-SPEC-012~014, REQ-PLAN-018~023 | 형식 검사도 Codex 체크리스트가 한다 | 중/하~중 | 도입(절·형식부터) |
| V3 | **Goal ID 추적**: Goals를 `G1..Gn`으로 번호 매기고, Story에 `**Covers**:`를 두고, 누락·없는 ID를 검사한다 | REQ-VERIFY-007·008, REQ-TRACE-006·011 | Goals와 Story Goal이 자유 문장이다(`contracts/spec.md:31`, `implementation-plan.md:27`) | 중/중 | 부분 도입(테스트 스캔 제외) |
| V4 | **문서 링크·경로 검사**: 로컬 링크, `Load` 경로, `@` 경로, contract 필수 절 | `tools/spec-check/checkrefs.py` | 실제로 깨진 링크가 있다(`docs/specs/workflows/plan.md` → `planner-progress-tracking.md`) | 중/하 | 부분 도입(REQ 형식 검사 제외) |

### 4.5 배포·git·결정 기록

| ID | 후보 | harness 근거 | 현재 | 가치/비용 | 권고 |
|---|---|---|---|---|---|
| P1 | **해시 매니페스트 + `check` 모드 + 비파괴 갱신**: 해시가 맞는 파일만 교체하고, 손으로 고친 파일은 남기고 알린다 | REQ-DIST-009·017·018·019 | 매니페스트에 해시가 없다. self-sync는 백업 없이 덮어쓴다(`deploy-harness.sh:351`). D3이 그 결과다 | 상/중 | 도입(`check`부터) |
| P2 | **최소 CI**: 기존 `*.test.js`, `deploy-harness.test.sh`, `i18n-check.js`, 숨은 유니코드 검사를 GitHub Actions로 돌린다 | REQ-CI-001·004·005·007·009 | `.github/`가 없다. Testing 항목은 손으로 체크한다 | 상/하~중 | 도입 |
| P3 | **결정 기록(ADR)**: `docs/decisions/`, MADR 최소형, accepted는 고치지 않고 supersede한다. flow-docs에서 spec-decisions의 결정을 ADR 후보로 제안한다 | decisions/README, REQ-CANON-043·044 | 디렉토리가 없다. 결정은 git-ignored `docs/_local`과 메모리에만 남는다 | 상/하 | 도입 |
| P4 | **이슈 연동**: 토픽에 이슈 번호를 기록하고, PR 본문에 `Closes`를 넣고, 병합을 확인한 뒤 `gh issue close`를 실행한다 | REQ-ISSUE-002·014·015, GIT-010 | `gh issue` 호출이 0건이다. D4의 원인이다 | 상/중 | 부분 도입 |
| P5 | **기준 브랜치 단일화 + 토픽별 기록** | REQ-GIT-002·003·008 | D5 | 중/하 | 도입 |
| P6 | **worktree 주입을 링크 대신 복사로** | REQ-DIST-022·023 | `provision.sh:109-116`의 `ln -s`가 #45·#49의 원인이다 | 중/중 | 부분 도입 |
| P7 | 확정본 + 변경분(delta) 경량판: 영역 파일을 고정하고 "절 교체" 형식만 사용한다 | REQ-CANON-001·014·016·019·030 | flow-docs가 대상 파일을 추론하고, 제목이 없으면 전면 재작성한다. `docs/specs`에 토픽 이름 파일이 쌓인다 | 중/상 | 부분 도입(장기) |
| P8 | PR 본문 `## Follow-up candidates` 절 | REQ-ISSUE-016·018·021~025 | 미결과 deferred 항목이 git-ignored 문서에만 남는다 | 중/중 | 부분 도입 |
| P9 | Codex 리뷰 원문을 PR 코멘트로 게시 | 결정 1 | 리뷰 산출물이 git-ignored다 | 하~중/하 | 보류 |

## 5. 도입하지 않을 것

| 항목 | 근거 | 이유 |
|---|---|---|
| 상태 CLI가 모든 커밋을 만드는 구조, 모르는 커밋 차단, 승인 해시 확인 | GATE-030~036, GIT-012·025~027, IMPL-019~021 | plan `**Commit**` 필드와 y/n 커밋 흐름을 전면 재작성해야 한다. 이점 대부분은 G2의 조건부 차단으로 얻는다 |
| `/harness` 단일 진입점, `disable-model-invocation`, 서브에이전트 금지 | CMD-003·005 | 5-tier `flow-*` 진입점과 에이전트 체계를 정면으로 뒤집는다 |
| AGENTS.md 단일화, CLAUDE.md 금지 | CI-008, DIST-029·030 | yoshi-saddle은 Claude Code 우선이고 `@import`로 규칙을 싣는다 |
| Python·uv, Windows 대응, PowerShell 구문 해석 | 결정 3, STATE-046·054, CHECKS-013 | Node·Bash와 macOS가 전제다 |
| 세션 점유와 넘겨받기 | STATE-038~042, GATE-021 | worktree와 cmux 세션으로 이미 격리된다 |
| 훅 기반 입력 출처·기준 시각 판정 | APPROVAL-001~017 | AskUserQuestion 응답이 곧 사용자 입력이다. 위조 위협 모델이 약하다 |
| 테스트 해석기, 변경 전 실행(파일 바꿔 끼우기), REQ ID 테스트 스캔 | CHECKS-022~035, IMPL-012~015, TRACE-003~013 | 마크다운 중심 하네스에서 비용 대비 효용이 낮다. RED 확인은 tdd-specialist 절차로 유지한다 |
| 슬롯 체계 전체 | slot.md | skill-registry와 adapter 폴백이 이미 같은 역할을 한다. "실패 사실 한 줄 보고"(SLOT-013) 문구만 adapter 규칙에 흡수한다 |
| 경로 시스템(light/plan/baseline), delta 전체판(번호 바꾸기, 폐기 ID 이력) | STATE, CANON-010~012·040~042, GIT-046~055 | 토픽 모델 전체를 재설계해야 한다. P7 경량판으로 충분하다 |
| harness의 "애매하면 fail" 기준 | REVIEW-014 | 닫힌 B1~B5 목록보다 엄격해서 비수렴을 키운다 |
| 이미 반영된 것 | PR #55 | 재제기 금지(spec-decisions Anchor), addressed 확인, 조기 경보, TRUST BOUNDARY는 이미 있다 |

## 6. 권장 순서

각 묶음은 하나의 토픽으로 진행할 수 있는 크기다.

| 순서 | 토픽(가칭) | 포함 | 이유 |
|---|---|---|---|
| 0 | 결함 정리 | D2·D3·D5, #47 수동 종료 | 이후 작업이 기대는 기반이다. 작다 |
| 1 | hook-input-fix | D1, G3, G5 | 훅이 실제로 동작해야 모든 관문과 관측이 의미가 있다 |
| 2 | review-convergence-2 | R1·R2·R5·R6·R7 | 이번 9회차 비수렴의 직접 처방이다. 리뷰 비용이 가장 크게 줄어든다 |
| 3 | review-binding | R4·S1·S2·S5 (+S3 정규화) | 결과와 문서 버전의 결합, 상태 무결성 |
| 4 | ci-and-adr | P2·P3·V4 | 비용이 낮고 즉시 효과가 있다 |
| 5 | deploy-drift | P1·P6 | 루트 표류와 #49의 근본 해결 |
| 6 | edit-shell-gates | G1·G2 (+G7 로그) | 지시 기반 통제를 결정적 집행으로 바꾼다 |
| 7 | verify-evidence | V1·V2·V3·S6 | 검증 증거와 승인 게이트 |
| 8 | issue-link | P4·P8 | 추적성 |
| 장기 | canon-lite | P7 | 문서 체계 재편 |

## 7. 진행 중인 review-engine-select와의 관계

review-engine-select(현재 worktree에서 `/flow-plan` 대기)는 이 분석의 R3(리뷰어가 상태를 쓰지 않음)와 R8(엔진 기록)을 이미 포함한다. 겹치거나 영향을 주는 지점은 셋이다.

- **R2(판정 재계산)와 R1(질문 채널)**: review-engine-select §3.4의 "공통 수락 검사"는 판정과 체크리스트의 일치를 검사한다. 이는 R2의 절반에 해당한다. R1까지 넣으면 질문 채널이 엔진(Codex/agy/Claude)마다 동작해야 하므로, 어댑터 설계와 함께 보는 편이 맞다.
- **R4(실행 번호와 해시)**: review-engine-select §3.5는 `reviewBaseline`과 발행 포인터로 회차를 식별한다. harness의 "실행 번호 + 문서 해시" 방식이 더 단순하고 문서 변경 감지(S1)까지 덮는다. 플랜 단계에서 R4로 대체할 수 있는지 검토할 가치가 있다.
- **D1(훅 무동작)**: review-engine-select는 훅에 의존하지 않으므로 직접 영향은 없다.

권고: review-engine-select는 지금 범위대로 진행한다. §3.5 회차 식별은 플랜 단계에서 R4 방식으로 바꿀 수 있는지 검토한다. R1·R2·R5·R6은 그다음 토픽(review-convergence-2)으로 묶는다.

## 부록: 분석 근거

- harness 명세: `docs/specs/{state,spec,plan,impl,review,verify,checks,approval,trace,gate,ctx,cmd,slot,obs,git,ci,issue,dist,canon}.md`, `docs/decisions/1~4`, `docs/roadmap.html`, `tools/spec-check/`
- yoshi-saddle 확인 명령(2026-12-01): `grep -c '"tool":"unknown"' .claude/sessions/*.jsonl`(2,364/2,364), `gh issue view 47`(OPEN), `dev-context.js read --field=config.docs.sourceFilter`, `diff -q src/.../provision.sh .claude/.../provision.sh`(다름), `ls .github docs/decisions`(없음)
- NOT READY 횟수: `docs/_local/done/*/spec-review-*.md`의 Decision 집계, review-engine-select는 `docs/_local/backlog/review-engine-select/`
