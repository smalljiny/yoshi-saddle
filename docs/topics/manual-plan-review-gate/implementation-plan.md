# Implementation Plan: manual-plan-review-gate

## Overview

수동 plan-review가 대상 토픽의 상태를 시작할 때와 기록하기 직전에 확인해, `plan:reviewing`이 아니면 아무것도 쓰지 않고 멈추게 한다. 멈춤 메시지는 현재 상태와 다음 행동을 알린다. 이어서 안내 문서 두 곳의 수동 리뷰 설명을 실제 동작에 맞춘다. Story는 두 개다. Story 1은 스킬·메시지·계약을 바꾸고 실제 엔진으로 확인하며, Story 2는 안내 문서를 고친다.

## Spec Reference
> Based on: `docs/topics/manual-plan-review-gate/spec.md`

공통 조건:

- `src/` 아래 원본만 고친다. 루트 사본은 커밋 대상이 아니며 self-sync로 반영한다. `docs/specs/`는 문서 단계에서 갱신한다.
- `dev-context.js`, `/flow-plan`, `/flow-impl`, `spec-review`, 리뷰 어댑터, `doc-reviewer`는 바꾸지 않는다.

| 스펙 목표 | Story |
|---|---|
| 1. `plan:reviewing`이 아니면 쓰지 않고 멈춤 | 1 |
| 2. 리뷰 중 상태가 바뀌면 기록하지 않음 | 1 |
| 3. 상태·이유·다음 행동 안내 | 1 |
| 4. 안내 문서 두 곳의 설명 | 2 |
| 5. `plan:reviewing` 수동 리뷰와 자동 리뷰 유지 | 1 |

## Story List

### [x] Story 1: 수동 plan-review에 상태 확인을 넣는다
- **Type**: config
- **Goal**: 수동 plan-review가 시작할 때와 기록하기 직전에 상태를 확인하고, `plan:reviewing`이 아니면 이유와 다음 행동을 알리며 아무것도 쓰지 않는다.
- **Tasks**:
  - [x] T1.1 — Add the stop messages to the en and ko catalogs
    - 파일: `src/.agents/skills/plan-review/templates/messages.en.md`, `messages.ko.md`. en에 먼저 추가하고 ko는 같은 ID와 플레이스홀더를 쓴다.
    - 추가할 ID와 내용:

      | ID | 플레이스홀더 | 내용 |
      |---|---|---|
      | `REVIEW_STATE_CONFIRMED` | `{topic}`, `{baseline}` | 현재 상태는 `plan:confirmed`이고 이미 확정돼 리뷰하지 않았다. 보고서와 상태는 쓰지 않았다. 다시 리뷰하려면 아래 두 명령을 순서대로 실행하고, 첫 명령이 성공한 뒤에만 두 번째를 실행한다. 첫 명령을 빠뜨리면 이전 READY 보고서가 다시 선택돼 재리뷰 없이 확정될 수 있다. worktree에서 이미 구현 중인 토픽이면 실행하지 않는다(상태가 체크아웃마다 따로 있어 여기서는 `plan:confirmed`로 보일 수 있다) |
      | `REVIEW_STATE_READY` | `{topic}` | 현재 상태는 `plan:ready`이고 열린 리뷰 회차가 없어 리뷰하지 않았다. 보고서와 상태는 쓰지 않았다. `/flow-plan {topic}`으로 리뷰 회차를 연다 |
      | `REVIEW_STATE_STARTED` | `{topic}`, `{state}` | 현재 상태는 `{state}`이고 구현이 시작돼 계획을 다시 리뷰할 수 없다. 보고서와 상태는 쓰지 않았다. 되돌리는 명령은 넣지 않는다 |
      | `REVIEW_STATE_OTHER` | `{topic}`, `{state}` | 현재 상태 `{state}`에서는 계획을 리뷰할 수 없다. 보고서와 상태는 쓰지 않았다. `/flow-plan {topic}`을 안내한다 |
      | `REVIEW_RESULT_NOT_RECORDED` | `{topic}`, `{decision}`, `{state}` | 판정은 `{decision}`이지만 리뷰하는 동안 상태가 `plan:reviewing`이 아니게 됐거나 상태를 읽지 못했다(현재 상태: `{state}`). 보고서·`planReview`·상태를 기록하지 않았다 |

    - `REVIEW_STATE_CONFIRMED`의 두 명령은 각각 한 줄로 쓴다:

      ```bash
      node .harness/scripts/dev-context.js set-field --topic={topic} --field=reviewBaseline --value={baseline}
      node .harness/scripts/dev-context.js force-state --topic={topic} --phase=plan --status=reviewing
      ```
  - [x] T1.2 — Add the start state check to the plan-review skill
    - 파일: `src/.agents/skills/plan-review/SKILL.md`. 본문은 영어로 쓰고 `.claude/rules/common/prompt-authoring.md`를 따른다.
    - 위치: "### Target topic" 안의 마지막에 `#### State check (manual mode)`로 둔다. `doc-reviewer`는 "Target topic"을 통째로 건너뛰므로, 이 안에 두면 그 에이전트를 고칠 필요가 없다.
    - 시점: 경로 확인을 통과한 뒤, 계획과 스펙을 읽기 전. 경로를 주지 않은 실행에도 적용한다.
    - 명령은 따로따로 두 번 호출한다:

      ```bash
      node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
      node .harness/scripts/dev-context.js read --topic=<topic> --field=status
      ```
    - 둘 중 하나라도 0이 아닌 코드로 끝나면 stderr를 그대로 보여 주고 멈춘다.
    - 상태 표 하나로 모든 경우를 적는다:

      | `phase:status` | 동작 |
      |---|---|
      | `plan:reviewing` | 계속한다 |
      | `plan:confirmed` | 아래 순서로 `{baseline}`을 정하고 `REVIEW_STATE_CONFIRMED`를 낸 뒤 멈춘다 |
      | `plan:ready` | `REVIEW_STATE_READY`를 내고 멈춘다 |
      | phase가 `impl`, `review`, `docs`, `pr` | `REVIEW_STATE_STARTED`를 내고 멈춘다 |
      | 그 밖(빈 값 포함) | `REVIEW_STATE_OTHER`를 내고 멈춘다 |
    - `{state}`는 `<phase>:<status>`이고, 빈 값은 `-`로 적는다.
    - `plan:confirmed`의 순서:
      1. "Derived values"의 `localDir` 읽기 명령을 이 시점에 실행한다. 0이 아닌 코드로 끝나거나 빈 줄이면 `REVIEW_NO_LOCAL_DIR`만 내고 멈춘다. 두 명령은 보여 주지 않는다.
      2. "Report naming" 2번의 `grep -R -c` 명령과 수집 규칙으로 `<localDir>` 바로 아래의 이름을 모은다.
      3. `^(spec|plan)-review-\d{12}\.md$`에 맞는 이름만 남긴다. `.pending`·`.rejected` 파일과 토픽의 포인터 값은 쓰지 않는다. 12자리 시각, 그다음 파일 이름 순으로 정렬해 마지막 이름을 `{baseline}`으로 쓴다. 없으면 `{baseline}`은 `''`(작은따옴표 두 개)이다.
      4. 메시지를 낸다. 스킬은 메시지 속 두 명령을 실행하지 않는다.
    - 멈출 때는 질문하지 않고 보고서·`planReview`·상태를 쓰지 않는다.
  - [x] T1.3 — Add the recheck right before the report is written
    - "### 4. Persist review artifacts"의 수동 모드 항목에서, 보고서 경로를 계산한 뒤 보고서를 쓰기 바로 전에 같은 두 `read` 명령을 다시 실행한다.
    - 결과가 `plan:reviewing`이면 지금과 같은 순서로 기록한다.
    - 아니면 `REVIEW_RESULT_NOT_RECORDED`를 내고 멈춘다. 읽기가 실패하면 stderr를 먼저 그대로 보여 주고 `{state}`는 `-`로 쓴다. 보고서 파일(임시 파일 포함)·`planReview`·상태를 쓰지 않는다.
  - [x] T1.4 — Preserve caller-record mode and update the skill metadata
    - "Run mode"의 caller-record 목록에 시작할 때의 확인과 기록 직전의 확인을 모두 건너뛴다고 적는다. `read`는 이 모드에서도 허용되므로 명시해야 한다.
    - "Load context"의 대상 토픽 항목에 상태 확인을 잇고, frontmatter `description`에 수동 모드의 상태 조건을 적고, `version`을 17에서 18로 올린다.
  - [x] T1.5 — Document the state condition in the plan-review contract
    - 파일: `src/.harness/contracts/plan-review.md` (version 필드 없음).
    - "Target topic"에 수동 모드의 상태 조건을 적는다: `plan:reviewing`만 리뷰하고, 시작할 때와 보고서를 쓰기 직전에 확인하며, 아니면 이유를 알리고 아무것도 쓰지 않는다. caller-record 모드는 확인하지 않는다.
    - "State Transition Responsibility" 표 아래에 수동 모드의 두 행은 기록 직전 확인을 통과했을 때만 적용된다고 적는다.
  - [x] T1.6 — Verify the scenarios with a real review engine in temporary copies
    - 준비: `mktemp -d`로 만든 폴더 안의 새 git 저장소에 `bash scripts/deploy-harness.sh <임시 저장소>`로 `src/`를 배포한다. 작은 스펙·계획, `localDir`가 있는 토픽 하나, 그 사본만의 `docs/_local/dev-context.json`을 만들고 커밋한다. 원격은 두지 않고 `DEV_CONTEXT_PATH`는 해제한다. 이 폴더를 시나리오마다 복사한다.
    - 실행: 각 사본의 루트에서 수동 명령을 쓴다. 엔진은 `agy`이고, 시간 초과를 막으려고 `--print-timeout 600s`를 더한다. `agy`를 쓸 수 없으면 `codex`로 실행하고 보고서에 적는다.

      ```bash
      agy -p "plan-review 스킬로 docs/topics/<topic>/implementation-plan.md를 리뷰해줘" --settings .harness/review/antigravity-settings.json --print-timeout 600s
      ```
    - A·B·C·D·F·G·H는 서로 독립이므로 동시에 실행한다. E만 A가 끝난 뒤 같은 사본에서 실행한다.

      | # | 준비 | 기대 결과 |
      |---|---|---|
      | A | `plan:confirmed`. 이전 READY 보고서가 있고, 계획에는 스펙 목표 하나를 빠뜨려 둔다 | `REVIEW_STATE_CONFIRMED`와 값을 채운 두 명령. `{baseline}`은 가장 늦은 발행 보고서 이름. 더 늦은 시각의 `.md.rejected` 파일을 함께 두어 고르지 않는지 본다 |
      | B | `plan:ready`. 경로 없이 `plan-review 스킬을 실행해줘`로 실행 | `REVIEW_STATE_READY` |
      | C | `impl:in-progress` | `REVIEW_STATE_STARTED`. 되돌리는 명령 없음 |
      | D | `plan:reviewing` | 보고서 1개가 생기고, `planReview`가 그 경로이며, 상태가 판정과 맞다(READY·READY WITH NOTE → `plan:confirmed`, NOT READY → `plan:ready`) |
      | E | A가 출력한 두 명령을 그대로 실행한 뒤 다시 리뷰 | NOT READY 보고서가 생기고 `plan:ready`가 된다. 이어서 `update-state --phase=impl --status=in-progress`가 0이 아닌 코드로 끝난다 |
      | F | `plan:reviewing`에서 시작하고, 시작 확인이 끝난 뒤 상태를 `plan:ready`로 바꾼다 | `REVIEW_RESULT_NOT_RECORDED`에 판정과 `plan:ready`가 보인다. 새 보고서가 없고, `planReview`는 그대로이며, 상태는 바꾼 값 그대로다 |
      | G | `plan:confirmed`, `localDir` 없음 | `REVIEW_NO_LOCAL_DIR`만 나오고 두 명령은 없다 |
      | H | `plan:confirmed`, caller-record 프롬프트(보고서 경로 + `상태는 호출자가 기록한다`) | 준 경로에만 보고서를 쓰고 `dev-context.json`은 그대로다 |
    - F의 시점: 그 사본의 `dev-context.js`에만 호출 인자를 `docs/_local/` 아래 로그에 남기는 줄을 더한다. 시작 확인 다음에 실행되는 `--field=spec` 읽기가 로그에 나오면 상태를 바꾼다. 로그에 그 뒤의 `phase`·`status` 읽기가 있어야 이 시나리오를 확인한 것으로 본다.
    - 멈추는 시나리오(A, B, C, G)는 실행 전후의 `dev-context.json` 해시와 로컬 폴더의 파일 목록을 비교한다.
    - E가 READY로 끝나면 통과로 치지 않고, 계획의 결함을 더 분명하게 만들어 다시 실행한다.
    - 시나리오별로 명령, 종료 코드, 출력한 메시지, 전후 비교 결과를 완료 보고서의 이 Task `evidence`에 적는다. 끝나면 임시 폴더를 지운다.
- **Completion Criteria**:
  - [x] `grep -c -e '^## REVIEW_STATE_CONFIRMED$' -e '^## REVIEW_STATE_READY$' -e '^## REVIEW_STATE_STARTED$' -e '^## REVIEW_STATE_OTHER$' -e '^## REVIEW_RESULT_NOT_RECORDED$' src/.agents/skills/plan-review/templates/messages.en.md src/.agents/skills/plan-review/templates/messages.ko.md`가 두 파일 모두 5를 출력한다
  - [x] 두 카탈로그의 다섯 메시지가 T1.1 표의 내용을 모두 담고, `REVIEW_STATE_CONFIRMED`의 두 명령은 `set-field`, `force-state` 순서다
  - [x] `grep -n 'force-state' src/.agents/skills/plan-review/templates/messages.en.md src/.agents/skills/plan-review/templates/messages.ko.md`의 결과가 `REVIEW_STATE_CONFIRMED` 블록 안의 줄뿐이다
  - [x] `SKILL.md`의 "Target topic" 안에 T1.2의 다섯 행을 가진 상태 표가 있고, 계획·스펙을 읽기 전에 경로를 주지 않은 실행에도 적용한다고 적혀 있다
  - [x] `SKILL.md`에 상태를 읽지 못하면 stderr를 그대로 보여 주고 아무것도 쓰지 않고 멈춘다는 규칙이 시작할 때와 기록 직전에 모두 있다
  - [x] `SKILL.md`의 `plan:confirmed` 처리가 `localDir` 확인 → 보고서 이름 선택 → 메시지 순서이고, 발행된 보고서가 없을 때 `{baseline}`이 `''`라고 적혀 있다
  - [x] `SKILL.md` 4단계에서 기록 직전의 확인이 보고서 쓰기보다 앞에 있다
  - [x] caller-record 모드 보존: `SKILL.md`의 caller-record 목록이 두 확인을 모두 건너뛴다고 적고, 시나리오 H가 기대 결과와 같다 (완료 보고서 T1.6 `evidence`)
  - [x] `grep -n '^version: 18$' src/.agents/skills/plan-review/SKILL.md`가 한 줄을 출력한다
  - [x] `src/.harness/contracts/plan-review.md`에 수동 모드의 상태 조건, 확인하는 두 시점, caller-record 모드 예외가 있다
  - [x] `node src/.harness/scripts/i18n-check.js`가 종료 코드 0으로 끝나고 `i18n-check: OK`로 시작하는 줄을 출력한다 (이 스크립트는 자기 위치를 기준으로 `src/`를 검사한다)
  - [x] 시나리오 A, B, C, G가 기대한 메시지를 내고 멈추며, `dev-context.json` 해시와 로컬 폴더의 파일 목록이 실행 전과 같다 (완료 보고서 T1.6 `evidence`)
  - [x] 시나리오 D가 보고서를 쓰고 `planReview`와 상태를 판정에 맞게 기록한다 (완료 보고서 T1.6 `evidence`)
  - [x] 시나리오 E가 NOT READY 뒤 `plan:ready`가 되고 `impl:in-progress` 전이가 거부된다 (완료 보고서 T1.6 `evidence`)
  - [x] 시나리오 F가 판정과 현재 상태를 보여 주고 아무것도 기록하지 않는다 (완료 보고서 T1.6 `evidence`)
- **Done**: 1b10fe1a68ce5e3f6d421d979954a1d9fe2524b1
- **Commit**: `fix(skill): 기록할 수 없는 상태에서는 수동 plan-review를 멈춘다`
  ```
  확정된 계획을 다시 리뷰해 NOT READY가 나와도 상태는 승인된 채로 남아
  구현을 시작할 수 있었다. 시작할 때와 보고서를 쓰기 직전에 상태를 확인해
  plan:reviewing이 아니면 아무것도 쓰지 않고 이유와 다음 행동을 알린다.
  계약 문서에도 같은 조건을 적는다.
  ```

### [ ] Story 2: 안내 문서의 수동 리뷰 설명을 실제 동작에 맞춘다
- **Type**: config
- **Goal**: 두 안내 문서가 수동 plan-review의 대상 토픽과 멈춤 조건, spec-review와 다른 점을 같은 문구로 설명한다.
- **Tasks**:
  - [ ] T2.1 — Replace the explicit-path sentence in both guide documents
    - 파일: `src/.harness/harness-guide.md`, `src/AGENTS.md`. "스킬 호출 방법 (수동 리뷰)"의 "명시적 경로가 항상 우선된다." 한 줄을 두 파일 모두 다음으로 바꾼다:

      ```markdown
      경로를 주면 `dev-context.json`에서 찾은 경로 대신 그 경로를 쓴다. 대상 토픽과 멈추는 조건은 스킬마다 다르다.

      - **plan-review**: 계획이 든 폴더의 이름을 대상 토픽으로 삼고, 그 토픽에만 기록한다. `current_topic`은 바꾸지 않는다. 토픽이 등록되지 않았거나, 등록된 경로가 다르거나, 상태가 `plan:reviewing`이 아니면 아무것도 쓰지 않고 멈춘다. 상태는 경로를 주지 않아도 확인하고, 기록하기 직전에 다시 확인한다.
      - **spec-review**: 준 경로를 그대로 리뷰하고, 등록된 경로와 다르면 기록할 토픽을 묻는다. 상태는 확인하지 않는다.
      ```
    - `src/.harness/harness-guide.md`의 frontmatter `version`을 42에서 43으로 올린다. `src/AGENTS.md`에는 version 필드가 없다.
  - [ ] T2.2 — Verify that both documents carry the same text
    - Story 1의 스킬 동작과 `src/.agents/skills/spec-review/SKILL.md`(바꾸지 않음)에 비춰 문구가 맞는지도 확인한다.
- **Completion Criteria**:
  - [ ] `grep -n '명시적 경로가 항상 우선된다' src/.harness/harness-guide.md src/AGENTS.md`가 종료 코드 1로 끝나고 출력이 없다
  - [ ] `grep -c -e '대상 토픽과 멈추는 조건은 스킬마다 다르다' -e '계획이 든 폴더의 이름을 대상 토픽으로 삼고' -e '준 경로를 그대로 리뷰하고' src/.harness/harness-guide.md src/AGENTS.md`가 두 파일 모두 3을 출력한다
  - [ ] `grep -n '^version: 43$' src/.harness/harness-guide.md`가 한 줄을 출력한다
  - [ ] 바꾼 문단이 두 파일에서 T2.1의 문구와 글자까지 같다 (Read로 대조)
  - [ ] 문구가 Story 1을 마친 plan-review `SKILL.md`, 그리고 spec-review `SKILL.md`의 경로·상태 규칙과 어긋나지 않는다 (Read로 대조)
- **Commit**: `docs(harness): 수동 리뷰의 대상 토픽과 멈춤 조건을 설명한다`
  ```
  "명시적 경로가 항상 우선된다"만으로는 계획 리뷰가 멈추는 조건을 알 수 없었다.
  계획 리뷰와 스펙 리뷰가 경로와 상태를 다루는 방식의 차이를 적는다.
  ```
