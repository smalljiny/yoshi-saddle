# worktree 프로비저닝 수정: 패키지 관리자 판별과 상태 사본 범위 Spec

**Status**: Draft
**Date**: 2026-12-16
**Author**: @mario

> **Scope**: `wf-worktree-context`의 `provision.sh`가 의존성을 설치하는 방식(7·8단계)과 worktree `dev-context.json` 사본을 만드는 방식(5단계), 그리고 이를 위한 `dev-context.js` 명령 하나.

## 1. Overview

### 1.1 Background

- **#118**: 7단계는 `package.json`이 있으면 무조건 `pnpm install`을 실행하고, 8단계는 `pnpm-lock.yaml`에 변화가 있으면 `git checkout -- pnpm-lock.yaml`로 되돌린다. `pnpm-lock.yaml`을 커밋하지 않은 프로젝트에서는 7단계가 추적되지 않는 lockfile을 만들고, 8단계의 `git checkout`이 실패해 `set -e`로 스크립트가 종료된다(exit 1). 이때 worktree와 브랜치는 이미 만들어졌고 세션은 뜨지 않는다. 8단계만 막아도 npm 프로젝트에는 pnpm 구조의 `node_modules`와 추적되지 않는 `pnpm-lock.yaml`이 남는다.
- **#120**: 5단계는 main의 `dev-context.json`을 통째로 복사한다. 그래서 worktree 사본에 hub에 등록된 다른 토픽도 들어간다. worktree에서 `/flow-done`이 대상 토픽을 지우면 `remove-topic`이 `current_topic`을 남은 다른 토픽으로 바꾼다. 그 뒤 세션 시작 훅과 `/flow-topic`이 그 토픽을 현재 토픽으로 보여 주고, 이 worktree에서 다른 토픽의 상태를 바꿀 수 있다.
- 리서치(`docs/research/research-worktree-provision-fixes-20261216010553.md`): Node 도구들은 대개 lockfile 종류로 패키지 관리자를 정하고, lockfile을 쓰지 않는 고정 설치(`npm ci`, `--frozen-lockfile`)를 쓴다.

### 1.2 Purpose

`/flow-worktree start`가 패키지 관리자와 lockfile 커밋 여부에 관계없이 끝까지 성공하게 하고, worktree가 자기 토픽의 상태만 갖게 한다. 예외: #118로 생긴 추적되지 않는 lockfile이 남은 기존 worktree는 그 파일을 지울 때까지 S3 검증에서 멈춘다(§2 목표 2).

### 1.3 Coupling Rationale

두 수정은 같은 스크립트의 서로 다른 단계를 고친다. 각각 따로 배포·되돌릴 수 있지만, 목표가 2개뿐이고 테스트 픽스처(`provision.test.sh`)와 참조 문서(`docs/specs/worktree-provisioning.md`)를 함께 쓰므로 한 PR로 묶는다.

## 2. Goals

1. **패키지 관리자 판별**: 7단계는 worktree에서 git이 추적하는 lockfile로 관리자를 정하고 고정 설치를 실행한다.

   | 추적 lockfile | 명령 |
   |---|---|
   | `pnpm-lock.yaml` | `pnpm install --frozen-lockfile` |
   | `package-lock.json` | `npm ci` |
   | `yarn.lock` | `yarn install --frozen-lockfile` |
   | `bun.lock` 또는 `bun.lockb` | `bun install --frozen-lockfile` |

2. **판별 불가 시 건너뛰기**: 추적되는 lockfile이 없거나, 서로 다른 관리자의 lockfile이 둘 이상이거나, 판별한 관리자 명령이 PATH에 없으면 설치하지 않는다. 이유와 수동 설치 안내를 WARN으로 출력하고 계속한다. 설치 실패(lockfile과 `package.json` 불일치 포함)도 지금처럼 WARN을 출력하고 계속한다.
   - **#118로 남은 미추적 lockfile**: 이전 실행이 남긴 추적되지 않는 lockfile(예: `pnpm-lock.yaml`)은 판별에 쓰지 않고, 지우거나 옮기지 않는다(사용자 파일일 수 있다). 그 파일이 남은 worktree를 다시 프로비저닝하면 `provision.sh`는 종료 코드 0으로 끝나지만 9단계 `git status --short`에 그 파일이 나오므로, `flow-worktree` S3 게이트가 기존 규칙대로 검증 실패로 판정해 로그를 보여 주고 세션을 시작하지 않는다. 사용자는 그 파일을 지우고 다시 실행한다. 이 경로는 게이트 규칙을 바꾸지 않으며, `wf-worktree-context` SKILL.md에 이 복구 방법을 한 줄로 적는다.
3. **8단계 제거**: 고정 설치는 lockfile을 쓰지 않으므로 lockfile 되돌리기 단계를 없앤다.
4. **상태 사본 범위**: `dev-context.js scope-topic --topic=<t>`를 추가한다. 이 명령은 상태 파일(`DEV_CONTEXT_PATH` 또는 기본 경로)의 `topics`에 `<t>`만 남기고, `current_topic`을 `<t>`로 두며, `config`와 그 밖의 최상위 키는 유지한다. 단 `updatedAt`은 기존 원자적 쓰기(`writeContext`)가 저장 시각으로 갱신한다. `<t>`가 없으면 `topic not found`를 출력하고 종료 코드 3으로 끝난다(`remove-topic`과 같은 규칙).
5. **5단계 적용**: `provision.sh`는 `current_topic` 쓰기(`set-field`) 대신 실행마다 worktree 사본에 `scope-topic`을 실행한다. worktree에서 `/flow-done`을 실행하면 `current_topic`이 `null`이 된다.
   - **실행할 CLI**: worktree의 `.harness`가 아니라 hub의 `$MAIN/.harness/scripts/dev-context.js`를 `DEV_CONTEXT_PATH="$WT/docs/_local/dev-context.json"`로 지정해 실행한다(`resolve_base`가 main 상태 파일을 읽는 방식과 같은 형태). hub의 `.harness`는 실행 중인 `provision.sh`와 같은 배포본이므로 `scope-topic`이 있다. 1b 단계가 self-sync를 건너뛰거나 3단계가 기존 `.harness` 사본을 재사용해도 결과는 같다.
   - **기존 worktree 재실행**: `scope-topic`이 없는 옛 `.harness` 사본을 가진 worktree를 새 `provision.sh`로 다시 실행하면, 상태 사본에서 다른 토픽이 지워지고 `current_topic`이 대상 토픽이 된다. 그 worktree의 `.harness` 사본은 바꾸지 않는다(사본 갱신은 이 토픽 범위가 아니다). 9단계 격리 확인은 지금처럼 worktree의 `.harness`로 실행하며, 읽기만 하므로 옛 사본으로도 동작한다.
   - **실패**: 대상 토픽이 worktree 사본에 없으면(예: worktree에서 `/flow-done`을 마친 뒤 재실행) `scope-topic`이 종료 코드 3으로 끝나고 `set -e`로 스크립트가 멈춘다. 상태 사본은 바뀌지 않는다.

## 3. Architecture

| 구성 요소 | 변경 |
|---|---|
| `src/.claude/skills/wf-worktree-context/scripts/provision.sh` | 7단계 판별·고정 설치, 8단계 삭제, 5단계 `scope-topic` 호출(hub CLI + `DEV_CONTEXT_PATH`) |
| `src/.harness/scripts/dev-context.js` | `scope-topic` 명령 (입력 검증, 기존 원자적 쓰기 사용) |
| `src/.claude/skills/wf-worktree-context/SKILL.md` | 주입 표의 `node_modules`·`dev-context.json` 행, 단계 요약 |
| `src/.claude/skills/meta-dev-context/SKILL.md` | `scope-topic` 명령 계약 |
| `docs/specs/worktree-provisioning.md` | 5단계(상태 사본 범위)와 7–8단계(설치 방식) 서술 갱신 |
| 테스트 | `provision.test.sh`: lockfile 시나리오(pnpm·npm·yarn·bun 명령 선택, 없음·복수·명령 없음, 고정 설치 실패 뒤 계속 진행), 다른 토픽 제거·재실행 정리, 미추적 `pnpm-lock.yaml`이 남은 worktree 재실행(종료 코드 0, 파일 보존, git status에 그 파일 표시). `dev-context.test.js`: `scope-topic` 단위 테스트 |

lockfile 판별은 `git -C "$WT" ls-files --error-unmatch <file>`로 추적 여부를 확인한다. 이전에 수동 설치로 worktree에 남은 추적되지 않는 lockfile은 판별에 쓰지 않는다.

## 4. Decisions

| Item | Decision | Rationale |
|---|---|---|
| 관리자 판별 근거 | 추적 lockfile만 사용 | 설치된 명령으로 판별하면 기기마다 결과가 달라진다. lockfile은 저장소가 정한 사실이다 |
| 설치 방식 | 고정 설치 | lockfile을 바꾸지 않으므로 되돌리기 단계와 추적 안 된 파일이 생기지 않는다 |
| lockfile 없음·복수 | 설치 건너뛰고 WARN | 근거 없이 관리자를 고르지 않는다. 사용자가 수동 설치한다 |
| 고정 설치 실패 | 일반 설치로 대체하지 않고 WARN | 대체하면 lockfile 변경과 되돌리기가 다시 필요하다. 수동 설치 안내로 충분하다 |
| #118로 남은 미추적 lockfile | 지우지 않고 기존 S3 게이트(git status clean)에 맡김 | 사용자 파일을 자동 삭제하지 않는다. 버그가 남긴 일회성 잔여물이라 수동 삭제 안내로 충분하다 |
| `packageManager` 필드 | 쓰지 않음 | lockfile이 없을 때 설치하면 새 lockfile이 생긴다(YAGNI) |
| 상태 사본 정리 위치 | `dev-context.js` 새 명령 | 입력 검증·원자적 쓰기·단위 테스트를 재사용하고 셸 안 JSON 처리를 피한다 |
| 정리 시점 | provision 실행마다 | 기존 worktree도 재실행으로 정리되고, 기존 `current_topic` 쓰기를 대체한다 |
| `scope-topic` 실행 CLI | hub(`$MAIN`)의 `dev-context.js` + `DEV_CONTEXT_PATH` | worktree `.harness` 사본은 옛 버전일 수 있다. hub CLI는 실행 중인 `provision.sh`와 같은 배포본이라 명령이 항상 있다 |

## 5. Non-goals

- `package.json`이 하위 디렉토리에만 있는 모노레포 형태 (지금처럼 worktree 루트의 `package.json`만 본다)
- Deno 등 Node 패키지 관리자가 아닌 도구
- worktree 상태를 hub로 되돌리는 동기화
- #119(세션 기동 명령) 등 다른 worktree 이슈

## 6. Open Questions

1. Yarn Berry(2+)가 `--frozen-lockfile`을 `--immutable`의 별칭으로 받아들이는지 구현 때 확인한다. 받아들이지 않으면 `.yarnrc.yml` 유무로 플래그를 나눈다.
2. 예전에 "알려진 stale lockfile drift"(커밋된 `pnpm-lock.yaml`이 `package.json`과 어긋남)를 되돌리던 프로젝트는 이제 고정 설치가 실패해 WARN만 남는다. 안내 문구에 수동 명령을 넣는 것으로 충분한지 확인한다.
3. `flow-worktree` S3는 실행·검증이 실패할 때만 `provision.sh` 로그를 보여 준다. 그래서 검증을 통과한 정상 경로에서는 §2 목표 2의 WARN(설치 건너뜀·실패와 수동 설치 안내)이 사용자에게 보이지 않는다. 정상 경로에서도 설치 WARN 줄을 보여 줄지 계획 단계에서 정한다.

## 7. Related Documents

- Issues: #118, #120
- `docs/specs/worktree-provisioning.md`
- `docs/research/research-worktree-provision-fixes-20261216010553.md`
