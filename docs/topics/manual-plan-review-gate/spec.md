# Manual Plan Review Gate Spec

**Status**: Draft
**Date**: 2027-01-01
**Author**: @mario
**Issue**: #232

> **Scope**: 수동 plan-review를 시작하고 기록할 수 있는 토픽 상태를 정하고, 안내 문서의 수동 리뷰 설명을 실제 동작에 맞춘다.

## 1. Overview

### 1.1 Background

수동 plan-review는 대상 토픽의 상태를 확인하지 않고 리뷰를 시작한다. 이미 확정된(`plan:confirmed`) 계획을 다시 리뷰해 NOT READY가 나오면 `planReview`는 그 보고서를 가리키지만, `plan:ready` 전이는 거부된다. 상태는 승인된 채로 남고 `/flow-impl`은 상태만 보므로 구현을 시작할 수 있다. 2027-01-01에 임시 사본에서 이 순서를 재현했다.

구현 이후 상태(`impl:in-progress` 등)에서도 `planReview`만 바뀌고 전이는 거부된다.

안내 문서 두 곳(`harness-guide.md`, `AGENTS.md`)은 수동 리뷰를 "명시적 경로가 항상 우선된다"로만 설명한다. 지금도 plan-review는 준 경로의 토픽을 확인하고 맞지 않으면 멈추므로 설명이 부족하고, 이번 변경으로 멈추는 조건이 하나 더 생긴다(#233).

### 1.2 Purpose

기록할 수 없는 상태에서는 수동 plan-review를 시작하지 않게 해, 리뷰 판정과 토픽 상태가 어긋나지 않게 한다. 사용자가 멈춘 이유와 다음에 할 일을 메시지와 안내 문서에서 알 수 있게 한다.

### 1.3 Coupling Rationale

상태 확인과 안내 문서는 같은 멈춤 조건을 다룬다. 따로 병합하면 문서가 실제 동작과 어긋나는 기간이 생기고 같은 문단을 두 번 고치게 되므로 한 단위로 묶는다.

## 2. Goals

1. 대상 토픽이 `plan:reviewing`이 아니면 수동 plan-review가 보고서·`planReview`·상태를 쓰지 않고 멈춘다.
2. 리뷰하는 동안 상태가 `plan:reviewing`에서 바뀌었으면 결과를 기록하지 않는다.
3. 멈춤 메시지가 현재 상태와 이유, 그 상태에 맞는 다음 행동을 알린다.
4. 두 안내 문서가 수동 plan-review의 대상 토픽과 멈춤 조건, spec-review와 다른 점을 설명한다.
5. `plan:reviewing`인 토픽의 수동 리뷰와 자동 리뷰는 지금처럼 동작한다.

## 3. Role Definition

### 3.1 책임

| 구성 요소 | 책임 |
|---|---|
| `plan-review` 스킬 (manual 모드) | 시작할 때와 기록하기 직전에 대상 토픽의 상태를 확인하고, `plan:reviewing`이 아니면 멈춘다 |
| `plan-review` 스킬 (caller-record 모드) | 바뀌지 않는다. 상태는 어댑터가 확인하고 기록한다 |
| `/flow-plan` | 바뀌지 않는다. 새 리뷰 회차를 열고 `plan:reviewing`으로 바꾸는 유일한 정상 경로다 |
| `dev-context.js` | 바뀌지 않는다. 전이 규칙도 그대로다 |

### 3.2 시작할 때의 확인

대상 토픽을 정한 뒤, 계획과 스펙을 읽기 전에 `dev-context.js read`로 `phase`와 `status`를 읽는다. 경로를 주지 않은 실행에도 똑같이 적용한다.

| `phase:status` | 동작 | 안내하는 다음 행동 |
|---|---|---|
| `plan:reviewing` | 리뷰한다 | 없음 |
| `plan:confirmed` | 멈춘다 | 이미 확정됐음을 알리고, 다시 리뷰하려면 쓸 명령 두 개(3.3)를 보여 준다 |
| `plan:ready` | 멈춘다 | `/flow-plan <topic>`으로 리뷰 회차를 연다 |
| `impl:*`, `review:*`, `docs:*`, `pr:*` | 멈춘다 | 구현이 시작돼 다시 리뷰할 수 없음을 알린다. 되돌리는 명령은 보여 주지 않는다 |
| 그 밖 | 멈춘다 | 현재 상태를 보여 주고 `/flow-plan <topic>`을 안내한다 |

멈출 때는 질문하지 않고, 보고서·`planReview`·상태를 쓰지 않는다. 상태를 읽지 못하면 그 오류를 그대로 보여 주고 같은 방식으로 멈춘다.

### 3.3 확정된 계획을 다시 리뷰하는 명령

메시지는 값을 채운 두 명령을 이 순서로 보여 준다. 스킬은 실행하지 않는다.

```bash
node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewBaseline --value=<마지막 보고서 이름>
node .harness/scripts/dev-context.js force-state --topic=<topic> --phase=plan --status=reviewing
```

- `<마지막 보고서 이름>`은 `/flow-plan`이 새 회차를 열 때와 같은 규칙으로 고른다. 로컬 폴더의 발행된 `spec-review-*.md`·`plan-review-*.md` 중 시각이 가장 늦은 이름이며, 없으면 빈 값(`--value=''`)이다.
- 토픽에 로컬 폴더(`localDir`)가 없으면 이 명령을 만들지 않고, 기존 `REVIEW_NO_LOCAL_DIR` 메시지를 보여 주고 멈춘다.
- 첫 명령이 성공한 뒤에만 두 번째를 실행하라고 알린다. 첫 명령을 빠뜨리면 이전 READY 보고서가 다시 선택돼, 재리뷰 없이 확정될 수 있다.
- worktree에서 이미 구현 중인 토픽이면 되돌리지 말라고 알린다. 상태가 체크아웃마다 따로 있어 hub에는 `plan:confirmed`로 보일 수 있다.

### 3.4 기록하기 직전의 확인

판정을 정한 뒤 보고서를 쓰기 전에 상태를 다시 읽는다. `plan:reviewing`이 아니거나 읽지 못하면 아무것도 쓰지 않는다. 이때 판정과 현재 상태를 보여 주고, 결과를 기록하지 않았다고 알린다.

### 3.5 안내 문서

`src/.harness/harness-guide.md`와 `src/AGENTS.md`의 "명시적 경로가 항상 우선된다"를 다음 내용으로 바꾼다. 두 문서의 문구는 같게 둔다.

- plan-review는 계획이 든 폴더의 이름을 대상 토픽으로 삼고, 그 토픽에만 기록한다. `current_topic`은 바꾸지 않는다.
- 토픽이 등록되지 않았거나, 등록된 경로가 다르거나, 상태가 `plan:reviewing`이 아니면 아무것도 쓰지 않고 멈춘다.
- spec-review는 준 경로를 그대로 리뷰하고, 등록된 경로와 다르면 기록할 토픽을 묻는다. 상태는 확인하지 않는다.

`src/.harness/contracts/plan-review.md`에도 상태 조건을 적는다. 스킬과 새 메시지는 `src/.agents/skills/plan-review/`에서 고치고, 메시지는 ko·en 카탈로그에 함께 둔다. 루트 사본은 self-sync로 반영한다.

### 3.6 검증

임시 사본에서 실제 리뷰 엔진으로 수동 plan-review를 실행해 확인한다.

| 상황 | 기대 결과 |
|---|---|
| `plan:confirmed`, `plan:ready`, `impl:in-progress` | 상태에 맞는 메시지를 내고 멈춘다. 보고서 목록과 `dev-context.json`이 실행 전과 같다 |
| `plan:reviewing` | 보고서를 쓰고, 판정에 맞게 `planReview`와 상태를 기록한다 |
| 3.3의 두 명령을 실행한 뒤 | 다시 리뷰할 수 있고, NOT READY면 `plan:ready`가 돼 `impl:in-progress` 전이가 거부된다 |

기록 직전의 확인(3.4)은 리뷰 도중 상태를 바꿔 한 번 확인한다. `node .harness/scripts/i18n-check.js`도 통과해야 한다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 확정된 계획의 수동 재리뷰 | 시작할 때 막는다 | 기록할 수 없는 상태에서 리뷰를 시작하는 것이 원인이다. 전이 규칙을 바꾸지 않아 변경이 작다 |
| NOT READY일 때 승인 취소 | 하지 않는다 | hub의 승인만 취소되고 worktree 구현은 계속될 수 있다. 커밋된 계획을 고치는 절차도 함께 정해야 하므로 #73에서 다룬다 |
| 허용하는 상태 | `plan:reviewing` 하나 | READY와 NOT READY의 전이가 모두 허용되는 상태는 이것뿐이다 |
| 확정된 계획의 안내 | 되돌리는 명령 두 개를 보여 주고 실행은 사용자에게 맡긴다 | 정식 경로가 생기기 전에도 다시 리뷰받을 방법이 필요하다. `force-state`만 쓰면 이전 READY 보고서가 다시 선택된다 |
| 구현 이후 상태의 안내 | 되돌리는 명령을 보여 주지 않는다 | 진행 중인 구현의 상태를 잃을 수 있다 |
| 기록 직전 재확인 | 한다 | 리뷰에는 몇 분이 걸리고, 그동안 다른 세션이 상태를 바꿀 수 있다 |
| 재확인에서 멈출 때의 판정 | 대화에 보여 주고 파일로는 남기지 않는다 | 보고서 파일이 있으면 그 회차의 판정으로 선택될 수 있다 |
| #233의 문서 설명 | 이 토픽에서 함께 고친다 | 같은 멈춤 조건을 설명하는 문단이라 따로 하면 두 번 고친다 |

## 5. Non-goals

- 확정된 스펙·계획을 고치는 정식 경로와 상태 되돌리기 명령 추가 (#73)
- 검증되지 않은 승인으로 구현이 시작되는 문제와 `/flow-impl` 관문 변경 (#181)
- `dev-context.js`의 전이 규칙 변경
- spec-review에 상태 확인 추가
- 자동 리뷰(caller-record 모드)의 동작 변경
- 기록 직전 확인과 실제 기록 사이의 짧은 틈까지 막는 잠금

## 6. Open Questions

없음.

## 7. Related Documents

- 이슈: #232, #233 (이 토픽이 해결), #73, #181 (범위 밖)
- `docs/specs/review-engine.md`: 수동 plan-review의 대상 토픽 규칙
- `docs/specs/workflows/plan.md`: 리뷰 회차와 상태 전환의 책임
- `docs/specs/topic-lifecycle.md`: 상태 전이
- `.harness/contracts/plan-review.md`: 보고서와 상태 기록 계약
