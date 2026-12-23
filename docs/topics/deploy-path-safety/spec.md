# 배포 경로 안전 Spec

**Status**: Draft
**Date**: 2026-12-23
**Author**: @mario
**Issue**: #187

> **Scope**: `scripts/deploy-harness.sh`와 `scripts/undeploy-harness.sh`가 폴더 링크나 `CDPATH` 때문에 의도하지 않은 경로를 쓰지 않게 한다. 이슈 #192도 이 스펙에서 해결한다.

## 1. Overview

### 1.1 Background

- 두 스크립트는 `<대상>/<상대 경로>`를 그대로 지운다. 경로 중간의 폴더가 링크이면 대상 밖의 파일이 지워진다. 지금은 `.harness`와 `.harness/runtime`이 링크인 경우만 거부한다.
- 2026-12-23에 저장소의 임시 사본에서 재현했다.
  - 배포 해제는 바깥 파일과, 그 때문에 비게 된 바깥 폴더를 지웠다.
  - 배포의 옛 파일 정리도 rsync와 cp 경로 모두 바깥 파일을 지웠다. 이어지는 복사에서 rsync는 링크를 실제 폴더로 바꾸고, cp는 옛 파일을 지운 상태로 실패했다.
- `CDPATH`에 `scripts` 폴더를 가진 경로가 있으면 `cd "$(dirname "$0")"`가 다른 폴더로 가고 경로를 한 번 더 출력한다. 두 스크립트와 `scripts/verify-deploy-parity.sh`는 시작하지 못한다. `src/.claude/scripts/status-line.sh`와 셸 시험 10개도 같은 방식으로 자기 폴더를 잘못 계산한다.

### 1.2 Purpose

대상 밖의 파일을 지우지 않고, 사용자의 셸 설정과 관계없이 같은 폴더에서 동작하게 한다.

### 1.3 Coupling Rationale

두 문제는 같은 두 스크립트의 경로 계산을 고치고 같은 시험 파일을 쓴다. 함께 고치면 배포 시험을 한 번만 하면 된다.

## 2. Goals

- **G1**: 하네스 파일의 상위 폴더 중 하나라도 링크이면 두 스크립트가 대상과 링크가 가리키는 곳을 바꾸지 않고 종료 코드 1로 끝난다.
- **G2**: 새 링크 검사로 중단할 때 링크인 폴더를 모두 알려 준다. 링크 아래의 폴더는 검사하지 않으므로 알리지 않는다. 기존 검사가 먼저 중단하면 지금의 메시지만 낸다(3.1의 검사 순서).
- **G3**: dry-run도 같은 검사를 하고 같은 메시지와 종료 코드로 끝난다.
- **G4**: `CDPATH`가 있어도 두 스크립트, `verify-deploy-parity.sh`, `status-line.sh`가 자기 저장소를 쓴다. 두 스크립트는 상대 경로로 준 대상도 현재 폴더를 기준으로 찾는다.
- **G5**: G1~G4를 시험으로 확인하고, 셸 시험 10개도 `CDPATH`가 있는 환경에서 자기 폴더를 바르게 찾는다.

## 3. Architecture

### 3.1 링크 검사

| | 배포 | 배포 해제 |
|---|---|---|
| 검사할 파일 목록 | 이전 매니페스트의 파일(`PREV_FILES_LIST`)과 이번에 설치할 파일(`CURRENT_FILES_LIST`) | 매니페스트의 파일과 `load_plan`이 더한 `setup.sh`(`FILES_LIST`) |
| 검사할 폴더 | 목록에 있는 각 파일의 모든 상위 폴더. 대상 폴더 자신은 제외한다 | 같음 |
| 시점 | 대상에 처음 쓰거나 지우기 전 | `load_plan`으로 목록을 읽은 직후. 잠금을 얻었으면 목록을 다시 읽은 뒤 한 번 더 |
| 적용 | 외부 배포, 자기 동기화, dry-run | `--apply`, dry-run |

- 링크가 대상 안을 가리키거나 끊어져 있어도 중단한다.
- 각 파일의 상위 폴더를 대상 폴더 쪽부터 차례로 검사하고, 첫 링크를 만나면 그 경로만 기록한 뒤 다음 파일로 넘어간다. 링크 아래는 대상 밖일 수 있어 보지 않는다. 같은 링크는 한 번만 출력한다.
- 하네스 파일의 상위 폴더가 아닌 링크는 막지 않는다. 예: 사용자가 만든 `.claude/skills/my-skill`.
- 마지막 구성 요소인 파일 자체가 링크인 경우는 막지 않는다. 삭제는 링크만 지우고 바깥 파일은 그대로다.
- 이전 매니페스트가 없거나 읽을 수 없으면 배포는 이번에 설치할 파일만으로 검사한다.
- 검사 순서: 대상을 바꾸지 않고 중단하는 기존 검사를 모두 먼저 하고, 새 검사는 그 뒤에 한다. 실제 실행과 dry-run이 같다.
  - 배포의 기존 검사: `check_runtime_ownership` 전체(`.harness`·`.harness/runtime`의 링크와 권한, `setup.sh`가 폴더인지, `.venv`의 소유권).
  - 배포 해제의 기존 검사: `refuse_unsafe_paths` 전체, 매니페스트가 없거나 목록이 빈 경우.
  - 기존 검사가 중단하면 지금의 메시지와 종료 코드로 끝나고 새 검사는 하지 않는다. 다른 상위 폴더의 링크는 사용자가 그 문제를 고치고 다시 실행할 때 알린다.
  - `setup.sh`가 폴더를 가리키는 링크이면 지금처럼 기존 검사가 폴더로 보고 중단한다. 파일 자체가 링크인 경우를 허용하는 규칙은 기존 검사를 통과한 뒤에만 적용한다.
- 새 검사의 메시지에는 링크인 폴더 전부, 아무것도 바꾸지 않았다는 사실, 링크를 치우고 다시 실행하라는 안내를 넣는다. 언어는 각 스크립트의 지금 언어(배포는 영어, 배포 해제는 한국어)를 따른다.

### 3.2 CDPATH

두 스크립트, `verify-deploy-parity.sh`, `status-line.sh`, 다음 셸 시험 10개는 첫 `cd` 전에 `unset CDPATH`를 실행한다.

- `scripts/`: `deploy-harness.test.sh`, `deploy-harness-runtime.test.sh`, `undeploy-harness.test.sh`, `harness-runtime-guard.test.sh`, `harness-runtime-run.test.sh`, `harness-runtime-setup.test.sh`, `harness-runtime-uv.test.sh`
- `src/.claude/scripts/status-line.test.sh`
- `src/.claude/skills/wf-worktree-context/scripts/`: `provision.test.sh`, `teardown.test.sh`

### 3.3 시험

| 대상 | 경우 | 기대 결과 |
|---|---|---|
| 배포(rsync, cp), 배포 해제 | 최상위 폴더(`.claude`), 중간 폴더(`.harness/rules`), 끊어진 링크, 대상 안을 가리키는 링크. 실제 실행과 dry-run | 종료 코드 1, 링크 경로 출력, 대상과 바깥 폴더가 그대로 |
| 배포, 배포 해제 | `.claude/rules`와 `.agents`가 함께 링크 | 두 경로를 한 번씩 모두 출력 |
| 배포, 배포 해제 | `.claude`가 링크이고, 그것이 가리키는 폴더 안의 `rules`도 링크 | `.claude`만 출력 |
| 배포 | `.claude`가 링크이면서 하네스의 것이 아닌 `.venv`가 있음 | 기존 메시지만 출력, 종료 코드 1, 대상이 그대로 |
| 배포 해제 | `.claude`가 링크이면서 매니페스트가 없거나 목록이 빔 | 기존 메시지만 출력, 종료 코드 1, 대상이 그대로 |
| 배포, 배포 해제 | `.claude`가 링크이면서 `.harness`가 링크, `.harness/runtime`이 링크, `setup.sh`가 폴더, `setup.sh`가 폴더를 가리키는 링크인 네 경우. 실제 실행과 dry-run | 기존 메시지만 출력하고 `.claude`는 언급하지 않음, 종료 코드 1, 대상과 바깥 폴더가 그대로 |
| 자기 동기화 | 중간 폴더가 링크 | 종료 코드 1, 저장소와 바깥 폴더가 그대로 |
| 배포 | 이전 매니페스트에만 있는 파일의 상위 폴더가 링크 | 종료 코드 1, 바깥 파일 유지 |
| 배포 해제 | 첫 링크 검사를 통과하고 잠금을 기다리는 동안 상위 폴더가 링크로 바뀜 | 잠금을 얻은 뒤 새 링크의 경로를 출력하고 종료 코드 1, 아무것도 지우지 않음 |
| 배포, 배포 해제 | 하네스와 관계없는 폴더 링크 | 성공, 링크와 바깥 폴더 유지 |
| 배포 해제 | 파일 자체가 링크 | 성공, 링크만 삭제되고 바깥 파일 유지 |
| 배포, 배포 해제, `verify-deploy-parity.sh`, `status-line.sh` | `CDPATH`에 같은 이름의 폴더가 있고 스크립트를 상대 경로로 실행 | `CDPATH`가 없을 때와 같은 저장소를 사용 |
| 배포, 배포 해제 | `CDPATH`에 대상과 같은 이름의 폴더가 있고 대상을 상대 경로로 지정 | 현재 폴더 아래의 대상을 사용 |
| 셸 시험 10개 | `CDPATH`에 시험 폴더와 같은 이름의 폴더를 두고 상대 경로로 실행(구현 검증 때 한 번) | `CDPATH`가 없을 때와 같은 결과 |

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 링크를 만났을 때 | 전체 중단 | 사용자 결정(2026-12-23). 일부만 남기면 배포 해제는 매니페스트가 지워져 남은 파일을 다시 해제할 수 없고, 배포는 버전이 섞인다 |
| 대상 안을 가리키는 링크 | 똑같이 중단 | 규칙이 하나로 단순하고 `.harness`의 지금 동작과 같다 |
| 검사 위치 | 각 셸 스크립트 안 | 배포 해제는 루트의 `deploy-manifest.js` 사본을 쓴다. 새 하위 명령을 넣으면 사본이 옛 버전일 때 실패한다 |
| `CDPATH` 방어 | 첫머리에서 `unset CDPATH` | 한 줄이 그 스크립트의 모든 `cd`와 자식 프로세스를 보호한다. git의 `git-sh-setup`도 같은 방법을 쓴다 |
| 링크로 연결된 worktree에 배포 | 중단 | 배포된 프로젝트의 worktree는 `.claude`가 본 저장소를 가리키는 링크일 수 있다. 지금은 그런 worktree에 배포하면 본 저장소의 파일을 지울 수 있다 |

## 5. Non-goals

- `.gitignore`나 `.harness-backups`가 링크인 경우. `.gitignore`가 링크이면 배포는 하네스 블록이 없을 때 링크를 따라 블록을 덧붙이고, 옛 블록을 지울 때(배포 해제 포함)는 링크를 일반 파일로 바꾼다. `.harness-backups`가 링크이면 그 안에 백업을 만든다. 모두 바깥의 기존 내용을 지우지는 않는다.
- cp 경로에서 파일 자체가 링크이면 복사가 실패하는 기존 동작.
- 마지막 링크 검사 뒤에 다른 프로세스가 폴더를 링크로 바꾸는 경쟁. 셸의 `rm`으로는 완전히 막을 수 없다.
- `provision.sh`·`teardown.sh`의 `--main`에 상대 경로를 준 경우. 기본값은 절대 경로라 영향이 없다.
- 링크로 폴더를 공유하는 프로젝트의 배포 지원.

## 6. Open Questions

없음.

## 7. Related Documents

- `docs/specs/infrastructure/deploy-manifest.md` — 배포 흐름과 옛 파일 정리
- `docs/specs/infrastructure/harness-uv-runtime.md` — 배포와 배포 해제의 소유권 확인, 잠금
- `docs/specs/infrastructure/src-layout.md` — 자기 동기화와 외부 배포
- `docs/specs/statusline.md` — 상태줄 스크립트
- 선례: [pnpm GHSA-72r4-9c5j-mj57](https://github.com/pnpm/pnpm/security/advisories/GHSA-72r4-9c5j-mj57)(지울 목록 전체를 먼저 검사), [git-sh-setup.sh](https://github.com/git/git/blob/master/git-sh-setup.sh)(`unset CDPATH`)
- 이슈 #187, #192. PR 본문에는 두 이슈를 모두 닫는 줄을 넣는다.
