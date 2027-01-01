## REVIEW_TOPIC_NOT_REGISTERED

```text
토픽 {topic}이(가) dev-context.json에 등록되어 있지 않아 계획을 리뷰하지 않았습니다. (준 경로: `{explicit_path}`)
보고서와 상태는 쓰지 않았습니다. 경로를 확인하거나, 토픽이 등록된 체크아웃에서 리뷰를 실행하세요.
```

## REVIEW_PLAN_PATH_MISMATCH

```text
준 계획 경로가 토픽 {topic}에 등록된 경로와 달라 계획을 리뷰하지 않았습니다. (준 경로: `{explicit_path}`, 등록된 경로: `{registered_path}`)
보고서와 상태는 쓰지 않았습니다. 준 경로와 토픽에 등록된 계획을 확인한 뒤 리뷰를 다시 실행하세요.
```

## REVIEW_NO_LOCAL_DIR

```text
토픽 {topic}에 로컬 폴더(localDir)가 없어 계획 리뷰 보고서를 쓰지 않았습니다.
node .harness/scripts/dev-context.js migrate-layout으로 새 구조로 옮긴 뒤 계획 리뷰를 다시 실행하세요.
```

## REVIEW_STATE_CONFIRMED

```text
토픽 {topic}의 현재 상태는 plan:confirmed입니다. 계획이 이미 확정되어 리뷰하지 않았습니다.
보고서와 상태는 쓰지 않았습니다.
다시 리뷰하려면 아래 두 명령을 순서대로 실행하세요. 두 번째 명령은 첫 명령이 성공한 뒤에만 실행하세요.
node .harness/scripts/dev-context.js set-field --topic={topic} --field=reviewBaseline --value={baseline}
node .harness/scripts/dev-context.js force-state --topic={topic} --phase=plan --status=reviewing
첫 명령을 빠뜨리면 이전 READY 보고서가 다시 선택되어, 다시 리뷰하지 않고도 계획이 확정될 수 있습니다.
worktree에서 이미 구현 중인 토픽이면 실행하지 마세요. 상태는 체크아웃마다 따로 있어 여기서는 plan:confirmed로 보일 수 있습니다.
```

## REVIEW_STATE_READY

```text
토픽 {topic}의 현재 상태는 plan:ready입니다. 열린 리뷰 회차가 없어 계획을 리뷰하지 않았습니다.
보고서와 상태는 쓰지 않았습니다.
다음 명령으로 리뷰 회차를 여세요: /flow-plan {topic}
```

## REVIEW_STATE_STARTED

```text
토픽 {topic}의 현재 상태는 {state}입니다. 구현이 시작되어 계획을 다시 리뷰할 수 없습니다.
보고서와 상태는 쓰지 않았습니다.
```

## REVIEW_STATE_OTHER

```text
토픽 {topic}의 현재 상태는 {state}입니다. 이 상태에서는 계획을 리뷰할 수 없습니다.
보고서와 상태는 쓰지 않았습니다.
다음 명령으로 진행하세요: /flow-plan {topic}
```

## REVIEW_RESULT_NOT_RECORDED

```text
토픽 {topic}의 판정은 {decision}이지만 기록하지 않았습니다. 리뷰하는 동안 상태가 plan:reviewing이 아니게 됐거나 상태를 읽지 못했습니다. (현재 상태: {state})
보고서, planReview, 상태를 쓰지 않았습니다.
```
