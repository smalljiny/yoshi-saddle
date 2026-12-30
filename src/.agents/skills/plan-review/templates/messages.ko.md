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
