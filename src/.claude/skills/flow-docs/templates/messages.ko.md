## NO_TOPIC

```text
참조 문서를 생성할 토픽이 없습니다.
```

## REENTRY_Q

```text
docs:generated 상태입니다. 다시 실행하시겠습니까?
```

## REENTRY_HEADER

```text
재실행
```

## REENTRY_RERUN_LABEL

```text
다시 실행
```

## REENTRY_RERUN_DESC

```text
참조 문서를 갱신하고 새 커밋을 만듭니다.
```

## REENTRY_STOP_LABEL

```text
중단
```

## REENTRY_STOP_DESC

```text
아무것도 바꾸지 않습니다.
```

## REVIEW_RECORD_REQUIRED

```text
리뷰 완료 기록을 쓸 수 없어 /flow-docs를 시작하지 않습니다 (조건 {condition}: {reason}).
기록된 값: {report_path}
/flow-review를 다시 실행한 뒤 /flow-docs를 실행하세요. 이 확인이 생기기 전에 리뷰 보고서를 쓴 토픽도 /flow-review를 한 번 더 실행하면 기록이 남습니다.
```

## REVIEW_REASON_EMPTY

```text
이번 회차의 리뷰 보고서가 기록되지 않았습니다
```

## REVIEW_REASON_FORMAT

```text
경로가 토픽 로컬 폴더의 review-report-<YYMMDDHHmmss>.md 형식이 아닙니다
```

## REVIEW_REASON_MISSING

```text
보고서 파일이 없습니다
```

## VERIFY_SKIP_Q

```text
⚠ /flow-verify가 통과되지 않았습니다. 계속하시겠습니까?
```

## VERIFY_SKIP_HEADER

```text
검증 미통과
```

## VERIFY_SKIP_STOP_LABEL

```text
중단
```

## VERIFY_SKIP_STOP_DESC

```text
/flow-verify를 먼저 실행한 뒤 /flow-docs를 다시 실행합니다.
```

## VERIFY_SKIP_CONTINUE_LABEL

```text
계속
```

## VERIFY_SKIP_CONTINUE_DESC

```text
검증 통과 없이 문서를 작성합니다.
```

## BASE_BRANCH_Q

```text
{base_branch} 기준 git diff 결과가 비어 있습니다. 어느 베이스 브랜치와 비교할까요? 다른 브랜치를 쓰려면 기타 답변에 이름을 입력하세요.
```

## BASE_BRANCH_HEADER

```text
베이스 브랜치
```

## BASE_BRANCH_KEEP_LABEL

```text
{base_branch} 유지
```

## BASE_BRANCH_KEEP_DESC

```text
변경된 파일 없이 이어 갑니다.
```

## BASE_BRANCH_STOP_LABEL

```text
중단
```

## BASE_BRANCH_STOP_DESC

```text
아무것도 바꾸지 않습니다.
```

## NO_CHANGES_Q

```text
⚠ 변경된 파일이 없습니다 (sourceFilter: {source_filter}). 계속하시겠습니까?
```

## NO_CHANGES_HEADER

```text
변경 없음
```

## NO_CHANGES_STOP_LABEL

```text
중단
```

## NO_CHANGES_STOP_DESC

```text
아무것도 바꾸지 않습니다.
```

## NO_CHANGES_CONTINUE_LABEL

```text
계속
```

## NO_CHANGES_CONTINUE_DESC

```text
변경 목록이 빈 상태로 스펙 대조를 진행합니다.
```

## DISCREPANCY_TITLE

```text
스펙-구현 불일치 항목:
```

## GOAL_CHANGE_MARK

```text
⚠ 구현 목표 변경
```

## GOAL_CHANGE_STOP

```text
⚠ 스펙 수정이 구현 목표를 변경합니다.
/flow-docs를 중단합니다. /flow-plan 또는 /flow-review부터 재검토하세요.
```

## SPEC_APPLY_Q

```text
표시한 불일치 항목을 spec.md에 반영하시겠습니까?
```

## SPEC_APPLY_HEADER

```text
스펙 반영
```

## SPEC_APPLY_APPLY_LABEL

```text
반영
```

## SPEC_APPLY_APPLY_DESC

```text
표시한 항목을 모두 고칩니다.
```

## SPEC_APPLY_SKIP_LABEL

```text
건너뛰기
```

## SPEC_APPLY_SKIP_DESC

```text
스펙을 그대로 두고 진행합니다.
```

## NO_DISCREPANCY

```text
스펙-구현 불일치 없음.
```

## CANDIDATES_TITLE

```text
업데이트 대상 후보:
```

## CANDIDATE_ITEM

```text
  {number}. {path} — {reason}
```

## CANDIDATE_NEW_ITEM

```text
  {number}. (신규 생성 필요) {name} — {reason}
```

## CANDIDATES_Q

```text
위 업데이트 후보대로 진행하시겠습니까? 목록을 바꾸려면 기타 답변에 `- 2`(제거), `+ docs/specs/qux.md`(추가) 또는 새 목록 전체를 입력하세요.
```

## CANDIDATES_HEADER

```text
업데이트 후보
```

## CANDIDATES_PROCEED_LABEL

```text
진행
```

## CANDIDATES_PROCEED_DESC

```text
목록의 문서를 갱신합니다.
```

## CANDIDATES_STOP_LABEL

```text
중단
```

## CANDIDATES_STOP_DESC

```text
문서를 쓰지 않습니다.
```

## NEW_FILE_Q

```text
신규 문서를 {suggested_name}.md로 저장하시겠습니까? 다른 이름을 쓰려면 기타 답변에 입력하세요.
```

## NEW_FILE_HEADER

```text
파일명
```

## NEW_FILE_SAVE_LABEL

```text
이 이름으로 저장
```

## NEW_FILE_SAVE_DESC

```text
docs/specs/{suggested_name}.md를 만듭니다.
```

## NEW_FILE_STOP_LABEL

```text
중단
```

## NEW_FILE_STOP_DESC

```text
문서를 쓰지 않습니다.
```

## FILE_EXISTS_Q

```text
docs/specs/{name}.md가 이미 존재합니다. 덮어쓰시겠습니까? 다른 이름을 쓰려면 기타 답변에 입력하세요.
```

## FILE_EXISTS_HEADER

```text
파일 중복
```

## FILE_EXISTS_STOP_LABEL

```text
중단
```

## FILE_EXISTS_STOP_DESC

```text
기존 문서를 두고 아무것도 쓰지 않습니다.
```

## FILE_EXISTS_OVERWRITE_LABEL

```text
덮어쓰기
```

## FILE_EXISTS_OVERWRITE_DESC

```text
기존 문서를 새 내용으로 바꿉니다.
```

## REP_DOC_Q

```text
어느 문서를 대표 문서(refDoc)로 기록할까요?
```

## REP_DOC_HEADER

```text
대표 문서
```

## REP_DOC_SELECTED

```text
대표 문서: docs/specs/{selected}.md
```

## DOCS_COMPLETE

```text
완료되었습니다.
  업데이트된 파일: {files}
  대표 문서:      docs/specs/{representative_name}.md
  상태:           docs:generated

다음: /flow-pr 로 PR을 생성하세요.
```

## BASE_NOT_CONFIGURED

```text
기준 브랜치가 설정되지 않았습니다. /flow-setup git으로 config.git.baseBranch를 설정한 뒤 다시 실행하세요.
```

## INVALID_TOPIC

```text
토픽 이름이 올바르지 않습니다: {topic}. 영문자, 숫자, 하이픈, 밑줄만 쓸 수 있습니다.
```

## SPEC_NOT_FOUND

```text
스펙을 찾지 못했습니다({spec}). 작업 트리, 스펙을 지운 커밋, HEAD 어디에도 없습니다. 스펙 대조 없이 진행합니다.
```

## TOPIC_DOCS_DELETED

```text
같은 커밋에서 토픽 문서를 삭제했습니다: {topic_dir}
```
