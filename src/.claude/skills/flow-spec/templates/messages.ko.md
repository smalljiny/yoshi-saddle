## BACKLOG_MULTIPLE

```text
스펙 단계에 여러 주제가 있습니다. 주제를 지정하세요: /flow-spec <topic>
```

## ISSUE_TOPICS_MULTIPLE

```text
이슈 #{issue}에서 시작한 토픽이 여러 개입니다: {topics}
하나를 골라 /flow-spec <topic>으로 실행하세요.
```

## ISSUE_READ_FAILED

```text
이슈 #{issue}를 읽을 수 없습니다: {error}
`gh auth status`와 이슈 번호를 확인하거나, 서술형 토픽 이름을 넘기세요: /flow-spec <topic>
```

## TOPIC_NAME_Q

```text
이슈 #{issue}({title})의 토픽 이름을 고르세요. 브랜치·worktree·문서 폴더 이름에 쓰입니다.
```

## TOPIC_NAME_HEADER

```text
토픽 이름
```

## TOPIC_NAME_REJECTED

```text
중단: 이슈 #{issue}의 유효한 토픽 이름을 받지 못했습니다. 이름은 2~5단어 영어 kebab-case이며 이미 쓰인 이름이 아니어야 합니다. /flow-spec <topic>으로 이름을 직접 주거나 /flow-spec {issue}를 다시 실행하세요.
```

## TOPIC_REQUIRED

```text
주제를 지정하세요: /flow-spec <topic>
```

## SPEC_ALREADY_CONFIRMED

```text
스펙이 이미 확정되었습니다.
```

## RESEARCH_NO_ADAPTER

```text
search-adapter 스킬이 설치되지 않아 리서치를 건너뜁니다.
```

## RESEARCH_ASK_Q

```text
{reason} 스펙을 쓰기 전에 이 주제로 웹 리서치를 할까요?
```

## RESEARCH_ASK_HEADER

```text
리서치
```

## RESEARCH_ASK_YES_LABEL

```text
예, 리서치 수행
```

## RESEARCH_ASK_YES_DESC

```text
접근 방식을 비교하기 전에 웹 리서치를 실행합니다
```

## RESEARCH_ASK_NO_LABEL

```text
아니오, 리서치 없이 진행
```

## RESEARCH_ASK_NO_DESC

```text
리서치를 건너뛰고 접근 방식 비교로 넘어갑니다
```

## RESEARCH_QUERY_Q

```text
이 쿼리로 리서치할까요? {query}
```

## RESEARCH_QUERY_HEADER

```text
리서치 쿼리
```

## RESEARCH_QUERY_USE_LABEL

```text
제안된 쿼리 사용
```

## RESEARCH_QUERY_USE_DESC

```text
생성한 쿼리로 진행합니다
```

## RESEARCH_QUERY_CANCEL_LABEL

```text
리서치 취소
```

## RESEARCH_QUERY_CANCEL_DESC

```text
리서치 없이 접근 방식 비교로 넘어갑니다
```

## RESEARCH_NO_FILE

```text
리서치 보고서를 만들지 못했습니다. 대화에 남은 조사 내용이 있으면 사실만 참고해 진행합니다.
```

## DRAFT_WRITTEN

```text
스펙 초안이 작성되었습니다: docs/topics/{topic}/spec.md

리뷰를 실행하세요:
  {manual_command}

리뷰 완료 후 spec-review-*.md 파일이 생성되면 다시 /flow-spec을 실행하세요.
```

## DRAFT_WRITTEN_NO_COMMAND

```text
스펙 초안이 작성되었습니다: docs/topics/{topic}/spec.md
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
새 리뷰 회차가 열려 있습니다. 다시 /flow-spec을 실행하면 이 회차를 리뷰합니다.
```

## SPEC_CONFIRMED

```text
스펙이 확정되었습니다.
  스펙: docs/topics/{topic}/spec.md
  리뷰: docs/_local/topics/{topic}/spec-review-{timestamp}.md
  기준 브랜치 커밋: {sha} ({push_state})
```

## SPLIT_TITLE

```text
# 분할 분석
```

## SPLIT_RECOMMENDATION_LINE

```text
{recommendation} — {reason}
```

## SPLIT_SINGLE

```text
단일 진행
```

## SPLIT_RECOMMENDED

```text
분할 추천
```

## SUBTOPICS_TITLE

```text
제안하는 서브 토픽:
```

## SUBTOPIC_ITEM

```text
  {number}. {sub_topic}: {scope}
```

## SPLIT_APPROVE_Q

```text
분할 분석 결과: {recommendation}. 승인하시겠습니까? 분할 여부나 서브 토픽을 바꾸려면 기타 답변에 내용을 입력하세요.
```

## SPLIT_APPROVE_HEADER

```text
분할 승인
```

## SPLIT_APPROVE_APPROVE_LABEL

```text
승인
```

## SPLIT_APPROVE_APPROVE_DESC

```text
위 추천대로 진행합니다.
```

## SPLIT_APPROVE_DECLINE_LABEL

```text
분할 안 함
```

## SPLIT_APPROVE_DECLINE_DESC

```text
스펙을 단일 토픽으로 진행합니다.
```

## NEXT_PLAN

```text
다음: /flow-plan 또는 /flow-plan {topic} 으로 구현 계획을 수립하세요.
```

## EARLY_WARNING_TITLE

```text
조기 경보: 스펙 리뷰 루프가 수렴하지 않고 있습니다.
```

## EARLY_WARNING_COUNT

```text
- NOT READY 리뷰: {count}개 (3개 초과)
```

## EARLY_WARNING_LINES

```text
- 스펙 줄 수: {current}줄 (기준 {baseline}줄의 1.5배 초과)
```

## EARLY_WARNING_Q

```text
이번 NOT READY 리뷰를 어떻게 처리할까요?
```

## EARLY_WARNING_HEADER

```text
조기 경보
```

## EARLY_WARNING_REWORK_LABEL

```text
스펙 재작성
```

## EARLY_WARNING_REWORK_DESC

```text
수정을 반영하지 않고 멈춘 뒤, 작성 방식을 점검해 스펙을 다시 씁니다 (상태가 spec:drafting이 됨)
```

## EARLY_WARNING_CONTINUE_LABEL

```text
계속 진행
```

## EARLY_WARNING_CONTINUE_DESC

```text
이번 리뷰의 Required Fixes를 평소대로 분류·기록·반영합니다
```

## EARLY_WARNING_STOP_LABEL

```text
중단
```

## EARLY_WARNING_STOP_DESC

```text
수정을 반영하지 않고 멈춥니다. 상태는 spec:reviewing으로 유지되고 다음 실행에서 다시 묻습니다
```

## REJECT_FIX_Q

```text
Required Fix {fix_id}를 기각할까요?
  지적: {fix}
  근거: {reason}
```

## REJECT_FIX_HEADER

```text
기각 승인
```

## REJECT_FIX_REJECT_LABEL

```text
기각
```

## REJECT_FIX_REJECT_DESC

```text
근거와 함께 기각으로 기록하고 지적이 겨냥한 스펙 줄은 그대로 둡니다
```

## REJECT_FIX_ACCEPT_LABEL

```text
수용
```

## REJECT_FIX_ACCEPT_DESC

```text
수용으로 기록하고 스펙에 반영합니다
```

## REWORK_STOPPED

```text
리뷰를 반영하지 않고 멈췄습니다. 스펙을 다시 쓴 뒤 /flow-spec을 다시 실행하세요. 다음 리뷰 요청 전에 Reset이 기록됩니다.
```

## REVIEW_STOPPED

```text
{topic}의 리뷰를 반영하지 않고 멈췄습니다. 상태는 spec:reviewing으로 유지됩니다. /flow-spec을 다시 실행하면 조기 경보에 다시 답할 수 있습니다.
```

## DECISIONS_INCOMPLETE

```text
{topic}의 결정 기록이 불완전합니다. 누락: {missing}
토픽 폴더의 spec-decisions.md를 직접 고친 뒤(빠진 결정 행이나 Anchor 블록 추가) /flow-spec을 다시 실행하세요.
```

## REPORT_NO_DECISION

```text
선택된 리뷰 보고서에서 판정을 읽을 수 없습니다: {report}
보고서의 `- Decision:` 줄을 확인한 뒤 /flow-spec을 다시 실행하세요.
```

## SPEC_COMMIT_FAILED

```text
{topic}의 스펙은 확정되었지만 문서가 아직 기준 브랜치에 커밋·push되지 않았습니다.
확정 상태는 그대로 둡니다. 아래 문제를 해결한 뒤 /flow-spec {topic}을 다시 실행하면 남은 단계부터 이어 갑니다.
```

## SPEC_COMMIT_BRANCH_MISMATCH

```text
토픽 문서는 기준 브랜치 {base_branch}를 체크아웃한 곳에서 커밋하는데, 이 체크아웃은 다른 브랜치에 있습니다.
{base_branch}가 체크아웃된 곳(보통 주 체크아웃)에서 /flow-spec {topic}을 다시 실행하세요. 다른 worktree가 {base_branch}를 쓰고 있지 않으면 여기서 체크아웃해도 됩니다.
```

## SPEC_COMMIT_PUSH_REJECTED

```text
원격 기준 브랜치가 이 체크아웃보다 앞서 있습니다. rebase는 하지 않았습니다.
{base_branch}를 직접 최신으로 맞춘 뒤(예: rebase로 pull) /flow-spec {topic}을 다시 실행해 push하세요.
```

## SPLIT_PARENT_RETIRED

```text
부모 스펙 폴더 docs/topics/{topic}/를 기준 브랜치에서 지웠습니다: {sha}
```

## SPLIT_RETIRE_FAILED

```text
부모 스펙 폴더 docs/topics/{topic}/를 기준 브랜치에서 지우지 못했습니다.
토픽 등록은 그대로 둡니다. 아래 문제를 해결한 뒤 /flow-spec {topic}을 다시 실행하면 삭제를 이어 갑니다.
```

## SPLIT_PARENT_UNTRACKED_LEFT

```text
  지운 폴더에 git이 추적하지 않는 파일이 남았습니다(필요 없으면 직접 지우세요): {path}
```

## SPEC_FILE_MISSING

```text
확정된 스펙 docs/topics/{topic}/spec.md가 작업 트리에는 없지만 HEAD에는 커밋돼 있습니다.
분할로 폐기된 부모로 보지 않으며, 아무것도 커밋하거나 지우지 않았습니다.
git restore --staged --worktree -- 'docs/topics/{topic}'로 되살린 뒤 /flow-spec {topic}을 다시 실행하세요.
```

## SPEC_NOT_TRACKED_LAYOUT

```text
{topic}의 스펙이 추적 토픽 폴더에 있지 않습니다(spec 필드: {spec}).
먼저 node .harness/scripts/dev-context.js migrate-layout을 실행한 뒤 /flow-spec {topic}을 다시 실행하세요.
```

## STATE_UNKNOWN

```text
{topic}은(는) /flow-spec이 다루지 않는 상태입니다: {phase}:{status}. 아무것도 바꾸지 않았습니다.
토픽 상태를 확인한 뒤 /flow-spec {topic}을 다시 실행하세요.
```

## PHASE_NOT_SPEC

```text
{topic}은(는) 이미 스펙 단계가 아닙니다(현재 상태: {phase}:{status}). 아무것도 바꾸지 않았습니다.
다음 명령: {command}
```

## SPLIT_CONFLICT_REGISTERED

```text
  {sub_topic}은(는) 이미 등록된 토픽입니다.
```

## SPLIT_CONFLICT_FOREIGN

```text
  {sub_topic}은(는) 등록돼 있지만 이 분할이 만든 토픽이 아닙니다(splitFrom: {split_from}).
```

## SPLIT_CONFLICT_HISTORY

```text
  {sub_topic}은(는) git 이력에 스펙이 남은 이전 토픽이 쓴 이름입니다.
```

## SPLIT_CONFLICT_PATH

```text
  {path}이(가) 이미 있으며 이 분할이 만든 것이 아닙니다.
```

## SPLIT_APPROVAL_NOT_RECORDED

```text
위 이름 충돌 때문에 {topic}의 분할을 기록하지 않았습니다. 아무것도 쓰지 않았습니다.
이름을 비우거나 폴더를 지운 뒤 /flow-spec {topic}을 다시 실행하면 분할 검사가 다시 묻습니다.
```

## SPLIT_RESUME_CONFLICT

```text
위 충돌 때문에 {topic}의 분할을 멈췄습니다. 아무것도 등록하거나 지우지 않았습니다.
충돌을 해결한 뒤 /flow-spec {topic}을 다시 실행하세요. 분할을 그만두려면 분할 기록을 비우세요:
  node .harness/scripts/dev-context.js set-field --topic={topic} --field=splitTopics --value=null
```

## SPLIT_PLAN_SCOPE_MISSING

```text
{topic}의 분할을 멈췄습니다: {path}에 {sub_topics}의 범위 줄이 없습니다. 아무것도 등록하거나 지우지 않았습니다.
줄(- <이름>: <범위>)을 복원한 뒤 /flow-spec {topic}을 다시 실행하세요. 분할을 그만두려면 분할 기록을 비우세요:
  node .harness/scripts/dev-context.js set-field --topic={topic} --field=splitTopics --value=null
```

## SPLIT_SUBTOPICS_REMAINING

```text
{topic}의 분할이 다음 하위 토픽의 초안을 기다리고 있습니다: {sub_topics}
/flow-spec {topic}을 다시 실행하면 분할을 이어 갑니다.
```

## SPLIT_PARENT_STAGED

```text
docs/topics/{topic}/ 아래에 스테이징된 변경이 남아 있어 아무것도 지우지 않았습니다:
{paths}
스테이징을 해제한 뒤(예: git restore --staged -- 'docs/topics/{topic}') /flow-spec {topic}을 다시 실행하세요.
```

## SPLIT_PARENT_DELETE_FAILED

```text
  지우지 못함: {path} ({error})
```

## SPLIT_PARENT_DELETE_STOPPED

```text
부모 {topic}의 등록과 분할 기록은 그대로 둡니다. 위 문제를 해결한 뒤 /flow-spec {topic}을 다시 실행하면 정리를 마칩니다.
```

## SPLIT_PARENT_REMOVED_UNCOMMITTED

```text
커밋된 적 없는 부모 {topic}을(를) 지웠습니다: docs/topics/{topic}/, {local_dir}, 토픽 등록. 커밋은 만들지 않았습니다.
각 하위 토픽은 /flow-spec <하위-토픽>으로 이어 가세요.
```
