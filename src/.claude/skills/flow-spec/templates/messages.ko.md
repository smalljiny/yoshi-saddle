## BACKLOG_MULTIPLE

```text
백로그에 여러 주제가 있습니다. 주제를 지정하세요: /flow-spec <topic>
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
스펙을 쓰기 전에 이 주제로 웹 리서치를 할까요?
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
브레인스토밍 전에 웹 리서치를 실행합니다
```

## RESEARCH_ASK_NO_LABEL

```text
아니오, 바로 브레인스토밍
```

## RESEARCH_ASK_NO_DESC

```text
리서치를 건너뛰고 바로 브레인스토밍합니다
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
리서치 없이 브레인스토밍으로 진행합니다
```

## RESEARCH_NO_FILE

```text
리서치 결과 파일이 없어 컨텍스트 없이 진행합니다.
```

## DRAFT_WRITTEN

```text
스펙 초안이 작성되었습니다: docs/_local/backlog/{topic}/spec.md

리뷰를 실행하세요:
  {manual_command}

리뷰 완료 후 spec-review-*.md 파일이 생성되면 다시 /flow-spec을 실행하세요.
```

## DRAFT_WRITTEN_NO_COMMAND

```text
스펙 초안이 작성되었습니다: docs/_local/backlog/{topic}/spec.md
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
  스펙: docs/_local/backlog/{topic}/spec.md
  리뷰: docs/_local/backlog/{topic}/spec-review-{timestamp}.md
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
승인하시겠습니까?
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
