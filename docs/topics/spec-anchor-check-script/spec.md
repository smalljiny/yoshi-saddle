# 스펙 리뷰의 앵커 검사 스크립트 분리 Spec

**Status**: Draft
**Date**: 2026-12-28
**Author**: @mario
**Issue**: #221

> **Scope**: spec-review 스킬의 앵커 검사 명령, agy 리뷰의 허용 목록과 변조 감시 목록, 이를 설명하는 문서

## 1. Overview

### 1.1 Background

- 스펙 리뷰는 기각한 지적이 되살아나지 않게, 결정 기록(`spec-decisions.md`)의 앵커 줄이 현재 스펙에 남아 있는지 검사한다. 이 검사는 `src/.agents/skills/spec-review/references/rules-and-inputs.md`에 적힌 긴 인라인 `node -e` 명령이다.
- agy 허용 목록(`src/.harness/review/antigravity-settings.json`)에는 이 명령이 없다. 결정 행은 첫 `NOT READY`를 반영할 때 생기므로, agy 자동 리뷰는 그다음 회차부터 자동 거부로 끝난다. 검증은 이를 변조로 분류해 보고서를 발행하지 않는다.
- 다른 프로젝트에서 같은 문제를 세 번 재현했고(2026-12-24, agy 1.6.4), agy 대화 기록에서 거부된 명령이 이 검사임을 확인했다. 검사를 스크립트로 옮기고 그 명령만 허용하자 같은 스펙의 리뷰가 끝까지 진행됐다. 근거는 이슈 #221의 댓글에 있다.

### 1.2 Purpose

결정 기록이 있는 스펙도 agy 자동 리뷰가 보고서 발행까지 끝나게 한다.

## 2. Goals

- **G1**: 결정 행이 있는 스펙의 agy 자동 리뷰가 권한 거부 없이 보고서를 발행한다.
- **G2**: 새 스크립트는 인자 두 개를 받은 경우 기존 명령과 표준 출력, 종료 코드가 같다.
- **G3**: 허용 목록에는 새 스크립트 명령 하나만 더한다. `node -e`나 `node` 전체는 허용하지 않는다.
- **G4**: 리뷰 중 새 스크립트가 바뀌면 코드 해시 재확인이 변조로 잡는다.
- **G5**: 스킬 지침, 허용 목록, 변조 감시 목록 가운데 하나라도 새 명령과 어긋나면 시험이 실패한다.

## 3. Architecture

### 3.1 앵커 검사 스크립트

`src/.harness/scripts/spec-anchor-check.js`는 두 파일을 읽기만 하고 아무 파일도 쓰지 않는다. 저장소 루트에서 다음과 같이 실행한다.

```bash
node .harness/scripts/spec-anchor-check.js "<decisions-path>" "<spec-path>"
```

| 입력 | 표준 출력 | 종료 코드 |
|---|---|---|
| 결정 기록이 없음 | 없음 | 0 |
| 두 파일을 읽음 | 완전한 앵커마다 파일 순서대로 `R<n>-<k> present` 또는 `R<n>-<k> absent` 한 줄. 완전한 앵커가 없으면 없음 | 0 |
| 결정 기록은 있으나 스펙을 읽지 못함 | 없음. 오류는 표준 오류로 낸다 | 1 |
| 인자가 두 개가 아님 | 없음. 사용법은 표준 오류로 낸다 | 2 |

앵커를 읽고 비교하는 규칙은 `src/.harness/contracts/spec-decisions.md`의 Parsing 0–5를 그대로 따른다.

### 3.2 바꿀 파일

| 파일 (`src/` 기준) | 변경 |
|---|---|
| `.harness/scripts/spec-anchor-check.js`, `.harness/scripts/spec-anchor-check.test.js` | 새 스크립트와 시험을 추가한다 |
| `.agents/skills/spec-review/references/rules-and-inputs.md` | Anchor check의 `node -e` 명령을 새 명령으로 바꾼다. 동작 설명은 유지한다 |
| `.harness/review/antigravity-settings.json` | `permissions.allow`에 `command(node .harness/scripts/spec-anchor-check.js)`를 추가한다 |
| `.claude/skills/adapter-review-cli/SKILL.md` | R5의 `shasum` 목록에 새 스크립트를 추가한다. R7은 R5의 명령을 다시 실행하므로 따로 바꾸지 않는다 |
| `.claude/agents/doc-reviewer.md` | 건너뛰는 단계에 적힌 `node -e` 앵커 검사 명령의 이름을 새 명령으로 바꾼다 |
| `.harness/harness-guide.md`, `AGENTS.md` | "알려진 제한"의 앵커 검사 항목을 새 동작 설명으로 바꾼다. 두 파일의 문구는 같다 |

`version` 필드가 있는 파일은 1씩 올린다. `rules-and-inputs.md`에는 `version` 필드가 없으므로 `spec-review/SKILL.md`의 값을 올린다.

### 3.3 시험

`spec-anchor-check.test.js`가 다음을 확인한다.

- 3.1의 네 가지 입력과 Parsing 규칙: 줄 끝 공백 무시, Round 밖의 앵커, 한 줄이 아닌 앵커, 울타리 안의 구조 토큰, 닫히지 않은 울타리, CRLF
- `rules-and-inputs.md`의 Anchor check 명령, `antigravity-settings.json`의 허용 항목, `adapter-review-cli/SKILL.md`의 R5 목록이 모두 새 스크립트를 가리킨다
- 허용 목록에 `node -e`나 스크립트를 지정하지 않은 `node` 항목이 없다

### 3.4 구현할 때 한 번 하는 확인

결과는 Story 보고서에 남긴다.

- **기존 명령과의 비교(G2)**: 정해 둔 사례와 무작위로 만든 결정 기록을 기존 `node -e` 명령과 새 스크립트에 함께 넣어 표준 출력과 종료 코드를 비교한다. 기존 명령은 이 변경으로 없어지므로 상시 시험으로 두지 않는다.
- **실제 agy 리뷰(G1)**: 새 하네스를 배포한 임시 저장소에서, `accepted` 행과 앵커가 있는 `rejected` 행이 모두 있는 스펙으로 agy 자동 리뷰를 실행한다. 보고서가 발행되고, agy 대화 기록에 새 명령이 실행된 흔적이 있어야 한다.
- **변조 감시(G4)**: 새 스크립트를 바꾸기 전후로 R5 명령을 실행해 그 파일의 해시 줄이 달라지는지 확인한다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 해결 방법 | 전용 스크립트로 옮기고 그 명령만 허용한다 | `node -e`를 허용하면 리뷰어가 임의 코드를 실행할 수 있다 |
| 파일명 | `spec-anchor-check.js` | 스펙 리뷰 전용임이 드러난다. 이슈 #221에서 정했다 |
| 구현의 출발점 | 3.1과 3.3을 기준으로 삼고, 다른 프로젝트에서 검증한 스크립트와 시험을 복사해 파일명과 부족한 시험을 맞춘다. 사본은 git이 추적하지 않는 `docs/_local/topics/spec-anchor-check-script/reference/`에 있다. 사본이 없으면 3.1과 3.3만으로 새로 쓴다 | 기존 명령과 무작위 입력 20만 개의 출력이 같았다 |
| 인자 개수 오류 | 사용법을 내고 2로 끝난다 | 기존 명령은 인자가 없어도 0으로 끝나 잘못된 호출이 "앵커 없음"으로 보인다 |
| 일치 시험의 범위 | 이번 명령만 확인한다 | 스킬의 모든 명령을 비교하려면 Markdown 해석 규칙이 필요하고 시험이 깨지기 쉽다 |
| Claude 리뷰 | 지금처럼 명령 없이 검사한다 | `doc-reviewer`는 명령을 실행하지 않는 읽기 전용 에이전트다 |

## 5. Non-goals

- 다른 스킬의 인라인 `node -e`를 스크립트로 옮기는 일(#72).
- 자동 거부와 실제 변조를 구분하거나, 거부된 명령을 실패 보고에 표시하는 일.
- 앵커의 형식과 판정 규칙을 바꾸는 일.
- 이미 배포된 프로젝트에 하네스를 다시 배포하는 일.

## 6. Open Questions

- `harness-guide.md`의 `version`은 진행 중인 `ci-and-root-drift-check` 토픽도 올린다. 두 브랜치가 같은 값으로 올리면 git이 충돌로 알리지 않는다. 나중에 병합하는 쪽이 기준 브랜치의 값에서 1을 올린다.

## 7. Related Documents

- `docs/specs/review-engine.md`: 리뷰 엔진의 실행 단계와 보장 범위. 구현 뒤 문서 단계에서 갱신한다
- `src/.harness/contracts/spec-decisions.md`: 결정 기록과 앵커의 형식
- 이슈 #221: 문제와 재현 근거. #180은 중복으로 닫았다
- 이슈 #72: 인라인 명령을 스크립트로 옮기는 후보 처방
