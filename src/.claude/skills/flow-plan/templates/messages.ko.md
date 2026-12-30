## TOPIC_NOT_IN_BACKLOG

```text
'{topic}'에는 플랜할 확정 스펙이 없습니다(토픽이 등록되지 않았거나 docs/topics/{topic}/spec.md가 없음).
먼저 /flow-spec {topic}으로 스펙을 작성하세요.
```

## NO_BACKLOG_TOPIC

```text
스펙이 확정된 플랜 대상 토픽이 없습니다. 먼저 /flow-spec <topic>을 실행하세요.
```

## BACKLOG_LIST_TITLE

```text
스펙이 확정된 토픽 목록:
```

## BACKLOG_LIST_ITEM

```text
  {number}. {topic}
```

## TOPIC_SELECT_Q

```text
어느 토픽을 플랜할까요? 선택지에 없는 토픽은 기타 답변에 목록 번호를 입력하세요.
```

## TOPIC_SELECT_HEADER

```text
토픽 선택
```

## GATE_FAILED

```text
플랜을 수립할 수 없습니다.
현재 상태: {phase}:{status}
spec:confirmed 상태여야 합니다.
먼저 /flow-spec {topic}을 실행하여 스펙 리뷰를 통과하세요.
```

## TOPIC_SWITCH_Q

```text
현재 작업 중인 토픽은 {current_topic}입니다. {topic}으로 전환하시겠습니까?
```

## TOPIC_SWITCH_HEADER

```text
토픽 전환
```

## TOPIC_SWITCH_SWITCH_LABEL

```text
전환
```

## TOPIC_SWITCH_SWITCH_DESC

```text
{topic}을 현재 토픽으로 바꾸고 계획을 작성합니다.
```

## TOPIC_SWITCH_KEEP_LABEL

```text
전환 안 함
```

## TOPIC_SWITCH_KEEP_DESC

```text
{current_topic}을 유지하고 중단합니다.
```

## SWITCH_DECLINED

```text
plan-review는 current_topic 기준으로 spec을 해석합니다.
{topic}을 plan-review하려면 먼저 current_topic을 전환해야 합니다:
  /flow-topic switch {topic}
전환 후 다시 /flow-plan을 실행하세요.
```

## PLAN_WRITTEN

```text
구현 계획이 작성되었습니다: docs/topics/{topic}/implementation-plan.md

plan-review를 실행하세요:
  {manual_command}

리뷰 완료 후 plan-review-*.md 파일이 생성되면 다시 /flow-plan을 실행하세요.
```

## PLAN_WRITTEN_NO_COMMAND

```text
구현 계획이 작성되었습니다: docs/topics/{topic}/implementation-plan.md
```

## AUTO_REVIEW_MAX

```text
Auto-review Stopped at attempt 3. Maximum attempts reached.
수동으로 진행하세요:
  {manual_command}
```

## AUTO_REVIEW_MAX_NO_COMMAND

```text
Auto-review Stopped at attempt 3. Maximum attempts reached.
새 리뷰 회차가 열려 있습니다. 다시 /flow-plan을 실행하면 이 회차를 리뷰합니다.
```

## PLAN_CONFIRMED_READY

```text
`/flow-impl`을 시작할 수 있습니다.
```

## PLAN_REENTRY_MISMATCH

```text
토픽 상태와 선택된 plan-review 보고서가 맞지 않아 플랜 흐름을 멈췄습니다.
  상태: {state}
  보고서: {report}
토픽 상태와 planReview 필드를 확인한 뒤 /flow-plan을 다시 실행하세요.
```

## REPORT_NO_DECISION

```text
선택된 리뷰 보고서에서 판정을 읽을 수 없습니다: {report}
보고서의 `- Decision:` 줄을 확인한 뒤 /flow-plan을 다시 실행하세요.
```

## REPORT_NONE

```text
(없음)
```

## LOCAL_DIR_MISSING

```text
토픽 {topic}에 로컬 폴더(localDir)가 없습니다. 아직 옛 폴더 구조를 쓰고 있습니다.
node .harness/scripts/dev-context.js migrate-layout으로 새 구조로 옮긴 뒤 /flow-plan {topic}을 다시 실행하세요.
```

## PLAN_COMMITTED

```text
구현 계획을 기준 브랜치에 커밋했습니다: {sha} ({push_state})
```

## PLAN_COMMIT_FAILED

```text
{topic}의 계획은 확정되었지만 implementation-plan.md가 아직 기준 브랜치에 커밋·push되지 않았습니다.
확정 상태는 그대로 둡니다. 아래 문제를 해결한 뒤 /flow-plan {topic}을 다시 실행하면 남은 단계부터 이어 갑니다.
```

## PLAN_COMMIT_BRANCH_MISMATCH

```text
토픽 문서는 기준 브랜치 {base_branch}를 체크아웃한 곳에서 커밋하는데, 이 체크아웃은 다른 브랜치에 있습니다.
{base_branch}가 체크아웃된 곳(보통 주 체크아웃)에서 /flow-plan {topic}을 다시 실행하세요. 다른 worktree가 {base_branch}를 쓰고 있지 않으면 여기서 체크아웃해도 됩니다.
```

## PLAN_COMMIT_PUSH_REJECTED

```text
원격 기준 브랜치가 이 체크아웃보다 앞서 있습니다. rebase는 하지 않았습니다.
{base_branch}를 직접 최신으로 맞춘 뒤(예: rebase로 pull) /flow-plan {topic}을 다시 실행해 push하세요.
```

## SPEC_NOT_COMMITTED

```text
{topic}의 스펙은 확정되었지만 아직 기준 브랜치에 커밋·push되지 않아 플랜을 멈췄습니다.
상태는 바꾸지 않았습니다. 아래 문제를 해결한 뒤 /flow-plan {topic}을 다시 실행하세요.
```
