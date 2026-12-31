# PR 발행 워크플로우

> `/flow-pr` 커맨드가 브랜치를 push하고 GitHub PR을 생성하거나 갱신하는 계약.

## 개요

`/flow-pr`은 `/flow-docs` 이후 실행되는 발행 전용 단계이다. first-run에서는 `git push` 후 `gh pr create`로 PR을 생성하고, re-entry(`pr:created`)에서는 push 없이 `gh pr edit`으로 title·body만 갱신한다.

## 구조

```
.harness/
└── templates/
    └── pr-body.md            # PR body 템플릿 (플레이스홀더 기반)

.harness/
└── scripts/
    └── dev-context.js        # branchType 읽기, resolve-base로 기준 브랜치 결정
```

### 토픽 필드 (dev-context.json)

```json
{
  "topics": {
    "<topic>": {
      "refDoc": "docs/specs/<name>.md",
      "branchType": "feature",
      "baseBranch": null
    }
  }
}
```

- `branchType`: `feature`·`fix`·`chore` 중 하나. plan 단계에서 기록되며 PR 메타데이터로 보존된다 (브랜치명 패턴 검증은 `config.git.branchPattern`이 담당).
- `baseBranch`: 토픽의 기준 브랜치. `/flow-pr` Step 3은 `resolve-base --topic=<topic> --pin`으로 정한다(토픽 기록 → `config.git.baseBranch`, 기본값 없음, 미설정이면 `/flow-setup git` 안내 후 정지). 기록된 브랜치가 로컬 ref에 없으면(`git rev-parse --quiet --verify <branch>` 실패) `set-field --topic=<topic> --field=baseBranch`로 기록을 고치라고 안내한다.
- `refDoc`: PR body의 참조 문서 링크 삽입에 사용 (`reference-docs-workflow.md` 참조).

### VALID_TRANSITIONS (관련 전이)

| 전이 | 허용 |
|------|------|
| `docs:generated` → `pr:created` | ✅ (first-run) |
| `pr:created` → `docs:generated` | ✅ (참조 문서 재작성 복귀) |

## 동작

### first-run (`docs:generated` 상태)

1. **게이트 확인**: `docs:generated` 상태 필요
2. **브랜치 확인**: `config.git.branchPattern`으로 현재 브랜치명 검증
3. **PR 제목 파생**: plan Task의 최빈 type·scope에서 제안, 사용자 확인. 입력한 제목이 Conventional Commits 형식이 아니면 이유를 보여 준 뒤 다시 묻는다
4. **PR body 생성**: `.harness/templates/pr-body.md` 템플릿 기반, `refDoc` 경로 삽입(Spec 링크는 `docs/specs/` 참조 문서를 가리킨다). `/flow-docs`가 `docs/topics/<topic>/`를 삭제했으므로 계획·스펙은 `plan`·`spec` 필드 경로 `<p>`를 다음 출처 중 처음 존재하는 곳에서 읽는다: 작업 트리 파일, 삭제 커밋 `D`(`git log -1 --format=%H --diff-filter=D -- '<p>'`)의 부모에서 `git show 'D^:<p>'`. 어느 출처도 없으면 제목은 이전 규칙으로 파생하고 Related Issues는 템플릿 기본값으로 둔다. 스펙에 `**Issue**: #<n>` 줄이 있으면 Related Issues에 `Closes #<n>`을, 분할된 하위 토픽의 `**Issue**: #<n> (partial)`이면 `Refs #<n>`을 넣는다
   본문 초안을 모두 보여 준 뒤 다음 턴에서 사용·편집·중단을 묻는다([show-then-ask.md](../show-then-ask.md)). 편집하거나 기타 답변으로 내용을 더하면 고친 본문을 다시 보여 주고 다시 묻는다. 중단이나 보류를 요청하는 기타 답변은 중단으로 처리한다. 마지막으로 보여 준 본문에 사용자가 `USE`를 골라야만 push와 PR 생성·수정으로 넘어간다
5. **push**: `git push -u <pushRemote> <branch>`
6. **PR 생성**: `gh pr create --title "..." --body "$(cat <<'EOF' ... EOF)"` (HEREDOC)
7. **상태 전환**: `docs:generated` → `pr:created`

### re-entry (`pr:created` 상태)

- push **없음** — `gh pr edit`으로 title·body만 갱신
- 새 commit을 push하려면 수동으로 `docs:generated` 복귀 후 `/flow-docs → /flow-pr` 재실행

### git 원격 설정 참조

`config.git.pushRemote`·`config.git.branchPattern`을 사용하고, 기준 브랜치는 `resolve-base`로 정한다 (스키마 및 기본값은 `dev-context-config.md` 참조).

## 제약사항

- PR merge·브랜치 삭제 자동화 없음. Squash-merge 여부, PR 병합 후 브랜치 삭제, 버전 태깅은 사용자 수동.
- hotfix/release 브랜치 미지원: `feature`·`fix`·`chore` 브랜치만.
- `/flow-pr` re-entry는 push 없음. 새 commit push가 필요한 경우 `docs:generated` 복귀 필요.
- `/flow-done`의 게이트는 `pr:created` 상태이므로 `/flow-pr` first-run 완료 전에는 `/flow-done` 실행 불가.
