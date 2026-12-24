# 배포 백업 안전 Spec

**Status**: Draft
**Date**: 2026-12-24
**Author**: @mario
**Issue**: #195

> **Scope**: `scripts/deploy-harness.sh`와 `scripts/undeploy-harness.sh`의 백업이 대상 밖에 쓰지 않게 하고, 배포 해제가 `src/`의 헬퍼를 쓰게 한다. 이슈 #196도 이 스펙에서 해결한다.

## 1. Overview

### 1.1 Background

- 백업 폴더 이름은 초 단위 시각(`harness-deploy-<시각>`, `harness-undeploy-<시각>`)이라 예측할 수 있고, 이미 있는지 확인하지 않고 쓴다. 같은 이름의 링크가 `.harness-backups/` 안에 미리 있으면 백업이 링크를 따라 대상 밖의 파일을 덮어쓴다(#195).
- `.harness-backups` 자체가 링크이면 백업 전체가 대상 밖에 생긴다.
- 배포 해제는 git이 추적하지 않는 루트 `.harness/scripts/deploy-manifest.js`를 쓴다. `src/`의 헬퍼를 고친 커밋을 받아도 자기 동기화 전에는 옛 헬퍼로 동작하고, clone 직후에는 헬퍼가 없어 실패한다(#196).
- 2026-12-24에 저장소의 임시 사본에서 배포 해제로 위 세 문제를 재현했다(옛 헬퍼는 헬퍼가 없는 경우로 확인).

### 1.2 Purpose

백업과 배포 해제가 대상 밖의 파일을 바꾸지 않고, 받은 커밋의 헬퍼로 동작하게 한다.

### 1.3 Coupling Rationale

두 문제는 배포 해제 스크립트, 그 시험, 같은 참조 문서를 함께 고친다. #195의 배포 해제 시험은 #196이 바꾸는 시험용 저장소 사본에서 실행된다.

## 2. Goals

- **G1**: `.harness-backups/` 안에 어떤 링크가 미리 있어도 배포(rsync, cp)와 배포 해제의 백업이 대상 밖의 파일을 만들거나 바꾸지 않는다.
- **G2**: 백업을 만드는 실행에서 `.harness-backups`가 링크이면, 대상과 링크가 가리키는 곳을 바꾸지 않고 종료 코드 1로 끝난다.
- **G3**: 백업 폴더를 만들 수 없으면 대상의 기존 파일을 바꾸기 전에 종료 코드 1로 끝난다.
- **G4**: 루트 `.harness`가 없거나 옛 버전이어도 배포 해제가 `src/`의 헬퍼로 동작한다.

## 3. Architecture

### 3.1 백업 폴더 만들기 (두 스크립트)

- `mktemp -d "<대상>/.harness-backups/harness-<deploy|undeploy>-<시각>.XXXXXX"`로 만든다. `X`는 이름 끝에 둔다(BSD `mktemp`는 끝의 `X`만 바꾼다).
- 만드는 시점은 바꾸지 않는 검사를 모두 마친 뒤, 대상의 기존 파일을 처음 바꾸거나 지우기 전이다. 배포 해제에서는 잠금을 얻은 뒤, `.venv`를 지우기 전이다.
- 만든 뒤에 실제 경로를 `backup: <경로>`로 출력한다.
- dry-run, `--no-backup`, 자기 동기화에서는 만들지 않는다.
- 스크립트가 끝날 때(실패 포함) 이번 백업 폴더가 비어 있으면 지운다. `.harness-backups`도 이번 실행이 만들었고 비어 있으면 지운다. 백업할 것이 없는 첫 배포가 지금처럼 빈 폴더를 남기지 않게 한다.
- 폴더 권한은 `mktemp`가 정하는 `0700`이다. 안의 파일은 지금처럼 원본의 권한을 유지한다.

### 3.2 `.harness-backups`가 링크인 경우

| 실행 | 동작 |
|---|---|
| 백업하는 실행 | 중단, 종료 코드 1 |
| 그 실행의 dry-run | 똑같이 중단(실제 실행의 결과를 미리 알린다) |
| `--no-backup`, 자기 동기화 | 검사하지 않음 |

- 링크가 대상 안을 가리키거나 끊어져 있어도 중단한다.
- 검사는 `refuse_linked_parents` 바로 뒤에 한다. 배포 해제는 잠금을 얻은 뒤에도 다시 검사한다.
- 메시지는 링크의 경로, 아무것도 바꾸지 않았다는 사실, 링크를 치우거나 `--no-backup`을 쓰라는 안내를 담는다.

### 3.3 배포 해제의 헬퍼

- `HELPER`를 `$SOURCE_DIR/.harness/scripts/deploy-manifest.js`로 바꾼다. 루트 사본으로 대체하지 않으며, 파일이 없으면 지금처럼 중단한다.

### 3.4 바뀌는 파일

| 파일 | 변경 |
|---|---|
| `scripts/deploy-harness.sh` | 3.1, 3.2 |
| `scripts/undeploy-harness.sh` | 3.1, 3.2, 3.3 |
| `scripts/undeploy-harness.test.sh` | 저장소 사본에 루트 `.harness` 대신 `src/.harness`를 넣고 3.5의 시험을 추가 |
| `scripts/deploy-harness-runtime.test.sh` | 3.5의 배포 시험을 추가 |
| `scripts/verify-deploy-parity.sh` | 스냅샷이 새 백업 폴더 이름도 `BACKUP`으로 바꾸게 한다. 지금은 숫자만 있는 이름을 찾는다 |
| `docs/specs/infrastructure/deploy-manifest.md` | 백업, 링크 제약, 루트 사본 제약, 관련 결정 근거를 고친다 |
| `docs/specs/cross-platform-support.md` | 배포 해제가 루트 헬퍼를 읽는다는 제약을 지운다 |

### 3.5 확인 방법

시각을 고정해 옛 이름의 자리에 링크를 미리 놓고, 배포(rsync, cp)와 배포 해제에서 확인한다. G1과 G4의 시험은 고치기 전 코드에서 실패해야 한다.

- 옛 이름이 바깥 폴더를 가리키는 링크이거나, 옛 이름의 폴더 안 `.gitignore`가 바깥 파일을 가리키는 링크: 종료 코드 0, 바깥은 그대로, 백업은 대상 안의 새 폴더에 있다.
- `.harness-backups`가 바깥 폴더, 대상 안의 폴더, 없는 곳을 가리키는 링크: 실제 실행과 dry-run 모두 종료 코드 1, 대상과 바깥은 그대로다. `--no-backup`이면 성공한다.
- `.harness-backups`가 파일: 종료 코드 1, 대상의 기존 파일은 그대로다. 배포 해제에서는 `.venv`도 남는다.
- 백업할 것이 없는 첫 배포: `.harness-backups`가 남지 않는다.
- 백업 폴더를 만든 뒤 실패한 실행: 저장한 백업이 없으면(예: 배포 해제의 `.venv` 삭제 실패) 빈 폴더가 남지 않고, 이미 저장한 백업이 있으면 그대로 남는다.
- 루트 `.harness`가 없는 저장소와, 실행하면 실패하는 헬퍼가 루트에 있는 저장소: 배포 해제가 성공한다.
- `scripts/`의 기존 배포·배포 해제 시험과 `verify-deploy-parity.sh`가 통과한다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 백업 폴더 생성 | `mktemp -d`로 배타적 생성 | 미리 놓인 링크가 있으면 그 이름을 쓰지 않는다. macOS와 Linux에 모두 있고 스크립트가 이미 쓴다 |
| `.harness-backups`가 링크 | 중단 | 다른 하네스 폴더가 링크일 때와 같은 규칙이다. `mktemp -d`는 상위 폴더의 링크를 막지 않는다 |
| 생성 시점 | 첫 변경 전에 한 번 | 첫 백업 때 만들면 배포 해제가 `.venv`를 지운 뒤에 실패할 수 있다 |
| 이름의 시각 | 유지 | 사용자가 백업의 시점을 이름으로 찾는다 |
| 루트 헬퍼로 대체 | 하지 않음 | 옛 헬퍼를 조용히 쓰는 문제가 다시 생긴다. 배포도 `src/`만 쓴다 |

## 5. Non-goals

- 검사와 생성 사이에 다른 프로세스가 `.harness-backups`나 상위 폴더를 링크로 바꾸는 경쟁.
- `.gitignore`가 링크이고 하네스 블록이 없을 때 배포가 링크를 따라 덧붙이는 문제.
- 오래된 백업의 자동 삭제와 백업 복원 명령.
- 두 스크립트에 똑같이 있는 `refuse_linked_parents`를 하나로 합치는 일.

## 6. Open Questions

없음.

## 7. Related Documents

- 이슈 #195, #196, #187, PR #194
- `docs/specs/infrastructure/deploy-manifest.md`
- `docs/specs/cross-platform-support.md`
