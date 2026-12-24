# Implementation Plan: undeploy-backup-safety

## Overview

배포 해제(`scripts/undeploy-harness.sh`)가 링크를 따라가 대상 밖 파일의 내용을 대상 안으로 복사하지 않게 하고(#207), 해제 뒤 남는 백업이 커밋에 섞이지 않게 한다(#208). 링크 백업, 링크인 `.gitignore`, 백업 폴더의 무시 파일 순서로 세 Story로 나눈다. 바꾸는 파일은 모든 Story에서 `scripts/undeploy-harness.sh`와 `scripts/undeploy-harness.test.sh` 두 개뿐이다.

- **순서의 이유**: Story 2는 링크인 `.gitignore`를 백업 대상에서 빼고, Story 3은 그 `.gitignore` 단계의 앞에 무시 파일 만들기를 넣는다. Story 3의 시험은 Story 2가 남긴 링크를 쓴다. 각 Story가 끝난 시점에 전체 시험이 통과한다.
- **시험 우선**: 바꾸는 파일이 모두 `scripts/` 아래라 Story 유형은 `infra`다. 각 Story는 첫 Task에서 시험을 먼저 추가해 실패를 확인하고, 그다음 구현한다.
- **참조 문서**: `docs/specs/infrastructure/deploy-manifest.md`의 백업 설명과 제약사항은 구현 뒤의 문서 단계에서 고친다. 이 계획의 Story에는 넣지 않는다.
- **시험 실행**: `package.json`이 없으므로 `bash scripts/undeploy-harness.test.sh`로 실행한다. `scripts/deploy-harness.test.sh`는 해제를 `--no-backup --skip-gitignore`로 한 번만 부르므로 바뀌는 동작을 시험하지 않는다. 마지막 Story에서 회귀 확인으로 한 번 실행한다.
- **G6**: 새 시험을 만들지 않는다. 기존 시험 (11)의 `success -> the folder holds the backup`과 `success -> file mode is kept`가 확인하며, Story 1의 완료 기준에 넣는다.

| 스펙 항목 | Story |
|---|---|
| G1, G2, G6, 3.1 | 1 |
| G3, 3.2의 표, 3.2의 dry-run | 2 |
| G4, 3.2의 처리 순서, 3.3의 표, 3.4 | 3 |
| G5 | 1(`--skip-gitignore`에서 링크 백업), 3(무시 파일과 출력 없음) |

## Spec Reference

> Based on: `docs/topics/undeploy-backup-safety/spec.md`

## Story List

### [x] Story 1: 링크를 링크 그대로 백업한다
- **Type**: infra
- **Goal**: 매니페스트의 파일이나 매니페스트 자체가 링크일 때 가리키는 내용이 아니라 링크 자체를 백업하고, 폴더·장치를 가리키거나 끊어진 링크여도 해제를 끝까지 마친다.
- **Tasks**:
  - [x] T1.1 — 링크 백업 시험 t12를 추가하고 고치기 전 코드에서 실패를 확인한다
    - `scripts/undeploy-harness.test.sh`에 `t12`를 추가하고 `fx_parallel` 목록과 파일 머리의 시험 목록에 `(12)`를 넣는다. 대상은 기존 헬퍼 `plain`으로 만들고 이름은 `p12-*`, `u12-*`를 쓴다.
    - `manifest`가 아닌 경우에 링크로 바꾸는 파일은 `.claude/rules/a.md`다.

      | 경우 | 링크가 가리키는 곳 | 고치기 전 |
      |---|---|---|
      | `file` | `$OUT`의 파일(표식 문자열 포함), 절대 경로 | 실패: 내용이 백업에 복사됨 |
      | `relative` | 같은 파일, 상대 경로 | 실패: 내용이 백업에 복사됨 |
      | `manifest` | `.harness/.deploy-manifest.json`을 `$OUT`으로 옮기고 링크로 바꿈 | 실패: 내용이 백업에 복사됨 |
      | `folder` | `$OUT`의 폴더(파일 하나 포함) | 실패: 종료 코드 1 |
      | `dangling` | 없는 경로 | 통과 (회귀 확인) |
      | `zero` | `/dev/zero` | 실패: 크기 제한에 걸려 중단 |

    - `zero`는 고치기 전 코드에서 복사가 끝나지 않을 수 있으므로, 처음부터 파일 크기를 제한한 서브셸에서 실행한다. 제한을 넘으면 `cp`가 끝나고 해제가 실패한다. 이 제한은 고친 뒤에도 시험에 남긴다.

      ```bash
      # 고치기 전 코드가 디스크를 채우지 않게 한다. 제한은 이 서브셸과 그 자식에만 적용된다.
      (ulimit -f 2048 || exit 1; undeploy u12-zero --apply --skip-gitignore "$T")
      ```

    - `file`은 `--apply`와 `--apply --skip-gitignore`를 각각 새 대상에서 실행한다. 나머지는 `--apply --skip-gitignore`로 실행한다.
    - 바깥 내용이 없는지는 두 단계로 확인한다. 먼저 `find "$T/.harness-backups" -type f`로 목록을 파일에 저장하고, 종료 코드가 0이며 목록이 비어 있지 않은지 본다. 그다음 목록의 각 파일에 `grep -qF -- <표식> <파일>`을 실행해 종료 코드가 1(없음)일 때만 통과시킨다. 0(발견)과 2 이상(읽기 오류)은 실패다. `find`는 링크를 따라가지 않으므로 `grep -r`의 링크 처리 차이를 피한다.
    - `manifest`가 아닌 경우에도 매니페스트가 일반 파일로 백업되고, `manifest`에서는 나머지 파일이 일반 파일로 백업되므로 목록은 비지 않는다.
    - 매니페스트의 표식은 JSON 키 `"files"`를 쓴다. `plain`은 각 파일에 자기 경로를 적으므로, 파일 경로를 표식으로 쓰면 일반 파일의 백업에서도 발견된다.
  - [x] T1.2 — backup_file이 언제나 cp -pP로 복사하게 고친다
    - `[ -e "$source" ]` 분기와 "끊어진 링크" 분기를 없애고 `cp -pP "$source" "$dest_parent/"` 한 줄만 남긴다. 링크를 따라가지 않는 이유를 한국어 주석으로 적는다.
    - `remove_empty_backup`은 바꾸지 않는다. 링크도 폴더가 아닌 항목이므로 링크만 든 백업이 남는다.
  - [x] T1.3 — 전체 시험을 실행해 기존 시험이 그대로 통과하는지 확인한다
- **Completion Criteria**:
  - [x] T1.2 전의 실행에서 `file`, `relative`, `manifest`, `folder`, `zero`의 `(12)` 검사에 `FAIL`이 있고, 시험이 스스로 끝난다
  - [x] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고 마지막 줄이 `all passed`다
  - [x] G1: 출력에 `file`(두 실행), `relative`, `manifest`마다 다음 검사의 `PASS (12)` 줄이 있다 — 종료 코드 0, 백업의 `readlink` 값이 원래 링크와 같음, 백업의 일반 파일에 바깥 표식이 없음, 바깥 폴더의 `fx_tree`가 실행 전과 같음
  - [x] G2: 출력에 `folder`, `dangling`, `zero`마다 종료 코드 0, 백업의 `readlink` 값이 같음, 대상의 링크가 지워짐의 `PASS (12)` 줄이 있다. `folder`는 바깥 폴더가 그대로인 검사도 있다
  - [x] G2의 예외: 기존 시험 `(8) setup-dir-link, apply -> exit 1`과 `(8) setup-dir-link, apply -> nothing changed`가 `PASS`다
  - [x] G5: `file`의 `--skip-gitignore` 실행에서도 링크 백업 검사가 `PASS`다
  - [x] G6: 기존 시험 `(11) success -> the folder holds the backup`과 `(11) success -> file mode is kept`가 `PASS`다
  - [x] `grep -nE '^ *cp ' scripts/undeploy-harness.sh`가 `cp -pP` 한 줄만 출력한다
  - [x] 3.1: `remove_empty_backup`이 바뀌지 않았다. 커밋 전에 아래 명령이 아무것도 출력하지 않고 종료 코드 0으로 끝난다(`HEAD`가 Story 시작 커밋이다)
    ```bash
    diff <(git show HEAD:scripts/undeploy-harness.sh | sed -n '/^remove_empty_backup()/,/^}/p') \
         <(sed -n '/^remove_empty_backup()/,/^}/p' scripts/undeploy-harness.sh)
    ```
- **Done**: 91ba9f962eb4f6fefe33d5516c0fa6b11495a69e
- **Commit**: `fix(script): 배포 해제가 링크를 따라가지 않고 링크 그대로 백업한다`
  ```
  링크가 가리키는 대상 밖 파일의 내용이 백업에 복사되지 않게 한다.
  폴더나 장치를 가리키는 링크에서 해제가 끝까지 가지 못하던 문제도 없앤다.

  Refs #207
  ```

### [x] Story 2: 링크인 .gitignore를 남기고 안내한다
- **Type**: infra
- **Goal**: 하네스 블록이 있는 파일을 가리키는 링크인 `.gitignore`를 백업하지도 바꾸지도 않고, 블록을 직접 지우라고 알린다.
- **Tasks**:
  - [x] T2.1 — 링크인 .gitignore 시험 t13을 추가하고 실패를 확인한다
    - `t13`을 `fx_parallel` 목록과 파일 머리의 시험 목록에 넣는다. 이름은 `p13-*`, `u13-*`를 쓴다.
    - 블록이 있는 경우: `$OUT/ignore`에 표식 줄과 하네스 블록을 적고 `$T/.gitignore`를 그 파일의 링크로 만든다. dry-run, `--apply`, `--apply --no-backup`을 각각 새 대상에서 실행한다.
    - 지금과 같은 경우(회귀 확인): 블록 없는 파일, 없는 경로, 폴더, `/dev/zero`를 가리키는 링크와 `.gitignore`가 없는 대상에서 `--apply`를 실행한다. `/dev/zero`는 `[ -f ]`에서 걸러져 읽지 않는다.
  - [x] T2.2 — .gitignore 단계에 링크 분기를 추가한다
    - 하네스 블록을 찾은 뒤 dry-run 판정보다 먼저 `[ -L "$gitignore_path" ]`를 확인한다. 그래서 dry-run과 `--apply`가 같은 안내를 낸다. `backup_file`과 `strip-gitignore-block`은 부르지 않는다.
    - 안내: `kept (링크): .gitignore. 하네스 블록이 남아 있습니다. 링크가 가리키는 파일에서 블록을 직접 지우세요: <대상>/.gitignore`
    - `src/.harness/scripts/deploy-manifest.js`는 고치지 않는다. 배포도 같은 명령을 쓰므로 바꾸면 Non-goals인 배포의 동작이 달라진다.
  - [x] T2.3 — 전체 시험을 실행해 기존 시험이 그대로 통과하는지 확인한다
- **Completion Criteria**:
  - [x] T2.2 전의 실행에서 블록이 있는 링크의 `(13)` 검사에 `FAIL`이 있다
  - [x] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고 마지막 줄이 `all passed`다
  - [x] G3 `--apply`: 종료 코드 0, `.gitignore`의 `readlink` 값이 같음, 바깥 폴더의 `fx_tree`가 같음, 출력에 `kept (링크): .gitignore`와 `직접 지우세요`가 있음, 이번 백업 폴더에 `.gitignore`가 없음의 `PASS (13)` 줄이 있다
  - [x] G3 dry-run: 종료 코드 0, 대상과 바깥 폴더가 그대로임, 같은 안내가 있음, `would remove harness ignore block`이 없음의 `PASS (13)` 줄이 있다
  - [x] `--apply --no-backup`에서도 링크와 바깥 파일이 그대로이고 안내가 나오는 `PASS (13)` 줄이 있다
  - [x] 3.2의 표 "그 밖": 블록 없는 파일을 가리키는 링크는 `harness block not found`를 출력하고, 끊어진 링크와 폴더·장치를 가리키는 링크, 파일 없음은 `kept (링크): .gitignore`를 출력하지 않는다. 모두 종료 코드 0이고 링크가 있던 경우는 그대로인 `PASS (13)` 줄이 있다
  - [x] 3.2의 표 "일반 파일, 블록 있음": 기존 시험 `(11) .gitignore link in the old folder -> backup equals the .gitignore before the run`이 `PASS`다
  - [x] 배포와 함께 쓰는 헬퍼가 바뀌지 않았다. 커밋 전에 `git diff --exit-code HEAD -- src/.harness/scripts/deploy-manifest.js`가 아무것도 출력하지 않고 종료 코드 0으로 끝난다
- **Done**: 976063518dedb8f7b9b0c8a08721c23e88f5c38b
- **Commit**: `fix(script): 배포 해제가 링크인 .gitignore를 바꾸지 않고 안내한다`
  ```
  블록을 지우면서 링크가 일반 파일로 바뀌고 대상 밖 파일의 내용이
  대상 안에 쓰이던 문제를 없앤다. 링크와 블록은 남기고 직접 지우도록 알린다.

  Refs #207
  ```

### [ ] Story 3: 백업 폴더에 무시 파일을 만든다
- **Type**: infra
- **Goal**: 하네스 블록을 지우기 직전에 `.harness-backups/.gitignore`를 만들어 해제 뒤에도 git이 백업을 무시하게 하고, 만들 수 없으면 경고하고 해제를 마친다.
- **Tasks**:
  - [ ] T3.1 — 무시 파일 시험 t14를 추가하고 실패를 확인한다
    - `t14`를 `fx_parallel` 목록과 파일 머리의 시험 목록에 넣는다. 경우를 반복문으로 묶고, 너무 길면 `t14`(G4와 순서)와 `t15`(3.3의 표, G5, dry-run, 도움말)로 나눈다. 시험 파일은 800줄을 넘기지 않는다.
    - git은 아래 헬퍼로만 부른다. 전역·시스템 설정, 전역 무시 목록, 상속된 `GIT_*` 변수, 사용자의 템플릿에서 격리한다. 저장소는 `git_t init -q --template=`로 만든다.

      ```bash
      # git_t <args...> — 사용자의 git 설정과 상속된 GIT_* 변수를 쓰지 않고 대상 T 에서 git 을 실행한다
      git_t() (
        unset $(git rev-parse --local-env-vars) GIT_TEMPLATE_DIR
        export HOME="$WORK/githome" XDG_CONFIG_HOME="$WORK/githome/.config"
        export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
        git -C "$T" "$@"
      )
      ```

    - `git status --short -uall` 확인은 명령의 종료 코드가 0이고, 미추적 파일 `mine.txt`가 출력에 있고, `.harness-backups/`가 없을 때만 통과시킨다. `mine.txt`가 있어야 git이 실제로 동작한 것이다.
    - G4의 경우: (가) 사용자 줄과 배포가 쓰는 블록 전체가 있는 `.gitignore`, (나) 이전 백업 `.harness-backups/harness-deploy-<시각>.old/`가 있는 대상, (다) 사용자 줄에 `!*`가 있어 백업된 `.gitignore`에도 `!` 규칙이 있는 대상, (라) `.gitignore`가 블록이 있는 바깥 파일의 링크인 대상. (마) 이전 백업에 실제 파일이 하나 있고 무시 파일에 `*` 한 줄이 이미 있는 대상. (나), (다), (마)의 `.gitignore`에도 (가)와 같은 블록을 넣는다. 빈 폴더는 무시 규칙이 없어도 git 상태에 나타나지 않으므로 (나)의 이전 백업에도 실제 파일을 넣는다. (마)는 고치기 전에도 통과하는 회귀 확인이다.
    - 3.3의 표에서 이미 있는 항목: `*` 한 줄, 다른 내용의 파일, 바깥 파일을 가리키는 링크(그 파일의 내용도 `*` 한 줄), 끊어진 링크, 폴더. 실행 전에 `.harness-backups/`를 만들고 그 안에 둔다.
    - 만들기 실패: 처음부터 `.harness-backups/`의 쓰기 권한을 없애면 같은 폴더에 이번 백업 폴더도 만들 수 없어 `create_backup_dir`에서 먼저 중단하고, 무시 파일 단계까지 가지 않는다. 그래서 PATH 앞에 가짜 `mktemp`를 두고, 백업 폴더를 만든 직후에 상위 폴더의 쓰기 권한을 없앤다. 이번 백업 폴더는 이미 있고 `0700`이므로 파일 백업은 계속 성공한다. 실행 뒤 권한을 `700`으로 되돌리고 확인한다.

      ```bash
      #!/bin/bash
      out="$(/usr/bin/mktemp "$@")" || exit 1
      case "$out" in */.harness-backups/harness-undeploy-*) chmod 500 "$(dirname "$out")" ;; esac
      printf '%s\n' "$out"
      ```

    - 순서: 가짜 `node`가 둘째 인자가 `strip-gitignore-block`일 때만 실패하고 나머지는 실제 `node`로 넘긴다. 해제가 실패한 시점에 무시 파일과 블록이 모두 있어야 한다.
    - 앞 단계의 실패: 기존 시험 (11)의 `second`처럼 둘째 파일을 `chmod 000`으로 만들어 `--skip-gitignore` 없이 실행한다. 이번 백업은 남지만 무시 파일은 없고 블록은 그대로여야 한다.
  - [ ] T3.2 — 무시 파일을 만들고 결과를 판정하는 함수를 추가한다
    - `.gitignore` 단계의 `UPDATE_GITIGNORE=1` 분기 맨 앞, `.gitignore` 파일이 있는지 보기 전에 부른다. `.gitignore`가 없는 대상에서도 만들어야 한다. `BACKUP_ENABLED=0`이면 바로 돌아온다.
    - 스크립트는 `set -euo pipefail`로 실행되므로, `noclobber` 실패가 스크립트를 끝내지 않게 만들기를 서브셸에 넣고 `|| true`를 붙인다. `noclobber`도 서브셸 밖으로 새지 않는다. 오류 출력은 서브셸 전체에서 버린다.
    - 만들기의 종료 코드로 판정하지 않고, 만든 뒤 상태를 다시 확인한다. 쓰다 실패해 빈 파일이 남은 경우와 확인과 만들기 사이에 다른 항목이 생긴 경우도 경고로 간다. 확인은 `if`의 조건에 두어 실패가 스크립트를 끝내지 않게 한다.

      ```bash
      ensure_backup_ignored() {
        local path="$BACKUP_ROOT/.gitignore"
        [ "$BACKUP_ENABLED" -eq 1 ] || return 0
        if [ "$DRY_RUN" -eq 1 ]; then
          exists "$path" || info "would create: .harness-backups/.gitignore (git이 백업을 무시하게 합니다)"
          return 0
        fi
        exists "$path" || (set -o noclobber; printf '*\n' > "$path") 2>/dev/null || true
        if [ -f "$path" ] && [ ! -L "$path" ] && printf '*\n' | cmp -s - "$path"; then
          BACKUP_IGNORED=1
        else
          info "warning: .harness-backups/.gitignore 를 만들지 못했거나 다른 항목이 이미 있습니다. 백업이 git에서 무시되지 않을 수 있으니 커밋하기 전에 확인하세요: $path"
        fi
      }
      ```

    - `BACKUP_IGNORED=0`을 `BACKUP_ROOT_CREATED`와 같은 곳에서 초기화한다.
  - [ ] T3.3 — 완료 안내와 도움말을 고친다
    - `BACKUP_IGNORED=1`이면 `완료:` 줄 바로 뒤에 한 줄을 낸다: `백업 폴더: <대상>/.harness-backups (git이 무시하므로 git status에 나타나지 않습니다. 필요 없으면 지우세요.)`. `backup: `으로 시작하지 않는다.
    - 도움말의 `--skip-gitignore` 설명에 `.harness-backups/.gitignore`도 만들지 않는다고 적는다.
    - 도움말의 보호 대상 `.harness-backups/` 설명에 해제가 `.harness-backups/.gitignore`를 만들어 git이 백업을 무시하게 한다고 적는다.
  - [ ] T3.4 — 해제 시험과 배포 시험을 모두 실행한다
- **Completion Criteria**:
  - [ ] T3.2 전의 실행에서 G4 (가)–(라)의 `git status` 검사가 `FAIL`이다
  - [ ] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고 마지막 줄이 `all passed`다
  - [ ] `bash scripts/deploy-harness.test.sh`가 종료 코드 0으로 끝나고 `(i) undeploy with stale manifest keeps session logs`가 통과로 나온다
  - [ ] G4: (가)–(마)마다 종료 코드 0, `.harness-backups/.gitignore`가 `*` 한 줄인 일반 파일임, `git status --short -uall`에 `mine.txt`가 있고 `.harness-backups/`가 없음의 `PASS` 줄이 있다
  - [ ] G4: (가)–(다)와 (마)는 해제 뒤 `.gitignore`가 사용자 줄만 남은 기대 파일과 `cmp`로 같다. (라)는 링크와 바깥 파일이 그대로다
  - [ ] 3.3의 표 "없음"과 "`*` 한 줄": 종료 코드 0, 출력의 마지막 줄이 `백업 폴더: <대상>/.harness-backups` 안내이고 그 앞줄이 `완료:` 줄임, `커밋하기 전에 확인하세요` 경고가 없음의 `PASS` 줄이 있다. `backup: ` 줄은 정확히 하나다
  - [ ] 3.3의 표 "그 밖의 항목": 다른 내용의 파일, 바깥 파일을 가리키는 링크, 끊어진 링크, 폴더마다 종료 코드 0, `커밋하기 전에 확인하세요` 경고가 있음, `git이 무시하므로` 안내가 없음, 항목과 바깥 폴더가 실행 전과 같음의 `PASS` 줄이 있다. 끊어진 링크가 가리키는 경로에는 파일이 생기지 않는다
  - [ ] 3.3의 표 "만들기 실패": 종료 코드 0, 경고가 있고 안내가 없음, 무시 파일이 없음, 하네스 블록이 `.gitignore`에서 지워짐, 이번 백업 폴더에 파일 백업이 있음의 `PASS` 줄이 있다
  - [ ] 3.2의 순서: `strip-gitignore-block`이 실패한 실행은 종료 코드가 0이 아니고, `.harness-backups/.gitignore`와 `.gitignore`의 블록이 모두 있는 `PASS` 줄이 있다
  - [ ] 3.3의 앞 단계 실패: 파일 백업이 실패한 실행은 종료 코드가 0이 아니고, `.harness-backups/.gitignore`가 없고 `.gitignore`가 그대로인 `PASS` 줄이 있다
  - [ ] G5: `--no-backup`과 `--skip-gitignore`를 각각 dry-run과 `--apply`로 실행하면, 미리 있던 `.harness-backups/`에도 `.gitignore`가 생기지 않고 출력에 `.harness-backups/.gitignore`와 `git이 무시하므로`가 없는 `PASS` 줄이 있다
  - [ ] 3.4 dry-run: 무시 파일이 없으면 `would create: .harness-backups/.gitignore`가 한 줄 나오고, 이미 있으면 나오지 않으며, 두 경우 모두 대상의 `fx_tree`가 그대로인 `PASS` 줄이 있다
  - [ ] 3.4 도움말: `bash scripts/undeploy-harness.sh --help`가 종료 코드 0이고, `.harness-backups/.gitignore`가 `--skip-gitignore` 설명과 보호 대상의 `.harness-backups/` 설명에 각각 나온다
- **Commit**: `fix(script): 배포 해제 뒤 남는 백업을 git이 무시하게 한다`
  ```
  하네스 블록을 지우기 전에 .harness-backups/.gitignore를 만든다.
  이미 다른 항목이 있거나 만들지 못하면 바꾸지 않고 경고한 뒤 해제를 마친다.

  Refs #208
  ```
