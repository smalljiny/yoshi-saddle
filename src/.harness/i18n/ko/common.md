## INVALID_TOPIC_NAME

```text
유효하지 않은 토픽 이름입니다. 영문자, 숫자, 하이픈, 언더스코어만 허용됩니다.
```

## COMMAND_FAILED

```text
명령이 실패했습니다: {command}
{error}
```

## TOPIC_DOC_COMMIT_PROBLEM

```text
  - {code}: {detail}
```

## TOPIC_DOC_COMMIT_NONE

```text
새 커밋 없음(이미 커밋됨)
```

## TOPIC_DOC_PUSH_DONE

```text
push 완료
```

## TOPIC_DOC_PUSH_UP_TO_DATE

```text
이미 원격에 있음
```

## TOPIC_DOC_FAST_FORWARDED

```text
원격 커밋 {count}개를 당겨 로컬 {base_branch} 브랜치를 앞으로 옮겼습니다(fast-forward).
```

## TOPIC_DOC_FETCH_FAILED

```text
원격에서 {base_branch}를 가져오지 못해 커밋하지 않았습니다.
네트워크, 원격 주소와 접근 권한, 원격에 {base_branch}가 있는지 확인한 뒤 {rerun_command}을 다시 실행하세요.
```

## TOPIC_DOC_FAST_FORWARD_FAILED

```text
{base_branch}를 원격 커밋에 맞추지 못해 토픽 문서를 커밋하지 않았습니다.
위 오류가 로컬 파일을 덮어쓴다는 내용이면 오류에 나온 파일만 옮기거나 따로 보관하세요(예: git stash push -- <파일>). 토픽 문서는 함께 치우지 마세요. 그 밖의 오류이면 원인을 해결하세요.
그다음 {rerun_command}을 다시 실행하세요. 겹친 변경을 {base_branch}에 커밋하면 이력이 갈라져 다음 실행도 멈춥니다.
```

## TOPIC_DOC_REMOTE_TOPIC_CHANGED

```text
원격 {base_branch}에서 토픽 {topic}의 폴더가 바뀌어 커밋하지 않았습니다.
원격의 변경을 확인하고, 원격 커밋을 로컬 {base_branch}에 직접 반영하면서(예: pull) 토픽 문서를 맞춘 뒤 {rerun_command}을 다시 실행하세요. 파일만 고치면 다시 멈춥니다.
```
