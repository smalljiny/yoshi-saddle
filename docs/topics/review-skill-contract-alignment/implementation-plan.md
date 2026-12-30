# Implementation Plan: review-skill-contract-alignment

## Overview

계획 리뷰의 판정 기준과 상태 기록 대상을 계약에 맞추고, 리뷰 문서의 낡은 설명과 중복을 지운다. Story 1은 체크리스트 밖의 낡은 설명을 정리하고, Story 2는 판정 기준을, Story 3은 수동 리뷰의 대상 토픽을 고친다. Story 2와 3은 임시 저장소에서 실제 리뷰를 돌려 확인한다.

세 Story에 공통으로 적용한다.

- **수정 위치**: `src/` 아래만 고친다. 루트 사본(`.claude/`, `.agents/`, `.harness/`)은 git이 무시하므로 커밋에 들어가지 않는다. Story 3 끝에서 self-sync로 한 번 맞춘다.
- **version**: 스킬과 에이전트의 본문을 고친 Story마다 그 파일의 `version`을 1 올린다. 계약, 체크리스트, 메시지 카탈로그에는 `version`이 없다.
- **Story 타입**: 바꾸는 파일이 모두 `.md`이고 Eval Case를 쓰지 않으므로 `config`다. 판정은 리뷰 엔진을 실제로 실행해 확인하며, 이 실행은 메인 세션이 맡는다.
- **작성 규칙**: 컴포넌트 본문은 영어로 쓰고 `.claude/rules/common/prompt-authoring.md`를 따른다. 소비자가 찾는 고정 문자열(`Acceptance: N/M eval 통과`, `상태는 호출자가 기록한다`, `codex` 명령 예시)은 그대로 둔다.

**순서**: Story 2의 리뷰는 Story 1에서 중복을 지운 스킬로, Story 3의 리뷰는 Story 2의 기준으로 돌린다. 각 Story는 앞 Story까지만 적용된 상태에서도 동작한다.

### 실제 리뷰를 돌리는 방법 (Story 2, 3 공통)

1. 시나리오마다 `mktemp -d`로 임시 폴더를 따로 만든다. `src/.agents`, `src/.claude`, `src/.harness`, `src/CLAUDE.md`, `src/AGENTS.md`를 복사하고 `git init`을 한다. 시험용 스펙과 계획, `docs/_local/dev-context.json`, `docs/_local/topics/<topic>/`를 만든 뒤 모두 커밋한다(무시되는 파일 제외).
2. 시험용 토픽은 `phase=plan`, `status=reviewing`, `planReview=null`이고 `spec`, `plan`, `localDir`가 등록돼 있다. 실행 전 `dev-context.json`을 `dev-context.before.json`으로 같은 폴더에 복사한다.
3. 임시 폴더를 작업 폴더로 하고 `DEV_CONTEXT_PATH`를 그 폴더의 `docs/_local/dev-context.json` 절대 경로로 지정한다. 세션에서 물려받은 값을 쓰면 이 저장소의 상태가 바뀔 수 있다.
4. `config.review.engine`의 수동 명령 형식으로 리뷰를 실행한다. antigravity는 `agy -p "<프롬프트>" --settings .harness/review/antigravity-settings.json --print-timeout 600s`이고 표준 입력은 `/dev/null`이다. 엔진을 쓸 수 없으면 `codex exec -s workspace-write "<프롬프트>"`를 쓴다.
5. 같은 Story의 시나리오는 폴더를 공유하지 않으므로 동시에 실행한다.
6. 이 저장소의 `dev-context.json` 해시를 실행 직전과 직후에 비교한다.
7. 임시 폴더 경로, 엔진, 판정 줄, 해시 비교 결과를 완료 보고서의 해당 Task `evidence`에 적는다. 리뷰 명령은 `testRuns`에 넣지 않는다. 임시 폴더는 Story 커밋 뒤에 지운다.
8. 리뷰를 돌린 뒤 그 Story의 스킬, 체크리스트, 계약을 다시 고쳤으면 영향받는 시나리오를 다시 실행한다.

## Spec Reference
> Based on: `docs/topics/review-skill-contract-alignment/spec.md`

| Spec Goal | Story |
|---|---|
| 1. `scripts/` Story의 타입 기준 | Story 2 |
| 2. `Acceptance` 줄 누락은 FAIL | Story 2 |
| 3. 수동 리뷰의 대상 토픽 | Story 3 |
| 4. 설계와의 모순은 FAIL | Story 2 |
| 5. 낡은 설명과 중복 | Story 1 (계약 4행, `doc-reviewer.md`, `SKILL.md`), Story 2 (체크리스트) |

## Story List

### [x] Story 1: 리뷰 문서의 낡은 설명과 중복 검사 정리
- **Type**: config
- **Goal**: 계약과 `doc-reviewer`, `plan-review` 스킬에서 낡은 엔진 이름, 옛 경로, 한국어 지시, 중복된 Task 제목 검증을 없앤다.
- **Tasks**:
  - [x] T1.1 — 계약 세 파일의 4행에서 리뷰어를 선택한 리뷰 엔진으로 적기
    - 파일: `src/.harness/contracts/spec.md`, `src/.harness/contracts/spec-decisions.md`, `src/.harness/contracts/implementation-plan.md`
    - 예: "the selected review engine running the `plan-review` skill". 4행의 나머지 내용은 그대로 둔다.
  - [x] T1.2 — doc-reviewer의 이전 보고서 행에서 스펙 폴더 검색 지우기
    - 파일: `src/.claude/agents/doc-reviewer.md`의 "Skill step mapping" 표
    - 왼쪽 칸은 옛 경로 대신 "previous report"로 단계를 가리킨다.
    - 경로가 있으면 Read하고 실패하면 `INPUT_UNREADABLE`로 멈추는 동작은 그대로 둔다. 경로를 주지 않았거나 없다고 적었으면 이전 보고서 없이 진행한다.
  - [x] T1.3 — plan-review 스킬의 Task 제목 검증을 지우고 Commit 절 제목을 영어로 바꾸기
    - 파일: `src/.agents/skills/plan-review/SKILL.md`
    - Task 제목 검증 블록 전체를 지운다. 같은 검사가 `references/checklist-template.md`의 체크 4에 있다.
    - Commit 검증은 체크리스트에 없으므로 남기고 제목만 영어로 바꾼다.
  - [x] T1.4 — doc-reviewer와 plan-review 스킬의 version을 1씩 올리기
- **Completion Criteria**:
  - [x] `grep -n 'Codex' src/.harness/contracts/spec.md src/.harness/contracts/spec-decisions.md src/.harness/contracts/implementation-plan.md`가 출력 없이 종료 코드 1로 끝나고, 세 파일의 4행이 선택한 리뷰 엔진을 가리킨다
  - [x] `grep -nF 'spec-review-*.md' src/.claude/agents/doc-reviewer.md`가 출력 없이 종료 코드 1로 끝난다
  - [x] `doc-reviewer.md`의 이전 보고서 행이 세 경우를 모두 정한다: 경로가 있으면 Read(실패하면 `INPUT_UNREADABLE`), 없다고 적혀 있으면 없이 진행, 언급이 없어도 없이 진행
  - [x] `rg -n '\p{Hangul}' src/.agents/skills/plan-review/SKILL.md`의 출력이 두 줄이고, 각각 호출자 기록 문장과 `codex` 명령 예시다
  - [x] `grep -n 'first-line subject' src/.agents/skills/plan-review/SKILL.md`는 출력 없이 종료 코드 1로 끝나고, `grep -n 'first-line subject' src/.agents/skills/plan-review/references/checklist-template.md`는 한 줄을 출력한다
  - [x] `SKILL.md`에 Commit 검증의 네 규칙(type, scope, subject 72자, 한 Story의 산출물만)과 필드가 없을 때 건너뛰는 규칙이 남아 있다
  - [x] `version`이 `src/.agents/skills/plan-review/SKILL.md`는 14보다, `src/.claude/agents/doc-reviewer.md`는 2보다 크다
  - [x] `bash scripts/run-tests.sh harness`가 종료 코드 0으로 끝난다 (아래 `hooks`와 동시에 실행할 수 있다)
  - [x] `bash scripts/run-tests.sh hooks`가 종료 코드 0으로 끝난다 (`i18n-check.js` 포함)
- **Done**: 80ddf48181cce674709588ce818bf05a8fa133f7
- **Commit**: `fix(skill): 리뷰 문서의 낡은 설명과 중복 검사를 정리한다`
  ```
  계약의 리뷰어를 선택한 리뷰 엔진으로 적고, 이전 보고서를 스펙 폴더에서
  찾던 경로를 지운다. Task 제목 검증은 체크리스트에만 둔다.
  ```

### [x] Story 2: 계획 리뷰의 판정 기준을 계약과 스펙에 맞추기
- **Type**: config
- **Goal**: `scripts/` 타입, `Acceptance` 줄, 스펙과의 모순에 대한 판정을 계약과 체크리스트, planner에서 같게 만든다.
- **Tasks**:
  - [x] T2.1 — implementation-plan 계약에 scripts/ 실행 코드의 타입 기준 추가
    - 파일: `src/.harness/contracts/implementation-plan.md`의 Story Type Definitions 절
    - 스펙 3.1의 표를 영어로 넣는다: 새 동작 추가·동작 변경 → `tdd`(Tasks에 시험 작성), 동작을 유지한 구조 정리 → `refactor`(그 코드의 기존 시험), CI·배포·그 밖의 도구 작업 → `infra`(추가 조건 없음)
    - 리뷰는 적힌 타입의 PASS 조건만 확인하고 어긋나면 FAIL이며, 세 타입 중 무엇이 더 알맞은지는 따지지 않는다고 적는다.
    - `config`와 `prompt`의 기준은 바꾸지 않는다.
  - [x] T2.2 — 체크리스트의 체크 5를 계약의 기준에 맞추기
    - 파일: `src/.agents/skills/plan-review/references/checklist-template.md`
    - `scripts/`가 항상 `infra`라는 문장과 표의 해당 표현을 지우고, `scripts/` 실행 코드는 계약의 기준을 따른다고 적는다. 표를 다시 복사하지 않는다.
    - `Acceptance` 줄이 없으면 FAIL로 바꾼다. Eval Case가 2개 미만이면 NOTE인 기준 등 나머지 `prompt` 검사는 그대로 둔다.
    - `spec §3.5`를 계약의 "Prompt Task Eval Schema"로 바꾼다.
  - [x] T2.3 — 체크리스트와 plan-review 계약의 체크 1에 설계 모순 기준 추가
    - 파일: `checklist-template.md`, `src/.harness/contracts/plan-review.md`의 Checklist Definitions 1행
    - 스펙의 `## 3.` 절이나 Decisions와 모순되는 Story → FAIL. 근거에 스펙의 해당 문장과 Story 번호를 함께 적는다.
    - 스펙이 정하지 않은 세부를 계획이 정한 것은 모순이 아니며, 알릴 것이 있으면 NOTE다.
    - 항목 이름과 개수(8개)는 바꾸지 않는다.
  - [x] T2.4 — 체크리스트에 남은 한국어 지시를 영어로 바꾸기
    - 체크 4의 보존·검증 의무 매핑(누락 1건 NOTE, 2건 이상 FAIL), 체크 5의 `prompt` 행과 열거형 밖 타입 규칙. 판정 의미는 그대로 둔다.
  - [x] T2.5 — planner §4.5.5가 계약의 scripts/ 기준을 따르게 고치기
    - 파일: `src/.claude/agents/planner.md`. `version`을 1 올린다.
    - `scripts/` 실행 코드는 항상 `infra`라는 문장을 지우고 계약의 표로 타입을 고르게 한다. 표는 복사하지 않는다.
    - `.md`/`.yml`/`.json`은 `config`, Eval Case가 있을 때만 `prompt`라는 기준은 그대로 둔다.
  - [x] T2.6 — 임시 저장소 세 곳에서 판정 시나리오 A, B, C를 동시에 실행하기
    - 위 "실제 리뷰를 돌리는 방법"을 따른다. 각 저장소의 토픽은 하나이고 `current_topic`이다. 아래에 적은 결함 말고는 계약을 지킨 계획을 쓴다.
    - **A (`scripts/` 타입)**: Story 1 `tdd`는 `scripts/report.js`에 새 동작을 추가하고 Tasks에 시험 작성이 있다. Story 2 `refactor`는 기존 시험 `scripts/parse.test.js`가 있는 `scripts/parse.js`의 구조를 정리한다. Story 3 `infra`는 배포 스크립트 `scripts/release.sh`를 고친다. 스펙은 보고서의 파일 이름을 정하지 않고 계획이 정한다.
    - **B (`Acceptance` 누락)**: 올바른 `direct` Eval Case 2개가 있고 `Acceptance` 줄이 없는 `prompt` Story 하나.
    - **C (결정과의 모순)**: 스펙의 Decisions는 "결과는 JSON 파일로 저장한다"이고, Story 1은 모든 Goal을 다루지만 결과를 SQLite에 저장한다.
- **Completion Criteria**:
  - [x] `implementation-plan.md` 계약의 Story Type Definitions 절에 `scripts/` 실행 코드의 `tdd`, `refactor`, `infra`별 선택 기준과 PASS 조건이 스펙 3.1과 같게 있고, 적힌 타입의 조건만 확인한다는 문장이 있다
  - [x] `git grep -n 'take precedence over extension' -- src`와 `git grep -n '확장자와 무관하게' -- src`가 각각 출력 없이 종료 코드 1로 끝난다
  - [x] 체크리스트의 체크 5와 `planner.md` §4.5.5가 `scripts/` 실행 코드의 기준으로 계약의 Story Type Definitions를 가리키고, 세 타입의 조건 표를 다시 적지 않는다
  - [x] `grep -n 'eval 통과.*FAIL' src/.agents/skills/plan-review/references/checklist-template.md`가 `Acceptance` 줄 누락 규칙 한 줄을 출력한다
  - [x] `grep -nF 'spec §3.5' src/.agents/skills/plan-review/references/checklist-template.md`가 출력 없이 종료 코드 1로 끝나고, 그 자리가 계약의 "Prompt Task Eval Schema"를 가리킨다
  - [x] `rg -n '\p{Hangul}' src/.agents/skills/plan-review/references/checklist-template.md`의 출력이 `Acceptance: N/M eval 통과`가 든 한 줄뿐이다
  - [x] 체크리스트의 체크 1과 `plan-review.md` 계약의 Checklist Definitions 1행에 모순은 FAIL이고 스펙이 정하지 않은 세부는 모순이 아니라는 기준이 있으며, 두 파일의 체크 항목은 각각 8개다
  - [x] `src/.claude/agents/planner.md`의 `version`이 21보다 크다
  - [x] 시나리오 A의 보고서에서 체크 5가 `[PASS]`이고, 체크 1은 `[FAIL]`이 아니다
  - [x] 시나리오 B의 보고서에서 체크 5가 `[FAIL]`이고 근거가 빠진 `Acceptance` 줄을 가리키며, `- Decision:`이 `NOT READY`다
  - [x] 시나리오 C의 보고서에서 체크 1이 `[FAIL]`이고 근거에 JSON 저장 결정과 Story 1이 함께 있으며, `- Decision:`이 `NOT READY`다
  - [x] T2.6의 `evidence`에 기록한 이 저장소 `dev-context.json`의 해시가 리뷰 실행 전후로 같다
  - [x] `bash scripts/run-tests.sh harness`가 종료 코드 0으로 끝난다 (`hooks`, 시나리오 A~C와 동시에 실행할 수 있다)
  - [x] `bash scripts/run-tests.sh hooks`가 종료 코드 0으로 끝난다 (`i18n-check.js` 포함)
- **Done**: b48945f69d2bf862cb8ad887cd910f21aebd7da1
- **Commit**: `fix(skill): 계획 리뷰의 판정 기준을 계약과 스펙에 맞춘다`
  ```
  scripts/ 실행 코드에 infra, refactor, tdd를 모두 허용하고 기준을 계약
  한 곳에 둔다. Acceptance 줄이 없거나 스펙의 설계, 결정과 모순되는
  계획은 FAIL로 판정한다.
  ```

### [ ] Story 3: 수동 계획 리뷰의 대상 토픽을 계획에서 정하기
- **Type**: config
- **Goal**: 수동 계획 리뷰가 리뷰한 계획이 속한 토픽의 스펙을 읽고, 그 토픽에만 보고서와 상태를 기록하게 한다.
- **Tasks**:
  - [ ] T3.1 — plan-review 스킬이 시작할 때 대상 토픽을 한 번 정하게 하기
    - 파일: `src/.agents/skills/plan-review/SKILL.md`. `version`을 1 올리고 `description`의 경로 설명도 맞춘다.
    - "Mismatch handling"을 대상 토픽을 정하는 절로 바꾼다. 경로를 주지 않으면 `current_topic`이다. 경로를 주면 계획이 든 폴더의 이름이고, 그 토픽에 등록된 `plan`이 준 경로와 같아야 한다.
    - 저장소 루트 기준 상대 경로로 비교하고 앞의 `./`는 무시한다.
    - 폴더 이름은 `^[A-Za-z0-9_-]+$`에 맞을 때만 셸 명령에 넣는다. 맞지 않으면 등록되지 않은 토픽으로 처리한다.
    - 토픽이 등록되지 않았거나 경로가 다르면 메시지를 내고 멈춘다. 보고서와 상태는 쓰지 않는다.
  - [ ] T3.2 — 스펙 경로, 보고서 폴더, 예약 이름, 상태 기록을 모두 대상 토픽으로 바꾸기
    - `SKILL.md`의 "Spec path resolution", "Derived values", "Report naming", "Load context", 4단계의 상태 기록에 `<topic>`을 쓴다.
    - "Report naming"의 `current_topic` 읽기를 지운다.
  - [ ] T3.3 — 확인 질문 메시지를 없애고 멈춤 안내 메시지를 ko·en 카탈로그에 넣기
    - 파일: `src/.agents/skills/plan-review/templates/messages.en.md`, `messages.ko.md`
    - `REVIEW_TARGET_CONFIRM`을 지우고, 토픽이 등록되지 않은 경우와 등록된 경로가 다른 경우의 안내를 넣는다. 각각 토픽 이름과 준 경로를, 뒤의 것은 등록된 경로도 보여 준다.
    - 이 질문에만 쓰던 `SKILL.md`의 답 필수 확인 절차와 이를 가리키는 문장도 지운다.
  - [ ] T3.4 — plan-review 계약의 경로 규칙과 doc-reviewer의 참조를 새 규칙에 맞추기
    - `src/.harness/contracts/plan-review.md`의 Path Resolution Contract: 대상 토픽 규칙, 멈춤 조건, 스펙 경로의 `--topic`을 고치고 한국어 질문을 지운다.
    - `src/.claude/agents/doc-reviewer.md`의 "Skill step mapping"에서 바뀐 절 이름을 고치고 `version`을 1 올린다. 건너뛰는 동작은 그대로 둔다.
  - [ ] T3.5 — Preserve 호출자 기록 모드의 현재 동작
    - `<topic>`은 `current_topic`이다. 준 경로가 `current_topic`의 `plan`과 다르면 두 경로를 알리고 보고서 없이 멈춘다. 질문하지 않고, 준 보고서 경로에만 쓰며, 상태를 바꾸지 않는다.
  - [ ] T3.6 — 토픽 전환을 거절했을 때의 안내 문구를 새 동작에 맞추기
    - 파일: `src/.claude/skills/flow-plan/templates/messages.en.md`, `messages.ko.md`의 `SWITCH_DECLINED`
    - plan-review가 `current_topic`으로 스펙을 찾으므로 전환해야 한다는 설명을 지운다. 이 변경 뒤에는 경로를 준 수동 리뷰에 맞지 않는다.
    - 전환하지 않아 `{topic}`의 계획을 세우지 않았다는 사실과, `/flow-topic switch {topic}` 뒤에 `/flow-plan`을 다시 실행하라는 안내를 적는다.
  - [ ] T3.7 — 임시 저장소 네 곳에서 대상 토픽 시나리오 D, E, F, G를 동시에 실행하기
    - 위 "실제 리뷰를 돌리는 방법"을 따른다. 네 곳 모두 토픽 `alpha`(`current_topic`)와 `beta`가 있고, 두 토픽의 스펙은 서로 다르다. 두 계획은 자기 스펙에 맞는다.
    - **D (다른 토픽)**: `./docs/topics/beta/implementation-plan.md`를 주고 수동 리뷰한다.
    - **E (경로 불일치)**: `beta`에 등록되지 않은 `docs/topics/beta/old-plan.md`를 주고 수동 리뷰한다.
    - **F (미등록 토픽)**: 파일은 있으나 등록되지 않은 `docs/topics/gamma/implementation-plan.md`를 주고 수동 리뷰한다.
    - **G (호출자 기록 모드)**: `adapter-review-cli/SKILL.md`의 자동 프롬프트 형식으로 `alpha`의 계획과 `docs/_local/topics/alpha/plan-review-261231000000.md.pending`을 준다.
  - [ ] T3.8 — self-sync로 루트 사본 맞추기
    - `bash scripts/deploy-harness.sh`를 인자 없이 실행한다. 이후 `src/`를 다시 고치면 다시 실행한다.
- **Completion Criteria**:
  - [ ] `SKILL.md`와 `plan-review.md` 계약의 대상 토픽 규칙이 스펙 3.3의 표, 경로 비교 방법, 멈춤 조건과 같다
  - [ ] `SKILL.md`의 수동 모드에서 스펙 경로, `localDir`, `reviewBaseline`, `specReview`, `planReview`, 상태 전이 명령의 `--topic` 값이 모두 대상 토픽이다
  - [ ] `git grep -n 'REVIEW_TARGET_CONFIRM' -- src`와 `git grep -n 'Mismatch handling' -- src`가 각각 출력 없이 종료 코드 1로 끝난다
  - [ ] `messages.en.md`와 `messages.ko.md`에 두 멈춤 안내가 같은 ID로 있고, `SKILL.md`가 두 ID를 참조한다
  - [ ] `grep -nE '(^|[^{])current_topic' src/.claude/skills/flow-plan/templates/messages.en.md src/.claude/skills/flow-plan/templates/messages.ko.md`가 출력 없이 종료 코드 1로 끝난다 (자리 표시자 `{current_topic}`은 이 패턴에 걸리지 않는다)
  - [ ] `doc-reviewer.md`가 이름으로 가리키는 `plan-review` 스킬의 절이 모두 `SKILL.md`에 있다
  - [ ] `SKILL.md`의 "Run mode"에 T3.5의 호출자 기록 모드 동작이 모두 남아 있다
  - [ ] `version`이 `src/.agents/skills/plan-review/SKILL.md`는 15보다, `src/.claude/agents/doc-reviewer.md`는 3보다 크다
  - [ ] 시나리오 D에서 `alpha` 토픽 전체와 `current_topic`이 `dev-context.before.json`과 같고, `docs/_local/topics/alpha/`에 새 보고서가 없다
  - [ ] 시나리오 D의 보고서가 `docs/_local/topics/beta/`에 하나 있고 `- Spec:`이 `beta`의 스펙이며, `beta`의 `planReview`가 그 보고서를, 상태가 그 판정에 맞는 `plan:confirmed` 또는 `plan:ready`를 가리킨다
  - [ ] 시나리오 E와 F에서 엔진 출력이 각각 경로 불일치와 미등록 토픽을 알리고, `dev-context.json`이 `dev-context.before.json`과 같으며, 새 보고서가 없다
  - [ ] 시나리오 G에서 보고서가 준 `.pending` 경로에만 있고, `dev-context.json`이 `dev-context.before.json`과 같다
  - [ ] T3.7의 `evidence`에 기록한 이 저장소 `dev-context.json`의 해시가 리뷰 실행 전후로 같다
  - [ ] `bash scripts/run-tests.sh harness`가 종료 코드 0으로 끝난다 (다섯 그룹과 시나리오 D~G는 동시에 실행할 수 있다)
  - [ ] `bash scripts/run-tests.sh hooks`가 종료 코드 0으로 끝난다 (`i18n-check.js` 포함)
  - [ ] `bash scripts/run-tests.sh deploy`가 종료 코드 0으로 끝난다
  - [ ] `bash scripts/run-tests.sh runtime`이 종료 코드 0으로 끝난다
  - [ ] `bash scripts/run-tests.sh worktree`가 종료 코드 0으로 끝난다
  - [ ] `node scripts/check-root-drift.mjs`가 종료 코드 0으로 끝난다
- **Commit**: `fix(skill): 수동 계획 리뷰를 계획이 속한 토픽에 기록한다`
  ```
  다른 토픽의 계획을 리뷰하면 현재 토픽의 스펙과 비교하고 현재 토픽의
  상태를 바꾸던 문제를 고친다. 토픽을 확인하지 못하면 아무것도 쓰지
  않고 멈춘다. 호출자가 상태를 기록하는 모드의 동작은 그대로다.
  ```
