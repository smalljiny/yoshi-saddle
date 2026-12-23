# Implementation Plan: deploy-path-safety

## Overview

배포 해제와 배포가 하네스 파일의 상위 폴더에서 링크를 찾으면 아무것도 바꾸지 않고 중단하게 하고(Story 1, 2), `CDPATH`가 있어도 관련 스크립트와 셸 시험이 자기 폴더를 쓰게 한다(Story 3). 세 Story는 서로 의존하지 않으며 각각 병합할 수 있다. 바깥 파일을 지우는 문제를 먼저 막기 위해 1, 2, 3 순서로 진행한다.

## Spec Reference
> Based on: `docs/topics/deploy-path-safety/spec.md`

## Common Rules

- 수정 원본은 `scripts/`와 `src/`다. 루트 `.claude/`·`.harness/`·`.agents/`는 고치지 않는다.
- 기준 환경은 macOS `/bin/bash` 3.2와 `set -euo pipefail`이다. 연상 배열과 `mapfile`을 쓰지 않는다.
- 시험을 먼저 추가해 실패를 확인한 뒤 구현한다. 지금도 통과하는 회귀 시험은 완료 기준에 "회귀"로 표시했다.
- 링크 시험은 종료 코드 `1`, 출력, 대상과 바깥 폴더의 전후 비교를 각각 확인한다. 기존 `failed` 도우미는 0이 아닌 모든 코드를 받으므로 종료 코드 1의 확인에는 쓰지 않는다.
- `deploy-manifest.js`와 `docs/specs/`는 바꾸지 않는다.

### 링크 검사 (Story 1, 2 공통)

두 스크립트에 `refuse_linked_parents <목록 파일...>` 함수를 각각 둔다.

1. 목록의 각 줄을 `while IFS= read -r`로 읽고, 경로를 `${rest%%/*}`·`${rest#*/}`로 나눠 상위 폴더를 위쪽부터 만든다. 빈 구성 요소(`a//b`)와 `.`은 건너뛰어 같은 폴더를 한 가지 표기로 비교한다. 마지막 구성 요소와 대상 폴더 자신은 검사하지 않는다.
2. `[ -L "$TARGET_DIR/$prefix" ]`가 참인 첫 폴더만 기록하고 다음 파일로 넘어간다. 줄바꿈으로 구분한 문자열과 `case`로 중복을 뺀다. 파일마다 외부 프로세스를 띄우지 않는다.
   - 처음 보는 경로 문자열의 링크를 찾았을 때만 링크 자체의 장치와 inode를 읽는다(`stat -c %d:%i`, 실패하면 `stat -f %d:%i`. 둘 다 링크를 따라가지 않는다). 이미 기록한 값과 같으면 같은 링크로 보고 출력하지 않는다. 대소문자를 구분하지 않는 볼륨에서 `.claude/Rules`와 `.claude/rules`는 한 번만 나오고, 같은 곳을 가리키는 서로 다른 링크는 각각 나온다. 출력에는 처음 찾은 표기와 순서를 쓴다.
   - 두 `stat`의 오류 출력은 버린다. 둘 다 실패하면 `set -e`로 끝나지 않게 하고, 다른 링크로 보아 그 경로를 그대로 출력한다. 식별자를 읽지 못해도 링크는 빠짐없이 알리고 종료 코드 1로 중단한다.
3. 기록한 폴더가 있으면 `die`로 끝낸다. 링크는 한 줄에 하나씩, 공백 두 칸과 절대 경로로 출력한다.

| 스크립트 | 메시지 |
|---|---|
| 배포 | `these folders are symbolic links; nothing was changed:` / 링크 목록 / `Remove the links and deploy again.` |
| 배포 해제 | `다음 폴더가 링크입니다. 아무것도 바꾸지 않았습니다:` / 링크 목록 / `링크를 치우고 다시 실행하세요.` |

### 시험 명령 실행 방법

완료 기준의 "동시에 실행"은 저장소 루트에서 다음 형태로 한다. 시험마다 종료 코드를 따로 남긴다.

```bash
d="$(mktemp -d)"
run() { bash "$2" > "$d/$1.out" 2>&1; echo $? > "$d/$1.rc"; }
run undeploy scripts/undeploy-harness.test.sh &
run deploy scripts/deploy-harness.test.sh &
wait
for n in undeploy deploy; do echo "$n rc=$(cat "$d/$n.rc")"; grep '^FAIL' "$d/$n.out"; done
```

시험이 더 많으면 `run <이름> <경로> &` 줄을 시험마다 하나씩 두고 마지막 `for`의 이름 목록에 모두 넣는다. 기대 결과는 모든 `rc=0`과 `FAIL` 줄 0개다. `FAIL` 줄이 없으면 `grep`은 종료 코드 1로 끝나므로 판정은 `rc` 값과 출력으로 한다. 동시 실행의 부하로 잠금 시간 시험만 실패하면 그 파일을 혼자 다시 실행하고, 그 실행의 종료 코드와 출력으로 판정한다.

### 임시 저장소에서 시험하기 (Story 2, 3)

`provision.test.sh`는 자기 저장소의 `HEAD`에서 `scripts/`와 `src/`를 가져온다. 커밋 전에 작업 폴더에서 실행하면 바뀐 스크립트를 시험하지 못하므로, 변경을 커밋한 임시 저장소에서 실행한다. 작업 저장소에는 커밋하지 않는다.

```bash
t="$(mktemp -d)"; r="$t/repo"
git clone -q --no-hardlinks . "$r"
git diff HEAD --binary -- scripts src > "$t/change.patch"
git -C "$r" apply --index "$t/change.patch"
git -C "$r" -c user.name=test -c user.email=test@example.invalid commit -q -m test
git diff --name-only HEAD -- scripts src | while IFS= read -r f; do
  git -C "$r" show "HEAD:$f" | cmp -s - "$f" || echo "STALE $f"
done
```

`STALE` 줄이 없으면 임시 저장소의 `HEAD`가 지금의 변경과 같다. 시험은 `cd "$r"` 뒤에 실행한다.

## Story List

### [x] Story 1: 배포 해제의 상위 폴더 링크 검사
- **Type**: infra
- **Goal**: 배포 해제가 하네스 파일의 상위 폴더 중 링크를 모두 알리고, 아무것도 바꾸지 않은 채 종료 코드 1로 끝나게 한다.
- **Tasks**:
  - [x] T1.1 — Add failing linked-parent tests to undeploy-harness.test.sh
    - 새 절 `t8`을 만들고 `fx_parallel` 목록과 파일 머리말의 절 설명에 넣는다.
    - 대상에는 `.claude/rules/`, `.agents/skills/`, `.harness/rules/`의 파일을 두고 `write_manifest`로 기록한다. 바깥 폴더에도 같은 이름의 파일을 두어, 검사가 없으면 실제로 지워지는 상태를 만든다.
    - 출력의 링크 목록은 공백 두 칸으로 시작하는 줄만 뽑아 기대 목록과 정확히 비교한다.
  - [x] T1.2 — Add a lock-wait case where a parent folder becomes a link to t4
    - 기존 `linked`는 `.harness`를 바꿔 기존 검사가 잡는다. 새 경우는 `.harness/rules`를 옮기고 링크로 바꿔 새 검사만 잡게 한다.
    - `hold_until`과 `waits_for_lock`을 그대로 쓴다.
  - [x] T1.3 — Run the new tests and confirm they fail for the expected reason
  - [x] T1.4 — Add refuse_linked_parents to undeploy-harness.sh after both load_plan calls
    - 최상위의 첫 `load_plan` 바로 뒤와, 잠금 블록 안의 `load_plan` 바로 뒤에서 `refuse_linked_parents "$FILES_LIST"`를 부른다.
    - `refuse_unsafe_paths`, `require_manifest`, `load_plan`의 순서와 메시지는 바꾸지 않는다.
  - [x] T1.5 — Run the undeploy and deploy tests in parallel and check each exit code
- **Completion Criteria**:
  - 아래에서 "두 모드"는 `--apply`와 dry-run이다. 별도 표시가 없으면 `scripts/undeploy-harness.test.sh`의 PASS 줄로 확인한다.
  - [x] 구현 전 실행에서 T1.1의 링크 거부 시험과 T1.2의 시험이 FAIL이고, 그 이유가 새 검사의 부재다
  - [x] 최상위 폴더(`.claude`), 중간 폴더(`.harness/rules`), 끊어진 링크, 대상 안을 가리키는 링크가 두 모드에서 모두 종료 코드 1이고, 링크 경로를 출력하며, 대상과 바깥 폴더가 그대로다
  - [x] `.claude/rules`와 `.agents`가 함께 링크이면 두 경로를 한 번씩만 출력한다
  - [x] 매니페스트에 `.claude/rules/a.md`, `.claude//rules/b.md`, `./.claude/rules/c.md`가 함께 있고 `.claude/rules`가 링크이면 그 경로를 한 번만 출력한다
  - [x] `.claude/rules`와 `.agents`가 같은 바깥 폴더를 가리키는 서로 다른 링크이면 두 경로를 모두 출력한다
  - [x] 매니페스트의 두 항목이 `.claude/rules/a.md`와 `.claude/Rules/b.md`이고 `.claude/rules`가 링크이면 종료 코드 1이고, 처음 찾은 표기로 한 번만 출력하며, 대상과 바깥 폴더가 그대로다. 시험 폴더의 볼륨이 대소문자를 구분하면 이유와 함께 `SKIP`을 출력한다
  - [x] `.claude`가 링크이고 그것이 가리키는 폴더 안의 `rules`도 링크이면 `.claude`만 출력한다
  - [x] 회귀: `.claude`가 링크이면서 매니페스트가 없거나 목록이 비면 기존 메시지만 출력하고, 종료 코드 1이며, 대상이 그대로다
  - [x] 회귀: `.claude`가 링크이면서 `.harness`가 링크, `.harness/runtime`이 링크, `setup.sh`가 폴더, `setup.sh`가 폴더를 가리키는 링크인 네 경우가 두 모드에서 모두 기존 메시지만 출력하고 `.claude`를 언급하지 않으며, 종료 코드 1이고, 대상과 바깥 폴더가 그대로다
  - [x] 잠금을 기다리는 동안 `.harness/rules`가 링크로 바뀌면 잠금을 얻은 뒤 그 경로를 출력하고 종료 코드 1이며, 대상과 옮긴 폴더의 파일이 그대로다
  - [x] 회귀: 하네스와 관계없는 `.claude/skills/my-skill` 링크가 있으면 종료 코드 0이고 링크와 바깥 폴더가 남는다
  - [x] 회귀: 하네스 파일 자체가 링크이면 종료 코드 0이고, 링크만 지워지며, 바깥 파일의 내용이 그대로다
  - [x] 같은 대상에서 실제 실행과 dry-run이 낸 새 검사의 메시지를 첫 줄부터 끝까지 비교하면 링크 목록과 순서까지 같다
  - [x] 새 검사의 메시지에 링크 목록, 아무것도 바꾸지 않았다는 문장, 링크를 치우고 다시 실행하라는 안내가 한국어로 있다
  - [x] `scripts/undeploy-harness.test.sh`와 `scripts/deploy-harness.test.sh`를 동시에 실행해 각각 종료 코드 0이다
- **Done**: 416831d06963074caeab7e8f4e8243ee8be4b294
- **Commit**: `fix(harness): 배포 해제가 폴더 링크를 거쳐 바깥 파일을 지우지 않게 한다`
  ```
  하네스 파일의 상위 폴더가 링크이면 링크를 모두 알리고 아무것도 바꾸지 않은 채 중단한다.
  잠금을 기다리는 동안 링크로 바뀐 폴더도 찾도록 목록을 다시 읽은 뒤 한 번 더 검사한다.
  ```

### [x] Story 2: 배포의 상위 폴더 링크 검사
- **Type**: infra
- **Goal**: 외부 배포와 자기 동기화가 이전 매니페스트와 이번 설치 목록의 상위 폴더 링크를 모두 알리고, 대상을 바꾸기 전에 종료 코드 1로 끝나게 한다.
- **Tasks**:
  - [x] T2.1 — Add failing linked-parent tests to deploy-harness-runtime.test.sh
    - 새 절을 만들고 `fx_parallel` 목록과 파일 머리말의 제목·절 설명에 넣는다. 기존 `external`, `deploy`, `NORSYNC`, `tree`, `copy_repo`를 쓴다.
    - 외부 배포의 링크 모양 네 가지는 rsync와 cp, 실제 실행과 dry-run의 모든 조합으로 돌린다. rsync가 없으면 기존 절처럼 SKIP을 출력한다.
    - 매니페스트는 `$REPO/src/.harness/scripts/deploy-manifest.js write`로 만든다. 이번 설치 목록에 없는 옛 파일을 기록하고 바깥 폴더에도 두어, 검사가 없으면 지워지는 상태를 만든다.
  - [x] T2.2 — Run the new tests and confirm they fail for the expected reason
  - [x] T2.3 — Add refuse_linked_parents to deploy-harness.sh before the first target write
    - 최상위 실행 순서를 `check_runtime_ownership` → 이전 매니페스트 읽기와 `OBSOLETE_LIST` 계산 → `refuse_linked_parents "$PREV_FILES_LIST" "$CURRENT_FILES_LIST"` → dry-run 안내 또는 `mkdir -p "$TARGET_DIR"` → 옛 파일 삭제로 바꾼다.
    - 이전 매니페스트를 읽는 블록은 옮기기만 하고, 새 검사는 그 블록이 채운 `PREV_FILES_LIST`를 다시 쓴다. 새 검사를 위해 매니페스트를 더 읽지 않는다.
    - `check_runtime_ownership`이 `.venv`만 있고 `setup.sh`가 없을 때 매니페스트를 읽는 동작은 그대로 둔다. 이 확인을 통과하면 옮긴 블록이 지금처럼 다시 읽어 `PREV_FILES_LIST`를 덮어쓴다. 매니페스트가 손상됐으면 소유권 확인에서 중단하므로 손상 경고는 어느 경우에도 한 번이다.
    - `check_runtime_ownership`은 한 줄 호출 형태를 유지한다. 기존 시험 `t7`이 `sed`로 그 줄을 찾는다. `t7`에는 두 호출이 실제로 지워졌는지 확인하는 `check`를 더한다.
  - [x] T2.4 — Run the deploy, parity, and worktree tests in parallel and check each exit code
    - 공통 규칙의 임시 저장소를 만들고 그 안에서 실행한다.
- **Completion Criteria**:
  - 별도 표시가 없으면 `scripts/deploy-harness-runtime.test.sh`의 PASS 줄로 확인한다.
  - [x] 구현 전 실행에서 T2.1의 링크 거부 시험이 FAIL이고, 그 이유가 새 검사의 부재다
  - [x] rsync와 cp에서 최상위 폴더(`.claude`), 중간 폴더(`.harness/rules`), 끊어진 링크, 대상 안을 가리키는 링크가 실제 실행과 dry-run 모두 종료 코드 1이고, 링크 경로를 출력하며, 대상과 바깥 폴더가 그대로다(`.harness-backups`도 생기지 않는다)
  - [x] `.claude/rules`와 `.agents`가 함께 링크이면 두 경로를 한 번씩만 출력한다
  - [x] 매니페스트에 `.claude/rules/a.md`, `.claude//rules/b.md`, `./.claude/rules/c.md`가 함께 있고 `.claude/rules`가 링크이면 그 경로를 한 번만 출력한다
  - [x] `.claude/rules`와 `.agents`가 같은 바깥 폴더를 가리키는 서로 다른 링크이면 두 경로를 모두 출력한다
  - [x] 이전 매니페스트에는 `.claude/Rules/old.md`, 이번 설치 목록에는 `.claude/rules/` 아래 파일이 있고 `.claude/rules`가 링크이면 종료 코드 1이고, 처음 찾은 표기로 한 번만 출력하며, 대상과 바깥 폴더가 그대로다. 시험 폴더의 볼륨이 대소문자를 구분하면 이유와 함께 `SKIP`을 출력한다
  - [x] `.claude`가 링크이고 그것이 가리키는 폴더 안의 `rules`도 링크이면 `.claude`만 출력한다
  - [x] 회귀: `.claude`가 링크이면서 하네스의 것이 아닌 `.venv`가 있으면 기존 메시지만 출력하고, 종료 코드 1이며, 대상이 그대로다
  - [x] 회귀: `.claude`가 링크이면서 `.harness`가 링크, `.harness/runtime`이 링크, `setup.sh`가 폴더, `setup.sh`가 폴더를 가리키는 링크인 네 경우가 실제 실행과 dry-run 모두 기존 메시지만 출력하고 `.claude`를 언급하지 않으며, 종료 코드 1이고, 대상과 바깥 폴더가 그대로다
  - [x] 자기 동기화에서 중간 폴더 `.claude/rules`가 링크이면 실제 실행과 dry-run 모두 종료 코드 1이고, 저장소 사본과 바깥 폴더가 그대로다
  - [x] 이전 매니페스트에만 있는 `.codex/skills/old/SKILL.md`의 상위 폴더 `.codex`가 링크이면 종료 코드 1이고 바깥 파일이 남는다
  - [x] 이전 매니페스트가 없거나 JSON이 손상된 두 경우에도 `.claude/rules` 링크를 찾아 종료 코드 1로 끝난다. JSON이 손상된 경우 `failed to parse manifest JSON` 경고는 정확히 한 번 나온다
  - [x] 이전 매니페스트가 없으면 `no previous manifest; skipping cleanup`이, JSON이 손상됐으면 `previous manifest unreadable or empty; skipping cleanup`이 정확히 한 번 나온다
  - [x] `.venv`만 있고 `setup.sh`가 없으며 매니페스트에 `setup.sh`가 있는 대상(소유권 확인을 통과하는 상태)에서 `.claude`가 링크이면 새 검사의 메시지로 종료 코드 1이다
  - [x] 회귀: 같은 `.venv` 상태에서 매니페스트의 JSON이 손상되고 `.claude`가 링크이면 기존 소유권 메시지만 출력하고 종료 코드 1이며, 손상 경고는 정확히 한 번이다
  - [x] 매니페스트를 읽는 곳이 지금처럼 두 곳이고, `t7`이 지우는 호출 줄이 하나다. 아래 명령의 출력은 차례로 `2`와 `1`이다. 두 곳은 `check_runtime_ownership` 안(`.venv`만 있을 때 실행)과 최상위의 옮긴 블록(배포마다 한 번 실행)이며, 어느 쪽도 반복문 안에 있지 않다
    ```bash
    grep -c 'read-files "' scripts/deploy-harness.sh
    grep -cx 'check_runtime_ownership' scripts/deploy-harness.sh
    ```
  - [x] `t7`에 대역 스크립트를 만든 직후 `check_runtime_ownership`과 `run_runtime_setup` 호출 줄이 남아 있지 않은지 확인하는 `check`를 넣고, 그 줄이 PASS다
  - [x] 회귀: 하네스와 관계없는 `.claude/skills/my-skill` 링크가 있으면 rsync와 cp 모두 종료 코드 0이고 링크와 바깥 폴더가 남는다
  - [x] 같은 대상에서 실제 실행과 dry-run이 낸 새 검사의 메시지를 첫 줄부터 끝까지 비교하면 링크 목록과 순서까지 같다
  - [x] 새 검사의 메시지에 링크 목록, `nothing was changed`, 링크를 치우고 다시 배포하라는 안내가 영어로 있다
  - [x] `scripts/deploy-harness-runtime.test.sh`, `scripts/deploy-harness.test.sh`, `scripts/verify-deploy-parity.sh`, `src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`를 이 Story의 변경을 담은 임시 저장소에서 동시에 실행해 각각 종료 코드 0이다. 임시 저장소를 만들 때 `STALE` 줄이 없다. rsync가 설치된 macOS에서 실행하고, `verify-deploy-parity.sh`의 요약 표에서 S1~S5의 cp, rsync, parity가 모두 `PASS`다
- **Done**: bb7cace44cb1f1f335d438dbc2eb23ce19c4af4f
- **Commit**: `fix(harness): 배포가 폴더 링크를 거쳐 바깥 파일을 지우지 않게 한다`
  ```
  이전에 설치한 파일과 이번에 설치할 파일의 상위 폴더가 링크이면 대상을 바꾸기 전에 중단한다.
  자기 동기화와 dry-run도 같은 검사를 한다.
  ```

### [ ] Story 3: CDPATH와 관계없는 경로 계산
- **Type**: infra
- **Goal**: `CDPATH`가 있어도 배포, 배포 해제, 복사 결과 검증, 상태줄, 셸 시험 10개가 자기 저장소와 현재 폴더 기준의 대상을 쓰게 한다.
- **Tasks**:
  - [ ] T3.1 — Add failing CDPATH tests for deploy, verify-deploy-parity, and undeploy
    - 배포와 `verify-deploy-parity.sh`는 `scripts/deploy-harness-runtime.test.sh`, 배포 해제는 `scripts/undeploy-harness.test.sh`에 넣는다.
    - `<작업 폴더>/repo/scripts`와 `<작업 폴더>/proj`를 두고, 미끼 폴더에도 `repo/scripts`와 `proj`를 만든다. 작업 폴더에서 `CDPATH=<미끼>`로 `repo/scripts/<스크립트>`와 대상 `proj`를 모두 상대 경로로 실행한다.
    - 배포는 종료 코드 0, 출력의 `source:`와 `target:`, 실제 `proj`에 하네스 파일과 매니페스트가 생긴 것, 미끼 폴더 전체의 전후 비교로 판정한다.
    - 배포 해제는 종료 코드 0, 실제 `proj`에서 하네스 파일이 지워진 것, 미끼 폴더 전체의 전후 비교로 판정한다.
    - `verify-deploy-parity.sh`는 저장소 사본의 `harness-runtime-fixture.sh`를 `REPO_DIR`만 출력하고 끝나는 대역으로 바꿔 경로 계산만 확인한다.
  - [ ] T3.2 — Add a failing CDPATH test to status-line.test.sh
    - 임시 프로젝트와 미끼 폴더에 각각 `.claude/scripts/`와 다른 토픽을 출력하는 `.harness/scripts/dev-context.js` 대역을 둔다.
    - 임시 프로젝트에서 `.claude/scripts/status-line.sh`를 상대 경로로 실행한다. 파일 머리말의 경우 목록도 고친다.
  - [ ] T3.3 — Run the new tests and confirm they fail for the expected reason
  - [ ] T3.4 — Add unset CDPATH before the first cd in the four scripts
    - `scripts/deploy-harness.sh`, `scripts/undeploy-harness.sh`, `scripts/verify-deploy-parity.sh`: `set -euo pipefail` 바로 뒤.
    - `src/.claude/scripts/status-line.sh`: `SCRIPT_DIR` 계산 앞.
  - [ ] T3.5 — Add unset CDPATH before the first cd in the ten shell tests
    - `scripts/`: `deploy-harness.test.sh`, `deploy-harness-runtime.test.sh`, `undeploy-harness.test.sh`, `harness-runtime-guard.test.sh`, `harness-runtime-run.test.sh`, `harness-runtime-setup.test.sh`, `harness-runtime-uv.test.sh`
    - `src/.claude/scripts/status-line.test.sh`
    - `src/.claude/skills/wf-worktree-context/scripts/`: `provision.test.sh`, `teardown.test.sh`
    - 각 파일의 `set -uo pipefail` 바로 뒤, 곧 fixture를 source하는 줄보다 앞에 넣는다.
  - [ ] T3.6 — Run the ten shell tests with and without CDPATH and compare the results
    - 공통 규칙의 임시 저장소를 만들고, 그 루트에서 아래 검증 명령을 실행한다. 시험 10개의 동시 실행은 한 환경에 약 200초 걸리므로 충분한 제한 시간을 둔다.
- **Completion Criteria**:
  - [ ] 구현 전 실행에서 네 스크립트의 `CDPATH` 시험이 FAIL이다
  - [ ] `CDPATH`에 같은 이름의 폴더가 있어도 상대 경로로 실행한 배포, 배포 해제, `verify-deploy-parity.sh`, `status-line.sh`가 `CDPATH`가 없을 때와 같은 저장소를 쓴다(T3.1, T3.2의 PASS 줄)
  - [ ] `CDPATH`에 대상과 같은 이름의 폴더가 있어도 상대 경로로 준 대상은 배포와 배포 해제 모두 현재 폴더 아래의 것이고, 미끼 폴더는 그대로다(T3.1의 PASS 줄)
  - [ ] 아래 위치 검사가 출력 없이 끝난다. 14개 파일 모두 `unset CDPATH`가 첫 `cd`보다 앞에 있다는 뜻이다
    ```bash
    for f in scripts/deploy-harness.sh scripts/undeploy-harness.sh scripts/verify-deploy-parity.sh \
      scripts/deploy-harness.test.sh scripts/deploy-harness-runtime.test.sh scripts/undeploy-harness.test.sh \
      scripts/harness-runtime-guard.test.sh scripts/harness-runtime-run.test.sh \
      scripts/harness-runtime-setup.test.sh scripts/harness-runtime-uv.test.sh \
      src/.claude/scripts/status-line.sh src/.claude/scripts/status-line.test.sh \
      src/.claude/skills/wf-worktree-context/scripts/provision.test.sh \
      src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh; do
      awk '/^unset CDPATH/ && !u { u = NR } /cd "\$/ && !c { c = NR } END { exit !(u && c && u < c) }' "$f" || echo "BAD $f"
    done
    ```
  - [ ] 이 Story의 변경을 담은 임시 저장소(`STALE` 줄 없음)에서 실행한 아래 명령에서 셸 시험 10개가 `CDPATH`의 유무와 관계없이 모두 `rc=0`이고, `DIFF` 줄이 없다
    ```bash
    d="$(mktemp -d)"; s=scripts; w=src/.claude/skills/wf-worktree-context/scripts
    mkdir -p "$d/cd/$s" "$d/cd/src/.claude/scripts" "$d/cd/$w"
    names="$d/names"
    printf '%s\n' "$s/deploy-harness" "$s/deploy-harness-runtime" "$s/undeploy-harness" \
      "$s/harness-runtime-guard" "$s/harness-runtime-run" "$s/harness-runtime-setup" "$s/harness-runtime-uv" \
      src/.claude/scripts/status-line "$w/provision" "$w/teardown" > "$names"
    one() { "$@" > "$out.out" 2>&1; echo $? > "$out.rc"; }
    for mode in plain cdpath; do
      while IFS= read -r t; do
        out="$d/$mode-${t##*/}"
        if [ "$mode" = plain ]; then one env -u CDPATH bash "$t.test.sh" < /dev/null &
        else one env CDPATH="$d/cd" bash "$t.test.sh" < /dev/null & fi
      done < "$names"
      wait
    done
    while IFS= read -r t; do
      n="${t##*/}"
      echo "$n plain rc=$(cat "$d/plain-$n.rc") cdpath rc=$(cat "$d/cdpath-$n.rc")"
      for mode in plain cdpath; do grep -E '^(PASS|FAIL|SKIP)' "$d/$mode-$n.out" > "$d/$mode-$n.sum"; done
      cmp -s "$d/plain-$n.sum" "$d/cdpath-$n.sum" || echo "DIFF $n"
    done < "$names"
    ```
    - 잠금 시간 시험이 부하로 실패하면 그 파일을 `CDPATH`가 없는 환경과 있는 환경에서 차례로 하나씩 다시 실행한다. 두 실행의 결과로 `$d`의 `.out`과 `.rc`를 모두 바꾸고, 종료 코드와 요약을 비교하는 마지막 반복문을 다시 실행해 판정한다.
  - [ ] 위 명령이 끝난 뒤 같은 임시 저장소에서 `CDPATH="$d/cd" bash scripts/verify-deploy-parity.sh`가 종료 코드 0이고, 요약 표에서 S1~S5의 cp, rsync, parity가 모두 `PASS`다(rsync가 설치된 macOS)
- **Commit**: `fix(harness): CDPATH가 있어도 스크립트가 자기 저장소를 쓰게 한다`
  ```
  배포, 배포 해제, 복사 결과 검증, 상태줄과 셸 시험이 첫 cd 전에 CDPATH를 지운다.
  CDPATH에 같은 이름의 폴더가 있으면 다른 폴더로 가거나 시작하지 못하던 문제를 고친다.
  ```

## Spec Test Coverage

스펙 §3.3 시험 표의 행을 위에서부터 차례로 적었다.

| # | 스펙의 경우 | Story |
|---|---|---|
| 1 | 링크 모양 네 가지, 실제 실행과 dry-run | 1(배포 해제), 2(배포 rsync·cp) |
| 2 | `.claude/rules`와 `.agents`가 함께 링크 | 1, 2 |
| 3 | `.claude` 링크 안의 `rules`도 링크 | 1, 2 |
| 4 | `.claude` 링크와 하네스의 것이 아닌 `.venv` | 2 |
| 5 | `.claude` 링크와 매니페스트 없음 또는 빈 목록 | 1 |
| 6 | `.claude` 링크와 기존 검사의 네 경우 | 1, 2 |
| 7 | 자기 동기화의 중간 폴더 링크 | 2 |
| 8 | 이전 매니페스트에만 있는 파일의 상위 폴더 링크 | 2 |
| 9 | 잠금을 기다리는 동안 링크로 바뀜 | 1 |
| 10 | 하네스와 관계없는 폴더 링크 | 1, 2 |
| 11 | 파일 자체가 링크 | 1 |
| 12 | `CDPATH`와 상대 경로로 실행한 네 스크립트 | 3 |
| 13 | `CDPATH`와 상대 경로로 준 대상 | 3 |
| 14 | `CDPATH`가 있는 환경의 셸 시험 10개 | 3 |

## Risks and Mitigations

| Risk | Mitigation |
|---|---|
| 이전 매니페스트를 읽는 블록을 옮기면 배포 로그의 순서가 바뀐다. `no previous manifest` 등이 dry-run·백업 안내보다 먼저 나온다 | 문구와 횟수는 그대로 둔다. 기존 배포 시험 전체로 확인한다 |
| 지금까지 배포되던, 링크로 폴더를 공유하는 프로젝트의 배포가 중단된다 | 스펙의 결정이다. 메시지에 링크 전부와 다음 행동을 적는다 |
| 기존 검사가 먼저 막는 상태를 새 검사의 시험으로 착각한다 | 새 검사의 시험은 기존 검사를 모두 통과하는 대상을 쓰고, 출력한 링크 목록을 정확히 비교한다 |
| 시험 10개를 동시에 실행하면 잠금 시간 시험이 부하로 실패할 수 있다 | 실패한 파일만 혼자 다시 실행해 판정한다. Story 3의 비교는 두 환경에서 모두 다시 실행한 결과끼리 한다 |
| `harness-runtime-uv.test.sh`는 실제 uv로 Python을 내려받는다 | 네트워크가 되는 환경에서 실행한다. uv가 없으면 SKIP이 두 실행에서 같은지 본다 |
