## GATE_FAILED

```text
/flow-review를 실행할 수 없습니다.
현재 상태: {phase}:{status}
impl:in-progress 상태여야 합니다.
```

## IMPL_UNFINISHED

```text
/flow-review를 실행할 수 없습니다.
구현이 완료되지 않았습니다.
미완료 항목이 남아 있습니다: {unchecked_ids}
먼저 /flow-impl로 모든 Story와 nested Task를 완료하세요.
```

## REVIEW_COMPLETE

```text
Review complete

CRITICAL: {critical}
HIGH: {high}
MEDIUM: {medium}
LOW: {low}

adversarial-review: {adversarial}
보고서: {report_path}

Next: pass the verification gate with /flow-verify
```

## ADVERSARIAL_RUN

```text
run
```

## ADVERSARIAL_SKIPPED

```text
skipped ({skip_reason})
```

## BASE_NOT_CONFIGURED

```text
기준 브랜치가 설정되지 않았습니다. /flow-setup git으로 config.git.baseBranch를 설정한 뒤 다시 실행하세요.
```

## REPORT_RECORDED

```text
이 토픽의 리뷰는 이미 완료됐습니다.
보고서: {report_path}
```

## REPORT_STALE

```text
이 보고서 뒤에 만든 커밋이 있어, 그 커밋은 리뷰되지 않았습니다: {report_path}
```

## RE_REVIEW_Q

```text
리뷰를 다시 실행할까요?
```

## RE_REVIEW_HEADER

```text
재리뷰
```

## RE_REVIEW_KEEP_LABEL

```text
보고서 유지
```

## RE_REVIEW_KEEP_DESC

```text
다시 리뷰하지 않습니다. 다음 단계 /flow-verify로 넘어갑니다.
```

## RE_REVIEW_RUN_LABEL

```text
다시 리뷰
```

## RE_REVIEW_RUN_DESC

```text
현재 HEAD에서 새 리뷰 회차를 시작합니다.
```

## NEXT_VERIFY

```text
기존 리뷰 보고서를 유지합니다.
다음: /flow-verify로 검증 게이트를 통과하세요
```

## REPORT_RECORD_INVALID

```text
기록된 리뷰 보고서를 쓸 수 없습니다: {reason}
기록된 값: {report_path}
기록을 비우고 리뷰를 이어 갑니다.
```

## REPORT_REASON_FORMAT

```text
경로가 토픽 로컬 폴더의 review-report-<YYMMDDHHmmss>.md 형식이 아님
```

## REPORT_REASON_MISSING

```text
보고서 파일이 없음
```

## RESUME_NOTICE

```text
{start_sha}에서 시작한 리뷰 회차를 이어 갑니다.
```

## UNCOMMITTED_CHANGES

```text
작업 트리에 커밋되지 않은 변경이 있습니다:
{changes}
```

## UNCOMMITTED_FIX_Q

```text
이 변경이 남은 리뷰 이슈의 수정인가요?
```

## UNCOMMITTED_FIX_HEADER

```text
미커밋 변경
```

## UNCOMMITTED_FIX_FIX_LABEL

```text
예, 리뷰 수정
```

## UNCOMMITTED_FIX_FIX_DESC

```text
이어서 완성해 review-fix 커밋에 넣습니다.
```

## UNCOMMITTED_FIX_UNRELATED_LABEL

```text
아니요, 무관한 변경
```

## UNCOMMITTED_FIX_UNRELATED_DESC

```text
스테이징하지 않고 review-fix 커밋에서 뺍니다.
```
