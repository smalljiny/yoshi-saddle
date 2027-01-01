# Implementation Plan: executable-plan-criteria

## Overview

계획의 모든 Story가 커밋할 변경을 내고 완료 기준이 결과를 잘못 판정하지 않도록, 계획 계약에 `Tracked Change per Story`와 `Standard Checks` 섹션을 추가한다. Story 1은 계약에서 명령을 읽어 임시 저장소에서 실행하는 테스트를 먼저 쓰고 두 섹션을 정의한다. Story 2는 planner와 계획 리뷰 기준이 이 섹션을 가리키게 한다.

- **순서**: Story 2가 가리키는 섹션을 Story 1이 만들므로 Story 1 → Story 2 순서로 진행한다.
- **원본**: 모든 수정은 `src/` 아래에서 한다. 루트의 `.claude/`, `.agents/`, `.harness/`는 git이 무시하는 사본이다. 동기화는 별도 Story가 아니라 Story 2의 마지막 Task다.
- **언어**: 계약·에이전트·체크리스트에 추가하는 문장은 영어로, 테스트의 주석과 이름은 한국어로 쓴다.

### 바꾸는 문구를 확인하는 기존 테스트와 문서

| 대상 | 확인 결과 |
|---|---|
| `src/.harness/scripts/*.test.js`, `scripts/` | 계획 계약, planner 본문, 체크리스트의 문구를 비교하는 테스트는 찾지 못했다. `deploy-manifest.test.js`와 `verify-deploy-parity.sh`는 `planner.md`의 경로나 사본 일치만 본다 |
| `src/.harness/scripts/review-guard-fixture.js` | 계획 리뷰의 항목 이름 8개를 쓴다. 이번 변경은 항목 이름과 개수를 바꾸지 않는다 |
| `src/.harness/i18n/residual-allow.json` | planner와 plan-review의 한글 문자열을 등록한다. 등록된 문자열은 바꾸지 않으며 `i18n-check.js`로 확인한다 |
| `docs/specs/story-type-classification.md` | Gate 4와 Gate 5의 판정을 설명한다. 구현 뒤 문서 단계에서 Gate 3·4의 새 판정을 반영한다 |
| `docs/specs/story-completion-check.md`, `docs/specs/doc-format-unification.md` | `no-change` 판정과 항목 이름을 적는다. 둘 다 바뀌지 않는다 |

## Spec Reference
> Based on: `docs/topics/executable-plan-criteria/spec.md`

| Spec Goal | Story |
|---|---|
| G1. 모든 Story가 커밋할 변경을 낸다 | 1 (정의), 2 (작성·리뷰) |
| G2. 자주 쓰는 검사에 표준 형태가 있다 | 1 |
| G3. 작성과 리뷰가 같은 기준을 쓴다 | 1 (정의), 2 (참조) |
| G4. 사례를 재현하는 테스트가 있다 | 1 |

## Story List

### [x] Story 1: 계획 계약에 커밋할 변경과 표준 검사 정의
- **Type**: tdd
- **Goal**: 계획 계약이 커밋할 변경의 조건과 검사의 표준 형태를 정의하고, 계약의 명령을 실제로 실행하는 테스트가 이를 확인한다.
- **Tasks**:
  - [x] T1.1 — 계약의 표준 명령을 실행하는 실패 테스트를 작성한다
    - 새 파일: `src/.harness/scripts/plan-standard-checks.test.js` (`node:test`, `node:assert/strict`)
    - 계약과 `/flow-impl` 스킬은 테스트 파일 위치를 기준으로 찾는다: `../contracts/implementation-plan.md`, `../../.claude/skills/flow-impl/SKILL.md`. 원본 트리와 배포 사본에서 모두 실행된다.
    - 계약의 `## Standard Checks`부터 다음 `## ` 제목 앞까지 읽는다. 표의 행은 `Purpose` 칸으로 찾고, `Standard form` 칸에서 `git `이나 `grep `으로 시작하는 인라인 코드를 명령으로 읽는다. 표 아래 `Path check` 항목의 명령도 읽는다. `Do not use` 칸은 읽지 않는다.
    - 섹션, 행, 명령을 찾지 못하면 무엇이 없는지 알리며 실패한다. 표준 명령을 테스트에 복사하지 않는다.
    - `<path>`, `<phrase>`, `<scope>`를 테스트의 고정 값으로 채운 뒤 임시 저장소를 작업 폴더로 삼아 셸로 실행한다.
    - 임시 저장소는 `mkdtempSync`로 만들고 `afterEach`에서 지운다. git 호출과 표준 명령의 환경에서 상속된 `GIT_*` 변수를 빼고(`topic-docs-fixture.js`의 방식), `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`을 넣는다.
    - 확인할 경우는 아래 표와 같다. "잘못된 형태"는 스펙 1.1의 형태이며 테스트에 직접 적는다.

      | 경우 | 잘못된 형태의 결과 | 표준 형태의 결과 |
      |---|---|---|
      | 목록 줄 `- old item` 삭제 | `git diff HEAD` 출력에 `^-[^-]`와 맞는 줄이 없다 | 둘째 열이 1이다 |
      | 줄 추가만 함 | 해당 없음 | 둘째 열이 0이다 |
      | 전부터 있던 문구 옆에 무관한 줄 추가 | 파일 전체 검색이 문구를 찾는다 | 문구 없음 명령의 출력이 비고, `Path check`는 한 줄을 낸다 |
      | 기존 파일에 문구가 든 줄 추가 | 해당 없음 | 문구 없음 명령이 한 줄을 내고, 문구 있음 명령의 추가된 줄에 문구가 있다 |
      | 정규식 특수 문자가 든 문구 `foo(bar)`, `a+b`를 추가 | 그대로 넣은 문구 없음 명령의 출력이 비어 잘못 통과한다 | 특수 문자를 대괄호로 감싼 문구(`foo[(]bar[)]`, `a[+]b`)로 채운 문구 없음 명령이 한 줄을 낸다 |
      | 새 파일에 문구가 없음 / 있음 | 해당 없음 | `grep` 종료 코드가 1 / 0이다 |
      | 추적되지 않은 새 파일 | `git diff --name-only HEAD`에 나오지 않는다 | 바뀐 파일 명령의 출력에 나온다 |
      | 틀린 경로 | 해당 없음 | 문구 없음 명령과 `Path check`가 모두 비고, 새 파일용 `grep` 종료 코드는 2다 |

    - 섹션에서 읽은 모든 표준 명령에 값을 채운 뒤 금지 토큰이 없는지 확인한다. 금지 토큰은 `/flow-impl` Step 7 (a)의 "for these tokens and refuse the Bash call" 문장에서 읽고, 글로 적힌 백틱과 줄바꿈을 더한다. `rm`, `mv`, `cp` 같은 단어 토큰은 단어 단위로, 기호 토큰은 부분 문자열로 비교한다.
    - 금지 토큰을 읽은 결과에 `|`, `>`, `<`, `;`, `&`가 있는지 먼저 확인해, 문장이 바뀌어 목록이 비었을 때 통과하지 않게 한다.
    - 계약을 고치기 전에 실행해 `Standard Checks` 섹션이 없어서 실패하는지 확인하고, 그 결과를 보고서의 T1.1 `evidence`에 적는다.
  - [x] T1.2 — 계약에 Tracked Change per Story 섹션을 추가한다
    - 파일: `src/.harness/contracts/implementation-plan.md`. 위치는 `### Executable Code Under` 섹션 뒤, `## Prompt Task Eval Schema` 앞이다.
    - 스펙 3.2의 네 항목을 영어로 적는다: 추적하는 파일을 바꾸는 Task와 그 경로, 조건을 채우지 못하는 두 경로(무시되는 경로, `docs/topics/<topic>/`), 동기화·스모크 확인·측정·검증만 하는 일을 그 결과가 필요한 마지막 구현 Story의 Task로 넣는 규칙, 측정 결과를 추적하는 문서에 기록하는 예외.
  - [x] T1.3 — 계약에 Standard Checks 섹션을 추가해 테스트를 통과시킨다
    - 파일: `src/.harness/contracts/implementation-plan.md`. 위치는 `## Tracked Change per Story` 바로 뒤다.
    - 표의 열은 `Purpose`, `Standard form`, `Do not use`이고, 행은 스펙 3.3의 여섯 가지 목적이다.
    - 비교 기준이 `HEAD`인 이유(커밋 전에 확인한다)와, 값을 채운 명령도 금지 문자를 쓰지 않는다는 조건을 적는다. 금지 목록의 원본으로 `.claude/skills/flow-impl/SKILL.md` Step 7 (a)의 Bash policy를 가리킨다.
    - 표 아래에 스펙 3.3의 나머지 항목을 적는다: `Path check`, `-G`의 한계, 문구에 정규식 특수 문자가 있을 때, 문구에 금지 문자가 있을 때, 파일 전체 검색을 쓸 수 있는 경우, 표에 없는 목적.
    - 정규식 특수 문자 항목은 스펙 3.3에 없는 세부 규칙이며 G2(맞는 결과를 낸다)를 지키려고 더한다. `git diff -G`는 확장 정규식을 쓰므로 `foo(bar)`나 `a+b`를 그대로 넣으면 추가한 문구를 찾지 못한다(임시 저장소에서 확인). 특수 문자를 한 글자씩 대괄호로 감싸고(`foo[(]bar[)]`), `^`나 `\`가 든 문구는 명령에 넣지 않고 `git diff -U0 HEAD -- <path>`의 출력이나 새 파일의 내용을 읽어 판정한다고 적는다.
  - [x] T1.4 — Key Constraints에서 두 섹션을 가리키고 기존 줄은 그대로 둔다
    - 새 항목 두 개를 추가한다. 기존 항목은 고치지 않는다.
  - [x] T1.5 — 새 테스트와 harness 그룹 테스트를 실행한다
    - 두 명령의 결과를 보고서의 `testRuns`에 적는다.
- **Completion Criteria**:
  - [x] `node --test src/.harness/scripts/plan-standard-checks.test.js`가 종료 코드 0으로 끝난다 (보고서의 결과를 인용한다)
  - [x] `bash scripts/run-tests.sh harness`가 종료 코드 0으로 끝난다 (보고서의 결과를 인용한다)
  - [x] 보고서의 T1.1 `evidence`에 계약을 고치기 전 새 테스트가 `Standard Checks` 섹션이 없어 실패한 결과가 있다
  - [x] 새 테스트 파일을 읽으면 T1.1 표의 여덟 경우와 금지 토큰 확인이 모두 있고, 사례 1·2·3은 잘못된 형태도 실행한다
  - [x] 테스트가 표준 명령을 복사하지 않는다: `grep 'numstat' src/.harness/scripts/plan-standard-checks.test.js`의 종료 코드가 1이다
  - [x] `git diff -U0 HEAD -- src/.harness/contracts/implementation-plan.md`의 추가된 줄에 `## Tracked Change per Story`와 스펙 3.2의 네 항목이 있다
  - [x] 같은 출력의 추가된 줄에 `## Standard Checks`, 여섯 행의 표, `HEAD` 기준, 금지 목록의 원본, T1.3의 표 아래 여섯 항목이 있다
  - [x] 같은 출력의 추가된 줄에 Key Constraints에서 두 섹션을 가리키는 항목이 있다
  - [x] 계약의 기존 줄을 지우거나 고치지 않았다: `git diff --numstat HEAD -- src/.harness/contracts/implementation-plan.md`가 한 줄을 출력하고 둘째 열이 `0`이다
  - [x] `git status --porcelain --untracked-files=all -- src scripts CLAUDE.md`의 경로가 `src/.harness/contracts/implementation-plan.md`와 `src/.harness/scripts/plan-standard-checks.test.js`뿐이다
- **Done**: c73148bc2fc83deb21081c3e751b969beb48256a
- **Commit**: `feat(contract): 계획의 커밋할 변경 조건과 표준 검사 형태를 정의한다`
  ```
  커밋할 변경이 없는 Story와 결과를 잘못 판정하는 완료 기준을 계획 단계에서 막는다.
  계약에 적힌 명령을 읽어 임시 저장소에서 실행하는 테스트를 추가한다.
  ```

### [ ] Story 2: 계획 작성과 계획 리뷰에 계약의 기준 적용
- **Type**: config
- **Goal**: planner는 계약의 두 섹션에 맞춰 계획을 쓰고, 계획 리뷰는 맞지 않는 Story와 완료 기준을 스펙 3.4의 수준으로 판정한다.
- **Tasks**:
  - [ ] T2.1 — planner에 두 섹션을 따르는 지시를 추가하고 version을 23으로 올린다
    - 파일: `src/.claude/agents/planner.md`. `#### 4.4.6` 뒤, `### 4.5` 앞에 `#### 4.4.7`을 영어로 추가한다.
    - Story를 나누기 전에 계약의 `Tracked Change per Story`와 저장소의 `.gitignore`를 Read로 읽고, 모든 Story를 그 조건에 맞추라고 지시한다.
    - 완료 기준의 목적이 `Standard Checks` 표에 있으면 그 표준 형태를 쓰라고 지시한다.
    - Story가 필드나 키를 추가하거나 지우면 기존 키 이름으로 테스트를 Grep으로 검색하고 해당 행을 따르라고 지시한다.
    - 표나 명령을 복사하지 않고 계약의 섹션 이름으로 가리킨다. `.claude/rules/common/prompt-authoring.md`를 따른다.
  - [ ] T2.2 — 체크리스트의 Check 3과 Check 4에 새 판정을 추가한다
    - 파일: `src/.agents/skills/plan-review/references/checklist-template.md`
    - 기존 줄을 고치지 않도록 각 체크의 마지막 줄 앞에 넣는다. Check 3은 `Documented sequential dependencies` 줄 앞, Check 4는 `Preserve/verify obligations` 단락 앞이다.
    - Check 3: `Tracked Change per Story`를 만족하는 Task가 하나도 없는 Story는 FAIL. 리뷰어는 `.gitignore`를 파일 도구로 읽어 판단한다.
    - Check 4: 아래 판정을 `Standard Checks`의 행 이름과 `Do not use` 열로 가리킨다. 완료 기준의 명령은 실행하지 않는다.

      | 조건 | 판정 |
      |---|---|
      | 지운 줄이나 바뀐 파일 목록을 `Do not use` 형태로 확인 | FAIL |
      | 문구가 없음을 확인하면서 경로 확인을 적지 않음 | FAIL |
      | 추가한 줄만 봐야 하는데 기존 파일 전체에서 문구를 찾음 | 없음을 확인하면 NOTE, 있음을 확인하면 FAIL |
      | 스펙에 근거가 없는 줄 수 상한 | NOTE |
      | 완료 기준의 명령에 `/flow-impl` Step 7이 금지하는 문자가 있음 | NOTE |
      | 필드나 키를 바꾸는데 키 목록 비교 테스트를 다루지 않음 | NOTE |

  - [ ] T2.3 — plan-review 스킬의 version을 19로 올린다
    - 파일: `src/.agents/skills/plan-review/SKILL.md`. `version` 줄만 고친다.
  - [ ] T2.4 — 계획 리뷰 계약의 항목 3과 4 설명을 새 판정에 맞춘다
    - 파일: `src/.harness/contracts/plan-review.md`, `Checklist Definitions` 표의 3행과 4행.
    - 3행에 모든 Story가 `Tracked Change per Story`를 만족해야 한다는 조건을, 4행에 표에 있는 목적의 검사는 `Standard Checks`를 따른다는 조건을 더하고 `.harness/contracts/implementation-plan.md`를 가리킨다.
    - 항목 이름, 번호, 보고서 형식은 그대로 둔다.
  - [ ] T2.5 — 카탈로그 검사와 Story 1의 테스트를 실행한다
    - 두 명령의 결과를 보고서의 `testRuns`에 적는다.
  - [ ] T2.6 — src의 변경을 루트 사본에 동기화한다
    - 저장소 루트에서 `bash scripts/deploy-harness.sh`를 실행한다. 결과물은 git이 무시하므로 커밋 대상이 아니고, `testRuns`에도 적지 않는다.
    - 리뷰 수정으로 `src/`가 다시 바뀌면 한 번 더 실행한다.
- **Completion Criteria**:
  - [ ] `git diff -U0 HEAD -- src/.claude/agents/planner.md`의 추가된 줄에 `version: 23`, `Tracked Change per Story`, `Standard Checks`, `.gitignore`를 읽는 지시, 키 이름으로 테스트를 검색하는 지시가 있다
  - [ ] planner의 기존 줄은 `version`만 바뀌었다: `git diff --numstat HEAD -- src/.claude/agents/planner.md`가 한 줄을 출력하고 둘째 열이 `1`이다
  - [ ] planner가 표준 명령을 복사하지 않는다: `git diff --numstat -G'numstat' HEAD -- src/.claude/agents/planner.md`가 아무것도 출력하지 않고, 경로 확인으로 `git diff --numstat HEAD -- src/.claude/agents/planner.md`가 한 줄을 출력한다
  - [ ] `git diff -U0 HEAD -- src/.agents/skills/plan-review/references/checklist-template.md`의 추가된 줄에 Check 3의 FAIL 조건과 `.gitignore`를 읽는 방법, T2.2 표의 여섯 조건과 판정, 완료 기준의 명령을 실행하지 않는다는 문장이 있다
  - [ ] 체크리스트의 기존 줄을 지우거나 고치지 않았다: `git diff --numstat HEAD -- src/.agents/skills/plan-review/references/checklist-template.md`가 한 줄을 출력하고 둘째 열이 `0`이다
  - [ ] 체크리스트가 표준 명령을 복사하지 않는다: `git diff --numstat -G'numstat' HEAD -- src/.agents/skills/plan-review/references/checklist-template.md`가 아무것도 출력하지 않고, 경로 확인으로 `git diff --numstat HEAD -- src/.agents/skills/plan-review/references/checklist-template.md`가 한 줄을 출력한다
  - [ ] `git diff -U0 HEAD -- src/.agents/skills/plan-review/SKILL.md`에서 지운 줄은 `version: 18`, 추가된 줄은 `version: 19` 하나씩이다
  - [ ] `git diff -U0 HEAD -- src/.harness/contracts/plan-review.md`의 추가된 줄이 `Story Independence`와 `Completion Criteria Verifiable` 두 행이고, 각각 `Tracked Change per Story`와 `Standard Checks`를 가리킨다
  - [ ] 계획 리뷰 계약의 다른 줄은 그대로다: `git diff --numstat HEAD -- src/.harness/contracts/plan-review.md`가 한 줄을 출력하고 둘째 열이 `2`이다
  - [ ] `node src/.harness/scripts/i18n-check.js`가 종료 코드 0으로 끝난다 (보고서의 결과를 인용한다)
  - [ ] `node --test src/.harness/scripts/plan-standard-checks.test.js`가 종료 코드 0으로 끝난다 (보고서의 결과를 인용한다)
  - [ ] 루트 사본이 `src/`와 같다: `node scripts/check-root-drift.mjs`가 종료 코드 0으로 끝난다
  - [ ] `git status --porcelain --untracked-files=all -- src scripts CLAUDE.md`의 경로가 `src/.claude/agents/planner.md`, `src/.agents/skills/plan-review/references/checklist-template.md`, `src/.agents/skills/plan-review/SKILL.md`, `src/.harness/contracts/plan-review.md` 넷뿐이다
- **Commit**: `feat(skill): 계획 작성과 계획 리뷰에 표준 검사 기준을 적용한다`
  ```
  planner와 plan-review 체크리스트가 계획 계약의 두 섹션을 가리킨다.
  커밋할 변경이 없는 Story와 잘못 통과하는 완료 기준은 FAIL로,
  잘못 실패할 수 있는 완료 기준은 NOTE로 판정한다.
  ```
