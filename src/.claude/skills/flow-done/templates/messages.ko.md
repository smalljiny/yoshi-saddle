## NO_TOPIC

```text
완료할 토픽이 없습니다.
현재 작업 중인 토픽이 없습니다.
```

## GATE_FAILED

```text
완료 처리를 실행할 수 없습니다.
현재 상태: {phase}:{status}
pr:created 상태여야 합니다.

워크플로우 순서:
  /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

## DONE_TITLE

```text
완료되었습니다: {topic}
```

## DONE_CURRENT

```text
  현재 주제: {next_topic}
```

## NONE_VALUE

```text
없음
```

## NEXT_TOPIC_SWITCHED

```text
  다음 토픽으로 전환되었습니다: {next_topic}
  계속하려면: /flow-impl
```

## ALL_DONE

```text
  모든 토픽이 완료되었습니다.
  새 작업을 시작하려면: /flow-spec <topic>
```

## LOCAL_DIR_REMOVED

```text
로컬 토픽 폴더를 지웠습니다: {local_dir}/
```

## LOCAL_DIR_ABSENT

```text
로컬 토픽 폴더가 이미 없습니다: {local_dir}/
```

## LOCAL_DIR_UNEXPECTED

```text
토픽의 로컬 폴더(localDir) 값이 기대 값({expected})과 다르므로({local_dir}) 아무것도 지우지 않았고 토픽도 제거하지 않았습니다.
옛 폴더 구조를 쓰는 토픽이면 node .harness/scripts/dev-context.js migrate-layout으로 옮긴 뒤 /flow-done을 다시 실행하세요.
```

## TRACKED_DIR_LEFT

```text
경고: 추적 토픽 폴더 {tracked_dir}/가 아직 있습니다. /flow-done은 이 폴더를 지우지 않습니다. 확인한 뒤 커밋으로 지우세요.
```

## DONE_LOCAL_DIR

```text
  로컬 폴더:  {local_dir}/
```
