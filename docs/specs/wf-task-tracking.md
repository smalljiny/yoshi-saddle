# wf-task-tracking 스킬

> 3개 implementation 에이전트(tdd-specialist·refactor-cleaner·prompt-engineer)가 Story 안의 Task 진행을 Claude Task 도구로 표시하는 패턴이다. Task 완료 판정은 Task 도구가 아니라 완료 보고서의 `tasks`로 한다.

## Overview

`wf-task-tracking`은 implementation 에이전트가 Story 안의 Task 단위 진행을 `TaskUpdate`로 보여 줄 때 따르는 패턴을 정의한다. 3개 에이전트의 frontmatter `tools`에 `TaskCreate, TaskUpdate`가 등록되어 있다. 각 에이전트 본문의 표준 위임 줄(`Load .claude/skills/wf-task-tracking/SKILL.md and follow its process.`)이 이 스킬을 로드한다.

Task 도구는 진행 표시용이다. Task 도구가 노출되지 않은 세션이나 호출이 실패한 경우에도 Story 진행에는 영향이 없다. Task 완료 판정과 계획 문서의 Task 체크박스는 완료 보고서(`.harness/contracts/completion-report.md`)의 `tasks`를 따른다. 상세는 [story-completion-check.md](story-completion-check.md)에 있다.

책임 경계는 다음과 같다.

- `TaskCreate`(Story 시작 시 일괄 생성)는 `/flow-impl`이 한다. 이 스킬을 따르는 에이전트는 `TaskCreate`를 호출하지 않는다.
- 계획 문서의 Story·Task·기준 체크박스와 Done 줄은 `/flow-impl` Step 9가 한 번의 Edit으로 갱신한다.
- `dev-context.json` 영속화는 `/flow-impl`이 한다.
- Story 단위 Task 도구 entry는 만들지 않는다. Task 도구는 Story 안의 Task(`T<storyN>.<taskM>`) 단위에만 쓴다.

## Structure / Schema

```
.claude/skills/wf-task-tracking/
  SKILL.md                    스킬 정의

.claude/agents/
  tdd-specialist.md           tools: TaskCreate, TaskUpdate + 위임 줄 + 완료 보고서 작성
  refactor-cleaner.md         동일
  prompt-engineer.md          동일
```

| 주체 | 책임 |
|------|------|
| `/flow-impl` (Step 4) | 현재 Story의 모든 Task에 `TaskCreate(pending)`를 일괄 호출한다. 실패는 경고 없이 무시한다 |
| 3개 implementation 에이전트 | 각 Task 시작 시 `TaskUpdate(in_progress)`, 완료 시 `TaskUpdate(completed)`를 호출한다. 작업 끝에 완료 보고서의 `tasks`에 Task별 `done`·`evidence`를 쓴다 |
| `/flow-impl` (Step 9) | 보고서 `tasks`에서 `done: true`인 Task 줄을 계획 문서에서 `[x]`로 바꾼다. 이 Edit 직후 `TaskUpdate(completed)`를 호출하고 실패는 무시한다 |
| `wf-task-tracking` 스킬 | 에이전트가 따르는 패턴 (activeForm 파생 규칙, 실패 처리 포함) |
| `code-reviewer` 에이전트 | 관여하지 않는다 |

## Behavior

### TaskUpdate 시점

에이전트는 Story의 `**Tasks**:` 목록에 있는 각 Task에 대해 두 시점에 `TaskUpdate`를 호출한다.

| 트리거 | 호출 |
|--------|------|
| Task 작업 시작 직전 | `TaskUpdate(taskId=T<storyN>.<taskM>, status='in_progress', activeForm=<derived>)` |
| Task 작업 완료 직후 (verification 통과 시) | `TaskUpdate(taskId=T<storyN>.<taskM>, status='completed')` |

Task ID는 계획의 `- [ ] T<storyN>.<taskM> — <subject>` 줄에 있다. 에이전트는 계획 문서 체크박스를 직접 Edit하지 않는다.

### TaskCreate 책임

에이전트는 `TaskCreate`를 호출하지 않는다. 에이전트가 제어권을 넘겨받을 때는 `/flow-impl`이 Step 4에서 만든 `T<storyN>.<taskM>` entries가 이미 있다. 시작하려는 Task의 entry가 없으면, 만들지 않고 그대로 Task를 진행한다. 완료 보고서에는 평소대로 그 Task를 기록한다.

### activeForm 자동 파생

`TaskCreate`와 `TaskUpdate`의 `activeForm` 필드는 Task subject에서 결정론적으로 파생한다.

| Subject 형태 | activeForm 형태 | 예시 |
|--------------|-----------------|------|
| 한국어 종결형 (`X한다`, `X 추가`, `X 변경`) | `X 중` | `버전 필드 업데이트한다` → `버전 필드 업데이트 중` |
| 한국어 명사형 (`X 추가`, `X 검증`) | `X 중` | `엣지 케이스 검증` → `엣지 케이스 검증 중` |
| 영문 명령형 (`Update X`, `Add Y`) | gerund형 (`Updating X`, `Adding Y`) | `Update version field` → `Updating version field` |
| 영문 명사구 (`Test for X`) | `Testing X` 또는 `<noun> in progress` | `Migration test for currentTask` → `Testing migration for currentTask` |

위 패턴에 맞지 않는 subject는 한국어이면 ` 중`을 붙이고, 영문이면 선두 동사를 `-ing` 형으로 바꾼다.

### 실패 처리

| 실패 유형 | 처리 |
|----------|------|
| `TaskUpdate` 호출 실패 (도구 미노출·권한 오류 등) | 에러를 무시하고 본 작업을 계속한다. Task 완료는 완료 보고서의 `tasks`로 판정한다 |
| 에이전트 작업 자체 실패 (테스트 실패·구현 오류) | 완료 보고서에 `result: failed`와 `failureReason`을 쓰고 호출자에게 실패를 보고한다. 해당 Task의 도구 상태는 `in_progress`로 둔다 |
| 계획 문서에 맞는 `- [ ]` 줄이 없음 | `TaskUpdate`는 정상 호출한다. 체크박스 갱신은 `/flow-impl` Step 9가 보고서로 한다 |

### 완료 판정

Task 완료는 완료 보고서 `tasks`의 `done` 값으로 판정한다. `/flow-impl` Step 5.5의 `verify`는 다음을 대조한다.

- 계획의 Task ID가 보고서에 빠졌는지(`task-missing`)
- 계획에 없는 ID가 있는지(`task-unknown`)
- `result: complete`인데 `done: false`인 Task가 있는지(`task-not-done`)

통과한 Story만 커밋에 도달한다.

## Constraints

- 에이전트는 `TaskCreate`를 호출하지 않는다. 누락 entry도 스스로 만들지 않는다.
- 에이전트는 계획 문서 체크박스를 직접 Edit하지 않는다.
- Task 도구 상태는 세션 단위이며 세션 간 복원을 지원하지 않는다. 영속 기록은 계획 문서 체크박스와 `story-reports/`의 완료 보고서다.
- Task 도구 entry 상태는 완료 판정에 쓰지 않는다. 미체크 Task를 묻는 게이트는 없다. 보고 누락은 보고서 대조가, 실제 미수행은 `task-not-done`이 잡는다.
- 이 스킬은 `dev-context.json`을 직접 읽거나 쓰지 않는다.
