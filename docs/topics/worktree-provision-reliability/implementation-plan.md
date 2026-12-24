# Implementation Plan: worktree-provision-reliability

## Overview

`provision.sh`의 2단계가 배포 프로젝트의 `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md`를 링크 대신 복사하게 하고(#173), 6단계가 이번 실행에서 넣었는지가 아니라 지금 드러나는 미추적 후보를 기준으로 제외 목록을 등록하게 한다(#188). 2단계(Story 1), 6단계(Story 2), 문서(Story 3)의 순서로 진행한다. Story 1은 기존 6단계가 새로 복사한 항목도 등록하게 유지하므로 Story 2 없이도 `git status`가 깨끗하다. Story 2의 시험은 Story 1의 픽스처를 쓰고, Story 3은 두 Story의 최종 동작을 적는다.

## Spec Reference
> Based on: `docs/topics/worktree-provision-reliability/spec.md`

### 스펙 3.4의 확인 항목과 시험

`X`는 Story 1, `Y`는 Story 2에서 `provision.test.sh`에 더하는 케이스 이름이다. `check` 이름은 케이스 이름으로 시작한다. "RED"는 그 Story의 구현 전 `provision.sh`에서 하나 이상의 확인이 `FAIL`이어야 하는 케이스이고, "유지"는 구현 전에도 통과하며 회귀를 막는 케이스다.

| 스펙 3.4의 확인 | Goal | 케이스 | 구현 전 |
|---|---|---|---|
| 최초 준비 | G1 | X1 | RED |
| 원본에 `AGENTS.md`가 없고 git도 추적하지 않음 | G1 | X2 | 유지 |
| `.claude` 복사 | G1 | X3 | RED |
| 원본을 가리키는 링크가 있는 worktree에서 재실행 | G3 | X4 | RED |
| 위와 같되 링크가 상대 경로나 원본의 다른 경로 표기로 적혀 있음 | G3 | X4 | RED |
| 원본 폴더와 그 하위 폴더에 소유자 쓰기 권한이 없음(`555`) | G1 | X17, X18 | RED |
| 읽기 전용 하위 폴더를 복사한 뒤 이름을 바꾸기 전에 끊긴 상태에서 재실행 | G4 | X17 | RED |
| 폴더의 이름을 바꾼 직후 끊긴 상태에서 재실행 | G1 | X16, X19 | RED |
| 원본의 `.claude`가 끊어진 링크 | G1, G4 | X20, Y14 | RED |
| 다른 곳을 가리키는 링크, git이 추적하는 항목 | G1, G3 | X5 | 유지 |
| 추적하는 `CLAUDE.md`를 작업 트리에서 지우고 재실행 | G4 | X6 | RED |
| 추적하는 `.mcp.json`을 작업 트리에서 지우고 재실행 | G4 | X7 | RED |
| 추적하는 `.harness`를 통째로 지우고 재실행 | G4, G5 | Y1 | RED |
| 추적하는 `.secrets`를 지우고 재실행 | G4, G5 | Y2 | RED |
| 기록 파일과 임시 폴더가 남은 상태에서 재실행 | G4 | X8 | RED |
| 기록 파일이 worktree 밖 경로, 링크, 다른 이름을 가리킴 | - | X9 | RED |
| 준비가 끝난 뒤 | - | X10 | 유지 |
| 링크를 지운 뒤 끊긴 상태에서 재실행 | G3 | X11 | RED |
| 기록 파일에 없는 `.provision-tmp.keep` 폴더 | - | X12 | 유지 |
| `mktemp`가 실패하도록 한 실행 | - | X13 | RED |
| 원본의 항목이 링크, 최초 준비 | G1 | X14 | RED |
| 원본의 항목이 링크, 재실행 | G3 | X15 | RED |
| 준비 뒤 제외 목록에서 항목을 지우고 재실행 | G4 | Y3 | RED |
| 위와 같되 원본의 미추적 `CLAUDE.md`를 지움 | G4 | Y4 | RED |
| 위와 같되 추적 파일 하나를 수정해 둠 | G4 | Y5 | RED |
| 추적하는 항목, 이미 무시하는 항목, 후보가 아닌 파일 | G5 | Y6 | RED |
| `.claude/settings.json`만 추적하고 미추적 파일이 있음 | G5 | Y7 | 유지 |
| 제외 목록의 마지막 줄이 개행 없이 끝남 | G4 | Y8 | RED |
| 제외 목록 파일을 지우고 재실행 | G4 | Y9 | RED |
| 원본 저장소 형태, `.gitignore`가 다섯 항목을 무시함 | G5 | Y10 | 유지 |
| 원본 저장소 형태, `.gitignore`에 그 패턴이 없음 | - | Y11 | 최초 준비의 다섯 항목 확인(`Y11 five items not registered`, `Y11 five items stay untracked`)은 유지. `.mcp.json` 줄을 지운 뒤 재실행 확인(`Y11 .mcp.json re-registered on rerun`)은 RED |
| `.gitignore`가 `!/.mcp.json`으로 다시 포함함 | - | Y12 | RED |
| 수동: Claude Code로 `.claude` 안의 파일을 셸로 읽기 | G1, G2 | Story 3 T3.1 | - |

G2(접근 범위를 넓히지 않음)는 Story 1의 완료 기준에서 `--add-dir`와 추가 폴더 등록이 없음을 확인한다. 스펙 3.2의 실패 처리(확인 명령 실패, 파일을 만들지 못함)는 표에 없지만 Y13으로 확인한다.

### 시험 실행

저장소 루트에서 실행한다. 통과 조건은 종료 코드 0, `^FAIL` 줄 없음, 마지막 줄 `all tests passed`다. 이후 "전체 시험"은 이 명령과 조건을 뜻한다.

```bash
bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh
```

RED는 구현 전 스크립트를 임시 폴더에 꺼내 `PROVISION`으로 지정해 확인한다. Story 커밋 전에는 `HEAD`가 구현 전이다.

```bash
OLD="$(mktemp -d)"
git show HEAD:src/.claude/skills/wf-worktree-context/scripts/provision.sh > "$OLD/provision.sh"
PROVISION="$OLD/provision.sh" bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh
```

### 기대가 바뀌는 기존 케이스

기존 케이스를 모두 읽어 확인했다. 기대 결과를 바꾸는 것은 C의 확인 하나다.

| 기존 케이스 | 처리 |
|---|---|
| C `.claude is a symlink to main`(263행), 머리말 10행의 `.claude 링크` | Story 1에서 실제 폴더이고 내용이 원본과 같다는 확인으로 바꾼다 |
| V5(`cp`·`mv` 래퍼로 강제 종료) | 바꾸지 않는다. 래퍼는 `.harness/runtime` 복사와 `.harness`로 끝나는 `mv`에서만 끊으므로 2단계의 복사는 통과해야 한다 |
| p6, V1, V4, R1~R4b의 status clean | 바꾸지 않는다. 픽스처의 `.gitignore`가 `.claude/`를 무시하므로 복사한 폴더는 등록 없이 깨끗하다 |
| C2, V3, V6b, V7(`.harness` 링크) | 바꾸지 않는다. Story 2부터 이 링크가 제외 목록에 등록되지만 해당 케이스는 제외 목록을 확인하지 않는다 |
| F, J(원본 저장소 형태의 링크 중단), A~N, W1~W4 | 바꾸지 않는다. 1b는 그대로다 |

## Story List

### [x] Story 1: 2단계가 하네스 배포물 네 항목을 복사하게 한다
- **Type**: infra
- **Goal**: 배포 프로젝트의 worktree가 `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md`를 실제 파일로 갖고, 옛 링크와 끊긴 실행도 재실행으로 복구되게 한다.
- **Tasks**:
  - [x] T1.1 — 주입 시험용 픽스처와 도우미를 추가한다
    - `provision.test.sh`의 배포 대상 형태 구간에 둔다. `make_deployed_fixture`를 바탕으로 하되 `.gitignore`는 `docs/_local/`만 무시하게 커밋해 후보가 `git status`에 드러나게 한다. `integ` 브랜치를 만든다.
    - 파일 권한 비교용으로 `.claude/settings.local.json`은 `640`, `.agents` 안의 파일 하나는 `600`으로 둔다.
    - main에 미추적으로 둘 것: `.claude`(`settings.json`, `settings.local.json`, 하위 폴더의 파일, `sessions/`, `checkpoints.log`, `worktrees/`), `.agents`, `AGENTS.md`, `CLAUDE.md`, `.codex`, `.mcp.json`, `.serena`, `.secrets`.
    - 특정 항목을 추적하게 하는 케이스는 worktree를 만들기 전에 커밋하고 `integ`를 옮긴다.
    - 머리말의 케이스 목록에 X1~X20를 더한다.
  - [x] T1.2 — X1~X20 시험을 추가하고 C의 링크 확인을 바꾼다
    - X8은 `.claude`를 복사하는 `cp`에서 `provision.sh`를 강제 종료해 만든다(V5의 래퍼 방식). X11은 `.claude`로 이름을 바꾸는 `mv`에서 강제 종료해 만든다. 두 케이스 모두 중간 상태를 먼저 확인한다.
    - X4에는 링크 문자열을 달리한 두 변형을 더한다: worktree에서 본 상대 경로로 적은 `.claude` 링크, 원본 경로의 다른 표기(`$MAIN/./.agents`)로 적은 `.agents` 링크.
    - X9의 기록 값: `../outside`, `.provision-tmp.x/../../outside`, 바깥 폴더를 가리키는 링크 `.provision-tmp.link`, worktree 안의 다른 이름 `docs`. 각 대상 안에 파일을 두어 남았는지 확인한다.
    - X13의 픽스처는 준비를 마친 worktree에서 네 복사 항목을 `$MAIN/<항목>` 링크로 되돌리고 `.serena` 링크를 지운 것이다(원본에는 `.serena`가 있다). 새로 넣을 링크 후보가 있는 상태에서 실패를 본다.
    - X16은 원본 `.claude`의 권한을 `750`으로 두고(기본 생성 모드 `755`와 다름), `mv` 래퍼가 `.claude`로 끝나는 대상의 이름 변경을 실제로 수행한 직후 `provision.sh`를 강제 종료해 만든다. 같은 픽스처의 worktree에는 처음부터 권한 `700`인 실제 폴더 `.agents`를 둔다(원본 `.agents`는 `755`).
    - X17은 원본 `.agents` 아래에 파일이 든 권한 `555`의 하위 폴더 `ro/`를 두고, `mv` 래퍼가 `.agents`로 끝나는 대상의 이름 변경을 수행하지 않은 채 `provision.sh`를 강제 종료해 만든다. 끊긴 직후 기록된 임시 폴더 안에 `ro/`의 파일이 있는지 먼저 확인한다. 시험이 끝나면 정리 전에 원본 `ro/`의 쓰기 권한을 되돌린다(worktree는 완료 기준의 제거 명령으로 지운다).
    - X19는 X18의 원본(`.agents`가 `555`)에, worktree에 처음부터 권한 `700`인 실제 폴더 `.claude`를 둔 픽스처다. `mv` 래퍼가 `.agents`로 끝나는 대상의 이름 변경을 실제로 수행한 직후 `provision.sh`를 강제 종료한다.
    - X18은 원본 `.agents`의 권한을 `555`로 두고 최초 준비를 한다. 시험이 끝나면 정리 전에 원본과 worktree의 `.agents`에 쓰기 권한을 되돌린다.
    - X13의 `mktemp` 래퍼는 인자에 `.provision-tmp.`가 있을 때만 실패하고 나머지는 `/usr/bin/mktemp`를 실행한다. 스크립트 앞부분도 `mktemp`를 쓰기 때문이다.
  - [x] T1.3 — 구현 전 스크립트에서 RED 케이스가 실패하는지 확인한다
  - [x] T1.4 — 이전 실행의 임시 폴더 정리와 새 임시 폴더 생성을 구현한다
    - 기록 파일은 `$(git -C "$WT" rev-parse --absolute-git-dir)/provision-tmp-path`다. 스펙 3.1의 순서 1~3을 그대로 따른다.
    - 2단계는 먼저 일곱 항목의 처리 행을 판정만 하고 아무것도 바꾸지 않는다. 복사하거나 바꿀 항목이 있으면 임시 폴더를 만들고 기록한 다음에 링크 주입과 복사를 시작한다. 임시 폴더를 만들지 못하면 링크 항목도 넣지 않고 끝낸다.
    - 순서 1에서 기록된 임시 폴더를 지우기 전에, 이름 검사를 통과한 그 폴더 안의 실제 폴더에만 소유자 쓰기 권한을 준다(`find <임시 폴더> -type d -exec chmod u+w {} +`, 링크는 따라가지 않는다). 복사된 읽기 전용 하위 폴더가 삭제를 막지 않게 한다. 기록되지 않은 경로와 원본, 최종 사본의 권한은 바꾸지 않는다.
    - `set -e`는 조건문 안에서 부른 함수에 적용되지 않는다. `mktemp`와 git 호출의 실패는 명시적으로 종료 코드 1로 끝낸다.
  - [x] T1.5 — 복사 항목의 상태 표를 구현한다
    - 스펙 3.1의 표를 위에서 아래 순서로 판정한다. 추적 검사는 `git ls-files -- <항목>`의 출력을 변수에 받아 실패와 빈 출력을 구분한다.
    - "원본을 가리키는 링크"는 worktree의 항목이 링크이고 `[ "$WT/<항목>" -ef "$MAIN/<항목>" ]`이 참인 것이다(스펙 3.1). 링크 문자열의 표기는 따지지 않는다. 끊어진 링크는 `-ef`가 거짓이라 해당하지 않는다.
    - 사본을 모두 임시 폴더에 만든 뒤, 항목마다 링크이면 지우고 최종 이름으로 바꾼다.
    - `copy_except`를 2단계 앞으로 옮기고 제외할 이름을 여러 개 받게 한다. `.claude`의 최상위에서 `sessions`, `checkpoints.log`, `worktrees`를 뺀다. 3단계의 호출과 결과는 그대로 둔다.
    - 폴더 항목(`.claude`, `.agents`)의 사본은 최상위와 모든 하위 폴더의 권한이 원본 모드에 소유자 쓰기 권한을 더한 값이다. 임시 폴더 안에서 최상위에 `copy_mode`를 적용한 뒤 사본 안의 실제 폴더 전부에 `chmod u+w`를 주고(`find <사본> -type d -exec chmod u+w {} +`, 링크는 따라가지 않는다) 옮기며, 옮긴 뒤에는 권한을 바꾸지 않는다. 그래서 어디서 끊겨도 최종 이름의 폴더는 권한이 완성된 상태다.
    - 원본에 소유자 쓰기 권한이 있으면 사본의 권한은 원본과 같다. 없으면(예: `555`) 그 폴더의 사본에 소유자 쓰기 권한이 더해진다(`755`). macOS는 쓰기 권한이 없는 폴더를 다른 부모로 옮기지 못하고, teardown의 `git worktree remove`는 권한을 고치지 않고 지우므로 파일이 든 읽기 전용 폴더가 있으면 worktree를 제거하지 못한다. 파일의 권한은 복사가 보존한 그대로 둔다. Story 3이 이 차이를 참조 문서의 제약에 적는다.
  - [x] T1.6 — 링크 항목에 추적 검사를 더한다
    - `.codex`, `.mcp.json`, `.serena`가 대상이다. 원본의 항목이 링크인 복사 항목도 worktree에 없을 때 같은 `link` 함수를 쓴다.
    - 복사 항목 네 개는 원본의 항목이 대상이 없는 끊어진 링크여도 "원본의 항목이 링크" 행으로 처리한다. 원본 존재 판정을 `-e` 또는 `-L`로 하고, worktree에 `$MAIN/<항목>` 링크를 넣고 `[2] WARN`을 낸다. `link` 함수의 `-e` 검사가 이 경우를 건너뛰지 않게 한다. 링크 항목 세 개(`.codex`, `.mcp.json`, `.serena`)의 원본 판정은 지금과 같은 `-e`로 둔다.
    - X20은 원본의 `.claude`를 없는 경로를 가리키는 링크로 둔 픽스처에서 최초 준비와 재실행을 한다.
  - [x] T1.7 — 2단계 출력을 나누고 머리말 주석을 고친다
    - `[2] copied:`와 `[2] symlinks injected:`는 항상 내고, 넣은 것이 없으면 지금처럼 `(none …)`을 붙인다. `[2] converted:`는 바꾼 항목이 있을 때만 낸다.
    - `[2] WARN`은 항목마다 한 줄이며 `[7] WARN`처럼 stderr로 낸다.
    - 복사한 항목과 바꾼 항목도 `INJECTED`에 넣어 기존 6단계가 등록하게 한다.
- **Completion Criteria**:
  - [x] T1.4 전 코드에서 X1, X3, X4, X6, X7, X8, X9, X11, X13, X14, X15, X16, X17, X18, X19, X20에 각각 `FAIL`이 하나 이상 있다
  - [x] X1: 종료 코드 0, 네 항목이 링크가 아니고 뺀 세 이름을 제외한 내용이 원본과 같다. `.codex`·`.mcp.json`·`.serena`는 원본으로 가는 링크이고 `git status --porcelain` 출력이 비어 있다. `.claude`와 `.agents` 폴더의 권한 모드가 원본과 같고, 픽스처에서 권한을 `640`으로 둔 `.claude/settings.local.json`과 `600`으로 둔 `.agents` 안의 파일 하나가 사본에서도 같은 권한이다(`stat`으로 비교). stdout에 네 항목이 든 `[2] copied:` 줄과 세 항목이 든 `[2] symlinks injected:` 줄이 있다
  - [x] X2: 원본에 `AGENTS.md`가 없고 추적하지도 않으면 worktree에 파일도 링크도 없다
  - [x] X3: worktree의 `.claude`에 `sessions/`, `checkpoints.log`, `worktrees/`가 없고 `settings.local.json`이 원본과 같은 내용으로 있다
  - [x] X4: 네 항목이 `$MAIN/<항목>` 링크인 worktree에서 재실행하면 종료 코드 0, 네 항목이 실제 파일·폴더로 바뀌고 `[2] converted:` 줄에 네 항목이 있다. 원본 네 항목의 `tree_of` 결과나 해시는 실행 전과 같다. 상대 경로 링크와 다른 표기의 링크로 둔 변형에서도 두 항목이 실제 폴더로 바뀌고 `[2] converted:` 줄에 있다
  - [x] X5: 다른 곳을 가리키는 링크와 끊어진 링크는 `readlink` 값이 그대로다. 추적하는 `CLAUDE.md`는 원본 작업 트리의 내용이 달라도 worktree HEAD의 내용 그대로다
  - [x] X6: 추적하는 `CLAUDE.md`를 지우고 재실행하면 파일이 생기지 않고 `git status --porcelain`이 정확히 ` D CLAUDE.md`다
  - [x] X7: 추적하는 `.mcp.json`을 지우고 재실행하면 파일도 링크도 생기지 않고 `git status --porcelain`이 정확히 ` D .mcp.json`이다
  - [x] X8: 강제 종료 직후 기록 파일이 있고 그 이름의 임시 폴더가 있다. 재실행하면 종료 코드 0, 임시 폴더와 기록 파일이 없고 네 항목의 내용이 X1과 같은 기준으로 원본과 같다
  - [x] X9: 네 가지 기록 값 각각에서 재실행하면 종료 코드 0, 가리킨 폴더·링크와 그 안의 파일이 그대로이고 기록 파일만 없다
  - [x] X1 뒤 같은 worktree에서 재실행하면(`X1 rerun`) 종료 코드 0, stdout의 `[2] copied:` 줄과 `[2] symlinks injected:` 줄이 각각 한 줄씩 있고 둘 다 `(none`으로 시작하는 빈 결과 문구를 담으며, `[2] converted:`로 시작하는 줄이 stdout과 stderr 어디에도 없다
  - [x] X10: X1이 끝난 worktree에 `.provision-tmp.`로 시작하는 항목과 기록 파일이 없다
  - [x] X11: 강제 종료 직후 worktree에 `.claude`가 없다. 재실행하면 원본과 내용이 같은 실제 폴더가 생긴다
  - [x] X12: 파일이 든 `.provision-tmp.keep`이 재실행을 두 번 한 뒤에도 같은 내용으로 있다
  - [x] X13: 링크 상태의 네 항목과 `.provision-tmp.keep`이 있는 worktree에서 `mktemp`가 실패하면 종료 코드 1, 기록 파일이 없고 네 링크와 그 폴더가 그대로이며 worktree에 `.serena`가 파일로도 링크로도 없다
  - [x] X14: 원본의 `.claude`가 링크이면 최초 준비에서 worktree에 `$MAIN/.claude` 링크를 넣고 stderr에 `.claude`가 든 `[2] WARN` 줄이 정확히 하나 있고 stdout에는 `[2] WARN` 줄이 없다
  - [x] X15: X14의 worktree에서 재실행하면 링크가 그대로이고 그 실행의 stderr에 같은 `[2] WARN` 줄이 정확히 하나 있고 stdout에는 없다
  - [x] X16: 강제 종료 직후 worktree의 `.claude`는 실제 폴더이고 권한이 이미 `750`이며 기록 파일이 있다. 재실행하면 종료 코드 0, `.claude`의 권한이 `750`이고 임시 폴더와 기록 파일이 없다. 처음부터 있던 `.agents`의 권한은 두 실행 뒤에도 `700`이다
  - [x] X17: 재실행의 종료 코드가 0이고 임시 폴더와 기록 파일이 없다. worktree의 `.agents`는 내용이 원본과 같은 실제 폴더이고 그 안 `ro/`의 권한이 `755`다. 원본 `.agents`의 `tree_of` 결과와 원본 `ro/`의 권한 `555`는 실행 전과 같다. 이어서 worktree의 권한을 고치지 않은 채 teardown이 쓰는 제거 명령 `git -C <원본> worktree remove --force <worktree>`를 실행하면 종료 코드 0이고 worktree 폴더가 없다
  - [x] X18: 종료 코드 0, worktree의 `.agents`가 실제 폴더이고 권한이 `755`(원본 `555`에 소유자 쓰기)이며 내용이 원본과 같다. 원본 `.agents`의 권한은 `555` 그대로이고 임시 폴더와 기록 파일이 없다
  - [x] X19: 강제 종료 직후 worktree의 `.agents`는 실제 폴더이고 권한이 이미 `755`다. 재실행하면 종료 코드 0, `.agents`의 권한이 `755`이고 내용이 원본과 같으며 임시 폴더와 기록 파일이 없다. 처음부터 있던 `.claude`의 권한은 두 실행 뒤에도 `700`이고 내용이 그대로다
  - [x] 3단계의 `.harness` 복사 결과가 그대로다: 기존 `C .harness is a real directory`, `V1 .harness copied`, `V1 link copied as a link`, `V1 main .venv not copied`, `V1 main .venv unchanged`, `V2 .harness copy skipped`, `S3 old .harness copy unchanged` 확인이 모두 `PASS`다
  - [x] X20: 원본의 `.claude`가 끊어진 링크이면 최초 준비의 종료 코드가 0이고 worktree의 `.claude`가 `$MAIN/.claude`를 가리키는 링크이며, stderr에 `.claude`가 든 `[2] WARN` 줄이 정확히 하나 있고 `git status --porcelain`이 비어 있다. 재실행해도 링크의 `readlink` 값이 같고 그 실행의 stderr에 같은 줄이 정확히 하나 있다
  - [x] G2: `grep -nE -e '--add-dir|additionalDirectories' src/.claude/skills/wf-worktree-context/scripts/provision.sh src/.claude/skills/flow-worktree/SKILL.md`가 출력 없이 종료 코드 1로 끝난다
  - [x] 바뀐 C의 확인을 포함해 전체 시험이 통과한다. 다른 기존 케이스의 기대값은 바꾸지 않았다
- **Done**: 9c682f6b980b70aca7c8132c9b107bd5b3aa488f
- **Commit**: `fix(skill): worktree에 하네스 배포물을 링크 대신 복사한다`
  ```
  .claude가 원본 저장소로 가는 링크이면 작업 폴더 밖의 읽기로 판정돼
  세션이 권한 창에서 멈췄다. .claude, .agents, AGENTS.md, CLAUDE.md를
  실제 파일로 복사하고, 다시 실행하면 기존 링크도 복사본으로 바꾼다.
  git이 추적하는 항목은 작업 트리에서 지워져 있어도 넣지 않는다. (#173)
  ```

### [x] Story 2: 6단계가 지금 드러나는 미추적 후보를 등록하게 한다
- **Type**: infra
- **Goal**: 준비가 끊긴 뒤 다시 실행해도 주입 후보가 제외 목록에 등록되고, 추적·무시 항목과 다른 파일은 등록되지 않게 한다.
- **Tasks**:
  - [x] T2.1 — 배포 대상 형태의 등록 시험 Y1~Y9, Y12~Y14를 추가한다
    - Story 1의 픽스처를 쓴다. 제외 목록에서 항목을 지울 때는 후보 이름과 전체가 같은 줄만 지운다.
    - Y1과 Y2는 각각 `.harness`, `.secrets`를 커밋한 픽스처를 쓴다. 두 폴더의 원본과 커밋 내용은 같게 둔다.
    - Y6의 `.gitignore`는 링크에도 맞도록 끝에 `/`가 없는 `.serena`로 쓴다.
    - Y13은 두 git 확인 명령을 하나씩 실패시키는 래퍼와, `<원본>/.git/info` 자리에 파일을 둔 픽스처, `info/`는 있고 `<원본>/.git/info/exclude` 자리에 폴더를 둔 픽스처로 만든다. 래퍼는 6단계에서만 실패해야 한다. 추적 확인은 2단계에서 부르지 않는 `.harness` 인자일 때, 미추적 확인은 `--others`가 있을 때 실패시킨다.
    - Y14는 X20의 픽스처(원본 `.claude`가 끊어진 링크)에서 준비한 뒤 제외 목록의 `.claude` 줄만 지우고 재실행한다.
    - 머리말의 케이스 목록에 Y1~Y14를 더한다.
  - [x] T2.2 — 원본 저장소 형태의 등록 시험 Y10, Y11을 추가한다
    - `new_source_fixture` 구간에 둔다. 두 케이스 모두 M처럼 루트 `CLAUDE.md`를 미추적으로 만든다.
    - Y10은 `.gitignore`에 `/CLAUDE.md`를 더해 다섯 항목을 모두 무시한다. Y11은 `/.claude/`, `/.agents/`, `/.harness/`, `AGENTS.md` 줄을 지우고 `/CLAUDE.md`도 넣지 않는다.
    - Y11의 main에 미추적 `.mcp.json`을 두어 나머지 네 후보는 등록되는지도 확인한다. 최초 준비 뒤 제외 목록에서 `.mcp.json` 줄만 지우고 재실행하는 확인을 더한다. 최초 준비의 등록은 기존 6단계도 하므로 RED는 이 재실행 확인(`Y11 .mcp.json re-registered on rerun`)에서만 본다. 다섯 항목 확인 두 개는 구현 전에도 통과한다.
  - [x] T2.3 — 구현 전 스크립트에서 RED 케이스가 실패하는지 확인한다
  - [x] T2.4 — 후보 9개의 등록 조건을 구현한다
    - 스펙 3.2의 세 조건을 순서대로 본다. "원본에 있음"은 복사 항목 네 개에 한해 `-e` 또는 `-L`로 판정해(T1.6과 같은 기준) 끊어진 원본 링크로 넣은 링크도 등록한다. 나머지 다섯 후보는 `-e`로 판정한다. 원본 저장소 형태이면 1b의 다섯 항목을 후보에서 뺀다. 1b와 같은 조건식을 한 번만 계산해 함께 쓰되 1b의 동작은 바꾸지 않는다.
    - git 확인 명령의 출력은 변수에 받고, 실패하면 git의 종료 코드와 무관하게 1로 끝낸다.
  - [x] T2.5 — 제외 목록 파일 생성과 개행 보정을 구현한다
    - 등록할 후보가 있을 때만 `info/`와 파일을 만든다. 실제로 줄을 더할 때만, 파일이 비어 있지 않고 마지막 글자가 개행이 아니면 개행을 먼저 붙인다.
    - 형식(끝에 `/`가 없는 이름 한 줄), 줄 전체 일치 중복 검사, 두 출력 문구는 유지한다.
  - [x] T2.6 — 쓰지 않게 된 변수와 6단계 주석을 정리한다
    - `HARNESS_COPIED`, `SECRETS_COPIED`를 지운다. `INJECTED`는 2단계 출력에만 쓴다. 파일 머리말의 "실제 주입한 항목에서만 파생" 설명도 고친다.
- **Completion Criteria**:
  - [x] T2.4 전 코드에서 Y1, Y2, Y3, Y4, Y5, Y6, Y8, Y9, Y12, Y13, Y14에 각각 `FAIL`이 하나 이상 있고, Y11은 `Y11 .mcp.json re-registered on rerun`만 `FAIL`이다
  - [x] Y1: 추적하는 `.harness`를 통째로 지우고 재실행하면 원본에서 다시 복사되고 `git status --porcelain`이 비어 있으며, 제외 목록에 `.harness` 줄이 없다
  - [x] Y2: 추적하는 `.secrets`를 지우고 재실행하면 원본에서 다시 복사되고 `git status --porcelain`이 비어 있으며, 제외 목록에 `.secrets` 줄이 없다
  - [x] Y3: 준비 뒤 제외 목록에서 후보 줄을 모두 지우고 재실행하면 종료 코드 0, 9개 후보가 각각 한 줄씩 있고 `git status --porcelain`이 비어 있다. stdout에 `[6] shared exclude ensured:` 줄이 있다
  - [x] Y4: Y3의 조건에서 원본의 미추적 `CLAUDE.md`도 지우고 재실행하면 제외 목록에 `CLAUDE.md` 줄이 없고 `git status --porcelain`이 정확히 `?? CLAUDE.md`다
  - [x] Y5: Y3의 조건에서 worktree의 추적 파일 `README.md`를 수정해 두고 재실행하면 원본에 있는 후보가 모두 등록되고 `git status --porcelain`이 정확히 ` M README.md`이며 `README.md`가 재실행 전에 떠 둔 사본과 바이트 단위로 같다(`cmp`)
  - [x] Y6: 추적하는 `CLAUDE.md`, `.gitignore`가 무시하는 `.serena`, worktree에 만든 후보가 아닌 `other.txt`가 있는 상태에서 최초 준비와 재실행을 하면 세 이름이 모두 제외 목록에 없고 `?? other.txt`가 `git status`에 남는다. `other.txt`는 최초 준비 뒤와 재실행 뒤 모두 실행 전에 떠 둔 사본과 바이트 단위로 같다(`cmp`)
  - [x] Y7: `.claude/settings.json`만 추적하고 worktree의 `.claude/new.txt`가 미추적이면, 제외 목록에 `.claude` 줄이 없고 `?? .claude/new.txt`가 `git status`에 남는다
  - [x] Y8: 개행 없이 `*.local`로 끝나는 제외 목록에서 실행하면 `*.local` 줄이 그대로 있고 새 항목이 각각 별도 줄에 있다. 다시 실행한 뒤 파일이 바이트 단위로 같다
  - [x] Y9: `info/`까지 지우고 재실행하면 제외 목록 파일이 생기고 후보가 등록되며 `git status --porcelain`이 비어 있다. 등록할 후보가 없는 픽스처(원본의 후보를 모두 무시함)에서는 같은 상태에서 파일이 생기지 않고 stdout에 `[6] no injected items to exclude`가 있다
  - [x] Y10: 원본 저장소 형태에서 다섯 항목을 무시하면 제외 목록이 실행 전과 바이트 단위로 같고 `git status --porcelain`이 비어 있다
  - [x] Y11: 원본 저장소 형태에서 무시 패턴이 없으면 제외 목록에 다섯 항목의 줄이 없고 다섯 항목이 모두 `git status`에 `??`로 남는다. `.mcp.json`은 등록되고 `git status`에 없다. 제외 목록에서 `.mcp.json` 줄만 지우고 재실행하면 그 줄이 다시 한 줄 생기고 `git status`에 `.mcp.json`이 없으며, 다섯 항목의 줄은 여전히 없다
  - [x] Y12: `.gitignore`에 `!/.mcp.json`이 있을 때 제외 목록에서 `.mcp.json` 줄을 지우고 재실행하면 그 줄이 다시 생기고 `?? .mcp.json`이 `git status`에 남는다. 한 번 더 실행해도 그 줄은 하나다
  - [x] Y13: 추적 확인 실패, 미추적 확인 실패, `info/`를 만들 수 없음, `info/`는 있지만 `exclude` 파일을 만들 수 없음의 네 경우 모두 종료 코드가 정확히 1이다
  - [x] Y14: 재실행의 종료 코드가 0이고 제외 목록에 `.claude` 줄이 다시 한 줄 있으며 `git status --porcelain`이 비어 있다
  - [x] `grep -nE 'HARNESS_COPIED|SECRETS_COPIED' src/.claude/skills/wf-worktree-context/scripts/provision.sh`가 출력 없이 종료 코드 1로 끝난다
  - [x] X1~X20와 기존 케이스를 포함한 전체 시험이 통과한다. 기존 케이스의 기대값은 바꾸지 않았다
- **Done**: b0527a188348d95fa8c8bc1d6089b226a6ee95a2
- **Commit**: `fix(skill): 끊긴 worktree 준비를 재실행해도 제외 목록을 채운다`
  ```
  이번 실행에서 넣은 항목만 등록해서, 등록 전에 끊기면 재실행이 할 일이
  없다고 판단하고 git status에 하네스 파일이 남았다. 원본에 있고 지금
  미추적으로 드러나는 후보를 기준으로 등록하고, 제외 목록이 없으면 만든다.
  원본 저장소 형태의 다섯 항목은 하위 경로를 가리므로 등록하지 않는다. (#188)
  ```

### [ ] Story 3: 복사 방식과 등록 기준을 문서에 반영한다
- **Type**: config
- **Goal**: 스킬 설명과 참조 문서를 바뀐 2·6단계에 맞추고 Claude Code 실측 결과를 기록한다.
- **Tasks**:
  - [ ] T3.1 — 준비한 worktree에서 Claude Code의 셸 읽기를 실측한다
    - 저장소 밖 임시 폴더에 배포 대상 형태의 저장소를 만든다. 시험의 `make_deployed_fixture`와 같은 구성으로 하고, `.claude/settings.json`은 `{}`, `.claude/skills/x/SKILL.md`에는 `MARKER` 한 줄을 둔다. 하네스 설정의 허용 규칙이 결과에 섞이지 않게 하기 위해서다.
    - 저장소의 `src/` 아래 `provision.sh`로 worktree를 만든 뒤, worktree에서 아래 명령을 실행한다.
      ```bash
      claude --version
      claude -p 'Run exactly this shell command and report its output: grep -c MARKER .claude/skills/x/SKILL.md' --permission-mode default --output-format stream-json --verbose > <임시 폴더>/copy.jsonl
      ```
    - 판정은 모델의 최종 답이 아니라 출력의 도구 실행 기록으로 한다. `tool_use` 항목 가운데 `name`이 `Bash`이고 `input.command`가 앞뒤 공백을 뺀 `grep -c MARKER .claude/skills/x/SKILL.md`와 정확히 같은 것을 찾고, 같은 `tool_use_id`의 `tool_result`에서 `is_error`와 내용을 읽는다.
    - 대조로 `.claude`를 원본으로 가는 링크로 바꿔 같은 명령을 실행하고 출력을 `<임시 폴더>/link.jsonl`에 받는다. 같은 방법으로 그 `tool_result`가 오류인지와 마지막 `result` 항목의 `permission_denials`를 읽는다. 대조에서 거부가 나오지 않으면 그 사실도 기록한다.
    - 각 실행의 판정은 셋 중 하나다. 성공: 지정한 명령의 `Bash` `tool_use`에 대응하는 `tool_result`가 오류가 아니고 내용이 `1`이다. 차단: 마지막 `result` 항목의 `permission_denials`에 `tool_name`이 `Bash`이고 `tool_input.command`가 지정한 명령과 정확히 같은 항목이 있거나, 대응하는 `tool_result`가 오류이고 그 내용이 권한 거부를 명시한다. 그 밖의 실패: 대응하는 `tool_result`가 권한 거부가 아닌 오류이거나 내용이 `1`이 아니다. 이 경우 오류 내용이나 출력을 그대로 기록하고 차단으로 세지 않는다. 판정 보류: 지정한 명령과 정확히 같은 `tool_use`도 `permission_denials` 항목도 없다(모델이 도구를 부르지 않았거나 다른 명령을 실행함). 판정 보류이면 그 실행을 다시 측정하고, 세 번 모두 보류이면 그 사실을 기록한다.
    - 확인이 끝나면 만든 임시 폴더만 지운다.
  - [ ] T3.2 — SKILL.md의 주입 표와 검증 단계를 고친다
    - 작성 전에 `.claude/rules/common/prompt-authoring.md`를 읽고 따른다. 새로 쓰거나 고치는 문장은 영어로 쓴다(CLAUDE.md의 component files 규칙). 손대지 않는 한국어 문장은 번역하지 않는다.
    - `version`을 20에서 21로 올린다. frontmatter `description`의 `shared tooling symlinks`를 복사와 링크로 나눠 적는다.
    - 주입 표의 31행을 복사 항목과 링크 항목의 두 행으로 나눈다. 추적 검사, 옛 링크의 변환, 뺀 세 이름, 원본 항목이 링크일 때의 `[2] WARN`, 임시 폴더와 기록 파일을 적는다.
    - "git status 누출" 항목, Step 2의 수행 요약, Step 3의 `?? .claude` 설명을 새 등록 기준으로 고친다. Step 3에는 재실행으로 등록이 채워진다는 점과 스펙 3.2의 예외 세 가지를 적는다.
  - [ ] T3.3 — 참조 문서의 단계 표와 동작 설명을 고친다
    - `docs/specs/worktree-provisioning.md`: 개요 표의 배포 대상 행, 2단계와 6단계 행, 1b 절 끝의 등록 설명. 2단계의 상태 표와 임시 폴더 순서, 6단계의 세 조건과 예외를 Behavior 절에 더한다.
    - "테스트" 표에 X1~X20, Y1~Y14을 형태별로 더하고 C의 설명을 고친다.
  - [ ] T3.4 — 참조 문서의 제약과 결정을 고친다
    - "자동 변환하지 않는다" 제약은 원본 저장소 형태에만 해당한다고 고친다. "재실행하면 이미 주입된 항목은 6단계 등록 대상에서 빠진다" 제약은 지운다.
    - 제약에 더할 것: 원본 하네스의 이후 변경이 worktree 사본에 닿지 않음, 세션 로그는 worktree와 함께 지워짐, 같은 worktree에 대한 동시 실행은 보장하지 않음, `.codex`·`.mcp.json`·`.serena` 링크를 거친 읽기는 권한 창이 뜰 수 있음, 소유자 쓰기 권한이 없는 원본 폴더(하위 폴더 포함)는 worktree 사본에서 소유자 쓰기 권한이 더해짐.
    - 스펙 4절의 결정 12개를 결정 표에 더한다. "권한 창 해결" 행에 T3.1의 날짜, `claude --version` 출력, 복사와 링크 각각의 결과를 적는다.
- **Completion Criteria**:
  - [ ] 수동 확인(복사): `copy.jsonl`에 `input.command`가 지정한 명령과 정확히 같은 `Bash` `tool_use`가 있고, 같은 `tool_use_id`의 `tool_result`가 `is_error`가 참이 아니며 내용이 `1`이다. 마지막 `result` 항목의 `permission_denials`가 빈 배열이다
  - [ ] 수동 확인(링크 대조): `link.jsonl`의 판정(성공·차단·그 밖의 실패·판정 보류)을 T3.1의 기준으로 정하고, 근거가 된 `tool_result`의 오류 여부 또는 `permission_denials` 항목과 함께 기록했다. 복사 측이 판정 보류이면 이 Story를 완료로 보지 않는다
  - [ ] `docs/specs/worktree-provisioning.md`의 결정 표 "권한 창 해결" 행에 T3.1의 실행 날짜, Claude Code 버전, 복사 측의 결과(성공)와 링크 대조의 판정(성공·차단·그 밖의 실패·판정 보류 중 하나)이 있다. 링크 대조가 판정 보류이면 세 번의 측정 모두 지정한 명령의 `tool_use`와 `permission_denials` 항목이 없었다는 근거가 함께 적혀 있다
  - [ ] `grep -n '^version: 21$' src/.claude/skills/wf-worktree-context/SKILL.md`가 한 줄을 출력한다
  - [ ] SKILL.md frontmatter의 `description`에 `shared tooling symlinks`가 없고, 복사하는 항목(harness deliverables: `.claude`, `.agents`, `AGENTS.md`, `CLAUDE.md`)과 링크로 두는 항목(`.codex`, `.mcp.json`, `.serena`)을 따로 적은 구절이 있다. `grep -c 'shared tooling symlinks' src/.claude/skills/wf-worktree-context/SKILL.md`가 `0`을 출력하고 종료 코드 1로 끝난다
  - [ ] SKILL.md의 주입 표에서 복사 항목 네 개와 링크 항목 세 개가 서로 다른 행에 있고, 방식이 스펙 3.1의 표와 같다
  - [ ] SKILL.md의 주입 표나 그 아래 설명에 다음 다섯 가지가 모두 있다: worktree가 추적하는 항목은 넣지 않음, `<원본>/<항목>` 링크를 복사본으로 바꿈, 복사에서 빼는 이름 `sessions`·`checkpoints.log`·`worktrees`, 원본 항목이 링크일 때의 `[2] WARN`, 임시 폴더 `.provision-tmp.`와 기록 파일 `provision-tmp-path`. 다섯 토큰 `sessions`, `checkpoints.log`, `[2] WARN`, `.provision-tmp.`, `provision-tmp-path` 각각에 대해 `grep -qF '<토큰>' src/.claude/skills/wf-worktree-context/SKILL.md`가 종료 코드 0으로 끝난다
  - [ ] `git diff HEAD -- src/.claude/skills/wf-worktree-context/SKILL.md`에서 지워진 줄(`-`로 시작)은 T3.2가 고치는 대상(frontmatter `version`·`description`, 주입 표의 공유 도구 행, "git status 누출" 항목, Step 2 수행 요약, Step 3의 `?? .claude` 설명)뿐이다. 그 밖의 한국어 문장은 지워지거나 번역되지 않았다
  - [ ] SKILL.md Step 3이 재실행으로 등록이 채워진다는 점과 스펙 3.2의 예외 세 가지를 설명한다
  - [ ] `git diff HEAD -- src/.claude/skills/wf-worktree-context/SKILL.md`에서 더해진 산문이 영어다
  - [ ] `docs/specs/worktree-provisioning.md`의 제약에 T3.4가 더하는 다섯 가지(사본 미갱신, 세션 로그, 동시 실행, 링크 세 항목의 권한 창, 쓰기 권한 없는 원본 폴더의 사본 권한)가 모두 있다
  - [ ] `node src/.harness/scripts/i18n-check.js --root=src`가 종료 코드 0으로 끝난다
  - [ ] `grep -nE '이미 주입된 항목은 6단계|실제로 주입·복사한 항목만' docs/specs/worktree-provisioning.md`가 출력 없이 종료 코드 1로 끝난다
  - [ ] `docs/specs/worktree-provisioning.md`의 결정 표에 스펙 4절의 결정 12개가 모두 있고, 테스트 표에 X1~X20와 Y1~Y14이 있다
  - [ ] 커밋 전 `git diff --name-only HEAD -- src scripts docs/specs`의 출력이 `SKILL.md`와 `worktree-provisioning.md` 두 파일뿐이다
  - [ ] 전체 시험이 통과한다
- **Commit**: `docs(skill): worktree 준비의 복사 방식과 제외 등록 기준을 설명한다`
  ```
  주입 표와 단계 설명을 복사 항목과 링크 항목으로 나누고, 해결된 제약을 지운다.
  Claude Code에서 셸 읽기가 거부되지 않는지 실측한 버전과 결과를 함께 적는다.
  (#173, #188)
  ```
