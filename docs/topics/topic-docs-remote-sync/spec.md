# 토픽 문서 확정 커밋의 원격 동기화 Spec

**Status**: Draft
**Date**: 2026-12-23
**Author**: @mario
**Issue**: #172

> **Scope**: `topic-docs.js`의 `commit`·`retire`가 커밋을 만들기 전에 원격 기준 브랜치와 맞추는 동작, 그 결과를 알리는 안내

## 1. Overview

### 1.1 Background

`publish()`는 커밋을 먼저 만들고 그다음에 원격을 가져온다. PR을 원격에서 병합한 직후처럼 로컬이 뒤처져 있으면 커밋은 남고 push는 `push-rejected`로 거절된다. 사용자가 이력을 손으로 정리해야 한다.

### 1.2 Purpose

원격이 앞서 있으면 커밋 전에 맞추거나 멈춰, 이 경우에 push할 수 없는 커밋이 로컬에 남지 않게 한다.

## 2. Goals

- **G1**: 원격만 앞서 있고, 원격이 이 토픽 폴더를 바꾸지 않았고, 커밋할 변경이 있으면 fast-forward한 뒤 커밋하고 push한다. 원격이 이 토픽 폴더를 바꿨으면 커밋할 변경이 있어도 `remote-topic-changed`로 멈추는 것이 우선한다. 나머지 경우는 3.1의 표가 정한다.
- **G2**: 맞출 수 없으면 커밋을 만들기 전에 멈추고 이유와 해결 방법을 알린다.
- **G3**: 기존 커밋과 hub의 다른 로컬 변경을 바꾸지 않는다.

## 3. Architecture

### 3.1 처리 순서

`commit`과 `retire`가 함께 쓰는 `publish()`를 바꾼다. 기준 브랜치 확인(`base-not-configured`, `branch-mismatch`)은 지금과 같다.

1. 커밋할 변경이 있으면 stdin 메시지를 읽는다. 비어 있으면 지금처럼 종료 코드 1이며, fast-forward도 하지 않는다.
2. push할 원격(`config.git.pushRemote`)에서 기준 브랜치를 가져온다. 실패하면 커밋하지 않고 `fetch-failed`로 멈춘다.
3. 아래 표의 첫 일치 행을 적용한다. "앞섬"은 로컬에만, "뒤처짐"은 원격에만 커밋이 있다는 뜻이다.

| 앞섬 | 뒤처짐 | 커밋할 변경 | 동작 |
|---|---|---|---|
| 예 | 예 | 무관 | 커밋하지 않고 `base-diverged`로 멈춘다 |
| 아니오 | 예 (이 토픽 폴더가 바뀜) | 무관 | 아무것도 바꾸지 않고 `remote-topic-changed`로 멈춘다 |
| 아니오 | 예 | 있음 | fast-forward한 뒤 4로 간다. 실패하면 커밋하지 않고 `fast-forward-failed`로 멈춘다 |
| 아니오 | 예 | 없음 | 아무것도 바꾸지 않고 `publish()`를 성공으로 끝낸다. `retire`의 `untracked-left` 확인은 지금처럼 그 뒤에 한다 |
| 무관 | 아니오 | 무관 | 4로 간다 |

"아무것도 바꾸지 않고"는 HEAD, 인덱스, 작업 트리를 그대로 둔다는 뜻이다. 2에서 가져오면서 원격 추적 ref는 갱신될 수 있다.

"이 토픽 폴더가 바뀜"은 `docs/topics/<topic>/`의 내용이 HEAD와 가져온 기준 브랜치에서 다르다는 뜻이다. 원격의 추가, 수정, 삭제를 모두 포함한다. 그래서 `commit`은 원격과 다른 문서를 확정본으로 인정하지 않고, `retire`는 원격에서 새로 들어온 파일을 지우지 않는다.

4. 변경을 다시 확인해 남아 있으면 커밋하고, 앞선 커밋이 있으면 push한다. `unrelated-local-commits` 검사는 지금과 같다.

fast-forward는 `git merge --ff-only --no-autostash --no-overwrite-ignore`로 한다. 가져온 뒤 push하기 전에 원격이 또 바뀌면 지금처럼 `push-rejected`이고 커밋은 남는다. 이력을 맞추지 않고 다시 실행하면 `base-diverged`로 멈춘다.

### 3.2 출력과 안내

- 출력 JSON에 `fastForwarded`(당겨 온 커밋 수, 없으면 0)를 더한다. 1 이상이면 `/flow-spec`과 `/flow-plan`이 기준 브랜치를 옮겼다고 알린다.
- `base-diverged`의 `detail`에는 앞선 커밋 수와 뒤처진 커밋 수를 적는다. 안내는 기존 `push-rejected` 문구를 함께 쓴다.
- `fast-forward-failed`의 `detail`에는 겹친 파일이 보이도록 git 오류 전체를 한 줄로 적는다. 로컬 변경을 정리하고 다시 실행하라는 안내를 새로 둔다.
- `remote-topic-changed`의 `detail`에는 바뀐 파일을 적는다. 원격의 변경을 확인하고 직접 맞춘 뒤 다시 실행하라는 안내를 새로 둔다.
- 이 안내는 스펙 커밋, 계획 커밋, `/flow-plan`의 스펙 커밋 확인, 분할 부모 폐기에 모두 적용한다.

### 3.3 검증

임시 원격과 hub를 쓰는 `topic-docs.test.js`에서 확인한다.

- 원격만 앞서고 토픽 폴더는 원격과 같으며 커밋할 변경이 있음: `commit`·`retire`가 한 번에 push까지 끝나고, 새 커밋의 부모가 원격 커밋이다. 무관한 수정·스테이징은 그대로다.
- 겹치는 로컬 변경: `merge.autostash=true`여도 HEAD, 파일 내용, stash 목록이 그대로이고 커밋이 없다. 원격이 새로 추적하는 파일과 같은 경로에 ignored 파일이 있을 때도 `fast-forward-failed`로 멈추고 같은 상태를 유지한다.
- 갈라진 이력, 가져오기 실패: HEAD가 그대로다.
- 커밋할 변경이 없고 원격만 앞섬: 토픽 폴더가 원격과 같으면 HEAD가 그대로이고 `ok:true`다.
- 원격이 토픽 폴더의 파일을 추가, 수정, 삭제한 경우 각각: `commit`(변경 유무 모두)과 `retire`가 `remote-topic-changed`로 멈추고, HEAD와 폴더의 파일이 그대로다.
- 빈 메시지: 원격이 앞서 있어도 HEAD가 그대로다.
- 앞선 문서 커밋만 있음: 지금처럼 재실행으로 push한다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 원격만 앞서고 이 토픽 폴더는 같은 경우 | 커밋할 변경이 있으면 자동 fast-forward | 기존 커밋을 바꾸지 않고, PR 병합 직후에도 멈추지 않는다 |
| 갈라진 경우 | 커밋 전에 멈춤 | 자동 rebase·merge는 공유 기준 브랜치의 이력을 바꾼다 |
| 원격이 같은 토픽 폴더를 바꾼 경우 | 항상 멈춤 | 어느 쪽이 확정본인지 자동으로 정할 수 없고, 폐기하면 원격의 새 파일까지 지울 수 있다 |
| `--no-autostash` | 항상 붙임 | 사용자가 autostash를 켜 두면 겹친 파일에 충돌 표시가 남는 것을 실험으로 확인했다 |
| `--no-overwrite-ignore` | 항상 붙임 | git 기본 동작은 같은 경로의 ignored 파일을 알리지 않고 덮어쓰는 것을 실험으로 확인했다 |
| 커밋할 변경이 없을 때 | fast-forward하지 않음 | 할 일이 없는 재실행이 작업 트리를 바꾸거나 실패하지 않게 한다 |

## 5. Non-goals

- 자동 rebase, merge 커밋, stash
- push 직전 경합의 자동 재시도
- `docs/topics/` 밖을 바꾼 로컬 커밋의 검사 시점 변경
- fast-forward 뒤 하네스 루트 사본의 자동 동기화

## 6. Open Questions

없음

## 7. Related Documents

- `docs/specs/topic-docs.md`, `docs/specs/workflows/spec.md`: 구현 뒤 동작 설명을 갱신한다
- `src/.harness/rules/git-workflow.md`: "Topic Document Commits"의 규칙을 갱신한다
