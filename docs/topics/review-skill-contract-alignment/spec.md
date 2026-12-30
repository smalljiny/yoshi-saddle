# Review Skill Contract Alignment Spec

**Status**: Draft
**Date**: 2026-12-31
**Author**: @mario
**Issue**: #184

> **Scope**: 계획 리뷰(plan-review)의 판정 기준과 상태 기록 대상을 계약에 맞추고, 리뷰 관련 문서에 남은 낡은 설명과 중복을 정리한다.

## 1. Overview

### 1.1 Background

리뷰 스킬, 계약, planner 지침이 같은 규칙을 따로 적고 있어 서로 어긋난다. 이슈 #184의 여섯 항목 가운데 두 개(NOT READY 보고서의 Notes, 호출자 기록 모드의 `specReview` 기록)는 PR #229에서 고쳤다. 남은 문제는 다음과 같다.

- **Story 타입**: 계약은 `scripts/` 실행 코드에 `infra`·`refactor`·`tdd`를 허용한다. 체크리스트와 planner는 `infra`만 인정한다. 계약대로 쓴 계획이 NOT READY가 된다.
- **`Acceptance` 줄**: 계약은 `prompt` Story에 필수라고 하고, 체크리스트는 없어도 NOTE로 본다. `/flow-impl`은 이 줄이 없으면 멈추므로, 리뷰를 통과한 계획이 구현 중에 막힌다.
- **다른 토픽의 계획**: 수동 리뷰에서 현재 토픽이 아닌 계획을 고르면 현재 토픽의 스펙과 비교하고, 결과도 현재 토픽에 기록한다.
- **설계와의 모순**: 계획이 스펙의 설계나 결정과 다르게 구현하려 해도 판정할 기준이 없다.
- **낡은 설명**: 옛 경로, 없는 절 번호, 한국어 지시, 중복된 검사가 남아 있다.

### 1.2 Purpose

계약을 지킨 계획은 통과하고, 스펙과 모순되는 계획은 걸러지며, 리뷰 결과는 리뷰한 토픽에만 기록되게 한다.

### 1.3 Coupling Rationale

목표 1·2·4·5는 같은 체크리스트 파일을 고치고, 목표 3은 같은 스킬과 계약을 고친다. 나누면 PR끼리 충돌하고, 실제 리뷰를 돌리는 확인(§3.6)을 매번 다시 해야 한다. 그래서 한 PR로 진행한다.

## 2. Goals

1. `scripts/` 실행 코드를 바꾸는 Story의 타입 기준이 계약, 체크리스트, planner에서 같고, `infra`·`refactor`·`tdd`를 모두 허용한다.
2. `Acceptance` 줄이 없는 `prompt` Story를 계획 리뷰가 FAIL로 판정한다.
3. 수동 계획 리뷰는 리뷰한 계획이 속한 토픽의 스펙을 읽고, 그 토픽에만 보고서와 상태를 기록한다.
4. 스펙의 설계나 결정과 모순되는 계획을 계획 리뷰가 FAIL로 판정한다.
5. 이슈 #184의 6번에 남은 낡은 설명과 중복이 없다.

## 3. Architecture

경로는 모두 `src/` 기준이다. 루트 사본은 self-sync로 맞춘다.

### 3.1 Story 타입 기준

기준은 `.harness/contracts/implementation-plan.md`의 Story Type Definitions 한 곳에 둔다. 체크리스트(체크 5)와 `planner.md` §4.5.5는 "`scripts/`는 항상 `infra`"라는 문장을 지우고 아래 기준을 따른다.

| `scripts/` 실행 코드의 변경 | 계획 작성 때 고르는 타입 | 리뷰에서 PASS 조건 |
|---|---|---|
| 새 동작 추가, 동작 변경 | `tdd` | Tasks에 시험 작성이 있다 |
| 동작을 유지한 구조 정리 | `refactor` | 그 코드의 기존 시험이 있다 |
| CI, 배포, 그 밖의 도구 작업 | `infra` | 추가 조건 없음 |

리뷰는 세 타입 중 무엇이 더 알맞은지 따지지 않는다. 적힌 타입의 PASS 조건만 확인하고, 어긋나면 FAIL이다. `config`·`prompt`의 기준은 그대로 둔다.

### 3.2 `Acceptance` 줄

체크리스트에서 `Acceptance` 줄이 없을 때의 판정을 NOTE에서 FAIL로 바꾼다. 계약은 그대로 둔다.

### 3.3 수동 리뷰의 대상 토픽

`plan-review`는 시작할 때 대상 토픽 `<topic>`을 한 번 정한다. 스펙 경로, 보고서 폴더, 예약 이름, `planReview`, 상태 전이는 모두 `<topic>`을 쓴다.

| 계획 경로 | 대상 토픽 |
|---|---|
| 주지 않음 | `current_topic` |
| 줌 | 계획이 든 폴더의 이름. 그 토픽에 등록된 `plan`이 준 경로와 같아야 한다 |

- 경로는 저장소 루트 기준 상대 경로로 비교하고, 앞의 `./`는 무시한다.
- 토픽이 등록되지 않았거나 경로가 다르면, 이유를 알리고 멈춘다. 보고서와 상태는 쓰지 않는다.
- 확인 질문 `REVIEW_TARGET_CONFIRM`은 없애고, 멈춤 안내 메시지를 ko·en 카탈로그에 넣는다.
- 자동 리뷰(호출자 기록 모드)의 동작은 바꾸지 않는다.
- `.harness/contracts/plan-review.md`의 경로 규칙도 같게 고친다.

### 3.4 설계와의 모순

체크 1(Goal Coverage)에 기준을 더한다. 항목 이름과 개수(8개)는 그대로다.

- 스펙의 `## 3.` 절이나 Decisions에 적힌 내용과 모순되는 Story → FAIL. 근거에 스펙의 해당 문장과 Story 번호를 함께 적는다.
- 스펙이 정하지 않은 세부를 계획이 정한 것 → 모순이 아니다. 알릴 것이 있으면 NOTE.

계약의 Checklist Definitions 1행에도 같은 기준을 적는다.

### 3.5 낡은 설명과 중복

| 위치 | 변경 |
|---|---|
| `doc-reviewer.md` 이전 보고서 행 | 스펙 폴더에서 찾는 대체 경로를 지운다. 호출자가 경로를 주지 않으면 이전 보고서 없이 진행한다 |
| 계약 `spec.md`, `spec-decisions.md`, `implementation-plan.md`의 4행 | 리뷰어를 Codex가 아니라 "선택한 리뷰 엔진"으로 적는다 |
| 체크리스트의 `spec §3.5` | 계약의 Prompt Task Eval Schema를 가리키게 한다 |
| 체크리스트와 `plan-review/SKILL.md`의 한국어 지시 | 영어로 바꾼다. 소비자가 찾는 고정 문자열은 그대로 둔다 |
| Task 제목 검증 | 체크리스트에만 두고 `SKILL.md`에서는 지운다 |

### 3.6 확인 방법

- 문서: `i18n-check.js`와 기존 시험 묶음이 통과한다.
- 판정: 임시 저장소에서 시험용 계획으로 실제 리뷰를 돌린다. ① `scripts/`의 `tdd` Story는 체크 5가 PASS ② `Acceptance` 줄이 없으면 FAIL ③ 스펙의 결정과 모순되면 체크 1이 FAIL ④ 다른 토픽의 계획을 수동 리뷰해도 `current_topic`의 상태와 `planReview`가 그대로다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| `scripts/` Story의 타입 | `infra`·`refactor`·`tdd`를 모두 허용한다 | 계약이 이미 허용한다. 스크립트의 새 기능도 `tdd-specialist`가 시험부터 작성하게 할 수 있다 |
| 타입 판정 방법 | 적힌 타입의 PASS 조건만 확인한다 | 어느 타입이 더 알맞은지 따지면 리뷰어마다 판정이 달라져 회차가 늘어난다 |
| 기준을 두는 곳 | 계약 한 곳에 두고 체크리스트와 planner가 따른다 | 같은 규칙을 세 곳에 따로 적은 것이 불일치의 원인이다 |
| `Acceptance` 줄 누락 | FAIL | 계약에서 필수이고, `/flow-impl`도 이 줄이 없으면 멈춘다 |
| 다른 토픽의 계획 | 묻지 않고 그 계획의 토픽으로 리뷰한다 | 경로를 직접 준 것으로 의도가 분명하다. 스펙과 기록 대상이 섞이지 않는다 |
| 토픽을 확인하지 못한 경로 | 아무것도 쓰지 않고 멈춘다 | 기록할 토픽을 추측하면 다시 엉뚱한 토픽을 바꿀 수 있다 |
| 설계와의 모순 | 체크 1에서 FAIL | 항목 수와 이름을 유지하면 보고서 형식과 이를 쓰는 쪽을 고치지 않아도 된다 |
| 이전 보고서의 대체 경로 | 지운다 | 자동 리뷰 어댑터가 이전 보고서의 경로나 "없음"을 항상 알려 준다. 보고서 폴더는 git이 무시해 Glob 검색으로 찾지 못할 수도 있다 |

## 5. Non-goals

- 리뷰의 차단 기준을 낮추는 일 (#47의 원칙)
- `spec-review`의 토픽 확인 질문(`SPEC_REVIEW_TARGET`) 변경
- 자동 리뷰의 실행·검증·발행 방식 변경
- 검증되지 않은 승인으로 구현이 시작되는 문제 (#181)
- 계획 완료 기준 검사의 정확성 (#176), 리뷰 루프의 수렴과 엔진 비교 (#72)
- `plan-review`에 닫힌 차단 기준이나 기각 기록을 도입하는 일
- 이미 확정된 계획의 Story 타입을 다시 매기는 일

## 6. Open Questions

없음.

## 7. Related Documents

- 이슈 #184
- `docs/specs/story-type-classification.md`: "`scripts/`는 항상 `infra`" 설명을 문서 단계에서 고친다
- `docs/specs/workflows/plan.md`, `docs/specs/codex/codex-review.md`, `docs/specs/review-engine.md`: 바뀐 동작과 맞는지 문서 단계에서 확인한다
