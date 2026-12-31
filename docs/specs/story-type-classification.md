# Story Type Classification

> implementation plan에서 사용하는 Story Type 5종의 정의·분류 규칙·precedence carve-out. 단일 진실 원천은 contract `src/.harness/contracts/implementation-plan.md`이며, 본 문서는 시스템 참조 문서다.

## 개요

planner 에이전트가 작성하는 implementation plan은 각 Story에 5종 중 하나의 `**Type**`을 지정한다. 이 Type 값은 `/flow-impl`이 어느 에이전트를 호출할지(Step 5), `/flow-review`가 어떤 게이트를 적용할지, plan-review가 어떤 검증 규칙을 적용할지(Gate 5)를 결정한다. 분류 모호성은 plan-review NOT READY 핑퐁의 주요 원인이었다 — contract `## Story Type Definitions` 표가 정의 + Triggers + precedence carve-out을 한 곳에 모아 분류 모호성을 차단한다.

Story Type ≠ Commit Type. Story Type은 아래 5종만 허용(`tdd|config|infra|refactor|prompt`). Conventional Commits 타입(`feat|fix|docs|refactor|test|chore|perf|ci`)은 `**Commit**` 필드에서만 사용한다. `refactor`는 양쪽에 등장하지만 서로 다른 개념이다 — 본 문서는 Story Type의 `refactor`를 다룬다.

## 구조 / 스키마

### 5종 정의 (contract와 동일)

| Type | When to Use | Triggers |
|------|-------------|----------|
| `tdd` | 새 동작 추가 (RED-GREEN-REFACTOR) | 신규 함수·클래스·API 동작 |
| `config` | 프롬프트·문서·설정 파일 변경 (실행 코드 아님) | `.claude/`, `.agents/`, `.harness/`, `docs/`, README, spec 재배치, skill/command/rule 파일 추가·이동·병합. **단, LLM 프롬프트 본문 개선(에이전트·스킬·커맨드·규칙 프롬프트 내용 자체)은 `prompt`; `scripts/` 하위 실행 코드(`.js`/`.ts`/`.py`/`.sh` 등)는 아래 "`scripts/` 실행 코드의 기준"을 따른다** |
| `infra` | 스크립트·툴링 (비즈니스 로직 아님) | CI 워크플로우, deploy 스크립트, `scripts/` 아래 도구(아래 "`scripts/` 실행 코드의 기준") |
| `refactor` | **실행 코드 파일(`.ts`/`.js`/`.py` 등)** 재구조화(테스트 커버리지 존재) | 코드 파일 재구조화. **markdown·yaml·json 변경은 `config`** |
| `prompt` | LLM 프롬프트 작성/개선 + Eval Case 평가 | 프롬프트 본문 개선 + PROPOSE→EVAL→REFINE 사이클 필요 |

### Precedence carve-out (`config` 행)

`config` 행 Triggers는 디렉토리 prefix(`.claude/`, `.agents/`, `.harness/`)를 포괄적으로 나열한다. 그러나 동일 디렉토리에 (a) LLM 프롬프트 본문(에이전트·스킬·커맨드·규칙)과 (b) 실행 코드(`scripts/` 하위 `.js`/`.ts`/`.py`)가 공존하므로 단순 디렉토리 매칭만으로는 분류가 모호하다. carve-out은 다음 우선순위로 모호성을 해소한다:

- **프롬프트 본문 개선** → `prompt` — `prompt-engineer` 에이전트의 PROPOSE→EVAL→REFINE 사이클과 Acceptance 게이트가 적용되어야 함
- **실행 코드 변경** → `tdd`·`refactor`·`infra` — 아래 "`scripts/` 실행 코드의 기준"을 따른다
- **그 외 (구조 재배치·문서·non-prompt skill/command/rule 메타데이터 등)** → `config`

`refactor` 행도 대칭 패턴: `markdown·yaml·json` 파일은 실행 코드가 아니므로 `refactor`가 아닌 `config`로 라우팅.

### `scripts/` 실행 코드의 기준

`scripts/` 아래 실행 코드(`.js`/`.ts`/`.py`/`.sh` 등)를 바꾸는 Story는 `tdd`·`refactor`·`infra` 중 하나다. 기준은 contract의 "Executable Code Under `scripts/`" 표 한 곳에만 있고, planner와 plan-review가 이 표를 따른다.

| `scripts/` 실행 코드의 변경 | planner가 고르는 타입 | 리뷰의 PASS 조건 |
|---|---|---|
| 새 동작 추가, 동작 변경 | `tdd` | Tasks에 시험 작성이 있다 |
| 동작을 유지한 구조 정리 | `refactor` | 그 코드의 기존 시험이 있다 |
| CI, 배포, 그 밖의 도구 작업 | `infra` | 추가 조건 없음 |

리뷰는 적힌 타입의 PASS 조건만 확인한다. 조건을 채우지 못하거나 세 타입이 아닌 값을 적으면 FAIL이다. 세 타입 중 무엇이 더 알맞은지는 따지지 않는다.

### 그 밖의 파일

- `scripts/` 밖의 CI 워크플로우와 빌드·배포 도구는 확장자와 무관하게 `infra`다.
- 나머지는 바뀌는 파일의 확장자로 정한다. `.md`·`.yml`·`.json`은 `config`, `.ts`·`.js`·`.py`는 `refactor` 또는 `tdd`다.
- `prompt`는 Story에 Eval Case가 있을 때만 쓴다. Eval Case가 없는 `.md` 변경은 `config`다.

## 동작

### 소비자별 처리

| 소비자 | 역할 | Type 처리 |
|--------|------|----------|
| planner 에이전트 | implementation plan 작성 시 Type 결정 + Tasks↔Criteria 매핑 자가 점검 | contract 표 + carve-out을 따라 각 Story Type 결정. §4.5.5(Story Type 결정 안내)에서 contract Triggers를 1차 단서로 삼고, `scripts/` 실행 코드는 contract의 `scripts/` 표에서 타입을 골라 그 타입의 PASS 조건을 채우도록 Story를 쓰며, Eval Case의 명시적 존재 여부로 `prompt`를 판별. §4.4.5(Tasks↔Criteria 1:1 매핑 자가 점검)에서 Tasks의 `preserve X` / `do not break Y` / `verify Z` 형태 보존·검증 의무가 Completion Criteria에 1:1 반영됐는지 plan 출력 직전 확인. |
| plan-review 스킬 (선택한 리뷰 엔진) | Gate 5 (Story Type Accuracy) + Gate 4 (Completion Criteria Verifiable) 검증 | Gate 5: 5행 파일 경로 결정 테이블(`tdd`/`config`/`infra`/`refactor`/`prompt`) + `behavioral change` 같은 주관 판단 금지 + `scripts/` 실행 코드는 이 테이블 대신 contract의 `scripts/` 표로 판정 + Story Type 열거형 외 값(`docs`·`feat`·`chore` 등 Commit type) 즉시 FAIL + `prompt` 타입은 Eval Case 형식·Acceptance 라인 검증(Acceptance 라인이 없으면 FAIL). Gate 4: Tasks 보존·검증 의무 ↔ Completion Criteria 1:1 매핑 점검(누락 1건 NOTE, 2건 이상 FAIL). |
| `/flow-impl` | Story 시작 시 Type별 에이전트 라우팅 (Step 5) | `tdd`→tdd-specialist, `prompt`→prompt-engineer, `refactor`→refactor-cleaner, `config`·`infra`→직접 처리 |

### Type별 추가 게이트

- **`prompt`** — Completion Criteria에 Eval Cases와 Acceptance 임계값 필수. plan-review가 Eval Case 형식(direct/rubric/judge)을 검증하고, prompt-engineer가 최대 5회 REFINE 사이클로 Acceptance 통과를 시도.
- **`tdd`** — code-reviewer 직후 `simplify` 스킬 추가 실행 (코드 재사용·효율성·품질 재검토). `config`·`infra`·`refactor`·`prompt` 타입은 simplify 미적용.
- **`config`·`infra`** — `/flow-impl`이 직접 처리. 별도 에이전트 호출 없음.

## 제약사항

- **단일 진실 원천은 contract** — 본 문서는 참조 문서이며, 의미 충돌 시 `src/.harness/contracts/implementation-plan.md`의 `## Story Type Definitions` 표가 우선한다.
- **5종 추가·삭제·이름 변경 금지** — 새 분류가 필요하면 contract 변경 토픽을 별도 발의한다. 본 문서나 다른 docs/specs/ 파일에서 임의로 6번째 Type을 도입하지 않는다.
- **Story Type ≠ Commit Type** — `refactor`가 양쪽에 등장하지만 서로 다른 개념이다. Commit Type 8종(`feat|fix|docs|refactor|test|chore|perf|ci`)은 `**Commit**` 필드에서만 사용한다.
- **carve-out 해석 우선순위** — `config` 행 Triggers의 디렉토리 prefix와 carve-out 절이 동시 적용 가능한 경우 carve-out이 우선한다(예: `src/.harness/scripts/dev-context.js`는 `.harness/` 매칭에도 불구하고 `infra`/`refactor`/`tdd`).
- **prompt 타입 판단 기준은 "프롬프트 본문 자체의 개선"** — 단순한 frontmatter 수정·구조 재배치·메타데이터 변경은 프롬프트 본문 개선이 아니므로 `config`로 분류한다. PROPOSE→EVAL→REFINE 사이클이 필요한 본문 품질 개선만 `prompt`다.
- **`scripts/` 실행 코드의 타입은 확장자로 정하지 않는다** — `src/.harness/scripts/dev-context.js`에 새 동작을 넣는 Story는 `tdd`, 동작을 유지하고 구조만 정리하는 Story는 `refactor`다.

## Decisions

| Decision | Rationale |
|---|---|
| `scripts/` Story의 타입: `infra`·`refactor`·`tdd`를 모두 허용한다 | 스크립트의 새 기능도 `tdd-specialist`가 시험부터 작성하게 할 수 있다 |
| 타입 판정 방법: 적힌 타입의 PASS 조건만 확인한다 | 어느 타입이 더 알맞은지 따지면 리뷰어마다 판정이 달라져 회차가 늘어난다 |
| 기준을 두는 곳: 계약 한 곳에 두고 체크리스트와 planner가 따른다 | 같은 규칙을 여러 곳에 따로 적으면 서로 어긋난다 |
| `Acceptance` 줄 누락: FAIL | 계약에서 필수이고, `/flow-impl`도 이 줄이 없으면 멈춘다 |
| 다른 토픽의 계획: 묻지 않고 그 계획의 토픽으로 리뷰한다 | 경로를 직접 준 것으로 의도가 분명하다. 스펙과 기록 대상이 섞이지 않는다 |
| 토픽을 확인하지 못한 경로: 아무것도 쓰지 않고 멈춘다 | 기록할 토픽을 추측하면 엉뚱한 토픽을 바꿀 수 있다 |
| 설계와의 모순: 체크 1에서 FAIL | 항목 수와 이름을 유지하면 보고서 형식과 이를 쓰는 쪽을 고치지 않아도 된다 |
| 이전 보고서의 대체 경로: 두지 않는다 | 자동 리뷰 어댑터가 이전 보고서의 경로나 "없음"을 항상 알려 준다. 보고서 폴더는 git이 무시해 Glob 검색으로 찾지 못할 수도 있다 |
