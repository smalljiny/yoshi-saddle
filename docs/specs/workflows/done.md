# Done Workflow

> `/flow-done`은 PR 발행이 완료된 토픽의 로컬 토픽 폴더(`docs/_local/topics/<topic>/`)를 삭제하고 `dev-context.json`에서 토픽을 제거한다. 아카이브는 없으며 스펙·계획·결정 기록은 git 이력에 남는다.

## Overview

`/flow-done`은 개발 워크플로우의 완료 단계를 처리하는 스킬이다. 토픽이 `pr:created` 상태일 때만 실행되며(`/flow-pr` 이후), git-ignored 로컬 폴더(리뷰 보고서·`story-reports/`·`review-report-*`)를 지운 뒤 `dev-context.json`에서 토픽을 제거한다.

스펙·계획·결정 기록은 `/flow-spec`·`/flow-plan`이 기준 브랜치에 커밋했고 `/flow-docs`가 추적 폴더 `docs/topics/<topic>/`를 삭제했으므로 git 이력이 보존한다. `done/` 아카이브 폴더는 만들지 않는다. 참조 문서(`docs/specs/<name>.md`) 생성·갱신은 `/flow-docs`의 책임이며 `/flow-done`은 `docs/specs/`를 바꾸지 않는다.

## Structure / Schema

### 관련 파일

```
.claude/skills/flow-done/SKILL.md   — 스킬 정의
```

### dev-context.json 관련 필드

```json
{
  "current_topic": "<topic>",
  "topics": {
    "<topic>": {
      "phase": "pr",
      "status": "created",
      "localDir": "docs/_local/topics/<topic>",
      "refDoc": "docs/specs/<name>.md"
    }
  }
}
```

### 문서 위치

```
docs/specs/<confirmed-name>.md      — 참조 문서 (git-tracked, /flow-docs가 생성·갱신)
docs/topics/<topic>/                — 추적 토픽 폴더. /flow-docs의 삭제 커밋으로 이미 없음
docs/_local/topics/<topic>/         — 로컬 토픽 폴더 (git-ignored). /flow-done이 삭제
```

## Behavior

### 1. 현재 토픽 확인

`current_topic`을 읽어 대상을 결정한다. 비어 있거나 누락이면 중단한다. 토픽 이름이 `^[a-zA-Z0-9_-]+$`에 맞지 않으면 중단한다. `/flow-done`은 항상 `current_topic`만 처리하며, 다른 토픽은 `/flow-topic switch <name>`으로 먼저 전환한다.

### 2. 게이트 (`pr:created` 검증)

`phase:status`가 `pr:created`가 아니면 즉시 중단한다. 우회·경고 후 진행은 없다. PR 수정이 필요하면 `/flow-pr` 재실행, 또는 상태를 `docs:generated`로 되돌린 뒤 `/flow-docs` → `/flow-pr` 순서로 재실행한다.

### 3. 로컬 토픽 폴더 삭제

1. `dev-context.js read --topic=<topic> --field=localDir`로 로컬 폴더 경로를 읽는다.
2. 출력(끝 개행 제거)을 기대값 `docs/_local/topics/<topic>`과 비교한다.
   - 정확히 같음: 폴더가 있으면 `rm -rf -- 'docs/_local/topics/<topic>'`로 지우고 삭제를 알린다. 폴더가 없으면(재실행) 삭제를 건너뛰고 없음을 알린다. `rm`이 비-0으로 끝나면 토픽을 제거하지 않고 정지한다.
   - 비어 있음·비-0 종료·다른 값: 아무것도 지우지 않고 예상 밖 값을 알린 뒤 토픽을 제거하지 않고 정지한다.
3. 추적 폴더 `docs/topics/<topic>`가 아직 있으면(`/flow-docs`가 지우지 않은 경우) 지우지 않고 남아 있다고 알린 뒤 계속한다.

### 4. 토픽 제거

`dev-context.js remove-topic --topic=<topic>`으로 `topics[<topic>]`을 제거한다. `current_topic`은 남은 토픽 중 하나로 자동 전환되며, 남은 토픽이 없으면 `null`이 된다. 명령이 비-0으로 끝나면 완료 보고 없이 정지한다.

### 5. 완료 보고

완료 제목(`<topic>`), 삭제한 로컬 폴더 경로, 새 `current_topic`(없으면 "없음")을 출력한다. 남은 토픽이 있으면 전환을 안내하고, 없으면 모든 토픽이 완료됐음을 안내한다.

## Constraints

- **게이트: `pr:created`** — `/flow-pr` 완료 후에만 실행한다. 다른 상태에서는 즉시 중단하며 우회가 없다
- **아카이브 없음, 이력은 git** — `done/` 폴더를 만들지 않는다. 스펙·계획·결정 기록은 git 이력에, 영구 기록은 `docs/specs/`의 참조 문서에 있다
- **기대한 폴더만 삭제** — `localDir` 값이 `docs/_local/topics/<topic>`과 정확히 같을 때만 삭제한다. 다른 값이면 아무것도 지우지 않고 정지한다
- **추적 폴더는 건드리지 않음** — `docs/topics/<topic>/` 삭제는 `/flow-docs`의 커밋 책임이다. `/flow-done`은 남아 있을 때 알리기만 한다
- **참조 문서를 생성하지 않음** — `docs/specs/<name>.md` 생성·갱신은 `/flow-docs`의 책임이다
- **`current_topic` 전용** — 다른 토픽은 `/flow-topic switch`로 전환한 뒤 실행한다
- **게이트 검증은 `/flow-done` 책임** — `remove-topic`은 상태를 검증하지 않으므로 호출 전에 사전 검증한다
- **재진입 안전** — 폴더가 이미 없어도, 부분 완료 뒤 재실행해도 일관된 결과를 만든다
