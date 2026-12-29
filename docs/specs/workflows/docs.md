# 참조 문서 생성 워크플로우

> `/flow-docs` 커맨드가 스펙-구현 정합성을 확인하고 기존 `docs/specs/` 파일을 업데이트(또는 신규 생성)한 뒤 단일 커밋으로 저장하는 계약.

## 개요

`/flow-docs`는 `/flow-review`와 `/flow-pr` 사이에 위치한 독립 단계이다. 이 커맨드가 `docs/specs/<name>.md` 참조 문서를 생성·갱신하는 책임을 진다. 다음 세 단계로 동작한다:

1. **스펙 정합성 확인**: `git diff <base>...HEAD`로 실제 변경 내용을 파악하고 스펙과 비교해 불일치를 도출하고, 사용자 승인 후 스펙 내용을 수정본으로 반영한다.
2. **업데이트 대상 식별**: 변경 파일과 수정된 스펙을 분석해 기존 `docs/specs/` 파일 중 수정이 필요한 후보를 추론하고 사용자가 최종 승인한다.
3. **문서 업데이트**: 승인된 파일을 부분 수정(섹션 단위) 또는 전체 재작성으로 갱신하고, 기존 파일이 없는 내용은 신규 생성한다. 스펙과 결정 기록에서 아직 유효한 결정은 참조 문서의 `## Decisions` 절(`Decision | Rationale` 표)로 옮긴다. 완료 후 대표 문서를 선정해 `refDoc`에 기록하고, 같은 커밋에서 추적 토픽 폴더 `docs/topics/<topic>/`를 삭제한다.

`docs/specs/` 파일은 git-tracked 영구 문서다. 토픽 문서(스펙·계획·결정 기록)는 이 커밋에서 삭제되고 git 이력에 남는다.

## 구조

```
docs/
└── specs/
    └── <name>.md             # /flow-docs가 업데이트하거나 생성하는 참조 문서 (git-tracked)

.harness/
└── scripts/
    └── dev-context.js        # refDoc 필드 저장 (set-field)
```

### 토픽 필드 (dev-context.json)

`/flow-docs` 완료 시 다음 필드가 토픽에 추가된다:

```json
{
  "topics": {
    "<topic>": {
      "refDoc": "docs/specs/<name>.md"
    }
  }
}
```

`refDoc`은 항상 대표 문서 1개의 경로를 가진다. 업데이트된 파일이 여러 개이면 사용자가 선정한 대표 문서 1개를 기록한다. `/flow-pr`이 PR body의 `{{reference_doc}}`에 이 경로를 삽입한다.

`/flow-docs`는 첫 실행 게이트에서 다음 필드를 읽는다.

| 필드 | 작성 주체 | `/flow-docs`의 사용 |
|------|-----------|---------------------|
| `reviewReport` | `/flow-review` | 이번 회차의 리뷰 완료 기록. 값은 `<localDir>/review-report-<12자리 숫자>.md`이며, 비어 있으면 리뷰가 끝나지 않은 것이다 |
| `localDir` | `dev-context.js register-topic`·`migrate-layout` | 로컬 토픽 폴더(`docs/_local/topics/<topic>`). `reviewReport` 경로 형식 검사의 기준이다 |

## 동작

### `/flow-docs` 실행 흐름

1. **게이트 확인**: `review:in-progress` (first-run) 또는 `docs:generated` (re-entry) 상태 필요. 그 외 상태는 중단.

   **리뷰 완료 확인** (`review:in-progress` 첫 실행만): `reviewReport`와 `localDir`를 `dev-context.js read --field=...`로 읽는다. 어느 읽기든 비제로로 끝나면 stderr를 보여 주고, `localDir`가 비어 있으면 `localDir is not set`을, 정확히 `docs/_local/topics/<topic>`이 아니면 `unexpected localDir: <값>`을 보여 주고 중단한다(기록과 보고서는 이 토픽의 로컬 폴더에 있어야 한다). 이 경우 조건 검사는 하지 않는다. 다음 세 조건을 순서대로 검사하고 처음 실패한 조건에서 멈춘다.
   1. (값) `reviewReport` 값이 비어 있지 않다.
   2. (형식) 값이 `<localDir>/review-report-<12자리 숫자>.md`이다.
   3. (파일) 그 경로의 파일이 존재한다.

   셋 다 통과하면 2단계로 진행한다. 하나라도 실패하면 `REVIEW_RECORD_REQUIRED` 메시지에 실패한 조건 번호, 기록된 보고서 경로(비어 있으면 `-`), 실패 사유를 담아 출력하고 `/flow-review` 재실행을 안내한 뒤 중단한다. 이때 상태·필드·파일을 쓰지 않으며 2단계 이후를 실행하지 않는다. 리뷰 보고서가 이 확인 도입 전에 작성돼 기록이 비어 있는 토픽은 조건 1에서 멈추고, `/flow-review`를 한 번 더 실행해 기록을 남겨야 한다. `docs:generated` 재진입은 이 확인을 건너뛰고 재실행 확인(`y/n`)만 묻는다.

2. **`/flow-verify` 통과 확인**: 세션 내 최근 통과 기록이 없으면 계속 여부(`y/n`)를 묻는다.

3. **변경 파일 수집**: `resolve-base --topic=<topic> --pin`으로 정한 기준 브랜치와 `config.git.pullRemote`(기본 `origin`)로 diff 기준 결정(미설정이면 `/flow-setup git` 안내 후 정지):
   ```
   git diff <pullRemote>/<baseBranch>...HEAD --name-only
   git diff --name-only
   git diff --cached --name-only
   ```
   세 소스를 병합·중복 제거한 뒤 `docs/topics/<topic>/` 아래 경로를 모두 제거하고(토픽 자신의 스펙·계획·결정 기록은 문서화 대상이 아니라 입력이다), `config.docs.sourceFilter`(prefix 목록)로 필터링한다. `sourceFilter`가 비어 있거나 미설정이면 필터를 적용하지 않는다. 세 소스가 모두 비면 사용자로부터 base 브랜치를 입력받아 재수집한다. 입력값은 토픽 `baseBranch`와 같은 브랜치 이름 규칙으로 검사하며 토픽 기록은 바꾸지 않는다. `doc-updater` 위임 프롬프트의 `Base branch:` 줄에는 diff에 실제로 쓴 base를 넣는다. `config.docs.sourceFilter` 스키마는 `dev-context-config.md` 참조.

4. **스펙 정합성 확인**: 다음 순서의 첫 출처에서 스펙을 읽어 수집된 변경 내용과 비교해 불일치를 도출한다.
   1. `spec` 필드 경로(보통 `docs/topics/<topic>/spec.md`)의 파일이 있으면 그 파일
   2. 삭제가 스테이징만 되고 커밋이 실패했으면 `HEAD`의 `git show 'HEAD:<spec>'`. `HEAD`에 스펙이 있으면 이 토픽의 삭제 커밋이 아직 없으므로, 같은 이름의 옛 토픽 삭제 커밋을 읽지 않도록 3보다 먼저 본다
   3. 폴더가 이미 삭제된 재진입이면 `git log -1 --format=%H --diff-filter=D -- '<spec>'`로 삭제 커밋 `D`를 찾아 `git show 'D^:<spec>'`

   결정 기록과 계획도 같은 출처에서 읽는다.
   - 불일치 있음: 목록을 표시하고 일괄 승인 시 스펙 수정본을 반영한다. 수정이 구현 목표를 변경하는 경우 즉시 중단한다.
   - 불일치 없음: "불일치 없음" 메시지 출력 후 다음 단계로 자동 진행.

5. **`docs/specs/` 후보 추론**: 변경 파일과 (수정된) 스펙을 분석해 기존 `docs/specs/` 파일 중 업데이트 대상 후보를 추론하고 사용자가 최종 승인한다. 기존 파일에 매핑되지 않는 내용은 신규 파일 생성 후보로 표시한다.

6. **파일별 업데이트**: 승인된 각 파일에 다음 휴리스틱을 순서대로 적용한다.
   - **부분 수정**: 변경 heading이 1~2개 이하 + 섹션 구조 유지 + 변경 범위가 특정 섹션에 국한될 때
   - **전체 재작성**: heading을 찾지 못하거나 절반 이상 heading이 영향받거나 구조 자체가 달라질 때. 재작성 포맷: 현재 시제, 개요/구조·스키마/동작/제약사항 섹션, migration·change history·Open Questions·Before-After 금지.

7. **대표 문서 선정 + `refDoc` 기록**: 업데이트 파일이 1개이면 자동 선정. 2개 이상이면 사용자가 선택하며 신규 생성 파일이 있으면 우선 제안한다. 선정된 경로를 `dev-context.js set-field --field=refDoc`으로 기록한다.

   **결정 이전**: 스펙과 결정 기록에서 아직 유효한 결정(기각 행 포함)을 선택해 선택한 문서의 `## Decisions` 절에 `Decision | Rationale` 표로 쓴다. 절이 있으면 중복 없이 병합하고, 없으면 문서 끝에 추가하며, 선택한 결정이 없으면 절을 만들지 않는다. 새 결정은 만들지 않는다.

8. **단일 커밋**: 업데이트된 모든 `docs/specs/*.md` 파일을 `git add`하고, 추적 폴더 `docs/topics/<topic>`이 있으면 `git rm -r -q -f --ignore-unmatch -- 'docs/topics/<topic>'`과 `rm -rf`로 지워(마지막 Story의 진행 표시처럼 커밋되지 않은 변경과 추적되지 않는 파일 포함) 같은 커밋에 넣는다. 폴더가 이미 없으면(삭제 커밋 뒤 재진입) 건너뛴다. HEREDOC 패턴으로 커밋한다. amend 금지. 커밋 메시지: first-run은 `docs: add <representative-name> reference`, re-entry는 `docs: update <representative-name> reference`.

9. **상태 전환**: `update-state --phase=docs --status=generated`. 완료 메시지에 업데이트 파일 목록과 대표 문서 경로를 함께 표시한다.

### re-entry 동작

`docs:generated` 상태에서 `/flow-docs` 재실행 시:
- 업데이트 대상 파일을 재선정하거나 신규 파일을 추가한다
- `refDoc` 필드 갱신
- 새 커밋 생성 (amend 금지)

## 제약사항

- `docs/specs/` 외 문서(`docs/guides/`, `docs/adr/` 등) 자동 업데이트는 지원하지 않음 — 별도 토픽으로 확장.
- 참조 문서 변경과 토픽 폴더 삭제는 한 커밋이다. `git add`·`git rm`·`rm`·`git commit` 중 하나라도 실패하면 상태를 전환하지 않고 정지하며, 재실행으로 이어 간다.
- 로컬 폴더 `docs/_local/topics/<topic>/`는 이 단계에서 건드리지 않는다. `/flow-done`이 삭제한다.
- heading 불일치 시 퍼지 매칭 없이 즉시 전체 재작성으로 전환한다.
- `refDoc`은 단일 대표 경로만 지원한다. `/flow-pr`의 PR body 계약이 단일 경로를 요구하므로 복수 경로 확장은 범위 밖이다.
- 스펙 수정이 구현 목표를 변경하면 `/flow-docs`를 즉시 중단하고 `/flow-plan` 또는 `/flow-review`부터 재검토해야 한다.
- `config.git.pullRemote` 미설정 시 기본값 `origin`을 쓴다. 기준 브랜치는 기본값이 없다(`resolve-base`, 스키마는 `dev-context-config.md` 참조).
- `config.docs.sourceFilter` 미설정 또는 빈 배열은 "필터 없음"과 동일하다. 하네스 저장소는 `/flow-init`을 한 번 실행해 소스 필터 기본값 `src/`·`scripts/`·`CLAUDE.md`를 초기화한다. `/flow-init`을 다시 실행하면 하네스 저장소에서 O1·O2와 원소·순서까지 정확히 같은 옛 기본값만 새 기본값으로 이전되고, 그 밖의 값(일반 저장소의 O1·O2 포함)은 보존하되 정확히 `.codex/`인 원소만 `.agents/`로 치환된다. 따라서 일반 저장소의 O1은 O2가 되고 O2는 그대로 남는다(`/add-language-rules` 안내에 따른 import 블록 재생성 호출과 호환되며, 사용자 명시 설정이 의도치 않게 덮어쓰이지 않는다) — O1·O2 값과 상세는 `../dev-context-config.md` 참조.
