# 토픽 문서 git 추적

> 토픽의 스펙·구현 계획·결정 기록을 git이 추적하는 폴더에 두고 확정 때 기준 브랜치에 커밋·push하며, 최종 스펙에 반영한 뒤 삭제한다. 리뷰·Story 보고서는 로컬 폴더에 두고 `/flow-done`에서 지운다.

## Overview

토픽 문서는 두 폴더로 나뉜다. 확정 문서는 추적 폴더 `docs/topics/<topic>/`에 두어 다른 세션·머신·병렬 토픽 계획에서 기준 브랜치로 볼 수 있다. 리뷰 보고서와 Story 보고서처럼 확정 뒤 다시 읽지 않는 산출물은 로컬 폴더 `docs/_local/topics/<topic>/`(git-ignored)에 둔다. `backlog/`·`active/`·`done/` 단계 폴더와 그 사이의 이동은 없다. 단계는 `dev-context.json`의 `phase:status`가 표현한다.

구현이 끝나 `/flow-docs`가 최종 스펙(`docs/specs/`)에 반영하면 같은 커밋에서 추적 폴더를 지운다. 이력은 git이 보존하므로 아카이브는 없다. 유지되는 기준 문서는 `docs/specs/` 하나다.

구성 요소는 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| `.harness/scripts/topic-docs.js` | 추적 문서의 기준 브랜치 확정 커밋·커밋 확인·삭제 커밋 CLI (`commit`·`check`·`retire`) |
| `.harness/scripts/topic-docs-lib.js` | 토픽 이름·ref 검증, 기준 브랜치·원격 결정, 경로 한정 git 호출 |
| `.harness/scripts/dev-context.js` | `localDir` 필드, `migrate-layout` 서브커맨드 |
| `.harness/scripts/story-check.js` | `--tracked-dir`로 추적 폴더를 Story 변경 판정에서 제외 |

## Structure / Schema

### 문서 위치와 소유

| 파일 | 위치 | 추적 | 쓰는 단계 | 지우는 단계 |
|---|---|---|---|---|
| `spec.md`, `spec-decisions.md` | `docs/topics/<topic>/` | 예 | `/flow-spec` (확정 시 커밋) | `/flow-docs` |
| `implementation-plan.md` | `docs/topics/<topic>/` | 예 | `/flow-plan` (확정 시 커밋), `/flow-impl` (진행 표시) | `/flow-docs` |
| `spec-review-*`, `plan-review-*` | `docs/_local/topics/<topic>/` | 아니오 | 리뷰 엔진·어댑터 | `/flow-done` |
| `story-reports/`, `review-report-*` | `docs/_local/topics/<topic>/` | 아니오 | `/flow-impl`, `/flow-review` | `/flow-done` |

### dev-context 필드

| 필드 | 값 | 용도 |
|---|---|---|
| `spec`, `plan` | `docs/topics/<topic>/spec.md`, `docs/topics/<topic>/implementation-plan.md` | 추적 경로 |
| `localDir` | `docs/_local/topics/<topic>` | 로컬 폴더. `register-topic`이 기록하고 `set-field`로 쓸 수 있다(저장소 안 상대 경로 규칙) |
| `specReview`, `planReview`, `reviewBaseline` | 로컬 폴더 아래 | 리뷰 보고서 탐색과 기준선은 로컬 경로를 쓴다 |

### `topic-docs.js` 출력

저장소 루트(cwd)에서 `node .harness/scripts/topic-docs.js <subcommand> --topic=<topic> [options]`로 실행한다. 출력은 stdout 한 줄 JSON이다.

| 상황 | 출력 | 종료 코드 |
|---|---|---|
| 정상 | `commit`·`retire`: `{"ok":true,"committed":<sha\|null>,"pushed":<bool>,"fastForwarded":<n>,"problems":[]}`, `check`: `{"ok":true,"ref":<ref>,"problems":[]}` | 0 |
| 판정 문제 | `ok:false`, `problems: [{code, detail}]` | 0 |
| 인자·실행 오류 | `{"ok":false,"error":...}`, stderr에 사용법. fast-forward한 뒤 난 오류이면 `fastForwarded`도 싣는다 | 1 |

`fastForwarded`는 기준 브랜치가 원격에서 당겨 온 커밋 수이고, 당기지 않았으면 0이다. 1 이상이면 `/flow-spec`과 `/flow-plan`이 `ok` 값이나 종료 코드와 관계없이 기준 브랜치를 옮겼다고 먼저 알린다.

문제 코드:

| 코드 | 조건 |
|---|---|
| `base-not-configured` | 기준 브랜치를 정할 수 없음 |
| `branch-mismatch` | 체크아웃 브랜치가 기준 브랜치와 다름(detached HEAD 포함). 원격을 가져온 뒤와 커밋하기 전에도 다시 확인한다 |
| `outside-topic-dir` | 문서 경로가 `docs/topics/<topic>/` 아래의 정규화된 상대 경로가 아님 |
| `doc-missing` | `commit`: 대상 문서(`spec`·`plan`)가 작업 트리에 없음(HEAD에만 있어도 삭제를 커밋하지 않는다). `check`는 이 코드를 쓰지 않고 `not-committed`로 보고한다 |
| `fetch-failed` | 원격 기준 브랜치를 가져오지 못함. 커밋하지 않는다 |
| `base-diverged` | 로컬과 원격에 서로 없는 커밋이 있음. 커밋하지 않으며 `detail`은 `ahead <n>, behind <m>`이다 |
| `remote-topic-changed` | 원격이 앞서 있고 `docs/topics/<topic>/`의 내용이 원격과 다름. 커밋하지 않으며 파일마다 하나씩 보고한다 |
| `fast-forward-failed` | 로컬 변경이 원격 커밋과 겹치는 등으로 fast-forward하지 못했거나, 병합 뒤 HEAD가 원격 커밋이 아님. 커밋하지 않으며 `detail`은 git 오류 전체를 한 줄로 적는다 |
| `unrelated-local-commits` | push 전 로컬 커밋 중 `docs/topics/` 밖을 바꾼 것이 있음 |
| `push-rejected` | push가 거절됨. 원격을 가져온 뒤 원격이 또 바뀌었거나 원격이 거부한 경우이며, 커밋은 로컬에 남는다 |
| `untracked-left` | `retire` 뒤 추적되지 않은 파일이 폴더에 남음 |
| `uncommitted-changes` | `retire`: 폴더의 추적 파일에 커밋되지 않은 수정·추가가 있어 지우지 않음 |
| `field-not-set`, `ref-not-found`, `not-committed` | `check`가 필드 미설정·ref 없음·ref에 커밋되지 않았거나 작업 트리와 다름을 보고 |

## Behavior

### 단계별 동작

| 단계 | 브랜치 | 동작 |
|---|---|---|
| `/flow-spec` 작성·리뷰 | 기준 (hub) | 추적 경로에 초안을 쓴다. 리뷰 중에는 커밋하지 않는다 |
| `/flow-spec` 확정 | 기준 | `spec:confirmed` 전이 뒤 `topic-docs.js commit --kind=spec`으로 `spec.md`·`spec-decisions.md`만 커밋하고 push한다 |
| `/flow-plan` | 기준 | 폴더 이동이 없다. `plan:confirmed`인데 계획이 커밋되지 않았으면 `commit --kind=plan`으로 커밋하고 push한다(수동 리뷰로 확정된 뒤 재실행 포함). `spec:confirmed`로 재진입하면 스펙 커밋부터 이어 간다 |
| `/flow-worktree start` | 토픽 | 토픽이 `plan:confirmed` 이상이어야 하고, 스펙·계획(결정 기록은 있을 때)이 기준 브랜치에 커밋돼 main 작업 트리와 같아야 한다(`check --ref=<base>`). 아니면 worktree를 만들지 않고 종료 코드 3으로 멈춘다. 추적 문서는 기준 브랜치 체크아웃으로 제공되므로 복사하지 않고, 프로비저닝은 `dev-context.json`과 로컬 토픽 폴더만 복사한다 |
| `/flow-impl` | 토픽 | 진행 표시(`**Done**`, 체크박스)는 Story 커밋 뒤에 고쳐 다음 Story 커밋에 실린다. 마지막 Story의 진행 표시는 커밋되지 않고 `/flow-docs` 삭제 커밋에서 폴더와 함께 지워진다. `story-check`는 `--tracked-dir=docs/topics/<topic>`를 변경 판정에서 뺀다 |
| `/flow-docs` | 토픽 | 최종 스펙을 갱신하고 계속 유효한 결정을 `docs/specs/`로 옮긴 뒤, 같은 커밋에서 `docs/topics/<topic>/`를 삭제한다. `docs:generated`에서 다시 실행하면 스펙 대조는 삭제 직전 커밋에서 읽고, 이미 없는 폴더의 삭제는 건너뛴다 |
| `/flow-pr` | 토픽 | 계획과 스펙의 `**Issue**` 헤더는 작업 트리에 있으면 그것을, 없으면 `git log -1 --format=%H --diff-filter=D -- '<path>'`로 삭제 커밋 `D`를 찾아 `git show 'D^:<path>'`로 읽는다. Spec 링크는 `/flow-docs`가 갱신한 `docs/specs/` 문서다 |
| `/flow-done` | 토픽 | `localDir`이 `docs/_local/topics/<topic>`과 정확히 같을 때만 로컬 폴더를 지우고 토픽을 제거한다. 폴더가 이미 없으면 삭제를 건너뛴다. 아카이브는 없다 |
| `/flow-worktree teardown` | — | 아카이브 가드 대신 "worktree `dev-context.json`에서 토픽 제거됨"과 "브랜치 병합됨"을 확인한다. sync-back은 없다 |

PR diff에는 세 토픽 문서가 삭제로만 나타난다. 확정 커밋이 토픽 브랜치를 만들기 전에 기준 브랜치에 들어가므로 토픽 브랜치는 삭제만 더한다. 병합 뒤 기준 브랜치에 `docs/topics/<topic>/`가 없다.

### `topic-docs.js` 서브커맨드

공통 전제는 hub의 체크아웃 브랜치가 토픽의 기준 브랜치(`resolve-base --pin`)와 같다는 것이다. 다르면 `branch-mismatch`로 멈춘다. 모든 커밋은 경로를 지정해(`git add -- <paths>` 뒤 `git commit -- <paths>`) hub의 다른 변경을 섞지 않는다.

**원격 동기화** (`commit`·`retire` 공통)

커밋할 변경이 있으면 stdin 메시지를 먼저 읽고(비어 있으면 아무것도 바꾸지 않고 종료 코드 1), `config.git.pushRemote`에서 기준 브랜치를 한 번 가져와 HEAD와 비교한다. "앞섬"은 로컬에만, "뒤처짐"은 원격에만 커밋이 있다는 뜻이며 첫 일치 행을 적용한다.

| 앞섬 | 뒤처짐 | 커밋할 변경 | 동작 |
|---|---|---|---|
| 예 | 예 | 무관 | `base-diverged`로 멈춘다 |
| 아니오 | 예 (이 토픽 폴더가 원격과 다름) | 무관 | `remote-topic-changed`로 멈춘다 |
| 아니오 | 예 | 있음 | fast-forward한 뒤 커밋하고 push한다. 실패하면 `fast-forward-failed`로 멈춘다 |
| 아니오 | 예 | 없음 | 아무것도 바꾸지 않고 성공으로 끝난다 |
| 무관 | 아니오 | 무관 | 변경이 있으면 커밋하고, 앞선 커밋이 있으면 push한다 |

- fast-forward는 `git merge --ff-only --no-autostash --no-overwrite-ignore`로 한다. 겹치는 로컬 변경이나 같은 경로의 ignored 파일이 있으면 git이 거부하고 로컬 상태는 그대로다.
- `branch.<base>.mergeOptions`와 `pull.twohead` 설정은 이 병합에서 덮어쓴다. `--squash`나 `-s ours`가 있으면 `--ff-only`여도 HEAD가 원격 커밋으로 옮겨지지 않기 때문이다. `mergeOptions`의 `--verify-signatures`·`--no-verify-signatures`는 다시 전달한다(전체 이름을 따옴표 없이 쓴 경우만 인식한다). 전역 `merge.verifySignatures`는 그대로 적용된다.
- 저장소의 `post-merge` 훅은 실행된다. 훅이 HEAD를 바꾸면 문서를 커밋하지 않고 `fast-forward-failed`로 멈추며, 이때 로컬 브랜치는 이미 바뀌었을 수 있다.
- 갈라진 이력을 맞추지 않고 재실행하면 `base-diverged`로 다시 멈춘다.

**`commit --kind=<spec|plan>`** (stdin: 커밋 메시지)

- 대상은 토픽의 `spec` 또는 `plan` 필드 경로다. `spec`이면 같은 폴더의 `spec-decisions.md`가 작업 트리나 HEAD 트리에 있을 때 함께 커밋한다.
- 대상 경로에 변경이 없으면 커밋하지 않고(`committed: null`) 이미 커밋된 상태로 본다. 변경이 있을 때만 stdin 메시지를 읽으며, 비어 있으면 실행 오류(종료 코드 1)다.
- 커밋 뒤(또는 커밋할 것이 없을 때) 앞선 로컬 커밋이 있으면 push한다. 그래서 "확정됐지만 커밋되지 않음"과 "커밋됐지만 push되지 않음"을 재실행으로 이어 갈 수 있다.
- 앞선 로컬 커밋 중 `docs/topics/` 밖을 바꾼 것이 있으면 push하지 않고 `unrelated-local-commits`로 멈춘다.
- push가 거절되면 rebase나 merge 커밋을 만들지 않고 `push-rejected`로 알린다.

**`check [--ref=<branch>]`**

- 스펙·계획(결정 기록은 작업 트리나 `<ref>`에 있을 때)이 `<ref>`에 커밋돼 있고 작업 트리와 같은지(추적되지 않은 변경 없음, `git diff` 없음) 확인한다. 기본 `<ref>`는 `resolve-base`(기록 고정 없음)의 기준 브랜치다.
- 쓰기 없이 판정만 한다. `/flow-worktree start`가 사용한다.

**`retire`** (stdin: 커밋 메시지)

- 폴더의 추적 파일에 커밋되지 않은 수정·추가가 작업 트리나 인덱스(스테이징)에 있으면 아무것도 지우지 않고 파일마다 `uncommitted-changes`를 보고한다. 삭제만 스테이징된 상태(이전 실행의 커밋 실패)는 이어 간다.
- `HEAD`에 추적되는 `docs/topics/<topic>/` 파일이 있으면 `git rm -r`로 지우는 경로 한정 커밋을 만들고 push한다. 추적되는 파일이 없으면 커밋하지 않는다.
- 삭제 뒤 폴더에 추적되지 않은 파일이 남으면 `untracked-left`로 알린다(커밋·push 결과는 그대로 보고한다).
- hub에서 `--discard-unfinished`로 버린 토픽의 추적 문서를 정리할 때 쓴다.

### `story-check --tracked-dir`

- `snapshot`은 `--tracked-dir`를 기준선(`<id>.baseline.json`의 `trackedDir`)에 기록한다. 이후 `verify`·`finalize`·`record-criteria`·`precommit`·`postcommit`이 그 폴더 아래 경로를 바뀐 경로와 커밋 경로 확인에서 뺀다. `--tracked-dir` 없이 snapshot하면 `trackedDir`은 `null`이고 추적 폴더도 일반 경로로 센다.
- 값은 끝 `/`를 지운 뒤 `^docs/topics/[A-Za-z0-9_-]+$`에 맞아야 한다. 저장소 밖 경로거나 이 형식이 아니면 거부한다(종료 코드 1). 기록된 `trackedDir`도 같은 형식이어야 하며 아니면 기록 형식 오류다.
- 이후 서브커맨드에 준 값은 기록 값과 같아야 한다. 다르면 거부한다.
- 계획 진행 표시만 바뀐 Story는 바뀐 경로가 0개라 `verify`에서 `no-change`가 된다.

### `dev-context.js migrate-layout`

- `docs/_local/backlog|active/<topic>/`의 각 토픽에서 `spec.md`·`spec-decisions.md`·`implementation-plan.md`를 `docs/topics/<topic>/`로, 나머지 파일(하위 디렉토리 포함)을 `docs/_local/topics/<topic>/`로 옮긴다.
- 등록 토픽의 `spec`·`plan`·`specReview`·`planReview` 값이 옛 접두(`docs/_local/backlog|active/<topic>/`)면 새 경로로 고치고, `localDir`이 없거나 비어 있으면 `docs/_local/topics/<topic>`을 기록한다.
- 이동 목록과 충돌·링크를 먼저 계산하고, 오류(심볼릭 링크, 같은 토픽이 두 단계 폴더에 있음, 대상에 다른 내용의 파일이 있음)가 있으면 아무것도 옮기지 않고 멈춘다. 대상에 같은 내용의 파일이 이미 있으면 원본만 지운다.
- 커밋하지 않고 git을 호출하지 않는다. 두 번 실행해도 결과가 같다. `docs/_local/done/`은 읽지도 건드리지도 않는다.

### teardown 가드

- "토픽 제거됨"은 worktree의 `dev-context.json`으로 판정한다. `/flow-done`이 worktree 세션에서 실행되어 그 사본에서 토픽을 지운다.
- 결과 줄 `topic=removed`이면 worktree 제거에 성공한 뒤 hub의 `dev-context.json`에 같은 토픽이 남아 있을 때 `remove-topic`으로 지우고, hub 토픽의 `localDir`이 정확히 `docs/_local/topics/<topic>`이면 hub의 로컬 폴더도 지운다.
- `--discard-unfinished`는 토픽이 아직 남아 있어도 worktree를 제거하고 버린 로컬 토픽 폴더 파일 목록을 stdout에 남긴다. 결과 줄은 `topic=discarded`이며 hub의 토픽 등록·로컬 폴더와 기준 브랜치의 추적 문서를 남기고 `topic-docs.js retire`를 포함한 정리 방법을 안내한다. 사용 중·판정 불가·재검사 실패는 넘지 않는다.
- `--keep-worktree`·`--keep-original`·`--discard-unarchived`는 없다.

## Constraints

- 추적 문서는 기준 브랜치에 직접 커밋·push한다. hub 체크아웃이 기준 브랜치가 아니거나 커밋·push가 실패하면 멈춘다. 상태 전이는 이미 끝났으므로 되돌리지 않는다.
- 자동으로 하는 이력 변경은 fast-forward뿐이다. push가 거절되거나 이력이 갈라져도 rebase, merge 커밋, stash, push 재시도를 자동으로 하지 않는다. 공유 기준 브랜치를 자동으로 재작성하지 않는다.
- 커밋은 경로를 지정해 hub의 다른 변경을 섞지 않는다.
- `topic-docs.js`는 토픽 이름 규칙(`^[A-Za-z0-9_-]+$`, 선행 `-`와 `null`·`__proto__`·`constructor`·`prototype` 금지)을 따르고, 문서 경로는 `docs/topics/<topic>/` 아래의 정규화된 상대 경로(`.`·`..`·빈 구간·역슬래시 없음)여야 한다.
- `/flow-done`과 teardown은 `localDir`이 정확히 `docs/_local/topics/<topic>`일 때만 로컬 폴더를 지운다.
- `migrate-layout`은 Story 진행 도중(기준선 기록 뒤, 커밋 전)에 실행하지 않는다.
- 이 토픽은 수동 계획 리뷰의 `current_topic` 의존, 확정 문서 수정·상태 되돌리기, `docs/specs/` 폴더 재편, PR 번호 저장·이슈 닫기 조건, 병렬 레인 모드, 기존 `done/` 아카이브의 정리·이전을 다루지 않는다.

### 설계 결정과 근거

| 항목 | 결정 | 근거 |
|---|---|---|
| 추적 대상 | `spec.md`, `implementation-plan.md`, `spec-decisions.md` | 리뷰 보고서는 토픽 16개에 246개이고 확정 뒤 다시 읽지 않는다 |
| 커밋 위치 | 기준 브랜치에 직접 커밋하고 바로 push | 다른 토픽을 병렬로 계획할 때 진행 중 토픽의 확정 문서를 볼 수 있어야 한다. 기준 브랜치에 보호 규칙이 없고 문서 직접 커밋 이력이 있다 |
| 삭제 시점 | `/flow-docs`에서 스펙·계획·결정 기록을 함께 삭제 | 최종 스펙에 반영된 뒤 토픽 문서는 유효하지 않다. 옛 스펙을 남기면 에이전트가 권위 있는 문서로 오인한다 |
| 계획 읽기 | `/flow-pr`이 삭제 직전 커밋에서 `git show`로 읽음 | 삭제 시점을 한 곳에 두면서 구현 중 보강된 최종 계획을 읽는다 |
| 리뷰 중 맥락 | 최종 리뷰(`/flow-review`)가 삭제보다 앞선다 | PR 전 스펙 삭제로 리뷰 맥락을 잃는 위험을 `/flow-review`가 `/flow-docs`보다 먼저인 순서로 피한다 |
| 아카이브 | 없음 | 이력은 git이 보존하고, 로컬 보고서는 PR 뒤 쓰임이 없다 |
| 폴더 구조 | 추적 `docs/topics/<topic>/`, 로컬 `docs/_local/topics/<topic>/`, 단계 폴더 없음 | 단계는 `dev-context` 상태가 이미 표현한다. 추적 파일 이동은 이동 커밋을 만든다. `.gitignore` 패턴 방식은 배포가 `.gitignore`를 동기화하지 않아 위험하다 |
| 진행 표시 | 다음 Story 커밋에 포함(마지막 Story는 삭제 커밋에서 소멸), `story-check` 판정에서 제외 | 진행 이력이 커밋마다 남고 커밋 수가 늘지 않는다. `**Done**` SHA는 자기 커밋에 넣을 수 없다. `no-change` 판정이 유지된다 |
| 계획 확정 커밋의 주체 | `/flow-plan` | 수동 리뷰에서는 외부 엔진이 `plan:confirmed`를 쓴다. 엔진에 커밋·push를 맡기지 않는다 |
| push 실패 | 멈추고 알림, 자동 rebase 없음 | 공유 기준 브랜치를 자동으로 재작성하지 않는다 |
| 옛 구조 토픽 | 일회성 `migrate-layout` | 스크립트가 두 구조를 동시에 지원하지 않게 한다 |
| teardown 판정 기준 | worktree `dev-context.json`, hub 사본은 제거 성공 뒤 정리 | `/flow-done`이 worktree 세션에서 실행된다. hub 사본을 두면 끝난 토픽이 hub에 계속 남는다 |
| teardown 옵션 | `--discard-unfinished`, `--keep-worktree`·`--keep-original` 없음 | sync-back·핸드오프 원본이 없어 두 옵션의 대상이 없다. 버리는 것은 로컬 보고서뿐이라 우회 의미가 "미완료 토픽 제거"다 |
| 새 필드 | `localDir`(값 `docs/_local/topics/<topic>`), `spec`·`plan`은 추적 경로 유지 | 스크립트가 용도에 맞는 폴더를 고른다 |
| 라운드 사이 편집 | 커밋된 추적 스펙의 라운드 사이 편집은 변조로 보지 않고 라운드 중 편집만 변조로 판정한다 | `review-guard` 테스트로 확인했다 |

## Decisions

| Decision | Rationale |
|---|---|
| 원격만 앞서고 이 토픽 폴더는 같은 경우: 커밋할 변경이 있으면 자동 fast-forward | 기존 커밋을 바꾸지 않고, PR 병합 직후에도 멈추지 않는다 |
| 갈라진 경우: 커밋 전에 멈춤 | 자동 rebase·merge는 공유 기준 브랜치의 이력을 바꾼다 |
| 원격이 같은 토픽 폴더를 바꾼 경우: 항상 멈춤 | 어느 쪽이 확정본인지 자동으로 정할 수 없고, 폐기하면 원격의 새 파일까지 지울 수 있다 |
| `--no-autostash`: 항상 붙임 | 사용자가 autostash를 켜 두면 겹친 파일에 충돌 표시가 남는다 |
| `--no-overwrite-ignore`: 항상 붙임 | git 기본 동작은 같은 경로의 ignored 파일을 알리지 않고 덮어쓴다 |
| 커밋할 변경이 없을 때: fast-forward하지 않음 | 할 일이 없는 재실행이 작업 트리를 바꾸거나 실패하지 않게 한다 |
