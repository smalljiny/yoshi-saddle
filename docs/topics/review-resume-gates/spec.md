# 리뷰 재진입과 단계 관문: 상태와 산출물로 판정하기 Spec

**Status**: Draft
**Date**: 2026-12-16
**Author**: @mario
**Issue**: #62

> **Scope**: `/flow-review`가 중단된 뒤 다시 들어가는 경로, `/flow-docs` 관문의 리뷰 완료 확인, `/flow-spec` 재개 표의 빈칸과 분할 검사 위치. 이를 위한 `dev-context.js` 토픽 필드 네 개와 전이 시 정리 규칙. 리뷰 회차를 보고서 파일에서 세는 일(#62 제안 4)은 #72에서 다룬다.

## 1. Overview

### 1.1 Background

- `/flow-review`(`src/.claude/skills/flow-review/SKILL.md`)의 Step 1 관문은 `impl:in-progress`만 받는다. Step 3은 리뷰어를 호출하기 **전에** `review:in-progress`로 전이한다. 리뷰어 실행 중에 세션이 끊기면 상태는 이미 `review:in-progress`라 다시 실행하면 관문에서 막힌다.
- `/flow-docs`(`src/.claude/skills/flow-docs/SKILL.md`)의 Step 1 관문은 `review:in-progress`를 첫 실행으로 받는다. 끊긴 리뷰도 같은 상태이므로 리뷰 보고서 없이 문서 단계로 넘어갈 수 있다.
- `/flow-review` Step 8의 Resolution 계산은 Step 3에서 잡은 `SAVED_SHA`(셸 변수)를 쓴다. 세션이 끊기면 이 값이 사라진다.
- `/flow-spec`(`src/.claude/skills/flow-spec/SKILL.md`)의 Step 1 재개 표는 `spec:confirmed`, `spec:reviewing`, `spec:drafting` + 스펙 파일 있음, 미등록만 다룬다. `spec:drafting`인데 스펙 파일이 없는 경우와, 등록됐지만 `phase`가 `spec`이 아닌 토픽은 표에 없다.
- `/flow-spec`의 분할 검사(Step 7)는 리뷰 루프와 확정 커밋 뒤에 있다. 여러 회차를 통과한 스펙을 그 뒤에 쪼개면 그때까지의 리뷰가 버려지고, 부모 폐기 커밋이 따로 필요하다.

### 1.2 Purpose

단계 진입 관문이 `phase:status` 하나가 아니라 "상태와 그 단계 산출물의 존재"로 판정하게 한다. 진행 중인데 산출물이 없는 상태는 막을 상태가 아니라 이어 갈 상태로, 진행 중 상태는 완료의 증거가 아닌 것으로 다룬다. 근거는 `docs/research/research-review-resume-gates-20261216134053.md`의 Key Takeaways다.

### 1.3 Coupling Rationale

G1과 G2는 같은 완료 기록(`reviewReport`)을 쓰고 읽는 한 쌍이라 함께 들어가야 한다. G2만 들어가면 끊긴 리뷰를 이어 갈 길이 없고, G1만 들어가면 관문 우회가 남는다. G3과 G4는 `/flow-spec` 한 파일 안의 재개 표와 그 표가 부르는 단계를 함께 바꾼다. 독립 병합 가능한 묶음은 두 개(G1+G2, G3+G4)로, 분할 기준(3개 이상)에 미치지 않는다.

## 2. Goals

- **G1** `/flow-review`가 중단된 뒤 다시 실행하면 이어 간다. `review:in-progress`이고 완료 기록이 없으면 전이 없이 저장된 시작 커밋으로 이어 간다. 이번 회차의 리뷰어 출력이 모두 저장돼 있으면 Step 5를 건너뛰고 단계 완료 표식에 따라 Step 6·7·8 중 한 곳부터, 아니면 Step 4부터(저장되지 않은 리뷰어만 호출) 실행한다(3.2 재개 지점·단계 완료 표식). 완료 기록이 있으면 보고서 경로를 보여 주고 재리뷰 여부를 묻는다.
- **G2** `/flow-docs`는 `review:in-progress`이면서 완료 기록이 있고 그 보고서 파일이 있을 때만 첫 실행에 들어간다. 하나라도 없으면 멈추고 `/flow-review`를 안내한다.
- **G3** `/flow-spec` 재개 표가 등록된 토픽의 모든 `phase:status`를 다룬다.
- **G4** `/flow-spec`의 분할 검사를 첫 리뷰 회차 전으로 옮긴다.

**완료 기준**

- `/flow-review`를 리뷰어 호출 직후 중단하고 다시 실행하면 리뷰가 이어진다.
- 리뷰어 출력을 저장한 뒤(Step 5 이후) 중단하고 다시 실행하면, 저장된 출력으로 이슈 목록을 만들어 중단 전에 고친 이슈가 심각도와 함께 Resolution 표에 남고, 그 review-fix 커밋이 `fixed`로 잡힌다.
- 이번 회차의 완료 기록이 없는 토픽은 `/flow-docs`에 들어갈 수 없다. `impl` 이전 단계로 돌아갔다 온 토픽의 이전 완료 기록은 쓰이지 않는다.
- `/flow-spec`을 어떤 등록 토픽에 실행해도 재개 표에서 행이 하나 정해진다.
- 새 토픽의 분할 질문은 첫 spec-review 보고서가 생기기 전에 나온다. 분할 승인 뒤 어느 지점에서 끊겨도 다음 `/flow-spec <부모>`가 분할 정리를 이어 간다.

## 3. Role Definition

### 3.1 책임 분담

| 주체 | 맡는 일 |
|---|---|
| `dev-context.js` | 토픽 필드 네 개를 둔다. `set-field`로 쓰고 `read`로 읽으며, 모두 `null`로 비울 수 있다. `reviewStartSha`(40자리 소문자 hex), `reviewReport`(`pathRule`), `splitTopics`(쉼표로 이은 토픽 이름 목록, `^[a-z0-9]+(-[a-z0-9]+)+(,[a-z0-9]+(-[a-z0-9]+)+)*$`), `splitFrom`(토픽 이름). `register-topic`에 `--split-from=<parent>`를 더해 하위 토픽 등록과 `splitFrom` 기록을 한 번의 쓰기로 한다. `update-state`·`force-state`의 목표 `phase`가 `spec`·`plan`·`impl` 중 하나이면 같은 쓰기에서 `reviewStartSha`와 `reviewReport`를 비운다 |
| `/flow-review` | 리뷰 시작 기록(`reviewStartSha`), 리뷰어 출력 저장(`<localDir>/review-run/`), 완료 기록(`reviewReport`)을 3.2의 순서로 쓴다 |
| `/flow-docs` | 첫 실행 관문에서 3.3의 규칙으로 이번 회차의 완료 기록을 확인한다 |
| `/flow-spec` | 재개 표를 채운다. 새 회차를 시작할 때 이 토픽의 spec-review 보고서가 없으면 분할 검사를 한다. 분할을 승인하면 `splitTopics`를 기록하고, 하위 토픽을 만든 뒤 커밋된 적 없는 부모의 추적 폴더·로컬 폴더·등록을 지운다. 이 정리는 3.5의 재개 행으로 어느 지점에서든 이어 간다 |

### 3.2 `/flow-review` 관문 상태 표

| `phase:status` | 완료 기록 (`reviewReport`) | 동작 |
|---|---|---|
| `impl:in-progress` | — | Step 2부터 실행한다. Step 3은 아래 **새 회차 시작** 순서를 따른다 |
| `review:in-progress` | 비어 있음 | **재개**: 전이하지 않는다. `resolve-base`로 기준 브랜치를 읽고 시작 커밋은 `reviewStartSha`를 쓴다. 아래 재개 지점 표를 따른다 |
| `review:in-progress` | 값이 있고 3.3의 2·3번을 만족 | 보고서 경로를 보여 주고 재리뷰 여부를 묻는다. 재리뷰를 고르면 아래 **새 회차 시작**의 1~3을 한 뒤 Step 4부터 실행한다(전이 없음). 고르지 않으면 다음 단계(`/flow-verify`)를 안내하고 멈춘다 |
| `review:in-progress` | 값이 있으나 3.3의 2·3번 중 하나라도 어긋남 | 어긋난 조건(2번: 경로 형식 오류, 3번: 파일 없음)을 알리고 `reviewReport`를 비운 뒤 **재개**로 간다 |
| 그 밖 | — | 지금처럼 관문 실패 메시지를 내고 멈춘다 |

**새 회차 시작** (Step 3, 그리고 재리뷰). 리뷰어를 호출하기 전에 이 순서로 쓴다.

1. `<localDir>/review-run/`을 통째로 지운다.
2. `reviewStartSha`에 `git rev-parse HEAD`를 기록한다.
3. `reviewReport`를 비운다.
4. 첫 실행이면 `review:in-progress`로 전이한다(지금의 Step 3 전이).

중단 지점별 결과: 1~4 사이(첫 실행)에서 끊기면 상태가 `impl:in-progress`라 다시 실행하면 1부터 다시 한다. 재리뷰의 1~3 사이에서 끊기면 `reviewReport`가 이전 보고서를 가리킨 채 남아, 다시 실행하면 재리뷰 여부를 다시 묻는다. 3 이후에 끊기면 **재개**가 2에서 쓴 시작 커밋을 쓴다. 어느 경우에도 이전 회차의 시작 커밋이 이번 회차의 기준으로 쓰이지 않는다.

**시작 커밋을 쓰는 규칙**: `reviewStartSha`에 값을 쓰는 모든 경로(위 2, 아래 대체 시작 커밋)는 쓰기 직전에 `review-run/`을 통째로 지운다. 그래서 회차 폴더는 언제나 지금의 `reviewStartSha`를 기록한 뒤에만 만들어진다. HEAD가 그대로인 재리뷰나 대체 시작 커밋이 이전 회차와 같은 커밋이어도, 이전 회차의 폴더는 이미 지워졌으므로 같은 이름의 폴더가 이전 출력을 담고 있지 않다. 지운 뒤 기록하기 전에 끊기면 다음 실행이 같은 순서를 다시 한다(지우기는 몇 번 해도 결과가 같다).

**회차 폴더**: 리뷰어 출력과 결정은 회차 폴더 `<localDir>/review-run/<reviewStartSha>/`에 둔다. 폴더 이름이 회차의 시작 커밋이므로, 저장된 출력이 이번 회차 것인지는 폴더 이름과 현재 `reviewStartSha`가 같은지로 판정한다. `reviewStartSha`가 비어 있으면(이 변경 전에 리뷰를 시작한 토픽, 또는 `dev-context.js`가 3.1의 정리로 비운 토픽) 회차 폴더가 없는 것으로 보고 저장된 출력을 하나도 쓰지 않는다. 이때 시작 커밋(대체 시작 커밋)은 `git merge-base <pullRemote>/<baseBranch> HEAD`로 정하고, 위 **시작 커밋을 쓰는 규칙**대로 `review-run/`을 지운 뒤 그 값을 `reviewStartSha`에 기록하고 Step 4부터 진행한다. 그래서 `review:in-progress → impl:in-progress → review:in-progress`를 `update-state`로 지나온 토픽은 이전 회차 출력이 남아 있어도 리뷰어를 다시 호출한다.

**재개 지점** (이번 회차 폴더의 저장된 리뷰어 출력 기준).

| 저장된 출력 | 재개 지점 |
|---|---|
| `code-reviewer.md`·`security-reviewer.md` 둘 다 있음 | Step 5를 건너뛰고 저장된 출력으로 이어 간다. Step 6·7은 아래 **단계 완료 표식**과 **adversarial 결과**에 따라 들어가거나 건너뛴다 |
| 둘 중 하나라도 없음 | Step 4부터 실행하고, Step 5에서는 저장되지 않은 리뷰어만 호출한다 |

Step 5와 Step 7은 각 리뷰어의 원문 출력을 받는 즉시 회차 폴더의 `<reviewer>.md`에 쓴다. Step 8은 이 저장된 출력으로 이슈 목록을 만들고, 커밋 범위는 `reviewStartSha..HEAD`다. 중단 전에 고친 이슈도 저장된 출력에 남아 있으므로 심각도와 함께 Resolution 표에 오른다. `review-run/`은 git이 무시하는 `localDir` 안에 있고, Step 9에서 보고서를 쓴 뒤에도 남겨 두며 `/flow-done`이 로컬 폴더와 함께 지운다.

**저장 완료 규칙**: 회차 폴더의 파일(리뷰어 원문, `adversarial-result.md`, `adversarial-review.md`, `decisions.md`, 완료 표식)은 모두 같은 폴더의 `<이름>.tmp`에 끝까지 쓴 뒤 `mv`로 최종 이름으로 옮긴다. `decisions.md`에 줄을 더할 때도 기존 내용과 새 줄을 `.tmp`에 쓴 뒤 옮긴다. 재개 때는 최종 이름의 파일만 완료된 입력으로 보고, 남은 `.tmp` 파일은 지운 뒤 그 파일을 만들던 단계를 다시 한다(리뷰어 원문이면 그 리뷰어를 다시 호출한다). 그래서 일부만 쓰인 원문이나 첫 줄만 있는 결과 파일이 재개 입력이 되지 않는다.

**단계 완료 표식**: Step 6과 Step 7은 끝날 때 회차 폴더에 빈 파일 `step6.done`·`step7.done`을 쓴다. Step 6은 남은 CRITICAL·HIGH 이슈를 모두 처리하고 지금의 "수정 후 재검토"까지 마친 뒤, Step 7은 수정 단계까지 마친 뒤(또는 건너뜀이 정해진 뒤) 쓴다.

| 재개 때 표식 | 동작 |
|---|---|
| `step6.done` 없음 | Step 6에 들어간다. 아래 결정 대조로 남은 이슈를 처리한 뒤, 남은 이슈가 없었더라도 재검토를 실행한다. 수정 커밋 직후 재검토 전에 끊긴 실행과 재검토까지 마친 실행을 구별할 기록이 없으므로, 표식이 없으면 재검토를 다시 한다(비용만 들고 결과는 같다). 재검토가 끝나면 `step6.done`을 쓰고 Step 7로 간다 |
| `step6.done` 있음, `step7.done` 없음 | Step 6을 건너뛰고 Step 7에 들어간다 |
| 둘 다 있음 | Step 8부터 이어 간다 |

**adversarial 결과**: Step 7은 활성화 조건과 호출 결과를 회차 폴더의 `adversarial-result.md`에 기록한다. 첫 줄은 `status: run` 또는 `status: skipped`, 둘째 줄은 `reason: <skipReason>`(`run`이면 `reason: -`)이고, 비-0 종료면 지금처럼 말미에 붙이던 stdout 일부를 그 뒤에 둔다. `status: run`이면 companion 출력을 먼저 `adversarial-review.md`에 쓰고 그다음 `adversarial-result.md`를 쓴다.

| 재개 때 `adversarial-result.md` | 동작 |
|---|---|
| 없음 | 결과가 정해지기 전에 끊긴 것이다. 남아 있는 `adversarial-review.md`는 쓰지 않고 지운 뒤, 활성화 조건 평가부터 다시 한다 |
| `status: run` | 호출을 건너뛰고 `adversarial-review.md`로 수정 단계에 들어간다(결정 대조 적용) |
| `status: skipped` | 조건 평가와 호출을 다시 하지 않는다. 기록된 사유로 Step 7을 마친다(`step7.done`) |

Step 9는 Adversarial 상태·사유·원문을 세션 변수 대신 이 두 파일에서 읽는다.

**수정 결정의 복원** (Step 6·7 도중 중단). 이슈마다의 결정은 다음 두 곳에서 되살린다.

- `fixed`: 지금처럼 `reviewStartSha..HEAD` 커밋 본문의 `- <key>` 줄이다. 따로 기록하지 않는다.
- `wontfix`: 사용자가 고치지 않겠다고 말하고 이유를 준 즉시, 회차 폴더의 `decisions.md`에 `- <key> wontfix: <이유>` 한 줄을 덧붙인다. 지금처럼 이유를 묻거나 추론하지 않으며, 사용자의 말만 기록한다.

**결정 대조**: 저장된 출력으로 수정 단계에 들어가는 두 지점에서, 그 단계가 다루는 출력의 이슈 목록에서 위 두 곳에 있는 이슈를 먼저 뺀다. 남은 이슈만 다시 다룬다.

| 지점 | 대상 출력 |
|---|---|
| 재개해 Step 6에 들어갈 때 | `code-reviewer.md`·`security-reviewer.md` |
| Step 7에서 `adversarial-result.md`가 `status: run`이어서 저장된 출력으로 수정 단계에 들어갈 때 | `adversarial-review.md` |

두 지점 모두 대조 전에 작업 트리에 커밋되지 않은 변경이 있으면 `git status --short`로 보여 주고, 사용자에게 그 변경이 남은 이슈의 수정인지 확인받은 뒤 이어서 완성해 커밋한다. 수정이 아닌 변경은 review-fix 커밋에 넣지 않는다. `wontfix` 기록은 Step 6과 Step 7 모두에서 같은 방식으로 한다. Step 8은 `decisions.md`의 `wontfix`와 이유를 Resolution 표에 쓴다.

**완료 기록**: Step 9에서 보고서 파일을 쓴 **뒤에** `reviewReport`에 그 경로를 기록한다. 파일을 쓰고 기록하기 전에 끊기면 파일 하나가 기록 없이 남고, 다음 실행은 **재개**로 새 보고서를 쓴다.

### 3.3 `/flow-docs` 첫 실행 관문

`review:in-progress`일 때 다음을 모두 만족해야 Step 2로 간다. 하나라도 어긋나면 어긋난 항목과 함께 `/flow-review`를 안내하고 멈춘다. 이 변경 전에 보고서를 쓴 토픽은 1번에서 멈추므로, 안내 문구에 리뷰를 한 번 더 실행하면 된다는 사정을 적는다.

1. `reviewReport` 값이 비어 있지 않다.
2. 값이 `<localDir>/review-report-<12자리 숫자>.md` 형식이다.
3. 그 파일이 작업 트리에 있다.

**이번 회차의 기록인지**: `reviewReport`를 쓰는 주체는 `/flow-review` Step 9뿐이다. 이 기록을 비우는 쓰기는 두 가지다.

- `/flow-review`의 새 회차 시작(3.2).
- `dev-context.js`가 목표 `phase`가 `spec`·`plan`·`impl`인 전이에서 하는 정리(3.1).

그래서 `review:in-progress → impl:in-progress`처럼 구현으로 돌아갔다 다시 리뷰 단계로 오는 경로는, 어느 명령으로 전이하든 이전 기록을 남기지 않는다. `docs:generated → review:in-progress`는 상태 표가 허용하지만 이 전이를 하는 스킬은 없다. 이 전이에서는 기록을 비우지 않는다. 리뷰 뒤 코드가 바뀐 토픽을 다시 리뷰하려면 `/flow-review`의 재리뷰를 쓴다(5절 Non-goals: 리뷰 뒤 코드 변경 감지).

`/flow-docs`가 3번(파일 없음)으로 돌려보낸 토픽은 `/flow-review`의 넷째 행에 해당해, 기록을 비우고 재개한다.

`docs:generated` 재진입 동작은 바꾸지 않는다.

### 3.4 `/flow-spec` 재개 표 보완

기존 행은 그대로 두고 다음 행을 더한다. 표는 위에서부터 처음 맞는 행을 쓰며, 첫 행은 기존 행보다 먼저 판정한다.

| 조건 | 동작 |
|---|---|
| 등록된 토픽이고 `splitTopics` 값이 있음 (`phase:status`·스펙 파일 유무와 무관) | **분할 재개**(3.5)로 간다 |
| `spec:confirmed` (기존 행을 바꾼다) | 기존 (1)~(3) 경우는 그대로 둔다. (3)이 부르는 **Retire the parent**는 Step 7 밖의 독립 절차로 옮긴 것(3.5)을 부른다. (4) Step 6.5를 실행하고, 성공하면 다음 단계(`/flow-plan`) 안내(지금 Step 7의 `NEXT_PLAN` 메시지)를 출력하고 멈춘다. 지금처럼 Step 7로 가지 않는다 |
| `spec:drafting`, 스펙 파일 없음 | Step 2(폴더 준비)로 간다. Step 2는 `docs/topics/<topic>/`와 `localDir`이 없을 때만 만들므로 몇 번 실행해도 결과가 같다. 이어서 Step 2.5·Step 3을 지금처럼 진행하되, 이미 등록된 토픽이므로 Step 3의 `register-topic`은 건너뛰고 `spec-decisions.md` 헤더는 새 초안 기준으로 다시 쓴다. 폴더 준비가 실패하면 실패한 명령과 오류를 보여 주고 상태를 바꾸지 않고 멈춘다. 토픽은 등록된 `spec:drafting`·스펙 파일 없음으로 남아, 다음 `/flow-spec <topic>`이 이 행으로 Step 2부터 다시 한다. 분할로 등록한 하위 토픽의 첫 실행과 등록 직후 중단 뒤 재개가 모두 이 행을 지난다 |
| `spec:drafting`, 스펙 파일 있음, `spec-decisions.md` 없음 (두 파일의 저장 방식은 아래 표 다음 문단) | 초안 저장 뒤 헤더를 쓰기 전에 끊긴 토픽이다. 초안은 그대로 두고, Step 3의 줄 수 명령으로 지금 스펙의 줄 수를 세어 헤더만 쓴 뒤 Step 4(새 회차)로 간다. 기존 `spec:drafting` + 스펙 파일 있음 행보다 먼저 판정한다 |
| `spec:` + 위 표에 없는 `status` | 상태 값을 보여 주고 멈춘다 |
| `phase`가 `spec`이 아님 | 현재 `phase:status`와 그 단계의 명령(`plan` → `/flow-plan`, `impl` → `/flow-impl`, `review` → `/flow-review`, `docs` → `/flow-pr`, `pr` → `/flow-done`)을 안내하고 멈춘다 |

**초안 파일 저장**: Step 3은 `spec.md`와 `spec-decisions.md`를 각각 같은 폴더의 `<이름>.tmp`에 끝까지 쓴 뒤 `mv`로 최종 이름으로 옮긴다(`spec.md` 먼저). 그래서 최종 이름의 파일이 있으면 저장이 끝난 것이다. 재진입 때 남은 `.tmp` 파일은 지운다. `spec.md.tmp`만 있고 `spec.md`가 없으면 스펙 파일 없음 행으로, `spec.md`는 있고 `spec-decisions.md`가 없으면 위 헤더 복구 행으로 간다. 이 규칙은 분할 하위 토픽에 한하지 않고 모든 토픽의 Step 3에 적용한다.

### 3.5 분할 검사 위치

**분할 검사**: Step 4의 새 회차 동작에서 보고서 폴더를 준비한 직후, 다음 세 조건을 모두 만족하면 분할 검사를 하고 질문한다. 하나라도 어긋나면 하지 않는다. 검사 기준과 질문 블록은 지금 Step 7의 것을 그대로 쓴다.

1. 이 토픽의 `localDir`에 `spec-review-<12자리>.md`가 하나도 없다.
2. 이 토픽의 `splitFrom`이 비어 있다. 분할로 만든 하위 토픽은 다시 분할하지 않는다.
3. 부모의 추적 폴더가 커밋된 적이 없다(아래 **커밋 이력 확인**의 결과가 "이력 없음").

**커밋 이력 확인**: 다음 명령을 차례로 실행한다. `<base>`는 `resolve-base`의 출력이다.

1. `node .harness/scripts/dev-context.js resolve-base --topic=<topic>`
2. `git rev-parse --verify --quiet '<base>^{commit}'`
3. `git log -1 --format=%H '<base>' -- 'docs/topics/<topic>/'`
4. `git log -1 --format=%H HEAD -- 'docs/topics/<topic>/'`

| 결과 | 판정 |
|---|---|
| 네 명령이 모두 exit 0이고 3·4의 출력이 모두 비어 있음 | 이력 없음 |
| 네 명령이 모두 exit 0이고 3·4 중 하나라도 출력이 있음 | 이력 있음 |
| 하나라도 exit 0이 아님 | 확인 실패. 실패한 명령과 stderr를 보여 주고 멈춘다 |

확인 실패의 멈춤은 상태를 바꾸지 않는다. 분할 검사에서 실패하면 Reset 확인·`reviewBaseline` 기록·전이 전에 멈추므로 토픽은 `spec:drafting`으로 남고, 다음 `/flow-spec`이 Step 4에서 분할 검사부터 다시 한다. 분할 재개 3단계에서 실패하면 아무것도 지우지 않고 멈추므로 부모의 등록과 `splitTopics`가 남고, 다음 `/flow-spec <부모>`가 Step 1 첫 행으로 분할 재개를 처음부터 다시 한다.

- 하위 토픽 이름 후보는 이슈에서 토픽 이름을 만들 때의 규칙(Step 1 **Topic name from an issue**)을 따른다. 기존 `docs/topics/`·`docs/_local/topics/` 폴더 이름이나 등록된 토픽 이름은 후보로 내지 않는다.
- 단일 유지(또는 분할 거절)면 Reset 확인부터 지금처럼 이어 간다.
- 분할을 승인하면, 기록하기 직전에 각 하위 토픽 이름이 등록돼 있지 않고 두 폴더도 없는지 다시 확인한다. 하나라도 걸리면 아무것도 기록하지 않고 충돌한 이름을 보여 주며 멈춘다. 다음 실행은 보고서가 아직 없으므로 분할 검사를 다시 한다. 충돌이 없으면 먼저 승인 때 보여 준 하위 토픽별 이름과 범위를 부모 `localDir`의 `split-plan.md`에 `- <이름>: <범위>` 한 줄씩, 위 저장 완료 규칙(`.tmp`에 쓴 뒤 옮기기)으로 쓴다. 그다음 하위 토픽 이름들을 같은 순서로 부모의 `splitTopics`에 기록하고 **분할 재개**로 간다. 두 쓰기 사이에 끊기면 `splitTopics`가 비어 있으므로 다음 실행은 분할 검사를 다시 하고, 새 승인이 `split-plan.md`를 덮어쓴다.

**분할 재개** (승인 직후, 그리고 Step 1의 첫 행). 부모의 등록과 `splitTopics`가 남아 있는 동안은 어느 단계에서 끊겨도 이 절차가 처음부터 다시 돈다. 각 단계는 이미 끝났으면 건너뛴다.

**소유권**: 하위 토픽은 파일을 쓰기 전에 등록한다. 부모가 `register-topic --topic=<s> --spec=docs/topics/<s>/spec.md --split-from=<부모>`로 등록과 `splitFrom` 기록을 한 번에 하므로, 등록된 `<s>`의 `splitFrom`이 부모 이름이면 그 토픽과 폴더는 이 분할의 것이다. 등록이 먼저이므로 "폴더는 있는데 등록되지 않은 이 분할의 하위 토픽"은 생기지 않는다.

1. `splitTopics`의 순서대로 하위 토픽 `<s>`마다 판정한다.

   | `<s>`의 상태 | 동작 |
   |---|---|
   | 등록돼 있고 `splitFrom`이 부모 이름, `docs/topics/<s>/spec.md`와 `spec-decisions.md` 둘 다 있음 | 생성 완료다. 건너뛴다 |
   | 등록돼 있고 `splitFrom`이 부모 이름, 둘 중 하나라도 없음 | 초안 작성이 끝나지 않은 하위 토픽이다(등록 직후 끊겨 스펙과 두 폴더가 모두 없을 수도 있다). `/flow-spec <s>`를 실행한다. 3.4의 행대로, 스펙 파일이 없으면 Step 2에서 폴더를 준비한 뒤 Step 2.5·Step 3을 진행하고, 스펙만 있고 `spec-decisions.md`가 없으면 헤더를 복구한 뒤 Step 4로 간다 |
   | 등록돼 있고 `splitFrom`이 비어 있거나 다른 이름 | 분할과 무관한 같은 이름의 토픽이다. 충돌한 이름을 보여 주고, 부모의 어느 것도 지우지 않고 멈춘다 |
   | 등록돼 있지 않고 `docs/topics/<s>/`·`docs/_local/topics/<s>/` 둘 다 없음 | 위 **소유권**의 명령으로 등록한 뒤 `/flow-spec <s>`를 실행한다 |
   | 등록돼 있지 않은데 두 폴더 중 하나라도 있음 | 다른 작업이 만든 폴더다. 충돌한 경로를 보여 주고, 아무것도 등록하거나 지우지 않고 멈춘다 |

   각 하위 토픽의 범위는 `split-plan.md`의 그 이름 줄을 쓴다. `/flow-spec <s>`의 초안 작성(Step 3)은 이 범위와 부모 스펙을 입력으로 받는다. 범위가 필요한 것은 아직 생성 완료가 아닌 하위 토픽뿐이다. 그런 하위 토픽의 줄이 `split-plan.md`에 없거나 파일 자체가 없으면(로컬 폴더를 지운 경우 등), 빠진 이름을 보여 주고 아무것도 등록하거나 지우지 않고 멈춘다. 모든 하위 토픽이 생성 완료면 `split-plan.md`를 읽지 않고 2단계로 간다. 그래서 3단계에서 `localDir`을 지운 뒤 등록을 지우기 전에 끊겨도, 다음 실행은 1단계에서 모두 생성 완료로 판정하고 남은 정리를 이어 간다. 사용자가 범위를 복원하거나 부모의 `splitTopics`를 비운 뒤 다시 실행한다. 부모 스펙은 3단계까지 지워지지 않는다. 부모 스펙에 `**Issue**: #<n>` 줄이 있으면 지금처럼 `(partial)`을 붙인다. `/flow-spec <s>`는 초안 저장 뒤 자기 리뷰 루프까지 진행할 수 있다. 그 실행이 어떤 이유로 끝나든(확정, 멈춤) 부모는 다음 하위 토픽으로 넘어간다.

2. 모든 하위 토픽이 첫 행(생성 완료)에 해당하면 3단계로 간다. 아니면 남은 하위 토픽을 보여 주고 멈춘다. 다음 `/flow-spec <부모>`가 1단계부터 다시 판정한다.
3. 부모 폴더를 정리한다. 직전에 **커밋 이력 확인**을 다시 한다(확인 실패면 위 규칙대로 멈춘다).
   - 커밋된 적 없음: 먼저 `git diff --cached --name-only -- 'docs/topics/<topic>/'`를 실행한다. exit 0이 아니거나 출력이 있으면(부모 경로에 스테이징된 변경이 남음, 예: 확정 커밋이 `git add` 뒤에 실패한 경우) 그 경로를 보여 주고 아무것도 지우지 않고 멈춘다. 사용자가 인덱스를 정리한 뒤 다시 실행하면 이 단계부터 이어 간다. 출력이 비어 있으면 부모의 `docs/topics/<topic>/`와 `localDir`을 지운다(없으면 건너뛴다). 그다음 `remove-topic`으로 부모 등록을 지운다. 등록을 마지막에 지우므로, 폴더를 지운 뒤 끊겨도 다음 실행이 Step 1 첫 행으로 이 단계에 다시 온다. 폐기 커밋은 만들지 않는다.
   - 커밋된 적 있음(분할 검사 뒤에 다른 경로로 커밋된 경우): 작업 트리에서 지우지 않고 아래 **Retire the parent**를 실행한다. 이 절차가 기준 브랜치에 삭제 커밋을 만들고 `remove-topic`까지 한다.

**Retire the parent**: 지금 Step 7 안에 있는 절차를 내용은 그대로 두고 독립 절차로 옮긴다. 이 절차를 부르는 곳은 두 곳이다. 하나는 Step 1의 `spec:confirmed` 행 (3) 경우, 다른 하나는 위 3단계의 "커밋된 적 있음"이다.

- 지금의 Step 7(확정 뒤 분할 권고)은 없앤다. 확정 뒤에는 분할을 묻지 않는다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 리뷰 완료 판정 | `reviewReport` 필드와 그 파일의 존재 | 보고서 파일명 타임스탬프의 시간대가 정해져 있지 않아(#121) 시각 비교로 회차를 판정할 수 없다. 스펙 리뷰의 `specReview`와 같은 방식이다 |
| 재개 지점 | 리뷰어 출력이 저장돼 있으면 Step 5를 건너뛰고 단계 완료 표식(`step6.done`·`step7.done`)에 따라 Step 6·7·8 중 한 곳부터, 아니면 Step 4부터(저장되지 않은 리뷰어만 호출) | 커밋 본문의 `- <key>` 줄만으로는 이슈의 심각도와 요약을 되살릴 수 없다(`.harness/contracts/review-report.md`는 이슈 목록을 먼저 만들고 커밋에서 키를 대조한다). 리뷰어 출력을 단계 결과로 저장해 두면 중단 전 이슈 목록이 그대로 복원된다(리서치 보고서 §1의 완료 단계 결과 저장) |
| 시작 기록 순서 | `review-run/` 삭제 → 시작 커밋 기록 → 완료 기록 비우기 → (첫 실행이면) 전이 | 첫 실행은 전이 전 어디서 끊겨도 `impl:in-progress`로 남아 처음부터 다시 한다. 재리뷰는 완료 기록을 비우기 전에 끊기면 이전 보고서가 유효한 채 남고, 비운 뒤에는 이번 회차의 시작 커밋이 이미 기록돼 있다. 삭제를 기록보다 먼저 하므로 같은 커밋으로 재리뷰해도 이전 출력과 결정이 남지 않는다 |
| 완료 기록 순서 | 보고서 파일을 쓴 뒤 `reviewReport` 기록 | 어느 지점에서 끊겨도 완료로 잘못 보이지 않는다 |
| 저장 출력의 회차 판정 | 회차 폴더 이름을 `reviewStartSha`로 하고, `reviewStartSha`를 쓰기 직전마다 `review-run/`을 통째로 지운다 | 같은 커밋이 두 회차의 시작 커밋이 될 수 있다(HEAD가 그대로인 재리뷰, 이전 회차와 같은 merge-base). 쓰기 전에 지우면 회차 폴더는 지금 값을 기록한 뒤에만 생겨, 폴더 이름 비교만으로 회차를 판정할 수 있다 |
| Step 6 재검토의 재개 | 완료 표식(`step6.done`)이 없으면 재검토를 다시 한다 | 수정 커밋과 재검토 완료 사이를 구별하는 기록을 따로 두지 않는다. 재검토는 읽기 전용이라 다시 해도 결과가 바뀌지 않고, 표식 하나로 단계 경계가 정해진다 |
| adversarial 결과 기록 | 상태·사유를 `adversarial-result.md`에 남기고, 결과 파일이 있을 때만 재사용한다. `skipped`도 재사용한다 | 출력 파일만 보면 비정상 종료의 일부 stdout을 성공 출력으로 오인할 수 있다. 결과 파일을 출력 뒤에 쓰면 그 파일의 존재가 호출 완료를 뜻한다. 건너뜀을 다시 평가하면 재개 때 판정이 바뀔 수 있다 |
| 회차 파일 저장 | 임시 이름에 다 쓴 뒤 최종 이름으로 옮기고, 최종 이름의 파일만 재개 입력으로 쓴다 | 같은 파일 시스템 안의 이름 바꾸기는 원자적이라, 최종 이름의 존재가 "끝까지 쓰였음"을 뜻한다. 파일 내용에 끝 표식을 넣어 검사하는 것보다 판정이 단순하다 |
| 하위 토픽 범위 보존 | `splitTopics` 기록 전에 부모 `localDir`의 `split-plan.md`에 이름별 범위를 남긴다 | 이름만 남기면 재개 때 범위를 부모 스펙에서 다시 정리해야 하고, 그 결과가 승인 때 보여 준 범위와 같다는 보장이 없다. 부모 `localDir`은 분할 정리의 마지막 단계에서 지워지므로 그때까지 남는다 |
| 커밋 이력 확인 실패 | 상태를 바꾸지 않고 멈춘다 | 빈 출력만 보면 ref를 읽지 못한 실패가 "이력 없음"으로 분류돼, 커밋된 부모를 커밋 없이 지울 수 있다. 멈춘 자리는 재개 표가 다시 찾아온다 |
| 수정 결정의 복원 | `fixed`는 커밋 키에서, `wontfix`는 결정 즉시 회차 폴더의 `decisions.md`에 기록 | `fixed`는 이미 커밋이 원장이다. `wontfix`의 이유는 지금 세션에만 있어 끊기면 사라지므로, 결정 시점에 남겨야 Step 8이 같은 판정을 낸다 |
| 이전 완료 기록 무효화 | `dev-context.js`가 목표 `phase`가 `spec`·`plan`·`impl`인 `update-state`·`force-state` 전이에서 `reviewStartSha`와 `reviewReport`를 비운다 | `review:in-progress`로 들어오는 전이는 스킬 말고 사용자 명령으로도 일어날 수 있다. 스킬마다 정리하는 대신 상태 관리자 한 곳에서 비우면, 구현으로 돌아갔다 온 토픽이 이전 보고서로 `/flow-docs`를 통과하지 못한다 |
| 완료 기록 파일 없음 | `/flow-review`가 기록을 비우고 재개한다 | 사용자가 로컬 폴더를 지운 경우 등이다. 저장된 리뷰어 출력도 같은 폴더에 있었으므로 재개는 Step 4부터가 된다 |
| 완료 뒤 재실행 | 재리뷰 여부를 묻는다 | 수정 뒤 다시 보고 싶을 때 쓸 길을 두면서, 실수로 부른 실행이 리뷰를 다시 돌리지 않게 한다 |
| 이전 토픽의 시작 커밋 | `reviewStartSha`가 없으면 기준 브랜치와의 merge-base | Story 커밋 본문에는 `- <key>` 줄이 없어 범위가 넓어져도 `fixed` 판정이 바뀌지 않는다 |
| `reviewStartSha` 형식 | 40자리 소문자 hex | `git rev-parse HEAD` 출력과 같다. 다른 값이 들어가 `git log <sha>..HEAD`의 인자가 되는 것을 막는다 |
| 분할 검사 시점 | 새 회차 시작 때, 이 토픽의 spec-review 보고서가 없을 때 | 첫 리뷰 전에 묻는다. 질문 도중 끊겨도 보고서가 아직 없으므로 다시 묻는다 |
| 분할된 부모 정리 | 커밋 없이 두 폴더와 등록을 지운다 | 확정 전 초안은 기준 브랜치에 커밋되지 않는다 |
| 분할 도중 중단 | 승인 때 부모의 `splitTopics`에 하위 토픽 목록을 먼저 기록하고, 재진입하면 Step 1의 첫 행에서 다시 묻지 않고 분할 재개로 간다 | 같은 질문을 다시 받으면 이름이 다른 중복 하위 토픽이 생길 수 있다. 재개 판정을 Step 1에 두어야 부모 스펙 파일을 지운 뒤 끊긴 경우에도 초안 작성(Step 3)으로 빠지지 않는다 |
| 하위 토픽 인정 기준 | 등록돼 있고 `splitFrom`이 부모 이름인 토픽만 분할로 만든 하위 토픽으로 센다. 등록과 `splitFrom` 기록은 `register-topic --split-from` 한 번의 쓰기로 한다 | 이름만 보면 승인 전부터 있던 같은 이름의 토픽을 생성 완료로 세고 부모 초안을 지울 수 있다. 두 번에 나눠 쓰면 그 사이의 중단이 충돌로 보인다 |
| 하위 토픽 소유권 확인 시점 | 파일을 쓰기 전에 `register-topic --split-from`으로 등록한다 | 등록이 먼저면 이 분할이 만든 폴더는 항상 등록돼 있어, 등록되지 않은 같은 이름의 폴더를 다른 작업의 것으로 확정할 수 있다 |
| 하위 토픽 생성 완료 | 등록돼 있고 `splitFrom`이 부모이며 `spec.md`와 `spec-decisions.md`가 모두 있을 때 | 초안이 있으면 부모 스펙 없이도 하위 토픽이 스스로 이어 갈 수 있다. 확정까지 기다리면 부모 정리가 하위 토픽의 리뷰 회차만큼 늦어진다 |
| 재분할 | 분할로 만든 하위 토픽(`splitFrom` 있음)은 분할 검사를 하지 않는다 | 하위 토픽이 다시 분할되면 부모가 기다리는 이름이 사라져 생성 완료를 판정할 수 없다. 더 나눌 필요가 있으면 새 토픽으로 시작한다 |
| 커밋 없는 부모 삭제의 전제 | 분할 검사 때와 정리 직전에 기준 브랜치와 `HEAD`에서 부모 폴더의 커밋 이력이 없는지 확인하고, 이력이 있으면 삭제 커밋을 만드는 **Retire the parent**로 보낸다 | 보고서가 없다는 사실만으로는 커밋된 적 없음을 보장하지 못한다(`force-state`로 되돌린 확정 토픽 등). 커밋된 부모를 작업 트리에서만 지우면 기준 브랜치에 문서가 남는다 |
| 이름 충돌 | 후보에서 기존 이름을 빼고, 승인 직전에 다시 확인해 충돌하면 기록 없이 멈춘다. 분할 재개 중 충돌하면 부모를 지우지 않고 멈춘다 | 다른 토픽을 덮어쓰거나 부모 초안을 잃지 않는다 |
| 이전 토픽의 완료 기록 | 이 변경 전에 보고서를 쓴 `review:in-progress` 토픽도 `/flow-review`를 한 번 더 실행해야 `/flow-docs`에 들어간다. `/flow-docs`가 멈출 때 안내 문구에 이 사정을 적는다 | 해당 토픽이 드물고, 일회성 등록 경로를 두면 "어느 보고서가 이번 리뷰인가"를 판정하는 규칙을 따로 유지해야 한다 |
| 리뷰 회차 세기 | 이 토픽에서 다루지 않는다 | #72의 "상한을 사람 확인 지점으로 바꾸고 회차를 보고서에서 센다" 처방과 같은 변경이라 그 실험에서 다룬다 |

## 5. Non-goals

- 자동 리뷰 루프의 회차를 보고서 파일에서 세는 일(#62 제안 4) — #72.
- 이미 확정된 부모를 폐기하는 기존 절차와, 그 절차가 로컬 폴더를 남기는 문제 — #117.
- `/flow-verify`의 관문과 검증 기록 — #64.
- 리뷰 보고서 타임스탬프의 시간대 통일 — #121.
- `/flow-review` Step 5~7의 리뷰어 구성, 수정 규칙, adversarial 조건의 변경(출력 저장만 더한다).
- 리뷰 뒤 코드 변경 감지: 완료 기록 뒤 코드 커밋이 생겼는지 판정해 재리뷰를 요구하는 일. `/flow-verify` 기록과 함께 #64에서 다룬다.

## 6. Open Questions

없음. 초안 작성 중 나온 두 질문(분할 도중 중단, 이전 토픽의 완료 기록)은 4절 Decisions에 결정으로 옮겼다.

## 7. Related Documents

- Issue #62 — 원 이슈
- `docs/research/research-review-resume-gates-20261216134053.md` — 재진입·재개 설계 리서치
- `src/.claude/skills/flow-review/SKILL.md`, `src/.claude/skills/flow-docs/SKILL.md`, `src/.claude/skills/flow-spec/SKILL.md`
- `src/.harness/scripts/dev-context.js` — 토픽 필드 표(`TOPIC_FIELDS`)
- `.harness/contracts/review-report.md` — Resolution Algorithm
- #72 리뷰 루프 실험, #117 분할 부모 로컬 폴더, #121 타임스탬프 시간대, #64 검증 관문
