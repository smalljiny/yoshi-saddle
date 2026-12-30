## BATCH_RESUME_Q

```text
이전 배치(`{topic}`)가 끝나지 않은 상태로 남아 있습니다. 이번 호출에서 어떻게 할까요?
```

## BATCH_RESUME_HEADER

```text
배치 상태
```

## BATCH_RESUME_RESUME_LABEL

```text
재개
```

## BATCH_RESUME_RESUME_DESC

```text
이전 배치(`{topic}`)를 이어 실행
```

## BATCH_RESUME_RESET_LABEL

```text
초기화
```

## BATCH_RESUME_RESET_DESC

```text
persisted batch 상태를 지우고 이 호출은 단일 Story만 실행
```

## GATE_FAILED

```text
구현을 시작할 수 없습니다.
현재 상태: {phase}:{status}
plan:confirmed 또는 impl:in-progress 상태여야 합니다.
codex "plan-review 스킬을 실행해줘"
```

## STATE_TRANSITION_FAILED

```text
phase 전환에 실패했습니다 (update-state 비-zero exit).
dev-context.json 권한 또는 디스크 상태를 확인하고 다시 시도하세요.
```

## STORY_START

```text
--- Story {story_id} 시작: {story_name} ---
```

## BRIEFING_TITLE

```text
## 작업 전 브리핑: {story_id} {story_name}
```

## BRIEFING_OVERVIEW

```text
### Story 개요
- 유형: {type}
- 목표: {goal}
```

## BRIEFING_PLAN_TITLE

```text
### 작업 계획
```

## BRIEFING_FILES_TITLE

```text
### 영향 파일
```

## BRIEFING_NEW_MARK

```text
[신규]
```

## BRIEFING_CAVEATS_TITLE

```text
### 주의 사항
```

## AUTO_START_NOTICE

```text
auto_start 모드: 승인 없이 바로 구현을 시작합니다. (config.dev_impl.auto_start=true)
```

## BATCH_REASON_TEST_FAILURE

```text
테스트 실패
```

## BATCH_REASON_REVIEW_ISSUE

```text
해결되지 않은 차단 리뷰 이슈
```

## BATCH_REASON_CRITERIA

```text
완료 기준 미충족
```

## BATCH_REASON_COMMIT_REFUSED

```text
사용자가 commit을 거절함
```

## BATCH_REASON_NO_COMMIT_FIELD

```text
사용자가 commit 건너뛰기를 거절함 (**Commit** 필드 없음)
```

## CRITERIA_TITLE

```text
## Completion Criteria 점검 결과
```

## CRITERION_PASS

```text
[PASS] {criterion} — {evidence}
```

## CRITERION_FAIL

```text
[FAIL] {criterion} — {evidence}
```

## START_Q

```text
위 작업 계획으로 {story_id} {story_name} 구현을 시작하시겠습니까? 계획을 바꾸려면 기타 답변에 내용을 입력하세요.
```

## START_HEADER

```text
구현 시작
```

## START_GO_LABEL

```text
시작
```

## START_GO_DESC

```text
이 Story를 구현합니다.
```

## START_STOP_LABEL

```text
중단
```

## START_STOP_DESC

```text
지금은 구현하지 않습니다. /flow-impl을 다시 실행하면 이어 갑니다.
```

## NO_COMMIT_Q

```text
{story_id}에 **Commit** 필드가 없습니다. commit을 건너뛰시겠습니까?
```

## NO_COMMIT_HEADER

```text
커밋 필드 없음
```

## NO_COMMIT_SKIP_LABEL

```text
건너뛰기
```

## NO_COMMIT_SKIP_DESC

```text
commit 없이 Story를 완료로 기록합니다.
```

## NO_COMMIT_STOP_LABEL

```text
중단
```

## NO_COMMIT_STOP_DESC

```text
Story를 완료로 기록하지 않습니다.
```

## AUTO_COMMIT_DONE

```text
auto_commit: {commit_message}
```

## COMMIT_CONFIRM_TITLE

```text
이 Story의 commit 메시지:
```

## COMMIT_CONFIRM_SUBJECT

```text
  {commit_subject}
```

## COMMIT_CONFIRM_BODY

```text
  {commit_body}
```

## COMMIT_CONFIRM_FILES

```text
스테이징 대상 파일: {files}
```

## COMMIT_CONFIRM_Q

```text
이 Story를 지금 commit하시겠습니까? {commit_subject}
```

## COMMIT_CONFIRM_HEADER

```text
커밋
```

## COMMIT_CONFIRM_COMMIT_LABEL

```text
commit
```

## COMMIT_CONFIRM_COMMIT_DESC

```text
위에 표시한 파일을 commit합니다.
```

## COMMIT_CONFIRM_SKIP_LABEL

```text
건너뛰기
```

## COMMIT_CONFIRM_SKIP_DESC

```text
commit 없이 Story를 완료로 기록합니다.
```

## COMMIT_CONFIRM_STOP_LABEL

```text
중단
```

## COMMIT_CONFIRM_STOP_DESC

```text
commit하지 않고 Story도 완료로 기록하지 않습니다.
```

## STORY_COMPLETE_TITLE

```text
## Story 완료: {story_id} {story_name}
```

## WORK_SUMMARY_TITLE

```text
### 작업 요약
```

## TEST_RESULTS

```text
### 테스트 결과
- 테스트: PASS ({passed}개 통과)
- 커버리지: {coverage}%
```

## NEXT_STORY

```text
### 다음 Story
- {next_story}
- /flow-impl로 계속하세요.
```

## BATCH_COMPLETE_TITLE

```text
## 배치 완료
```

## BATCH_COMPLETE_COUNT

```text
완료한 Story {count}개:
```

## BATCH_STORY_LINE

```text
  [x] Story {story_number}: {story_name}
```

## BATCH_COMPLETE_NEXT

```text
다음: /flow-review
```

## BATCH_STOPPED_TITLE

```text
## Story {story_id}에서 배치 정지: {story_name}
```

## BATCH_STOPPED_REASON

```text
사유: {reason}
```

## BATCH_STOPPED_DONE

```text
정지 전에 완료한 Story:
```

## BATCH_STOPPED_RESUME

```text
문제를 고친 뒤 다시 진행하세요:
  /flow-impl          실패한 Story부터 재개
  /flow-impl --all    실패한 Story부터 배치 재실행
```

## BATCH_REASON_SNAPSHOT_FAILED

```text
기준선 기록 실패
```

## BATCH_REASON_REPORT_CHECK

```text
완료 보고서 대조 실패 ({codes})
```

## BATCH_REASON_RETEST

```text
재시험 실패 ({codes})
```

## BATCH_REASON_COMMIT_CHECK

```text
커밋 대조 실패 ({codes})
```

## BATCH_REASON_COMMIT_COMMAND

```text
커밋 명령 실패
```

## CODES_EXECUTION_FAILURE

```text
실행 실패
```

## CHECK_FAILED_TITLE

```text
Story {story_id} 점검 실패: {step}
```

## CHECK_PROBLEM

```text
  - {code}: {detail}
```

## CHECK_RUN_FAILED

```text
  story-check.js {subcommand}가 정상 실행되지 않았습니다 (종료 코드 {exit_code}): {output}
```

## ACCEPTANCE_LINE_MISSING

```text
evidence-not-available: prompt Story에 Acceptance 줄이 없습니다. Completion Criteria에 `Acceptance: N/M eval 통과` 줄을 넣고 다시 실행하세요.
```

## COMMIT_COMMAND_FAILED

```text
git commit 실패: {output}
커밋은 만들어지지 않았습니다. 커밋하려고 스테이징한 Story 파일은 스테이징된 채로 남아 있으니 git status로 확인하세요.
```

## COMMIT_MISMATCH_NOTICE

```text
커밋 {sha}이 점검한 파일과 맞지 않아 완료를 기록하지 않았습니다. 커밋은 되돌리지 않았습니다.
어긋난 항목: {paths}
```

## COMMIT_MARKER_MISSING

```text
커밋 호출이 결과 마커 없이 끝났습니다. 현재 HEAD: {head}
커밋이 만들어졌는지 확인하세요. 다음 실행이 이를 분류합니다.
```

## RECORD_CONFIRM_Q

```text
Story {story_id}은 이미 커밋된 것으로 보이지만(HEAD {sha}) 계획 문서에 완료가 기록되지 않았습니다. 완료로 기록할까요?
```

## RECORD_CONFIRM_HEADER

```text
완료 기록
```

## RECORD_CONFIRM_RECORD_LABEL

```text
완료로 기록
```

## RECORD_CONFIRM_RECORD_DESC

```text
다시 구현하지 않고 HEAD 커밋으로 Story 완료를 기록합니다.
```

## RECORD_CONFIRM_RERUN_LABEL

```text
다시 실행
```

## RECORD_CONFIRM_RERUN_DESC

```text
Story를 처음부터 다시 실행합니다. 이전 시도 기록은 story-reports/attempts/로 옮겨집니다.
```

## STORY_ALREADY_COMPLETE

```text
Story {story_id}은 이미 완료됐습니다. 다시 실행하지 않습니다.
```

## HISTORY_MISMATCH

```text
Story {story_id}은 완료로 표시돼 있지만 커밋 {sha}이 HEAD의 조상이 아닙니다. 브랜치 히스토리와 계획 문서를 확인한 뒤 다시 실행하세요.
```

## CURRENT_STORY_DRIFT

```text
경고: currentStory는 {current_story}이지만 계획 문서의 다음 Story는 {story_id}입니다. 계획 문서를 따릅니다.
```

## BATCH_REASON_HISTORY_MISMATCH

```text
완료 Story의 커밋이 HEAD의 조상이 아님
```

## ALL_STORIES_COMPLETE

```text
계획의 모든 Story가 완료됐습니다. 다음: /flow-review
```

## RECORDED_FROM_COMMIT

```text
Story를 다시 실행하지 않고 기존 커밋 {sha}로 완료를 기록했습니다.
```

## RETEST_COMMAND_REFUSED

```text
재시험을 실행하지 않았습니다: {command}
명령이 비었거나 제어 문자·셸 메타문자가 있거나, prompt Story의 명령이거나, 실행을 승인받지 못했습니다. 보고서 testRuns에 평범한 테스트 명령(가능하면 계획 문서의 완료 기준에 적힌 검증 명령)을 적은 뒤 다시 실행하세요.
```

## BATCH_REASON_RETEST_REFUSED

```text
재시험 명령 거부
```

## RERUN_CLEAN_TREE

```text
Story {story_id}을 다시 실행하기 전에 작업 트리의 이 Story 변경을 되돌리거나 따로 보관하세요(스테이징도 해제). 그대로 두면 새 기준선에 포함되어 재실행이 no-change나 baseline-overlap으로 멈춥니다.
```

## RETEST_APPROVE_Q

```text
완료 보고서 대조 뒤 파일이 바뀌어 Story {story_id}의 보고서 테스트 명령을 다시 실행해야 합니다. 일부 또는 전부가 계획 문서의 완료 기준에 적힌 검증 명령이 아닙니다. 실행할까요? {commands}
```

## RETEST_APPROVE_HEADER

```text
재시험
```

## RETEST_APPROVE_RUN_LABEL

```text
실행
```

## RETEST_APPROVE_RUN_DESC

```text
저장소 루트에서 명령을 실행하고 결과를 기록합니다.
```

## RETEST_APPROVE_STOP_LABEL

```text
정지
```

## RETEST_APPROVE_STOP_DESC

```text
실행하지 않습니다. Story는 커밋 전에 멈춥니다.
```

## LOCAL_DIR_MISSING

```text
토픽 {topic}에 로컬 폴더(localDir)가 없습니다. 아직 옛 폴더 구조를 쓰고 있습니다.
node .harness/scripts/dev-context.js migrate-layout으로 새 구조로 옮긴 뒤 /flow-impl을 다시 실행하세요.
```

## TRACKED_DIR_UNEXPECTED

```text
추적 토픽 폴더(plan 필드의 폴더)가 {expected}가 아니라 {tracked_dir}이므로 Story를 실행하지 않았습니다.
node .harness/scripts/dev-context.js read --topic={topic} --field=plan으로 토픽의 plan 필드를 확인하세요. 옛 폴더 구조를 쓰고 있으면 node .harness/scripts/dev-context.js migrate-layout으로 옮긴 뒤 /flow-impl을 다시 실행하세요.
```

## COMMIT_CONFIRM_TRACKED

```text
바뀐 경우 함께 커밋: {tracked_dir} (계획 진행 표시)
```

## TRACKED_ADD_FAILED

```text
추적 토픽 폴더 {tracked_dir}의 변경을 스테이징하지 못해 커밋하지 않았습니다.
{output}
그 폴더의 git status를 확인한 뒤 /flow-impl을 다시 실행하세요.
```
