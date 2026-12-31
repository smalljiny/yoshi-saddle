# Implementation Plan: show-content-before-question

## Overview

도구 호출 앞에 쓴 글은 사용자에게 요약만 보인다. 그래서 본문을 턴의 마지막 메시지로 출력하고, 짧은 백그라운드 명령이 끝난 뒤 다음 턴에서 질문하는 절차를 새 스킬 `wf-show-then-ask`에 둔다. 질문 창 밖의 내용을 읽어야 답할 수 있는 단계는 모두 이 스킬을 따르게 바꾼다. Story는 세 개다. 공통 절차를 만들고, 스펙·계획·구현 단계를 연결하고, 나머지 단계를 연결한 뒤 실제 세션에서 확인한다.

## Spec Reference

> Based on: `docs/topics/show-content-before-question/spec.md`

## Common Rules

모든 Story에 적용한다.

- 경로는 저장소 루트 기준이다. `src/`만 고치고 루트 사본은 `bash scripts/deploy-harness.sh`로 맞춘다. 루트 사본은 git이 무시하므로 커밋 대상이 아니다.
- 고친 컴포넌트 파일의 `version`을 파일마다 1 올린다. 작업 도중 여러 번 고쳐도 한 Story에서 한 번만 올린다.
- 새로 쓰는 스킬·커맨드 지시문은 영어로 쓴다. 한국어로 된 규칙 문서와 `harness-guide.md`에 더하는 문장은 한국어로 쓴다. 작성 전에 `.claude/rules/common/prompt-authoring.md`를 읽고 따른다.
- 질문의 문구, 선택지, 분기, 카탈로그 파일은 바꾸지 않는다.
- 호출하는 스킬에는 순서(`sleep`, 턴 종료, 알림)를 다시 적지 않는다. 무엇이 본문이고 어떤 질문을 하는지와 아래 한 줄만 적는다.

  ```text
  Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.
  ```

- Story Type은 모두 `config`다. 스킬 파일을 추가하고 기존 단계를 그 스킬에 연결하는 변경이며 Eval Case가 없다. 효과는 화면에서만 확인되므로 Story 3의 실제 세션 확인으로 검증한다. 메인 세션이 직접 구현하므로 사용자에게 화면 결과를 물을 수 있다.

## Question Step Review

스펙 §3.2의 기준으로 `src/`의 질문 단계를 모두 점검한 결과다. 구현할 때 다시 점검하지 않는다. "그대로 둠"의 이유는 문서 단계에서 참조 문서로 옮긴다.

### 바꾸는 단계

| 파일 | 단계 | 본문 | Story |
|---|---|---|---|
| `wf-brainstorming` | 접근 방식 비교, 섹션 확인 | 비교 내용, 섹션 전체 | 2 |
| `flow-spec` | `SPLIT_APPROVE` | 분할 추천과 서브 토픽 목록 | 2 |
| `flow-spec` `references/review-reflection.md` | `EARLY_WARNING` | 경고 제목과 횟수·줄 수 | 2 |
| `flow-plan` | `TOPIC_SELECT`, Step 5 계획 승인 | 토픽 목록, 계획 결과 | 2 |
| `flow-impl` | `START`, `COMMIT_CONFIRM` | 작업 브리핑, 커밋 메시지와 파일 목록 | 2 |
| `flow-review` | `UNCOMMITTED_FIX`, `RE_REVIEW` | 미커밋 변경 목록, 기존 보고서와 오래됨 안내 | 3 |
| `flow-docs` | `SPEC_APPLY`, `CANDIDATES` | 불일치 목록, 갱신 후보 목록 | 3 |
| `flow-pr` | `BODY` | PR 본문 초안 | 3 |
| `flow-pr` | `TITLE` 재질문 (**스펙 표에 없던 단계**) | 제목 형식 경고. 질문에는 거절 이유가 없다 | 3 |
| `flow-setup` | `OVERWRITE`, `DETECTED`와 그 재질문 | 현재 값, 감지한 값, 재질문 이유(`BASE_REQUIRED`, `UNKNOWN_FIELD`, 검증 실패) | 3 |
| `flow-checkpoint` | 검사 실패 뒤 계속할지 묻는 질문 | 실패 보고 | 3 |
| `adapter-review-cli` | `ENGINE_SWITCH` | 실패 보고 | 3 |
| `/harness:audit` | `APPLY_FIX` | 수정 제안 전체 | 3 |

### 그대로 두는 단계

| 파일 | 단계 | 이유 |
|---|---|---|
| `wf-brainstorming` | 아이디어 이해 단계의 질문 | 배경을 질문과 선택지에 넣는다. 질문 밖에 내용을 출력할 때는 가이드의 즉석 질문 기준을 따른다 |
| `flow-spec` | `TOPIC_NAME`, `RESEARCH_ASK` | 이슈 제목과 추천 근거가 질문 안에 있다 |
| `flow-spec` | `RESEARCH_QUERY`와 재질문 | 바꾼 쿼리 전체가 질문 안에 있다. 치환 안내를 못 봐도 답할 수 있다 |
| `flow-spec` 참조 문서 | `REJECT_FIX` | 지적과 근거가 질문 안에 있다 |
| `flow-plan` | `TOPIC_SWITCH` | 두 토픽 이름이 질문 안에 있다 |
| `flow-impl` | `BATCH_RESUME`, `RECORD_CONFIRM`, `NO_COMMIT` | 토픽, Story, SHA, 처리 결과가 질문과 선택지 안에 있다 |
| `flow-impl` | `RETEST_APPROVE` | 이유와 실행할 명령 전체가 질문 안에 있다 |
| `flow-docs` | `REENTRY`, `VERIFY_SKIP`, `BASE_BRANCH`, `NO_CHANGES` | 상태와 값이 질문 안에 있다 |
| `flow-docs` | `NEW_FILE`, `FILE_EXISTS`, `REP_DOC` | 파일 이름이나 경로가 질문과 선택지 안에 있다 |
| `flow-pr` | `REENTRY`, `BRANCH_PATTERN`, 첫 `TITLE` | 상태, 브랜치, 패턴, 제목 초안이 질문 안에 있다 |
| `flow-checkpoint` | `CHECKPOINT_SAVE` | 선택지 설명만으로 고를 수 있다 |
| `flow-init` | `CLAUDE_BOUNDARY`, `AGENTS_BOUNDARY` | 원인, 처리 방법, 백업 경로가 질문과 선택지 안에 있다 |
| `flow-init` | 프로젝트 정보, 언어 질문 | 제안 값과 사유를 질문과 선택지에 넣는다 |
| `flow-init` | `GRAPHIFY_RESET`, `GRAPHIFY_TARGETS` | 원인과 추천 배열이 질문과 선택지 안에 있다. 재입력 이유는 정해진 출력이 아니므로 덧붙일 때 즉석 질문 기준을 따른다 |
| `adapter-deep-research` | `CLARIFY` | 목적을 묻는 질문이라 읽을 본문이 없다 |
| `stack-langchain` | 언어 선택 | 선택지만으로 고를 수 있다 |
| `/add-language-rules` | `LANGUAGE`, `EXISTING_RULES` | 언어와 경로가 질문과 선택지 안에 있다 |
| `wf-continuous-learning`, `/harness:learn`, `wf-worktree-context` | 삭제 전 확인 | 정해진 본문 출력이 없다. 목록을 출력하고 물을 때는 즉석 질문 기준을 따른다 |
| `.agents/skills/`, `src/AGENTS.md` | 리뷰 엔진의 질문, 질문 처리 규칙 | 리뷰 엔진 스킬은 스펙의 Non-goal이다. 스펙 §3.4는 `harness-guide.md`만 지정하며, 이 절차는 Claude Code의 백그라운드 알림에 의존한다 |

## Story List

### [x] Story 1: 본문 출력 뒤 질문하는 공통 절차 추가
- **Type**: config
- **Goal**: 본문과 질문을 다른 턴으로 나누는 절차를 한 스킬에 정의하고, 항상 로드되는 가이드에서 가리킨다.
- **Tasks**:
  - [x] T1.1 — Create the wf-show-then-ask skill with the turn-split procedure
    - 새 파일: `src/.claude/skills/wf-show-then-ask/SKILL.md`
    - frontmatter: `version: 1`, `name`, `description`, `origin: harness`. `user-invocable`은 적지 않는다. 메시지 토큰이 없으므로 카탈로그를 만들지 않는다
    - 담을 내용:
      - **적용 기준**: 질문과 선택지만 읽고 답할 수 있으면 바로 묻는다. 질문 창 밖의 내용을 읽어야 하면 길이와 관계없이 이 절차를 쓴다. 메인 세션에서만 쓴다
      - **준비**: 본문을 만들거나 질문을 정하는 데 필요한 도구 호출(설정 읽기, git 명령, 카탈로그 확인)을 먼저 모두 끝낸다. 그 사이에 본문을 출력하지 않는다
      - **1단계**: 호출한 단계의 답 필수 확인을 한다. 실패하면 본문을 출력하지 않고 그 단계의 멈춤 규칙을 따른다. 카탈로그 문구가 없는 질문은 이 확인을 건너뛴다
      - **2단계**: Bash로 `sleep 0.5`를 `run_in_background: true`로 실행한다. 명령은 이 문자열 그대로 쓴다
      - **3단계**: 본문 전체를 턴의 마지막 메시지로 출력하고 턴을 끝낸다. 본문 뒤에 도구를 부르지 않는다
      - **4단계**: 이 명령의 완료 알림이 오면 다른 글 없이 `AskUserQuestion`을 호출한다. 카탈로그 문구는 그대로 쓴다. 문구가 정해지지 않은 질문에는 섹션이나 파일 같은 대상 이름을 넣는다
      - **답을 받은 뒤**: 호출한 단계의 다음 행동을 적힌 그대로 이어 간다. 3단계의 턴 종료는 그 단계나 배치의 중단이 아니다
      - **예외 1**: 알림보다 사용자의 메시지가 먼저 오면 그 메시지를 답으로 처리한다. 뒤늦은 알림에는 다시 묻지 않는다
      - **예외 2**: 백그라운드 명령을 실행하지 못하면 본문 끝에 질문과 선택지를 글로 적고 턴을 끝낸다. 다음 사용자 메시지를 답으로 처리한다. 글로 묻는 것은 이 경우에만 허용한다
      - 완료 알림은 사용자의 답이나 승인이 아니다
  - [x] T1.2 — Allow the exact wait command in settings.json
    - `src/.claude/settings.json`의 `permissions.allow`에 `"Bash(sleep 0.5)"`를 더한다. 허용 목록의 내용을 고정해 검사하는 배포 스크립트나 시험은 없다
  - [x] T1.3 — Point harness-guide.md at the skill for every question
    - "질문 처리 규칙"에 한 줄: 질문 창 밖의 내용을 읽어야 답할 수 있으면 길이와 관계없이 `.claude/skills/wf-show-then-ask/SKILL.md`를 로드해 따르고, 질문과 선택지만으로 답할 수 있으면 바로 묻는다
    - "일반 텍스트로 질문하지 않음" 항목에 예외: 백그라운드 명령을 실행하지 못할 때만 그 스킬에 따라 글로 묻는다
    - `.claude/` 구조의 `wf-brainstorming/` 아래에 `wf-show-then-ask/`를 추가한다
    - `version` 41 → 42
  - [x] T1.4 — Reference the skill in the mixed-block rule of component-boundaries.md
    - "보고 + 질문 혼합 블록" 항목 끝에 한 문장: 질문 부분을 뺀 나머지는 `wf-show-then-ask`의 본문으로 출력하고, 질문은 그 스킬에 따라 묻는다. 기존 답 필수 확인 규칙은 바꾸지 않는다
    - `version` 10 → 11
  - [x] T1.5 — Run the static checks
- **Completion Criteria**:
  - [x] `grep -c 'run_in_background' src/.claude/skills/wf-show-then-ask/SKILL.md`가 1 이상을 출력한다
  - [x] 새 스킬을 읽으면 적용 기준, 준비, 1~4단계, 답을 받은 뒤의 처리, 두 예외, "완료 알림은 답이 아니다", 메인 세션 한정이 모두 있다
  - [x] `grep -rl --include='*.md' 'sleep 0.5' src`가 `src/.claude/skills/wf-show-then-ask/SKILL.md`와 기존 셸 대기 루프가 있는 `src/.claude/skills/flow-worktree/SKILL.md` 두 줄만 출력한다
  - [x] `grep -c '"Bash(sleep 0.5)"' src/.claude/settings.json`이 `1`을 출력한다
  - [x] `grep -c 'wf-show-then-ask' src/.harness/harness-guide.md`가 2 이상을 출력하고, "질문 처리 규칙"에 기준, 스킬 경로, 글로 묻는 예외가 있다
  - [x] `grep -c 'wf-show-then-ask' src/.claude/rules/common/component-boundaries.md`가 `1`을 출력한다
  - [x] `git diff src/.claude/rules/common/component-boundaries.md`에서 `version`과 혼합 블록 항목만 바뀌고, 답 필수 확인 규칙은 그대로다
  - [x] `grep -m1 '^version:' src/.claude/skills/wf-show-then-ask/SKILL.md src/.harness/harness-guide.md src/.claude/rules/common/component-boundaries.md`가 차례로 1, 42, 11을 출력한다
  - [x] `bash scripts/run-tests.sh hooks`가 exit 0으로 끝난다 (`i18n-check.js`와 커밋된 `settings.json` 검사를 포함한다)
- **Done**: bb70211c8953695a249f8533fa842ff971547870
- **Commit**: `feat(skill): 본문을 먼저 보여 준 뒤 질문하는 wf-show-then-ask를 추가한다`
  ```
  도구 호출 앞에 쓴 글은 사용자에게 요약만 보인다. 본문으로 턴을 끝내고
  다음 턴에서 질문하는 절차를 한 파일에 두고 하네스 가이드에서 가리킨다.
  대기 명령에 권한 확인 창이 뜨지 않도록 sleep 0.5만 허용한다.
  ```

### [x] Story 2: 스펙·계획·구현 단계의 질문에 절차 적용
- **Type**: config
- **Goal**: 스펙 작성, 계획 승인, Story 구현에서 사용자가 본문을 모두 읽은 뒤 답하게 한다.
- **Tasks**:
  - [x] T2.1 — Apply the skill to approach comparison and section approval in wf-brainstorming
    - "Exploring approaches": 비교 내용이 본문이고, 어느 방식을 택할지가 질문이다
    - "Presenting the spec": 섹션 하나의 전체 글이 본문이고, 섹션 이름을 넣은 승인 질문이 이어진다. 섹션마다 반복한다
    - "Asking Questions": 바로 묻는 질문은 배경을 질문과 선택지에 넣는다. 질문 밖의 내용을 읽어야 하면 스킬을 따른다. `Always use AskUserQuestion`에 스킬이 정한 글 질문 예외를 덧붙인다
    - `version` 9 → 10
  - [x] T2.2 — Apply the skill to the split question and the early warning in flow-spec
    - `SKILL.md` Step 4의 0a: 블록 1~3번 항목이 본문, 4번이 질문이다. "other input"으로 블록을 다시 보여 줄 때도 같다. `version` 28 → 29
    - `references/review-reflection.md` 3단계: `EARLY_WARNING_TITLE`과 해당하는 횟수·줄 수 메시지가 본문이다. 이 파일에는 `version`이 없으므로 `SKILL.md`의 버전만 올린다
  - [x] T2.3 — Apply the skill to the topic list and plan approval in flow-plan
    - Step 1: 목록 제목과 항목이 본문, `TOPIC_SELECT`가 질문이다
    - Step 5: planner 결과(Story 목록, 가정, 남은 문제)와 계획 파일 경로가 본문이다. 질문에는 계획 파일 이름을 넣고 승인과 수정 요청을 선택지로 둔다. 수정해 다시 승인받을 때도 같다
    - `version` 11 → 12
  - [x] T2.4 — Apply the skill to the start briefing and commit confirmation in flow-impl
    - Step 3: 지금은 브리핑을 출력한 뒤 `auto_start`를 읽는다. 브리핑 뒤에 도구를 부르지 않도록 `auto_start`를 먼저 읽는 순서로 바꾼다
    - `auto_start`가 `"true"`이면 지금처럼 브리핑, `AUTO_START_NOTICE`, Step 4 순서로 진행하고 턴을 나누지 않는다. 그 밖에는 브리핑이 본문, `START`가 질문이다. "Other input"으로 다시 물을 때도 같다
    - 배치 모드에서 두 번째 Story부터 한 줄만 출력하고 진행하는 동작은 그대로 둔다
    - Step 8: 블록 1~3번 항목이 본문, `COMMIT_CONFIRM`이 질문이다. `auto_commit = "true"`이면 묻지 않으므로 바꾸지 않는다
    - `version` 10 → 11
  - [x] T2.5 — Check the edited steps against the answer-required and stop rules
    - 답 필수 확인이 본문보다 먼저 실행되고, 장식 메시지만 없을 때의 기존 처리가 남아 있는지 본다
    - 답에 따른 분기와 "do not …" 멈춤 문장을 바꾸지 않았는지 `git diff`로 본다
  - [x] T2.6 — Run the static checks
- **Completion Criteria**:
  - [x] `grep -c 'wf-show-then-ask/SKILL.md' src/.claude/skills/wf-brainstorming/SKILL.md src/.claude/skills/flow-spec/SKILL.md src/.claude/skills/flow-spec/references/review-reflection.md src/.claude/skills/flow-plan/SKILL.md src/.claude/skills/flow-impl/SKILL.md`가 다섯 파일 모두 1 이상을 출력한다
  - [x] Question Step Review에서 Story 2인 모든 단계가 본문과 질문을 구분해 적고 스킬을 따른다
  - [x] `flow-impl` Step 3에서 `auto_start`를 읽는 명령이 브리핑 출력 지시보다 앞에 있고, `"true"`일 때는 승인을 기다리지 않는다
  - [x] 바꾼 단계의 답 필수 확인이 본문 출력보다 앞에 있고, 답에 따른 분기와 멈춤 문장이 그대로다 (`git diff`로 확인)
  - [x] `git diff --name-only -- '*messages.*.md' src/.harness/i18n`이 아무것도 출력하지 않는다
  - [x] `grep -rl --include='*.md' 'sleep 0.5' src`가 `src/.claude/skills/wf-show-then-ask/SKILL.md`와 기존 셸 대기 루프가 있는 `src/.claude/skills/flow-worktree/SKILL.md` 두 줄만 출력한다
  - [x] `grep -m1 '^version:' src/.claude/skills/wf-brainstorming/SKILL.md src/.claude/skills/flow-spec/SKILL.md src/.claude/skills/flow-plan/SKILL.md src/.claude/skills/flow-impl/SKILL.md`가 차례로 10, 29, 12, 11을 출력한다
  - [x] `bash scripts/run-tests.sh hooks`가 exit 0으로 끝난다
- **Done**: 0b3d0f6d6679a5f736dc8c5b9a5d1ac2cb3e8f60
- **Commit**: `fix(skill): 스펙·계획·구현 단계에서 본문을 모두 보여 준 뒤 질문한다`
  ```
  섹션 확인, 분할 추천, 조기 경보, 토픽 목록, 계획 승인, 작업 브리핑,
  커밋 확인의 본문을 질문보다 앞선 턴의 마지막 메시지로 출력한다.
  브리핑 뒤에 도구를 부르지 않도록 auto_start를 먼저 읽는다.
  ```

### [ ] Story 3: 나머지 질문 단계에 절차 적용과 실제 세션 확인
- **Type**: config
- **Goal**: 남은 단계를 모두 연결하고, 본문이 보인 뒤 질문 창이 뜨는지 사용자의 화면으로 확인한다.
- **Tasks**:
  - [ ] T3.1 — Apply the skill to the uncommitted-change and re-review questions in flow-review
    - Decision reconciliation 1번: `UNCOMMITTED_CHANGES`가 본문, `UNCOMMITTED_FIX`가 질문이다
    - Completed round: 지금은 `REPORT_RECORDED`를 출력한 뒤 `git log`를 실행한다. `git log`와 시각 비교를 먼저 끝내고 `REPORT_RECORDED`와 (해당하면) `REPORT_STALE`을 한 본문으로 출력한다. `git log`가 실패하면 지금처럼 `REPORT_RECORDED`, `COMMAND_FAILED` 순서로 출력하고 멈춘다
    - 권장 선택지를 정하는 규칙은 그대로 둔다. `version` 12 → 13
  - [ ] T3.2 — Apply the skill to the discrepancy and candidate lists in flow-docs
    - Step 4: 목표가 바뀌는 항목이 있으면 지금처럼 목록과 `GOAL_CHANGE_STOP`을 출력하고 멈춘다. 없으면 `SPEC_APPLY`의 답 필수 확인을 목록 출력보다 앞으로 옮기고, 목록을 본문으로 출력한다
    - Step 5: 블록 1~2번 항목이 본문, `CANDIDATES`가 질문이다. 목록을 바꿔 다시 확인할 때도 같다
    - `version` 13 → 14
  - [ ] T3.3 — Apply the skill to the PR body and the invalid-title retry in flow-pr
    - Step 5: `BODY_DRAFT`가 본문, `BODY`가 질문이다
    - Step 4: 첫 `TITLE` 질문은 바로 묻는다. 형식이 틀려 다시 물을 때는 경고가 본문이다
    - `version` 9 → 10
  - [ ] T3.4 — Apply the skill to the current and detected values in flow-setup
    - Step 7: `CURRENT_TITLE`과 `CURRENT_VALUES`가 본문, `OVERWRITE`가 질문이다
    - Step 8: `DETECTED_VALUES`가 본문, `DETECTED`가 질문이다. 다시 물을 때는 이유(`BASE_REQUIRED`, `UNKNOWN_FIELD`, 검증 실패)와 `DETECTED_VALUES`를 함께 본문으로 출력한다
    - `version` 6 → 7
  - [ ] T3.5 — Apply the skill to the failed-check question in flow-checkpoint
    - 실패 보고가 본문이다. 질문은 `AskUserQuestion`으로 하고 체크포인트 이름을 넣는다. 문구는 지금처럼 자유롭게 쓴다. `version` 3 → 4
  - [ ] T3.6 — Apply the skill to the engine switch question in adapter-review-cli
    - R10: 보고를 출력하기 전에 전환 질문을 할지 판정하고, 질문할 때만 문구 확인까지 끝낸다. 복구 줄 출력 여부는 결과 JSON으로 미리 알 수 있다
    - 질문할 때는 실패 보고 전체가 본문, `ENGINE_SWITCH`가 질문이다. 질문하지 않을 때는 지금처럼 보고를 출력하고 멈춘다
    - 문구 확인에 실패하면 질문하지 않는 경로로 처리한다. 실패 보고와 진단을 출력하고 멈춘다. 호출한 스킬은 어댑터가 실패 이유를 이미 출력했다고 보고 추가로 알리지 않으므로 보고를 숨기지 않는다
    - 답을 받은 뒤 `CLAUDE` 행(R4, C1–C4, R9)은 이번 회차의 값을 그대로 쓴다. 턴 종료를 `stopped` 반환으로 처리하지 않는다고 적는다
    - `version` 29 → 30
  - [ ] T3.7 — Apply the skill to the fix proposal in the audit command
    - `src/.claude/commands/harness/audit.md`: 제안 전체와 변경 내용이 본문, `APPLY_FIX`가 질문이다. 답 필수 확인을 본문보다 앞에 둔다. 다시 제안할 때도 같다. `version` 6 → 7
  - [ ] T3.8 — Run the static checks and sync the root copies
    - `bash scripts/run-tests.sh hooks`를 실행한 뒤, 토픽 worktree 루트에서 `bash scripts/deploy-harness.sh`와 `node scripts/check-root-drift.mjs`를 실행한다
  - [ ] T3.9 — Verify checks A to D on the user's screen in a new session
    - 아래 "Screen Check"를 따른다. 구현 세션은 사용자의 화면을 볼 수 없으므로 결과를 추측하지 않는다
    - 결과를 `docs/_local/topics/show-content-before-question/screen-check.md`에 `- A: pass` 형식으로 한 줄씩 적고, 그 아래에 사용자의 답을 옮겨 적는다. 이 파일은 git이 무시한다
- **Completion Criteria**:
  - [ ] `grep -c 'wf-show-then-ask/SKILL.md' src/.claude/skills/flow-review/SKILL.md src/.claude/skills/flow-docs/SKILL.md src/.claude/skills/flow-pr/SKILL.md src/.claude/skills/flow-setup/SKILL.md src/.claude/skills/flow-checkpoint/SKILL.md src/.claude/skills/adapter-review-cli/SKILL.md src/.claude/commands/harness/audit.md`가 일곱 파일 모두 1 이상을 출력한다
  - [ ] Question Step Review에서 Story 3인 모든 단계가 본문과 질문을 구분해 적고 스킬을 따른다
  - [ ] `flow-review`의 Completed round에서 `git log` 비교가 `REPORT_RECORDED` 출력보다 앞에 있다
  - [ ] `flow-docs` Step 4의 답 필수 확인이 목록 출력보다 앞에 있고, 목표 변경 항목이 있을 때 멈추는 동작이 그대로다
  - [ ] `adapter-review-cli` R10에서 질문하지 않는 경로와 문구 확인 실패 경로도 실패 보고를 출력한다
  - [ ] 바꾼 단계의 답에 따른 분기와 멈춤 문장이 그대로다 (`git diff`로 확인)
  - [ ] `git diff --name-only -- '*messages.*.md' src/.harness/i18n`이 아무것도 출력하지 않는다
  - [ ] `grep -rl --include='*.md' 'sleep 0.5' src`가 `src/.claude/skills/wf-show-then-ask/SKILL.md`와 기존 셸 대기 루프가 있는 `src/.claude/skills/flow-worktree/SKILL.md` 두 줄만 출력한다
  - [ ] `grep -m1 '^version:' src/.claude/skills/flow-review/SKILL.md src/.claude/skills/flow-docs/SKILL.md src/.claude/skills/flow-pr/SKILL.md src/.claude/skills/flow-setup/SKILL.md src/.claude/skills/flow-checkpoint/SKILL.md src/.claude/skills/adapter-review-cli/SKILL.md src/.claude/commands/harness/audit.md`가 차례로 13, 14, 10, 7, 4, 30, 7을 출력한다
  - [ ] `bash scripts/run-tests.sh hooks`가 exit 0으로 끝난다
  - [ ] `node scripts/check-root-drift.mjs`가 exit 0으로 끝나고 `Root copies match src/.`를 출력한다
  - [ ] `grep -cE '^- [A-D]: pass$' docs/_local/topics/show-content-before-question/screen-check.md`가 `4`를 출력하고, 같은 파일에 항목마다 사용자의 답이 있다
- **Commit**: `fix(skill): 리뷰·문서·PR·설정 단계에서 본문을 모두 보여 준 뒤 질문한다`
  ```
  목록, 보고, 초안, 제안을 읽어야 답할 수 있는 나머지 질문에도 같은 절차를 쓴다.
  PR 제목 형식이 틀려 다시 물을 때의 경고도 포함한다.
  재리뷰 질문은 커밋 시각 비교를 마친 뒤 보고서 안내를 출력한다.
  ```

## Screen Check

Story 3의 T3.9에서 쓴다. 구현 세션은 사용자에게 할 일을 안내하고 결과를 항목마다 하나씩 `AskUserQuestion`으로 묻는다. 안내가 길면 `wf-show-then-ask`를 따른다.

**준비**: T3.8을 마친 토픽 worktree에서 사용자가 새 터미널에 `claude`를 실행한다. 이미 열려 있던 세션은 옛 스킬과 권한 설정을 쓸 수 있으므로 쓰지 않는다. worktree의 `config.git`에 저장된 값이 하나도 없으면 B에서 현재 값 블록이 나오지 않는다. 이때는 감지한 값 블록으로 확인한다.

| 항목 | 새 세션에서 할 일 | 통과 조건 |
|---|---|---|
| D | `/flow-spec screen-check-tmp`를 실행하고 작은 주제를 말한다. 리서치 질문이 나오면 하지 않음을 고른다 | 리서치 질문처럼 배경이 질문 안에 있는 질문은 백그라운드 대기 없이 바로 뜬다 |
| A | 이어서 섹션 두 개를 차례로 승인한다 | 두 섹션 모두 전체 글이 보인 뒤 질문 창이 뜬다. 권한 확인 창은 뜨지 않는다 |
| C | 다음 섹션이 출력되는 동안 `승인`을 입력하고 Enter를 누른다. 대기 시간이 0.5초이므로 출력이 끝나기 전에 보낸다 | 입력한 말을 답으로 처리하고, 같은 섹션을 다시 묻지 않는다 |
| B | 다른 새 세션에서 `/flow-setup git`을 실행하고 중지를 고른다 | 설정 값 목록이 모두 보인 뒤 질문 창이 뜬다 |

**정리**: A·C·D를 마치면 스펙이 완성되기 전에 세션을 끝낸다. 토픽은 스펙을 저장할 때 등록되므로 `dev-context.json`은 바뀌지 않는다. 빈 폴더 `docs/topics/screen-check-tmp`와 `docs/_local/topics/screen-check-tmp`는 `rmdir`로 지운다. `rmdir`가 실패하면 폴더에 파일이 있다는 뜻이므로 강제로 지우지 않고 내용을 확인한다.

**실패했을 때**:

1. 새 세션이었는지, `node scripts/check-root-drift.mjs`가 exit 0인지 확인한다.
2. 증상에 맞는 곳을 고친다.

   | 증상 | 확인하고 고칠 곳 |
   |---|---|
   | 본문이 요약되거나 보이지 않음 | 본문 뒤에 도구를 불렀는지 확인한다. 한 단계에서만 생기면 그 단계의 순서를, 여러 단계에서 생기면 `wf-show-then-ask`를 고친다 |
   | 권한 확인 창이 뜸 | 실행한 명령이 `sleep 0.5`와 정확히 같은지, `settings.json`에 항목이 있는지 확인한다 |
   | 답한 뒤 다시 물음 | `wf-show-then-ask`의 예외 1 |
   | 바로 물어야 할 질문에서 턴을 나눔 | `wf-show-then-ask`의 적용 기준 |

3. T3.8을 다시 실행하고 새 세션에서 실패한 항목을 확인한다. `wf-show-then-ask`를 고쳤으면 A도 다시 확인하고, 그 파일의 `version`을 2로 올린다.
4. 두 번 고쳐도 실패하면 `- <항목>: fail`과 증상을 적고 커밋하지 않은 채 멈춘다. 방식 자체를 바꾸는 결정은 스펙을 고쳐야 하므로 사용자에게 알린다.

사용자가 지금 확인할 수 없다고 하면 통과로 적지 않고 Story를 멈춘 채 기다린다.

## Assumptions and Risks

- **실패 보고는 숨기지 않는다**: 스펙 §3.1의 1단계는 문구 확인에 실패하면 본문도 출력하지 않는다. `adapter-review-cli`의 실패 보고는 질문이 없어도 출력해야 하는 결과이므로, 문구 확인에 실패하면 이 절차에 들어가지 않고 보고만 출력하는 것으로 해석했다.
- **턴 종료 훅**: 턴이 끝날 때마다 `console-log-audit.js`가 실행된다. 위반 목록이 바뀐 턴에는 모델에 알림이 가서 본문 뒤에 글이 붙을 수 있다. 이번 변경에는 JS·TS 파일이 없어 확인 중에는 생기지 않는다. 훅 변경은 범위에 넣지 않는다.
- **배포된 프로젝트**: 새 권한과 스킬은 하네스를 다시 배포하고 새 세션을 열어야 적용된다.
