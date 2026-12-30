## NO_TOPIC

```text
PR을 생성할 토픽이 없습니다.
```

## REENTRY_Q

```text
이미 PR이 생성되어 있습니다 (pr:created). PR 제목과 body를 업데이트하시겠습니까?
```

## REENTRY_HEADER

```text
PR 업데이트
```

## REENTRY_UPDATE_LABEL

```text
업데이트
```

## REENTRY_UPDATE_DESC

```text
기존 PR의 제목과 body를 다시 씁니다.
```

## REENTRY_STOP_LABEL

```text
중단
```

## REENTRY_STOP_DESC

```text
PR을 그대로 둡니다.
```

## GATE_FAILED

```text
/flow-pr를 실행할 수 없습니다.
현재 상태: {phase}:{status}
docs:generated 상태여야 합니다.
먼저 /flow-docs를 실행하세요.
```

## DIRTY_TREE

```text
⚠ 커밋되지 않은 변경사항이 있습니다.
git status를 확인하고 모든 변경사항을 commit한 후 다시 실행하세요.

삭제된 파일이 unstaged 상태인 경우:
  1. git status 로 삭제된 파일 목록 확인
  2. git rm <path>  또는  git add -u  로 삭제를 stage
  3. git commit -m "chore: remove {file_name}"
  4. /flow-pr 재실행

(세션 시작 전부터 존재하던 미커밋 파일 삭제도 동일한 방법으로 처리합니다.)
```

## BRANCH_PATTERN_Q

```text
⚠ 현재 브랜치 '{branch}'가 허용 패턴 '{pattern}'에 맞지 않습니다. 계속하시겠습니까?
```

## BRANCH_PATTERN_HEADER

```text
브랜치 이름
```

## BRANCH_PATTERN_STOP_LABEL

```text
중단
```

## BRANCH_PATTERN_STOP_DESC

```text
PR을 만들지 않습니다. 브랜치 이름을 먼저 고칩니다.
```

## BRANCH_PATTERN_CONTINUE_LABEL

```text
계속
```

## BRANCH_PATTERN_CONTINUE_DESC

```text
이 브랜치로 PR을 만듭니다.
```

## TITLE_Q

```text
이 PR 제목으로 진행하시겠습니까? {draft_title} — 바꾸려면 기타 답변에 새 제목을 입력하세요.
```

## TITLE_HEADER

```text
PR 제목
```

## TITLE_USE_LABEL

```text
이 제목 사용
```

## TITLE_USE_DESC

```text
{draft_title}
```

## TITLE_STOP_LABEL

```text
중단
```

## TITLE_STOP_DESC

```text
PR을 만들거나 바꾸지 않습니다.
```

## BODY_DRAFT

```text
PR body 초안:
---
{body}
---
```

## BODY_Q

```text
위에 표시한 PR body 초안으로 진행하시겠습니까? 내용을 덧붙이려면 기타 답변에 입력하세요.
```

## BODY_HEADER

```text
PR body
```

## BODY_USE_LABEL

```text
이 body 사용
```

## BODY_USE_DESC

```text
초안 그대로 PR을 만들거나 갱신합니다.
```

## BODY_EDIT_LABEL

```text
직접 수정
```

## BODY_EDIT_DESC

```text
진행하기 전에 초안을 고칩니다.
```

## BODY_STOP_LABEL

```text
중단
```

## BODY_STOP_DESC

```text
PR을 만들거나 바꾸지 않습니다.
```

## PR_CREATED

```text
PR이 생성되었습니다: {pr_url}
```

## PR_DONE

```text
완료되었습니다.
  PR:    {pr_url}
  상태:  pr:created

다음: PR이 병합되면 /flow-done 으로 로컬 토픽 폴더를 지우고 토픽을 제거하세요.
PR 수정이 필요하면 /flow-pr 을 다시 실행하세요 (docs:generated로 복귀 후 재push).
```

## BASE_NOT_CONFIGURED

```text
기준 브랜치가 설정되지 않았습니다. /flow-setup git으로 config.git.baseBranch를 설정한 뒤 다시 실행하세요.
```
