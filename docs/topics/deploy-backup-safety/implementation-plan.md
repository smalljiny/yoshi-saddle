# Implementation Plan: deploy-backup-safety

## Overview

배포와 배포 해제의 백업 폴더를 `mktemp -d`로 새로 만들고, `.harness-backups`가 링크이면 중단해 대상 밖의 파일을 바꾸지 않게 한다. 배포 해제는 루트 사본 대신 `src/`의 헬퍼를 쓴다. 배포 해제의 백업 시험이 새 헬퍼 경로를 쓰는 저장소 사본에서 돌기 때문에 헬퍼 경로를 먼저 바꾸고, 배포 해제, 배포, 문서의 순서로 진행한다.

메시지는 각 스크립트의 기존 언어를 따른다(배포는 영어, 배포 해제는 한국어).

## Spec Reference
> Based on: `docs/topics/deploy-backup-safety/spec.md`

| 스펙 3.5의 확인 항목 | Goal | 배포 해제 | 배포 (rsync, cp) |
|---|---|---|---|
| 옛 이름이 바깥 폴더를 가리키는 링크 | G1 | Story 2 | Story 3 |
| 옛 이름의 폴더 안 `.gitignore`가 바깥 파일을 가리키는 링크 | G1 | Story 2 | Story 3 |
| `.harness-backups`가 링크(바깥, 대상 안, 없는 곳), `--no-backup` | G2 | Story 2 | Story 3 |
| `.harness-backups`가 파일 | G3 | Story 2 (`.venv` 포함) | Story 3 |
| 백업할 것이 없는 첫 배포 | - | 해당 없음 | Story 3 |
| 백업 폴더를 만든 뒤 실패: 저장한 백업이 없음, 있음 | - | Story 2 | Story 3 |
| 루트 `.harness`가 없거나 루트 헬퍼가 실패함 | G4 | Story 1 | 해당 없음 |
| 기존 시험과 `verify-deploy-parity.sh` 통과 | - | Story 1~4 | Story 1~4 |
| G1과 G4의 시험이 고치기 전 코드에서 실패 | G1, G4 | Story 1, 2 | Story 3 |

완료 기준의 "기존 시험 네 개"는 아래 명령이다. 각자 임시 폴더에서 실행하므로 동시에 돌려도 된다. 넷 모두 종료 코드 0이어야 하고, 앞의 세 시험은 `FAIL` 줄이 없어야 하며, 마지막 명령은 rsync가 있는 macOS에서 S1~S5의 `parity`가 모두 `PASS`여야 한다.

```bash
bash scripts/undeploy-harness.test.sh
bash scripts/deploy-harness.test.sh
bash scripts/deploy-harness-runtime.test.sh
bash scripts/verify-deploy-parity.sh
```

## Story List

### [x] Story 1: 배포 해제가 src의 헬퍼를 쓰게 한다
- **Type**: infra
- **Goal**: 루트 `.harness`가 없거나 옛 버전이어도 배포 해제가 받은 커밋의 헬퍼로 동작하게 한다.
- **Tasks**:
  - [x] T1.1 — 배포 해제 시험의 저장소 사본을 src/.harness 배치로 바꾼다
    - `scripts/undeploy-harness.test.sh` 20~26행: 루트 `.harness` 대신 `$REPO/src/.harness`에 복사하고 `HELPER`와 주석을 고친다.
    - t9: `$REPO/.harness` 대신 `$REPO/src`를 `$W/repo/`에 복사한다.
  - [x] T1.2 — 루트 헬퍼의 상태별 시험을 추가한다
    - 새 묶음을 만들어 `fx_parallel` 목록과 머리말의 시험 목록에 넣는다. 저장소 사본은 다른 묶음과 나누어 쓴다.
    - 경우: 루트 `.harness` 없음, 실행하면 종료 코드 1로 끝나는 루트 헬퍼, 정상인 루트 헬퍼가 있지만 `src/`의 헬퍼 없음.
  - [x] T1.3 — 고치기 전 코드에서 새 시험이 실패하는지 확인한다
  - [x] T1.4 — 배포 해제의 HELPER를 src 아래 경로로 바꾼다
    - `scripts/undeploy-harness.sh` 236행: `$SOURCE_DIR/.harness/scripts/deploy-manifest.js`. 루트 사본으로 대체하지 않는다. 238행의 존재 확인은 유지한다.
  - [x] T1.5 — 배포 시험에서 필요 없어진 루트 헬퍼 복사를 뺀다
    - `scripts/deploy-harness.test.sh` 281~282행의 주석과 `cp`는 옛 헬퍼 경로 때문에 있던 것이다.
- **Completion Criteria**:
  - [x] T1.4 전 코드에서 루트 `.harness`가 없는 경우와 루트 헬퍼가 실패하는 경우의 시험이 `FAIL`로 나온다
  - [x] 시험: 루트 `.harness`가 없는 저장소에서 `--apply`가 종료 코드 0으로 끝나고 하네스 파일이 지워진다
  - [x] 시험: 실행하면 실패하는 헬퍼가 루트에 있는 저장소에서도 `--apply`가 종료 코드 0으로 끝나고 하네스 파일이 지워진다
  - [x] 시험: `src/`의 헬퍼가 없으면 루트 헬퍼가 있어도 종료 코드 1이고, 메시지에 `src/` 아래 경로가 있으며 대상은 그대로다
  - [x] `grep -n 'REPO_DIR/.harness' scripts/undeploy-harness.sh`가 출력 없이 종료 코드 1로 끝난다
  - [x] 기존 시험 네 개가 통과한다
- **Done**: d60c58f9520d609962032c55b752fd5bfadd561c
- **Commit**: `fix(script): 배포 해제가 src의 헬퍼를 쓴다`
  ```
  루트 .harness는 git이 추적하지 않아 clone 직후에는 없고, 헬퍼를 고친 커밋을
  받아도 옛 버전으로 동작했다. 배포와 같이 src/의 헬퍼만 쓴다. (#196)
  ```

### [x] Story 2: 배포 해제의 백업을 대상 안의 새 폴더에만 만든다
- **Type**: infra
- **Goal**: 배포 해제의 백업이 미리 놓인 링크를 따라가지 않고, 백업 폴더를 만들 수 없으면 아무것도 지우지 않게 한다.
- **Tasks**:
  - [x] T2.1 — 시각을 고정하는 가짜 date를 시험에 추가한다
    - `scripts/undeploy-harness.test.sh`: 별도 폴더에 두고 필요한 호출의 `PATH` 앞에만 넣는다. `+%Y%m%d%H%M%S`에는 고정한 값을 출력하고, 다른 인자는 `/bin/date`로 넘긴다. `scripts/`와 `src/.harness/runtime/`의 셸 파일 중 `date`를 부르는 곳은 두 스크립트의 `TIMESTAMP`뿐이다.
  - [x] T2.2 — 미리 놓인 링크, 백업 폴더 생성 실패, 정리의 시험을 추가한다
    - 완료 기준의 경우를 새 묶음에 넣고, `fx_parallel` 목록과 머리말의 시험 목록에 추가한다. 백업 위치는 출력의 `backup:` 줄에서 읽는다.
    - `.gitignore` 경우는 대상 `.gitignore`에 하네스 블록을 넣고 `--skip-gitignore` 없이 실행한다. 블록이 있어야 백업한다.
    - 백업 실패는 읽을 수 없는(`chmod 000`) 하네스 파일로 만든다. 목록의 첫 파일이면 저장한 백업이 없고, 두 번째 파일이면 첫 파일의 백업이 있다.
    - 정리 실패는 `.harness-backups`와 그 아래 경로에서만 종료 코드 9로 끝나고 나머지는 `/bin/rmdir`을 실행하는 래퍼를 `PATH` 앞에 두어 만든다.
    - 잠금 뒤의 재검사는 t4에 `.harness-backups`가 기다리는 동안 링크로 바뀌는 경우를 더한다.
  - [x] T2.3 — 고치기 전 코드에서 G1의 두 시험이 실패하는지 확인한다
  - [x] T2.4 — .harness-backups 링크 검사를 추가한다
    - `scripts/undeploy-harness.sh`: 함수로 만들어 두 `refuse_linked_parents` 호출(265행, 274행) 각각의 바로 뒤에서 부른다. `BACKUP_ENABLED=1`이면 dry-run에서도 검사한다.
    - `[ -L ]`로 판정한다. 메시지에 링크 경로, 아무것도 바꾸지 않았다는 사실, 링크를 치우거나 `--no-backup`을 쓰라는 안내를 넣는다.
  - [x] T2.5 — 백업 폴더를 mktemp로 만들고 실제 경로를 출력한다
    - 실제 실행이면서 백업이 켜졌을 때만, 잠금과 재검사 뒤 `remove_venv` 앞(280~292행)에서 한 번 만든다.
    - `.harness-backups`가 없으면 `mkdir`로 만들고 이번 실행이 만들었다고 바로 기록한다. 이어서 `mktemp -d "$TARGET_DIR/.harness-backups/harness-undeploy-$TIMESTAMP.XXXXXX"`를 실행한다. 둘 중 하나라도 실패하면 `die`로 끝낸다. `backup:` 줄은 만든 뒤에 출력한다.
  - [x] T2.6 — 비어 있는 백업 폴더의 정리를 기존 EXIT trap에 합친다
    - 정리에 쓰는 변수는 trap을 걸기 전에 초기화한다(`set -u`).
    - 이번 백업 폴더 안에 폴더가 아닌 항목이 하나도 없으면 빈 폴더를 깊은 순서로 `rmdir`한다. `backup_file`이 복사 전에 만든 빈 하위 폴더도 이때 없어진다. 폴더가 아닌 항목이 있으면 그대로 둔다.
    - `.harness-backups`는 이번 실행이 만들었을 때만 `rmdir`한다. 두 폴더에 `rm -rf`를 쓰지 않는다.
    - `set -e`에서는 trap 안의 실패가 종료 코드를 바꿀 수 있으므로 정리 명령의 실패를 무시하고 원래 종료 코드를 지킨다.
- **Completion Criteria**:
  - [x] T2.4 전 코드에서 아래 G1의 두 시험이 `FAIL`로 나온다
  - [x] 시험(G1): 옛 이름 `harness-undeploy-<고정 시각>`이 바깥 폴더를 가리키는 링크이면 종료 코드 0, 바깥 폴더는 그대로이고, 백업은 `.harness-backups/harness-undeploy-<고정 시각>.` 뒤에 접미사가 붙은 실제 폴더에 원본 내용으로 있다
  - [x] 시험(G1): 옛 이름의 폴더 안 `.gitignore`가 바깥 파일을 가리키는 링크이면 종료 코드 0, 바깥 파일과 그 폴더는 그대로이고, 새 폴더에 있는 `.gitignore`의 백업은 실행 전 대상의 `.gitignore`와 내용이 같다
  - [x] 시험(G2): `.harness-backups`가 바깥 폴더, 대상 안의 폴더, 없는 곳을 가리키는 링크이면 각각 `--apply`와 dry-run 모두 종료 코드 1이고, 대상과 바깥은 그대로다. 메시지에는 링크 경로, 아무것도 바꾸지 않았다는 문구, 링크를 치우라는 안내, `--no-backup` 안내가 모두 있다
  - [x] 시험(G2): 같은 세 링크에서 `--apply --no-backup`은 종료 코드 0이고 링크와 링크가 가리키는 곳은 그대로다
  - [x] 시험(G2): 잠금을 기다리는 동안 `.harness-backups`가 링크로 바뀌면 종료 코드 1이고 아무것도 지워지지 않는다
  - [x] 시험(G3): `.harness-backups`가 파일이거나 쓸 수 없는 폴더이면 종료 코드 1이고, `.venv`를 포함한 대상은 그대로다
  - [x] 시험(G3): `.harness-backups`가 없는 대상에서 백업용 `mktemp -d`만 실패하면 종료 코드 1이고, `.venv`를 포함한 대상은 그대로이며 `.harness-backups`가 남지 않는다
  - [x] 시험: `.venv`를 지우지 못하면 0이 아닌 코드로 끝나고 `.harness-backups`가 남지 않는다(기존 (3)의 전후 비교가 기대 결과를 바꾸지 않고 통과)
  - [x] 시험: 첫 파일의 백업이 실패하면 0이 아닌 코드로 끝나고 `.harness-backups`가 남지 않는다. 두 번째 파일의 백업이 실패하면 0이 아닌 코드로 끝나고 첫 파일의 백업이 남는다
  - [x] 시험: 첫 파일의 백업이 실패한 실행에서 정리의 `rmdir`까지 종료 코드 9로 실패해도, 스크립트의 종료 코드는 정리가 성공했을 때와 같다(9가 아니다)
  - [x] 시험: 실행 전부터 있던 빈 `.harness-backups`는 실패한 실행 뒤에도 남고 안은 비어 있다
  - [x] 시험: 성공한 실행의 `backup:` 줄은 한 번 나오고, 그 경로가 백업한 파일이 있는 실제 폴더와 같다. 그 폴더의 권한은 `0700`이고 백업한 파일의 권한은 원본과 같다
  - [x] 기존 시험 네 개가 통과한다
- **Done**: 0095711c34467a5972ba00db2dd110f0ed2b7c9e
- **Commit**: `fix(script): 배포 해제의 백업이 대상 밖에 쓰지 않게 한다`
  ```
  백업 폴더 이름을 예측할 수 있어 미리 놓인 링크를 따라 바깥 파일을 덮어쓸 수 있었다.
  mktemp로 새 폴더를 만들고, .harness-backups가 링크이면 중단한다.
  폴더는 .venv를 지우기 전에 만들어, 만들 수 없으면 아무것도 지우지 않는다. (#195)
  ```

### [x] Story 3: 배포의 백업을 대상 안의 새 폴더에만 만든다
- **Type**: infra
- **Goal**: 두 복사 도구 모두에서 배포의 백업이 미리 놓인 링크를 따라가지 않고, 백업 폴더를 만들 수 없으면 기존 파일을 바꾸지 않게 한다.
- **Tasks**:
  - [x] T3.1 — 미리 놓인 링크, 백업 폴더 생성 실패, 정리의 시험을 추가한다
    - `scripts/deploy-harness-runtime.test.sh`: Story 2와 같은 가짜 `date`를 `PATH10`으로 넣고, `TOOLS10`의 도구마다 실행한다. 새 묶음을 `fx_parallel` 목록과 머리말의 시험 목록에 넣는다.
    - 호출 경로: `run10`은 `external`을 거쳐 항상 `--skip-gitignore`와 기본 `REPO`를 쓴다. 이 동작은 그대로 두고, 저장소 사본과 배포 옵션을 인자로 받는 새 호출 함수를 만든다. `run10`과 같은 방법으로 도구별 `PATH`를 정한 뒤 `deploy`를 직접 부른다. `.gitignore` 시험은 `--skip-gitignore`를 빼고, 소스 누락 시험은 다른 저장소 사본을 넘긴다. 새 호출마다 출력의 `copy tool:`이 고른 도구와 같은지 확인한다.
    - (10)의 `both`는 `.harness-backups`가 없다고 확인하므로 링크 시험에는 쓰지 않는다.
    - `.gitignore` 경우는 하네스 블록이 없는 `.gitignore`를 두고 `--skip-gitignore` 없이 실행한다.
    - 저장한 백업이 없는 실패는 `src/.agents`를 뺀 저장소 사본을 빈 대상에 배포해 만든다. 저장한 백업이 있는 실패는 (4)처럼 매니페스트 자리에 폴더를 두어 만들되, 내용이 정해진 하네스 파일 `.claude/rules/old.md`를 대상에 미리 둔다.
    - 정리 실패는 T2.2와 같은 `rmdir` 래퍼로 만든다.
    - 임시 파일과 stage의 정리는 만든 경로를 기록하고 `/usr/bin/mktemp`를 실행하는 래퍼를 `PATH` 앞에 두어 확인한다. macOS의 `mktemp`는 `TMPDIR`를 따르지 않는다. cp의 stage가 남은 상태의 실패는 읽을 수 없는(`chmod 000`) 기존 하네스 파일로 만든다.
  - [x] T3.2 — 고치기 전 코드에서 G1의 두 시험이 두 복사 도구 모두 실패하는지 확인한다
    - 복사 도구가 `.gitignore` 자리의 링크를 따라가지 않고 교체하면 바깥 파일은 옛 코드에서도 그대로다. 이때는 "백업이 새 폴더에 있다"와 "옛 이름의 폴더는 그대로다" 확인이 실패해야 한다. 어느 확인이 실패했는지 도구별로 기록한다.
  - [x] T3.3 — .harness-backups 링크 검사를 추가한다
    - `scripts/deploy-harness.sh`: `refuse_linked_parents`(609행) 바로 뒤에서, `BACKUP_ENABLED=1`이면 dry-run에서도 검사한다. 자기 동기화는 `BACKUP_ENABLED=0`이라 검사하지 않는다. 메시지 내용은 T2.4와 같고 영어로 쓴다.
  - [x] T3.4 — 백업 폴더를 mktemp로 만들고 실제 경로를 출력한다
    - 614~619행의 `mkdir -p "$TARGET_DIR"` 뒤, 옛 파일 삭제 앞에서 T2.5와 같은 방법으로 만든다. 이름은 `harness-deploy-$TIMESTAMP.XXXXXX`다.
    - 554행에서 이름을 미리 정하지 않는다. `backup:` 줄과 `warn_reserved_review_skills`의 경고가 모두 실제 경로를 쓰게 한다.
  - [x] T3.5 — 비어 있는 백업 폴더의 정리를 기존 EXIT trap에 합친다
    - 506행의 trap에 넣는다. 임시 파일과 stage의 기존 정리는 유지한다.
    - `backup_existing`은 `.claude` 같은 폴더도 복사하므로, 파일이 없다는 것만으로 비었다고 보지 않는다. 복사가 한 번이라도 성공하면 백업을 저장했다고 기록하고, 이 기록이 있으면 백업 폴더를 정리하지 않는다. 기록이 없을 때만 T2.6과 같은 규칙으로 정리한다.
  - [x] T3.6 — 결과 비교 스크립트가 새 백업 폴더 이름을 BACKUP으로 바꾸게 한다
    - `scripts/verify-deploy-parity.sh` 145행의 정규식에 `.`과 접미사를 넣는다. 126행의 주석도 맞춘다. 이름이 바뀌는 이 Story의 커밋에 함께 넣는다.
- **Completion Criteria**:
  - [x] T3.3 전 코드에서 아래 G1의 두 시험이 rsync와 cp 모두 `FAIL`로 나온다
  - [x] 시험(G1): 옛 이름 `harness-deploy-<고정 시각>`이 바깥 폴더를 가리키는 링크이면 rsync와 cp 모두 종료 코드 0, 바깥 폴더는 그대로이고, 백업은 `.harness-backups/harness-deploy-<고정 시각>.` 뒤에 접미사가 붙은 실제 폴더에 원본 내용으로 있다
  - [x] 시험(G1): 옛 이름의 폴더 안 `.gitignore`가 바깥 파일을 가리키는 링크이면 rsync와 cp 모두 종료 코드 0, 바깥 파일과 그 폴더는 그대로이고, 새 폴더에 있는 `.gitignore`의 백업은 실행 전 대상의 `.gitignore`와 내용이 같다
  - [x] 시험(G2): `.harness-backups`가 바깥 폴더, 대상 안의 폴더, 없는 곳을 가리키는 링크이면 각각 두 복사 도구의 실제 실행과 dry-run 모두 종료 코드 1이고, 대상과 바깥은 그대로다. 메시지에는 링크 경로, 아무것도 바꾸지 않았다는 문구, 링크를 치우라는 안내, `--no-backup` 안내가 모두 있다
  - [x] 시험(G2): 같은 세 링크에서 `--no-backup`은 종료 코드 0이고 링크와 링크가 가리키는 곳은 그대로다
  - [x] 시험: `.harness-backups`가 링크인 저장소에서도 자기 동기화는 종료 코드 0이다
  - [x] 시험(G3): `.harness-backups`가 파일이거나 쓸 수 없는 폴더이면 종료 코드 1이고 대상의 기존 파일은 그대로다
  - [x] 시험(G3): `.harness-backups`가 없는 대상에서 백업용 `mktemp -d`만 실패하면 두 복사 도구 모두 종료 코드 1이고, 대상의 기존 파일은 그대로이며 `.harness-backups`가 남지 않는다
  - [x] 시험: 백업할 것이 없는 첫 배포는 두 복사 도구 모두 종료 코드 0이고 `.harness-backups`가 남지 않는다
  - [x] 시험: 실행 전부터 있던 빈 `.harness-backups`는 백업할 것이 없는 배포 뒤에도 남고 안은 비어 있다
  - [x] 시험: 저장한 백업 없이 실패하면 두 복사 도구 모두 종료 코드 1이고 `.harness-backups`가 남지 않는다
  - [x] 시험: 백업을 저장한 뒤 매니페스트를 쓰지 못하면 두 복사 도구 모두 0이 아닌 코드로 끝나고, `backup:` 줄의 폴더 아래 `.claude/rules/old.md`가 미리 둔 내용 그대로 남는다
  - [x] 시험: 파일 없이 폴더만 있는 대상(권한이 `0750`인 빈 `.claude/rules`와, 매니페스트 자리의 폴더)에서 매니페스트를 쓰지 못하면 두 복사 도구 모두 0이 아닌 코드로 끝나고, 백업에 `.claude/rules`가 권한 `0750`으로 남는다
  - [x] 시험: 성공한 실행의 `backup:` 줄은 한 번 나오고, 그 경로가 백업한 파일이 있는 실제 폴더와 같다. 두 복사 도구 모두 그 폴더의 권한은 `0700`이고 백업한 파일의 권한은 원본과 같다
  - [x] 시험: 정리의 `rmdir`이 종료 코드 9로 실패해도 두 복사 도구 모두, 백업할 것이 없는 첫 배포는 종료 코드 0, 저장한 백업 없이 실패한 배포는 종료 코드 1로 끝난다
  - [x] 시험: rsync 또는 cp를 지정한 새 호출마다 출력의 `copy tool:` 값이 지정한 도구와 같다
  - [x] 시험: 위의 실패한 실행 뒤에 `mktemp`로 만든 시스템 임시 폴더의 파일과 폴더가 하나도 남지 않는다
  - [x] 시험: cp가 stage로 복사하다 실패하면 0이 아닌 코드로 끝난다. `mktemp` 기록에는 백업 폴더 다음에 만든 stage 폴더가 있고, 그 폴더를 포함해 기록된 시스템 임시 경로가 모두 지워져 있다
  - [x] `deploy-harness.test.sh`의 (d)가 통과한다(경고의 백업 경로에 실제 원본이 있다)
  - [x] `verify-deploy-parity.sh`의 S3과 S5가 `parity: PASS`다
  - [x] 기존 시험 네 개가 통과한다
- **Done**: 16b82bda5548e1c555e9da27322cd63561d8fc99
- **Commit**: `fix(script): 배포의 백업이 대상 밖에 쓰지 않게 한다`
  ```
  백업 폴더를 mktemp로 새로 만들고, .harness-backups가 링크이면 중단한다.
  기존 파일을 바꾸기 전에 만들며, 백업할 것이 없으면 빈 폴더를 남기지 않는다.
  결과 비교 스크립트도 접미사가 붙은 새 폴더 이름을 인식한다. (#195)
  ```

### [ ] Story 4: 참조 문서를 새 백업과 헬퍼 동작에 맞춘다
- **Type**: config
- **Goal**: 배포 매니페스트와 플랫폼 지원 문서에서 해결된 제약을 지우고 현재 동작과 근거를 적는다.
- **Tasks**:
  - [ ] T4.1 — 배포 매니페스트 문서의 동작 설명을 고친다
    - `docs/specs/infrastructure/deploy-manifest.md`의 개요: 배포 해제도 원본 위치의 헬퍼를 쓴다고 적는다.
    - "Deploy 흐름": 3단계에 빈 백업 폴더 정리, 8a 뒤에 `.harness-backups` 링크 검사, 9단계에 백업 폴더 생성과 실패하면 중단하는 동작을 넣는다.
    - "백업" 절: 새 이름 형식, 생성 시점, 권한 `0700`, 빈 폴더 정리, 링크일 때의 동작 표(백업하는 실행과 그 dry-run은 중단, `--no-backup`과 자기 동기화는 검사하지 않음)를 적는다. 배포 해제의 백업에도 적용된다고 적고, 생성 시점이 잠금 뒤 `.venv` 삭제 전이라는 점을 넣는다.
    - "검증" 절과 "테스트 커버리지": 접미사까지 바꾸는 스냅샷과 백업 시험의 위치를 반영한다.
  - [ ] T4.2 — 배포 매니페스트 문서의 제약과 결정을 고친다
    - "링크 검사가 막지 못하는 경우": `.harness-backups` 항목을 지운다. 경쟁 항목에 `.harness-backups`의 검사와 생성 사이도 포함한다. `.gitignore` 항목은 유지한다.
    - "배포 해제의 헬퍼는 루트 사본" 제약을 지운다.
    - 결정 표 "검사 위치: 각 셸 스크립트 안"의 근거에서 루트 사본 설명을 빼고, 두 스크립트의 메시지와 검사 시점이 달라 각자 두며 합치는 일은 이번 범위가 아니라고 적는다.
    - 스펙 4절의 결정 다섯 개를 근거와 함께 결정 표에 더한다.
  - [ ] T4.3 — 플랫폼 지원 문서에서 배포 해제의 헬퍼 제약을 지운다
    - `docs/specs/cross-platform-support.md` 72행을 지운다.
- **Completion Criteria**:
  - [ ] `grep -n -e '배포 해제의 헬퍼는 루트 사본' -e '배포 해제는 루트의' -e '링크가 가리키는 곳에 백업을 만든다' docs/specs/infrastructure/deploy-manifest.md`가 출력 없이 종료 코드 1로 끝난다
  - [ ] `grep -n 'undeploy-harness.sh' docs/specs/cross-platform-support.md`가 출력 없이 종료 코드 1로 끝난다
  - [ ] `deploy-manifest.md`의 "백업" 절에 이름 형식, 생성 시점, 권한, 빈 폴더 정리, 링크일 때의 동작이 모두 적혀 있고, "Deploy 흐름"의 순서가 `scripts/deploy-harness.sh`와 같다
  - [ ] `deploy-manifest.md`의 결정 표에 스펙 4절의 결정 다섯 개가 있다
  - [ ] `deploy-manifest.md`의 "링크 검사가 막지 못하는 경우"에 경쟁과 `.gitignore` 항목이 남아 있다
  - [ ] 커밋 전 `git diff --name-only HEAD -- docs/specs scripts src`의 출력이 위 두 문서뿐이다
  - [ ] 기존 시험 네 개가 통과한다
- **Commit**: `docs(docs): 배포 백업의 링크 방어와 배포 해제의 헬퍼 경로를 설명한다`
  ```
  해결된 제약을 지우고 백업 폴더의 생성 시점, 정리, 링크일 때의 동작을 적는다.
  ```
