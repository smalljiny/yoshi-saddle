## STATE_NOT_SUPPORTED

```text
현재 상태 ({phase}:{status})에서 adapter-review-cli를 실행할 수 없습니다.
spec-review: /flow-spec에서 spec:reviewing 상태로 전환 후 실행하세요.
plan-review: /flow-plan에서 plan:reviewing 상태로 전환 후 실행하세요.
```

## CODEX_UNAVAILABLE

```text
Codex를 쓸 수 없거나 인증되지 않았습니다 — adapter-review-cli를 진행할 수 없습니다.
```

## MANUAL_FALLBACK

```text
# Interactive Codex session (manual review, not automated)
codex "spec-review 스킬로 {spec_path}를 리뷰해줘"
# or
codex "plan-review 스킬을 실행해줘"
```

## ENGINE_INVALID

```text
config.review.engine 값을 지원하지 않습니다: {value}
허용 값: codex, antigravity, claude (빈 값은 codex). 리뷰를 실행하지 않았습니다.
```

## COMMAND_FAILED

```text
명령이 실패했습니다: {command}
{error}
```

## REVIEW_PATH_INVALID

```text
등록된 {field} 경로를 리뷰할 수 없습니다: {path}
사유: {reason}
dev-context.json에서 토픽의 {field} 경로를 고친 뒤 리뷰를 다시 실행하세요. 리뷰 파일과 상태는 바뀌지 않았습니다.
```

## PATH_REASON_NOT_FILE

```text
파일이 없거나 일반 파일이 아닙니다
```

## PATH_REASON_NOT_READABLE

```text
파일을 읽을 수 없습니다
```

## CLAUDE_MANUAL_MODE

```text
claude 리뷰 엔진은 이 세션 안에서만 실행되므로 수동 리뷰 명령이 없습니다.
자동 리뷰를 켠 뒤 이 단계를 다시 실행하세요:
node .harness/scripts/dev-context.js set-field --field=config.{kind}.auto_review --value=true
```

## REVIEW_MANUAL_COMMAND

```text
수동 리뷰 명령: {manual_command}
```

## GATE_UNAVAILABLE_REASON

```text
{engine}을(를) 쓸 수 없거나 인증되지 않았습니다 (config.{engine}.available={available}, config.{engine}.authenticated={authenticated})
```

## REVIEW_FAILED_TAMPER

```text
{engine} 리뷰를 발행하지 않았습니다: 변조 의심.
```

## REVIEW_FAILED_SWITCHABLE

```text
{engine} 리뷰를 발행하지 않았습니다.
```

## REVIEW_FAILED_OTHER

```text
{engine} 리뷰를 발행하지 않았습니다.
```

## REVIEW_FAILED_STATE_KEPT

```text
- 토픽 상태는 실행 전 리뷰 상태에 있습니다.
```

## REVIEW_LEFTOVER_RENAMED

```text
- 이전 실행이 남긴 파일을 따로 옮겼습니다: {from} -> {to}
```

## REVIEW_FAILED_REASON

```text
- 사유: {reason}
```

## REVIEW_FAILED_RENAMED

```text
- 이름 변경: {from} -> {to}
```

## REVIEW_FAILED_RESTORED

```text
- 실행 전 값으로 복구: {fields}
```

## REVIEW_FAILED_UNRESTORED_FIELDS

```text
- 그 밖에 바뀐 토픽 필드(복구하지 않음): {fields}
```

## REVIEW_FAILED_OUTSIDE

```text
- 대상 토픽 밖 변경: {path}
```

## CODE_HASH_CHANGED_REASON

```text
리뷰 중 검증·발행 코드 또는 설정 파일이 바뀌었습니다: {files}
```

## DOC_REVIEWER_NO_RESPONSE

```text
doc-reviewer가 응답을 돌려주지 않았습니다
```

## DOC_REVIEWER_FIRST_LINE

```text
- doc-reviewer 응답 첫 줄: {line}
```

## PUBLISH_FAILED

```text
{engine} 리뷰를 발행하지 않았습니다(발행 {stage}단계 실패).
```

## PUBLISH_COLLISION

```text
{engine} 리뷰를 발행하지 않았습니다: 변조 의심. 발행 전에 최종 보고서 이름의 파일이 이미 있었습니다: {collision}
```

## PUBLISH_COLLISION_POINTER_RESTORED

```text
- 리뷰 포인터를 실행 전 값으로 되돌렸습니다. 충돌 파일은 그대로 두었습니다.
```

## PUBLISH_COLLISION_POINTER_KEPT

```text
- 리뷰 포인터를 되돌리지 못했습니다. 충돌 파일을 따로 옮겼습니다: {collision_renamed}
```

## PUBLISH_STATE_PENDING

```text
리뷰 보고서는 발행했지만 상태 전이를 마치지 못했습니다.
보고서: {report} (Decision: {decision})
/flow-plan {topic}을 다시 실행해 전이를 마치세요.
```

## REVIEW_PUBLISHED

```text
리뷰 발행: {report} (Decision: {decision}, Engine: {engine})
```

## RECOVER_REQUIRED

```text
토픽 상태를 복구하지 못했습니다. dev-context.json을 확인·복구하기 전에는 이 토픽의 /flow-* 단계를 진행하지 마세요.
실행 전 값: {phase}:{status}, specReview={spec_review}, planReview={plan_review}
기록 디렉토리: {record}
상태 파일(과 바뀐 하네스 파일)을 고친 뒤 다음 명령을 실행하세요:
{recover_command}
```

## REJECT_RENAME_FAILED

```text
일부 리뷰 파일의 이름을 바꾸지 못했습니다: {error}
리뷰 디렉토리의 파일 권한을 고친 뒤 리뷰를 다시 실행하세요. 다음 실행이 남은 파일을 정리합니다.
```

## ENGINE_SWITCH_Q

```text
{engine} 리뷰가 발행 전에 멈췄습니다. 이번 회차만 Claude(doc-reviewer)로 리뷰할까요? 설정된 엔진은 바뀌지 않습니다.
```

## ENGINE_SWITCH_HEADER

```text
엔진 전환
```

## ENGINE_SWITCH_STOP_LABEL

```text
정지
```

## ENGINE_SWITCH_STOP_DESC

```text
여기서 멈추고 위에 안내한 수동 리뷰 명령을 실행합니다.
```

## ENGINE_SWITCH_CLAUDE_LABEL

```text
Claude로 리뷰
```

## ENGINE_SWITCH_CLAUDE_DESC

```text
이번 회차만 읽기 전용 Claude 리뷰어로 리뷰하고 검증된 보고서를 발행합니다.
```
