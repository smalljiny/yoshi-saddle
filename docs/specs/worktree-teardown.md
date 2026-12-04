# Worktree Teardown

> `wf-worktree-context`의 `teardown.sh`가 토픽 산출물의 아카이브 여부와 worktree 사용 여부를 직접 판정한다. 아카이브되지 않은 산출물이 있거나, 경로를 판정할 수 없거나, main의 기존 아카이브와 충돌하거나, worktree 안에 작업 디렉토리를 둔 프로세스가 있으면 아무것도 바꾸지 않고 끝난다. `flow-worktree` teardown은 그 종료 코드와 `[result]`·`[partial]` 줄로 진행 여부와 보고 내용을 정하고, worktree가 사용 중이면 지정한 cmux 세션을 닫은 뒤 한 번 다시 실행한다.

## Overview

worktree의 `docs/_local/`은 per-worktree 실디렉토리이고 gitignored다. `/flow-done`이 만든 아카이브는 worktree에만 있다. 아카이브 디렉토리는 `docs/_local/done/<topic>/`이고, 그 경로가 이미 있으면 `/flow-done`은 `docs/_local/done/<topic>-<yyyyMMddHHmmss>/`에 저장한다. teardown은 두 형태를 모두 아카이브로 본다(타임스탬프는 숫자 14자리). `git worktree remove`는 `--force` 없이도 이 디렉토리를 함께 지우고, 작업 트리가 깨끗하면 안에 프로세스가 있어도 바로 지운다. 그래서 제거 전에 다음을 보장해야 한다.

- 아카이브를 main으로 옮긴다(sync-back).
- 아카이브되지 않은 산출물이 남아 있으면 제거를 거부한다.
- worktree 안에 작업 디렉토리를 둔 프로세스가 있으면 제거를 거부한다.

판정은 스크립트가 한다. `flow-worktree`는 done 디렉토리나 프로세스를 직접 보고 판정하지 않는다. 판정 주체가 둘이면 어긋날 수 있고, 모델이 빈 `done/` 디렉토리를 아카이브로 오판해 `active/<topic>/` 산출물이 유실된 사례(#81)가 있었다.

사용 중 판정은 두 번 한다. 첫 판정은 아카이브 가드 다음에, 두 번째(재검사)는 sync-back과 원본 폐기를 마친 뒤 `git worktree remove` 직전에 한다. 재검사와 제거 사이에 새로 들어오는 프로세스는 막지 않는다(진입 차단은 하지 않는다).

세션 종료는 `flow-worktree`가 맡는다. worktree가 사용 중이면(종료 코드 6, 또는 `[in-use]` 줄이 있는 7) 지정한 세션을 제거 전에 닫고 `teardown.sh`를 한 번 다시 실행한다. 사용 중이 아니어서 제거가 먼저 끝나면(첫 실행 종료 코드 0) 지정한 세션을 제거 뒤에 닫는다.

## Structure / Schema

```
src/.claude/skills/wf-worktree-context/
├── SKILL.md                  Procedure — Teardown (옵션·판정 순서·종료 코드·[result]·[partial] 줄)
└── scripts/
    ├── teardown.sh           경로 판정 → 아카이브 가드 → 사용 중 판정 → sync-back → 원본 폐기 → 재검사 → 제거
    └── teardown.test.sh      임시 git 저장소 기반 셸 테스트
src/.claude/skills/flow-worktree/
├── SKILL.md                  teardown T1–T8, TS(세션 종료 절차)
└── templates/messages.{en,ko}.md   NOT_DONE_YET, TEARDOWN_DONE, 세션·변경 보고·tty 메시지, 값 메시지
```

`teardown.sh <topic> [--main <path>] [--force] [--discard-unarchived] [--keep-worktree] [--keep-original]`

| 옵션 | 동작 |
|---|---|
| `--main <path>` | main hub 루트. 생략하면 `git rev-parse --show-toplevel` |
| `--force` | `git worktree remove --force`로 미커밋 변경이 있어도 제거한다. 아카이브 가드·사용 중 판정·재검사는 넘지 않는다 |
| `--discard-unarchived` | 아카이브 가드만 넘는다. 아카이브되지 않은 backlog·active 파일을 버리고 제거하며, 버린 파일 목록을 stdout에 남긴다. 판정 불가(4)·사용 중(6)·재검사 실패(7)는 넘지 않는다 |
| `--keep-worktree` | sync-back(과 원본 폐기)만 하고 worktree를 남긴다. 아카이브 가드·사용 중 판정·재검사를 적용하지 않는다 |
| `--keep-original` | sync-back 후에도 main의 원본 backlog·active 핸드오프본을 남긴다 |

worktree 경로는 `$(dirname "$MAIN")/$(basename "$MAIN").worktrees/<topic>`이다.

토픽 이름은 `^[A-Za-z0-9_-]+$`에 맞아야 하고 `-`로 시작하거나 `null`이면 안 된다. 맞지 않으면 아무것도 바꾸지 않고 `invalid topic name`을 stderr에 쓰고 종료 코드 2로 끝난다. 토픽이 삭제 대상 경로 조립에 쓰이기 때문이다.

| 종료 코드 | 뜻 | main·worktree |
|---|---|---|
| 0 | 성공. stdout 마지막 줄이 `[result]` 줄 | 바뀜 |
| 1 | worktree 없음, sync-back 복사·검증 실패, 또는 `rm`·`git worktree remove` 실패 | 실패 전까지 한 변경은 되돌리지 않음. 복사·검증 실패면 main 원본과 worktree는 남음 |
| 2 | 사용법 오류(토픽 이름 규칙 위반 포함) | 바뀌지 않음 |
| 3 | 아카이브 가드 거부 | 바뀌지 않음 |
| 4 | 판정 불가(경로 판정 불가, 또는 첫 사용 중 판정 불가) | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 5 | sync-back 불가(main 충돌, 쓸 수 없는 목적지, 읽을 수 없거나 지원하지 않는 아카이브 항목) | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 6 | 사용 중(첫 사용 중 판정). worktree 안에 작업 디렉토리를 둔 프로세스가 있음 | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 7 | 제거 직전 재검사 실패(사용 중 또는 판정 불가) | sync-back·원본 처리 단계를 지난 뒤 worktree를 남김. 바뀐 내용은 `[partial]` 줄이 알림(`synced=no`면 바뀐 것 없음). 어떤 플래그도 넘지 않음 |

`--force`·`--discard-unarchived`는 판정 불가(4)·sync-back 불가(5)·사용 중(6)·재검사 실패(7)를 넘지 않는다. `--keep-worktree`는 사용 중 판정과 재검사를 하지 않는다.

stdout 마지막 줄은 종료 코드 0과 7에서만 `[result]`·`[partial]` 줄이다.

```
[result]  synced=<yes|no> originals=<purged|kept|absent|untouched> discarded=<N>     (종료 코드 0)
[partial] synced=<yes|no> originals=<purged|kept|absent|untouched>                   (종료 코드 7)
```

| 필드 | 값 |
|---|---|
| `synced` | sync-back을 했으면 `yes` |
| `originals` | 첫 일치: sync-back 안 함 → `untouched`, 두 원본 모두 부재 → `absent`, `--keep-original` → `kept`, 그 밖 → `purged` |
| `discarded` | `--discard-unarchived`로 제거하며 버린 backlog·active 일반 파일 수. 그 밖(`--keep-worktree` 포함)은 0 |

`[partial]`의 `synced`·`originals`는 `[result]`와 같은 규칙이다.

사용 중(6·7)이면 stderr에 프로세스마다 다음 한 줄을 쓴다. 재검사가 판정 불가인 7이면 `[in-use]` 줄 대신 `[undecidable]` 줄 하나를 쓴다(`<reason>`의 개행은 공백으로 바뀐다).

```
[in-use] pid=<pid> cmd=<command>
[undecidable] <reason>
```

## Behavior

### 판정 순서

단계 1·2는 판정만 하고 아무것도 바꾸지 않는다.

1. **worktree 경로 판정**: `$WT/docs/_local/done`을 열거해 아카이브 디렉토리를 찾는다. 이 디렉토리를 읽거나 탐색할 수 없으면 아카이브를 놓치거나 없는 것으로 오판할 수 있으므로 `cannot list`로 판정 불가다. 모든 아카이브 디렉토리와 `$WT/docs/_local/{backlog,active}/<topic>`마다 경로 판정 규칙을 적용한다. 디렉토리로 존재하면 `find -type f -print0` 결과를 stage별 임시 파일에 받고, NUL 문자 수를 일반 파일 수로 센다. 숨김 파일은 세고 빈 하위 디렉토리와 심볼릭 링크는 세지 않는다. `find`가 실패하면 판정 불가다.
2. **main 경로 판정** (done 파일이 1개 이상일 때): main의 `docs/_local/{backlog,active}/<topic>`과 아카이브마다 같은 이름의 sync-back 목적지 `docs/_local/done/<name>`에 같은 규칙을 적용한다. 내부는 탐색하지 않는다. 목적지의 물리 경로(`$MAIN/docs/_local`, 없으면 가장 깊은 기존 상위를 `cd -P`로 푼 경로)가 worktree 물리 경로와 같거나 그 아래이면 `destination inside worktree`로 판정 불가다. 물리 경로를 얻지 못하면 `cannot resolve physical path`로 판정 불가다.
3. 단계 1·2 중 하나라도 판정 불가면 경로와 사유를 stderr에 쓰고 종료 코드 4로 끝난다. 판정 불가는 가드 거부보다 우선한다.
4. **sync-back 가능 판정** (done 파일이 1개 이상일 때): 아카이브의 모든 항목(아카이브 루트·하위 디렉토리·일반 파일·심볼릭 링크)마다 복사할 수 있는지와 main 목적지의 같은 경로를 본다(아래 "sync-back 가능 판정" 표). 재실행처럼 목적지가 없거나 같으면 통과한다. 하나라도 걸리면 stderr에 쓰고 종료 코드 5로 끝난다. main의 기존 아카이브는 덮어쓰지 않는다.
5. **아카이브 가드** (`--keep-worktree`가 없고 `--discard-unarchived`도 없을 때): (a) done 파일이 0개이거나 (b) worktree backlog·active 파일이 1개 이상이면, 해당 조건과 파일 수를 stderr에 쓰고 종료 코드 3으로 끝난다. (b)이면 유실될 파일 목록도 쓴다.
6. **사용 중 판정** (`--keep-worktree`가 없을 때. 어떤 플래그도 넘지 않는다): 아래 "사용 중 판정" 절의 결과가 사용 중이면 종료 코드 6, 판정 불가이면 종료 코드 4로 끝난다. 두 경우 모두 main과 worktree를 바꾸지 않았다. 사용 중 판정은 아카이브 가드 다음이므로, 아카이브가 없는 토픽은 프로세스가 있어도 먼저 종료 코드 3으로 거부된다.
7. **sync-back** (done 파일이 1개 이상일 때만): 단계 1의 항목 목록대로 main의 같은 이름 디렉토리에 하나씩 복사한다. 디렉토리는 만들고, 링크는 대상 원문(끝의 개행 포함, `readlink -n`)을 그대로 쓴 링크로 만들고, 파일은 원본 내용과 모드로 새로 만든다. 복사와 아래 검증은 perl 프로세스가 경로 문자열이 아니라 고정한 디렉토리를 기준으로 한다. main 루트부터 `docs/_local/done/<상위...>`의 구성요소마다 `lstat`으로 실디렉토리인지 보고 `chdir`한 뒤, 들어간 디렉토리의 dev·inode가 `lstat` 결과와 같은지 확인한다. 그래서 판정 뒤 상위 디렉토리가 링크로 바뀌어도 따라가 main 밖에 쓰지 않고 종료 코드 1로 멈춘다. 마지막 이름은 `sysopen`(`O_CREAT|O_EXCL|O_NOFOLLOW`)·`symlink`·`mkdir`로 만들어, 이름이 이미 있으면 따라가지 않고 실패한다. perl 인자는 `--` 뒤에 두어 `-`로 시작하는 값도 옵션으로 해석되지 않는다. 목적지에 이미 있는 항목은 건너뛰므로 재실행해도 중첩되거나 읽기 전용 파일 때문에 실패하지 않는다. 새 항목을 만들 수 없으면(판정 뒤 그 경로에 main 항목이 생긴 경우와 쓰기 오류 포함) 원인(`errno` 문구)을 stderr에 쓰고 종료 코드 1이다. 파일을 쓰다 실패하면 만들던 파일을 지우므로, 잘린 파일이 main에 남아 재실행을 막지 않는다.
   이어서 **검증**: 원본 폐기와 제거 전에, 같은 방식으로 상위를 고정해 모든 항목이 main에서 원본과 같은지(디렉토리, 같은 내용의 일반 파일, 같은 대상의 링크) 다시 본다. 다르면 `sync-back verification failed`와 경로를 stderr에 쓰고 종료 코드 1이다. main 원본과 worktree는 남는다.
8. **원본 폐기**: sync-back을 했고 `--keep-original`이 없으면, 단계 2에서 디렉토리로 판정한 원본만 지운다.
9. `--keep-worktree`면 `[result]` 줄을 쓰고 끝난다.
10. **사용 중 재검사**: 단계 6과 같은 판정을 `git worktree remove` 직전에 한 번 더 한다. 사용 중이면 stderr에 `[in-use]` 줄, 판정 불가이면 `[undecidable]` 줄 하나를 쓰고, 어느 경우든 stdout 마지막 줄에 `[partial]` 줄을 쓰고 worktree를 남긴 채 종료 코드 7로 끝난다. 판정 불가여도 4가 아니라 7이다. 종료 코드 4는 아무것도 바꾸지 않은 판정에만 쓴다. 같은 인자로 다시 실행하면 sync-back은 이미 있는 같은 항목을 다시 쓰지 않고 원본은 이미 없으므로, 판정을 통과하면 제거까지 진행한다.
11. `git worktree remove`(`--force`면 `--force`)를 실행한다. 실패하면 종료 코드 1이다.
12. 제거에 성공했고 `--discard-unarchived`로 가드를 넘겼고 버린 파일이 1개 이상이면, `[discard]` 헤더 줄과 backlog·active 파일 목록을 stdout에 쓴다. 이어서 브랜치가 남는다는 안내 줄 뒤에 `[result]` 줄을 쓴다.

### 사용 중 판정

`lsof -n -P -d cwd -F pcn`을 `LC_ALL=C`로 실행해 `p`(pid)·`c`(명령)·`n`(경로) 줄만 읽고 다른 접두 줄은 무시한다. 경로가 worktree 물리 경로(`pwd -P`)와 같거나 `<경로>/`로 시작하면 사용 중 프로세스다. `/`를 붙여 비교하므로 형제 경로 `<topic>2`는 일치하지 않는다. `lsof`는 C 로케일에서 출력할 수 없는 바이트를 `\xNN`으로 쓰므로, 기준 경로의 ASCII 밖 바이트도 같은 규칙으로 바꿔 비교한다. 기준 경로에 제어 문자나 백슬래시가 있으면 `lsof` 표기와 대응을 확정할 수 없어 판정 불가다.

| `lsof` 실행 결과 | 판정 |
|---|---|
| 실행 불가(`lsof` 없음, 물리 경로를 얻지 못함, 경로에 제어 문자·백슬래시, 기준 경로의 `\xNN` 변환(perl) 실패) | 판정 불가 |
| 일치 1개 이상(종료 코드 무관) | 사용 중 |
| 종료 코드 0, 출력 있음, 일치 0 | 통과 |
| 그 밖(비-0이거나 빈 출력), 일치 0 | 판정 불가 |

사용 중이면 프로세스마다 stderr에 `[in-use]` 줄을 쓰고(첫 판정은 이어서 사용 중 안내 두 줄) 종료 코드 6, 판정 불가면 사유를 stderr에 쓰고 종료 코드 4다. `lsof`가 없는 환경에서는 `--keep-worktree`가 아닌 teardown이 이 단계에 이르면 항상 4로 끝난다. 일치한 프로세스는 부분 출력이어도 실제로 있으므로 일치가 있으면 종료 코드와 무관하게 사용 중이다.

### sync-back 가능 판정

원본 항목을 먼저 본다.

| 원본 항목 | 거부 사유 |
|---|---|
| 특수 파일(FIFO 등, 일반 파일·디렉토리·링크 밖) | `archive entry is a special file (not supported)` |
| 읽을 수 없는 일반 파일 | `archive file is not readable` |
| 읽거나 탐색할 수 없는 디렉토리 | `archive directory is not readable` (그 아래 항목은 다시 보고하지 않음) |

그다음 main 목적지를 본다.

| worktree 항목 | 통과 조건 | 충돌 사유 |
|---|---|---|
| 디렉토리 | 목적지 없음, 또는 탐색 가능한 실디렉토리 | `exists and is not a directory`, `directory is not searchable` (그 아래 항목은 다시 보고하지 않음) |
| 일반 파일 | 목적지 없음, 또는 내용이 같은 일반 파일 | `exists and is not a regular file`, `differs from the main archive`, `cannot compare with the main archive (read error)` |
| 심볼릭 링크 | 목적지 없음, 또는 같은 대상을 가리키는 링크 | `exists and is not the same symbolic link` |

목적지가 없어 새로 만들 항목은 가장 가까운 기존 상위(main `docs/_local/done`이 없으면 그 위)가 쓸 수 있는 실디렉토리여야 한다(`directory is not writable`, `nearest existing ancestor is not a directory`). 같은 상위는 한 번만 보고한다. 새로 만드는 디렉토리는 기본 모드(umask)로 만들고 원본 디렉토리 모드는 옮기지 않는다.

**경로 판정 규칙**: 상위(`docs`·`docs/_local`·`docs/_local/<stage>`)를 바깥부터 확인한다. 상위가 없으면 부재 확인이다. 상위가 심볼릭 링크이거나, 디렉토리가 아니거나, 탐색 권한이 없으면 판정 불가다. 상위가 모두 정상이면 대상을 본다. 없으면 부재 확인, 심볼릭 링크이거나 디렉토리가 아니면 판정 불가(`not a directory`), 그 밖이면 디렉토리로 존재다.

**파일 계수**: NUL 문자 수는 `LC_ALL=C tr`로 세어, 로케일과 무관하게 바이트 단위로 센다.

**파일 목록 형식**: 가드 거부의 stderr와 `--discard-unarchived`의 stdout 모두 파일마다 bash `printf '  %q\n'` 한 줄이다. 이름에 개행이나 제어 문자가 있어도 한 항목이 정확히 한 줄이다.

### flow-worktree teardown 흐름

```
T1 위치 가드 → T2 완료 게이트(스크립트에 위임) → T3 머지 확인 → T4 teardown.sh 첫 실행
  ├─ 0 → T7(--workspace·--surface가 있을 때만 세션 닫기) → T5 → T6 → T8
  ├─ 6, 또는 stderr에 [in-use] 줄이 있는 7 → 사용 중 분기: 세션 종료 절차(TS) → teardown.sh 한 번 재실행
  │      └─ 재실행 0 → T5 → T6 → T8 (T7 생략)   그 밖의 재실행 결과 → 멈춤
  ├─ 7 ([undecidable]만) → 변경 보고 후 멈춤 (세션은 건드리지 않음)
  └─ 3·1·2·4·5 → 보고 후 멈춤 (세션은 건드리지 않음)
```

- `teardown.sh`는 한 번의 teardown 호출에서 최대 두 번(첫 실행 + 재실행 한 번) 실행하고, 세션 종료 절차는 최대 한 번 실행한다.
- T7은 첫 실행이 0일 때만 실행하며 항상 T5 앞이다.
- 사용 중 분기의 모든 멈춤, 재실행의 모든 멈춤, `[undecidable]`만 있는 7의 멈춤은 변경 보고를 정확히 한 번 출력하며 끝난다.

**T1**: 셸 블록을 실행하기 전에 토픽 이름을 검사한다(`^[a-zA-Z0-9_-]+$`, `-`로 시작하지 않음, `null` 아님). 맞지 않으면 `INVALID_TOPIC_NAME`을 출력하고 블록을 실행하지 않고 멈춘다. 이어서 현재 git 루트가 worktree(`*.worktrees/*`)이면 중단하고, `$WT`가 없으면 `WT_MISSING`을 출력하고 중단한다.

**T2**: done 디렉토리를 직접 확인하지 않는다. 완료 판정은 T4의 스크립트 종료 코드가 정한다. 사용자가 `--discard-unarchived`를 줘도 T2에서 멈추지 않는다.

**T3**: 머지 여부(`BASE`·`MERGED`)만 확인하고 경고는 출력하지 않는다. base 값이 규칙에 맞지 않으면(`BASE_INVALID`) T4 전에 중단한다.

**T4**: Bash 호출 한 번으로 스크립트를 실행한다. 블록은 stdout·stderr를 `mktemp` 파일 두 개에 받아 `exit=<N>`, 사용한 `ARG_*` 값, 두 출력 전문을 구분 줄과 함께 출력한다. 플래그는 1:1로 넘긴다. 사용자 `--force`는 스크립트 `--force`만, `--discard-unarchived`는 스크립트 `--discard-unarchived`만, `--keep-original`은 스크립트 `--keep-original`만 넘긴다. 첫 실행에서 worktree에 미커밋 변경이 있으면 `--force`만 자동으로 붙인다(`--discard-unarchived`는 붙이지 않음). 재실행(`RERUN=1`)은 인자 계산과 `git status` 검사를 건너뛰고 첫 실행이 출력한 `ARG_*` 값을 그대로 쓴다.

**실행 기록**: 실행마다(첫 실행·재실행) 종료 코드, stdout 마지막 줄이 `[partial]`·`[result]`로 시작하면 그 줄, stderr의 모든 `[in-use]`·`[undecidable]` 줄, 종료 코드 0이면 `[discard]` 줄과 파일 목록을 포함한 stdout 전문을 기록해 T8까지 둔다. 종료 코드 7 실행은 stdout 마지막 줄이 `^\[partial\] synced=(yes|no) originals=(purged|kept|absent|untouched)$`에 맞을 때만 유효한 `[partial]` 줄로 기록한다. 맞지 않으면(빈 stdout 포함) 그 실행은 병합에 값을 내지 않으며 값을 플래그나 다른 줄에서 추정하지 않는다.

**T4 상태 표**: 실행 결과마다 첫 일치 행을 적용한다.

| 행 | 실행 결과 | 첫 실행 | 재실행 |
|---|---|---|---|
| 1 | 3 | `NOT_DONE_YET`과 스크립트 stderr(거부 조건·파일 목록)를 보여 주고 중단. T5~T8 미실행 | `NOT_DONE_YET`과 stderr를 보여 준 뒤 변경 보고를 한 번 출력하고 멈춤 |
| 2 | 6, 또는 `[in-use]` 줄이 하나 이상 있는 7 | 사용 중 분기 | `RERUN_STILL_IN_USE`, 재실행 stderr의 `[in-use]` 줄, 변경 보고를 출력하고 멈춤 |
| 3 | `[in-use]` 줄 없이 `[undecidable]`만 있는 7 | 세션을 닫지 않고 `RECHECK_UNDECIDABLE`, 변경 보고를 출력하고 멈춤 | 다른 세션을 닫지 않고 `RERUN_RECHECK_UNDECIDABLE`(`{session_state}`는 사용 중 분기의 세션 결과), 변경 보고를 출력하고 멈춤 |
| 4 | 그 밖의 비-0(1·2·4·5) | 스크립트 출력을 그대로 보여 주고 중단 | 스크립트 출력을 그대로 보여 준 뒤 변경 보고를 출력하고 멈춤 |
| 5 | 0 | T7 → T5 → T6 → T8 | T5 → T6 → T8 (T7 생략). 재실행의 stdout을 T8에 쓴다 |

모든 "멈춤"은 T5·T6·T7·T8, 세션 종료 절차, `teardown.sh` 추가 실행을 하지 않는다. 재실행 열은 세션 종료 절차나 또 다른 `teardown.sh` 실행을 시작하지 않는다.

**사용 중 분기** (행 2, 첫 실행만):

| 조건 | 동작 |
|---|---|
| `--workspace <ref>`가 있음(`--surface`가 함께 있어도) | 그 ref로 workspace 종료 절차 실행. `--surface`는 무시 |
| `--surface <ref>`만 있음 | 그 ref로 surface 종료 절차 실행 |
| 둘 다 없음 | tty 대조를 하고 세션을 닫지 않고 변경 보고 후 멈춤 |

절차 결과(`RESULT`)에 따른 동작:

| `RESULT` | 동작 |
|---|---|
| `closed`, `already_closed` | 결과를 T8용으로 보관하고 같은 인자(첫 실행의 `ARG_*`)로 T4 블록을 한 번 재실행해 재실행 열로 판정 |
| `stopped`, `undecidable` | `SESSION_CLOSE_STOPPED`(`{reason}`은 `REASON`의 사유 메시지), 변경 보고를 출력하고 멈춤. 재실행·T5~T8 없음 |

**tty 대조** (세션 ref가 없을 때): 첫 실행 stderr의 `[in-use]` 줄에서 pid를 모은다. `^[0-9]+$`에 맞지 않는 pid는 블록에 넣지 않고 `TTY_PROCESS`로만 보고한다. pid마다 `ps -o tty= -p <pid>`로 tty를 얻고 `cmux --json tree --all`의 surface `tty`(`/dev/` 접두 제거)와 맞춘다. 보고 순서는 다음과 같다.

1. `IN_USE_NO_SESSION`을 출력한다.
2. 출력에 `CMUX=ok`가 있으면 프로세스마다(pid 순) 일치하면 `TTY_MATCH`(workspace·surface·이름), 아니면(`??`이거나 tty 없음 포함) `TTY_OUTSIDE`를 출력한다. `CMUX=unavailable`(JSON을 읽지 못했거나 workspace가 하나도 없음)이거나 블록을 실행하지 않았으면 `[in-use]` 줄마다 `TTY_PROCESS`를 출력한다.
3. 일치한 workspace마다: caller workspace(`cmux --json identify`의 `caller.workspace_ref`)와 같으면 `TTY_CALLER_WORKSPACE`를 한 번 출력하고 재실행 안내는 하지 않으며, 다르면 `TTY_RERUN_HINT`를 한 번 출력한다.
4. 변경 보고를 출력하고 멈춘다. 일치한 workspace도 닫지 않는다.

`[in-use]` 줄이 하나도 없으면 블록을 실행하지 않고 `IN_USE_NO_SESSION`과 변경 보고만 출력한다.

**변경 보고**: 멈춤 때마다 정확히 한 번, 멈춤 사유 뒤에 출력한다. 지금까지의 모든 실행 기록으로 첫 일치 행을 적용한다.

| 지금까지의 실행 | 메시지 |
|---|---|
| 7이 하나 이상 있고 모든 7 실행에 유효한 `[partial]` 줄이 있음 | `CHANGE_PARTIAL` (`{sync_state}`·`{originals}`는 모든 7 실행의 유효한 `[partial]` 줄을 병합한 값) |
| 7이 하나 이상 있고 유효한 `[partial]` 줄이 없는 7 실행이 있음 | `CHANGE_UNCONFIRMED` (`CHANGE_PARTIAL`을 쓰지 않고 다른 실행에서 값을 채우지 않음) |
| 7이 없고 마지막 실행이 1 | `CHANGE_UNCONFIRMED` |
| 그 밖(모든 실행이 6, 또는 6 다음 3·2·4·5) | `CHANGE_NONE` |

첫 실행 7(유효한 `[partial]`) 뒤 재실행이 1이면 첫 행이 적용되어 스크립트 출력 뒤에 `CHANGE_PARTIAL`이 온다.

**병합 규칙**: 이번 teardown의 모든 실행에서 유효한 `[partial]` 줄과 `[result]` 줄을 합친다(6 실행은 줄이 없고 변경도 없다. 유효한 `[partial]` 줄이 없는 7 실행은 값을 내지 않는다).

- `synced`: 한 줄이라도 `synced=yes`면 `yes`, 아니면 `no`.
- `originals`: 줄들의 값 중 `purged` > `kept` > `absent` > `untouched` 순으로 우선순위가 가장 높은 값.
- `discarded`: 종료 코드 0 실행의 `[result]` 줄 값. `[partial]` 줄에는 `discarded`가 없다.

**T7** (첫 실행이 0일 때만, T4와 T5 사이): `--workspace`가 있으면 workspace 종료 절차를, `--surface`만 있으면 surface 종료 절차를 한 번 실행한다. 둘 다 없으면 아무것도 닫지 않고(토픽 이름과 같은 workspace가 있어도 이름으로 찾지 않는다) `{session_state}`는 `SESSION_NOT_SPECIFIED`다. 결과 매핑은 `closed` → `SESSION_CLOSED`, `already_closed` → `SESSION_ALREADY_CLOSED`, `stopped`·`undecidable` → `SESSION_NOT_CLOSED`(`{reason}`은 `REASON`의 사유 메시지)다. 어떤 결과여도 T5·T6으로 계속한다. worktree가 이미 제거됐고 `teardown.sh`가 worktree 안에 프로세스가 없음을 확인했기 때문이다.

**T5**: T3에서 미머지였으면 먼저 `NOT_MERGED_WARN`을 출력한다. `--delete-branch`이고 머지 확인됐으면 `git branch -d feature/<topic>`(안전 삭제), 미머지면 삭제하지 않고 안내한다.

**T6**: main dev-context에 토픽이 남아 있으면 `remove-topic`으로 제거한다.

**T8**: 마지막 `teardown.sh` 실행이 종료 코드 0일 때만(성공 실행) 실행한다. 성공 실행 stdout의 마지막 줄이 `^\[result\] synced=(yes|no) originals=(purged|kept|absent|untouched) discarded=[0-9]+$`에 맞을 때만 `TEARDOWN_DONE`을 출력한다. 맞지 않으면 값을 추정하지 않고 스크립트 stdout을 그대로 보여 준 뒤 T3·T5·T6 결과와 세션 결과를 한 줄씩 알린다. 이때 이전 실행의 `[partial]` 값으로 `{sync_state}`·`{originals}`·`{discard_state}`를 채우지 않는다.

| 플레이스홀더 | 값 |
|---|---|
| `{topic}`·`{wt}` | 호출 토픽, T1의 `$WT` |
| `{merge_state}`·`{branch_state}`·`{context_state}` | T3·T5·T6 결과 |
| `{sync_state}` | 병합한 `synced`: `yes` → `SYNC_DONE`, `no` → `SYNC_SKIPPED` |
| `{originals}` | 병합한 `originals`: `purged`·`kept`·`absent`·`untouched` → `ORIGINALS_PURGED`·`ORIGINALS_KEPT`·`ORIGINALS_ABSENT`·`ORIGINALS_UNTOUCHED` |
| `{discard_state}` | 성공 실행의 `discarded` 정수가 0 → `DISCARD_NONE`, 1 이상 → `DISCARD_COUNT`(`{count}`) |
| `{session_state}` | 첫 실행이 0이면 T7이 정한 값(`SESSION_CLOSED`·`SESSION_ALREADY_CLOSED`·`SESSION_NOT_SPECIFIED`·`SESSION_NOT_CLOSED`). 재실행이 0이면 사용 중 분기의 절차 결과(`closed` → `SESSION_CLOSED`, `already_closed` → `SESSION_ALREADY_CLOSED`). 이 경로에서 `SESSION_NOT_CLOSED`는 나오지 않는다 |

`discarded`가 1 이상이면 `TEARDOWN_DONE` 뒤에 성공 실행 stdout의 `[discard]` 줄과 파일 목록을 그대로 보여 준다.

### 세션 종료 절차 (TS)

한 세션을 닫고 `RESULT=<closed|already_closed|stopped|undecidable>`와 `REASON=<code>`를 낸다. 절차마다 Bash 호출 한 번이다.

| 결과 | 뜻 |
|---|---|
| `closed` | 닫기 명령을 실행했고 조회가 더 이상 ref를 목록에 내지 않음 |
| `already_closed` | 닫기 명령 전에 조회가 ref를 목록에 내지 않음 |
| `stopped` | 세션을 닫지 않았거나, 닫기 명령 뒤에도 목록에 남음 |
| `undecidable` | cmux 조회가 실패함. `stopped`처럼 처리(사용 중 분기는 멈춤, T7은 닫지 못함으로 보고) |

**cmux 조회 분류**: 조회는 `cmux --json tree --all`(모든 window의 workspace·surface 목록)이다. 조회·`list-status`·`identify` 결과를 셋으로 나눈다.

| 분류 | 조건 |
|---|---|
| 성공 | 종료 코드 0이고 출력(`--json`은 JSON 파싱)을 읽을 수 있음. 조회는 대상 ref가 목록에 있음 |
| 대상 없음 | 조회가 성공했고 목록의 어느 workspace(surface면 어느 workspace의 surface)에도 대상 ref가 없음 |
| 판정 불가 | 그 밖(종료 코드 비-0, 파싱 실패, 파싱한 목록에 workspace 없음, cmux 없음, caller를 확인하지 못함) |

"이미 닫힘"은 성공한 조회의 대상 없음에서만 나온다. `close-workspace`·`close-surface`·`tree`의 종료 코드나 오류 문구로 판정하지 않는다(cmux는 닫기 거부와 대상 없음을 모두 종료 코드 1로 낸다). 닫기 명령 뒤 조회는 cmux 목록 반영이 늦으므로 ref가 남아 있으면 0.5초 간격으로 최대 10회 다시 조회한다. 대상 없음이면 닫힘, 10회 모두 남아 있으면 남아 있음, 판정 불가이면 판정 불가다.

**`list-status` 판독**:

- `claude_code=`로 시작하는 줄이 Claude 줄이다. 값은 `claude_code=` 뒤부터 첫 ` icon=`(또는 줄 끝) 앞까지이며 공백을 포함할 수 있다(`Needs input`, `대기 중`).
- 값이 정확히 `Idle`이거나 줄에 `icon=pause.circle.fill` 토큰이 있으면 유휴 Claude 줄이다. 그 밖의 Claude 줄은 작업 중 신호다. 작업 중·대기·입력 필요는 다른 아이콘(`bolt.fill`·`hourglass`·`bell.fill`)으로 나온다.
- `program_status=claude-code`로 시작하는 줄은 `list-status`에 `claude_code=` 줄이 하나도 없을 때만 입력 요청 신호다(폴더 신뢰 화면). `claude_code=` 줄이 있으면 `program_status` 줄은 진행 상태 줄이라 판정에 쓰지 않는다. 권한 확인 대기는 `claude_code=Needs input`으로 나온다.
- `color=`·`work=`·`priority=` 같은 다른 메타데이터는 쓰지 않는다.
- 작업 중 Claude 줄과 입력 요청 신호는 바쁨 신호다. 바쁨 신호가 하나라도 있으면 유휴 Claude 줄이 함께 있어도 닫지 않는다.

**강제 종료**: `--force`는 workspace 절차에서만, 조회에서 그 workspace의 surface가 정확히 하나이고 `list-status`의 Claude 줄이 유휴 Claude 줄 정확히 하나이며 바쁨 신호가 없을 때만 쓴다. 이때 그 surface의 유휴 Claude 세션과 그 세션이 띄운 자식 프로세스(백그라운드 셸, 개발 서버, MCP 서버)를 함께 끝낸다. surface가 둘 이상이거나, Claude가 작업 중이거나 입력 요청 중이거나, Claude가 아닌 포그라운드 명령이 있으면 강제 종료하지 않는다.

**workspace 종료 절차** (`--workspace <ref>`): 먼저 사전 검사를 순서대로 한다. 형식 `^workspace:[0-9]+$`(`stopped`, `invalid_ref`), cmux 존재(`undecidable`, `cmux_unavailable`), `cmux --json identify`의 caller workspace(읽지 못하면 `undecidable`, `identify_failed`), 대상이 caller와 같음(`stopped`, `caller`). 그다음 첫 일치 행을 적용한다.

| 행 | 조건 | 동작 | 결과 |
|---|---|---|---|
| 1 | 조회가 대상 없음 | — | `already_closed` (`absent`) |
| 2 | 조회가 판정 불가 | — | `undecidable` (`tree_failed`) |
| 3 | `list-status --workspace <ref>`가 판정 불가(비-0 종료) | — | `undecidable` (`status_failed`) |
| 4 | `list-status`에 바쁨 신호가 있음(유휴 Claude 줄이 함께 있어도) | 닫지 않음 | `stopped` (`claude_busy`) |
| 5 | 조회에서 그 workspace의 surface가 하나이고 Claude 줄이 유휴 Claude 줄 하나뿐 | `close-workspace --force` 후 조회 | 대상 없음 → `closed`; 남아 있음 → `stopped` (`blocked`); 조회 판정 불가 → `undecidable` (`tree_failed`) |
| 6 | 그 밖(Claude 신호 없음, 또는 surface 둘 이상) | `--force` 없이 `close-workspace` 후 조회 | 대상 없음 → `closed`; 남아 있음 → `stopped` (`blocked`); 조회 판정 불가 → `undecidable` (`tree_failed`) |

**surface 종료 절차** (`--surface <ref>`): `--force`를 쓰지 않는다. `list-status`가 workspace 단위라 surface 하나의 유휴를 알 수 없기 때문이다. 사전 검사는 형식 `^surface:[0-9]+$`(`stopped`, `invalid_ref`), cmux 존재(`undecidable`, `cmux_unavailable`), caller surface(`cmux --json identify`의 `caller.surface_ref`, `surface:<N>` ref. 읽지 못하면 `undecidable`, `identify_failed`), 대상이 caller와 같음(`stopped`, `caller`) 순서다. `CMUX_SURFACE_ID`는 UUID라 ref와 비교하지 않는다. 그다음 첫 일치 행을 적용한다.

| 행 | 조건 | 동작 | 결과 |
|---|---|---|---|
| 1 | 조회가 대상 없음 | — | `already_closed` (`absent`) |
| 2 | 조회가 판정 불가 | — | `undecidable` (`tree_failed`) |
| 3 | 그 밖 | 그 surface가 속한 workspace를 `--workspace`로 주고 `--force` 없이 `close-surface` 후 조회 | 대상 없음 → `closed`; 남아 있음 → `stopped` (`last_surface`: 그 workspace에 surface가 하나였음, 아니면 `blocked`); 조회 판정 불가 → `undecidable` (`tree_failed`) |

**사유 매핑** (`REASON` → 사유 메시지, `{reason}`으로 쓴다):

| `REASON` | 메시지 |
|---|---|
| `invalid_ref` | `CLOSE_REASON_INVALID_REF` |
| `caller` | `CLOSE_REASON_CALLER` |
| `claude_busy` | `CLOSE_REASON_CLAUDE_BUSY` |
| `blocked` | `CLOSE_REASON_BLOCKED` |
| `last_surface` | `CLOSE_REASON_LAST_SURFACE` (`{workspace}`는 블록 출력의 `WORKSPACE=` 값) |
| `cmux_unavailable`, `identify_failed`, `tree_failed`, `status_failed` | `CLOSE_REASON_UNDECIDABLE` (`{detail}`은 `REASON` 코드) |

`absent`와 `closed`는 멈춤 사유가 아니라 메시지가 없다.

### 테스트

`bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh`는 `mktemp -d` 아래 픽스처 저장소(`docs/_local/`을 무시하는 커밋 + `git worktree add`)에서 스크립트를 실행한다. "불변"은 main `docs/`와 worktree 디렉토리 전체의 경로·종류·내용 해시 스냅샷 비교다. FAIL이 하나라도 있으면 종료 코드 1이다. `TEARDOWN=<path>`로 대상 스크립트를 바꿀 수 있다. 현재 291개 검사가 PASS다.

| 분류 | 시나리오 |
|---|---|
| 가드 거부 (exit 3) | A(done 없음), B(빈 done), C(잔여 active 파일), F(`--force`도 거부), N(개행 파일명 `%q` 한 줄), U(backlog·active 경로 각 1번), V(조건 (a)·(b) 동시) |
| 판정 불가 (exit 4) | I(읽기 불가), K(done이 일반 파일), O(탐색 불가), Q(main 원본이 일반 파일), R(가드 거부보다 우선), T(main `done` 링크가 worktree 안), X·X2(main이 worktree 안 디렉토리), Y1·Y2(물리 경로 해석 실패), Z2d(타임스탬프 이름의 일반 파일), Z10(`done/` 열거 불가 — main 원본 유지), Z20(`done/` 탐색 불가 — 기본 실행과 `--discard-unarchived --keep-worktree` 모두) |
| 아카이브 충돌 (exit 5) | Z1(같은 이름·다른 내용, `--force --discard-unarchived`도 거부), Z1c(main 목적지가 디렉토리), Z2c(타임스탬프 아카이브 충돌), Z5(아카이브의 링크 vs main 파일), Z6(빈 디렉토리 vs main 파일), Z7(main 하위 디렉토리 탐색 불가), Z8(상위 충돌은 한 줄), Z9(main 파일 읽기 실패), Z11(다른 대상의 링크), Z13(쓸 수 없는 main 디렉토리에 새 파일), Z14(특수 파일), Z15(읽을 수 없는 아카이브 파일), Z16(main `done/` 없음 + 상위 쓰기 불가), Z17(쓰기 불가 상위는 한 줄) |
| 재실행 (exit 0) | Z11(링크가 든 아카이브), Z12(읽기 전용 파일), Z13(쓸 수 없는 디렉토리지만 쓸 항목 없음), Z19(끝에 개행이 든 링크 대상 보존, 개행 없는 대상은 충돌) |
| 복사·검증 (단위) | Z21A(main 상위 `done/<topic>`이 바깥 링크 — 복사·검증 모두 실패, main 밖에 쓰지 않음), Z21B(목적지 이름이 끊긴 링크 — 따라가지 않음, 검증 실패), Z21C(목적지 이름이 디렉토리 — 그 안에 쓰지 않음, 검증 실패), Z21D(새 파일 내용·모드 보존), Z21E(쓰기 오류 — 잘린 파일을 지우고 원인 보고) |
| 링크 대상 `-` (exit 0) | Z22(`current -> -draft.md` 복사) |
| 검증 실패 (exit 1) | Z18(판정 뒤 main에 다른 내용 파일이 생김 — source 후 `check_conflicts`를 감싸 재현. 원본·worktree 유지, `[result]` 없음) |
| 성공 (exit 0) | Z1b(같은 내용 + main에만 있는 파일 보존), Z2(기본·타임스탬프 아카이브 모두 복사), Z2b(타임스탬프 아카이브만), D, E(`--discard-unarchived`, sync-back 생략), G·J·W(`--keep-worktree`), H(`--force` 재실행, 아카이브 중첩 없음), M, P(`originals=absent`), S(`originals=kept`), U 우회 |
| 제거 실패 (exit 1) | Z3(`--discard-unarchived` 단독 + 미커밋 변경 — `[discard]` 목록 없음) |
| 결과 줄 (L) | D·E·J·M·U 우회·W·P·S·H·G 조합의 마지막 줄이 정확한 문자열이고 `[result]` 줄이 1개 |
| 파일 계수 (Z4) | `LC_ALL=C`로 로케일과 무관하게 센다 |
| 사용 중 판정 (IU) | IU1(실제 프로세스, exit 6, `[in-use]` 줄, 불변), IU2·IU3(`--force`·`--discard-unarchived`도 6), IU4(형제 경로 `<topic>2`의 프로세스는 거부하지 않음, exit 0), IU5(`--keep-worktree`는 판정하지 않고 sync-back 완료), IU6(아카이브 가드 조건에서는 프로세스가 있어도 3), IU7(`lsof` 대역: 일치 줄 + 비-0 → 6), IU8(일치 없는 줄 + 비-0 → 4), IU9(출력 없음 + 0 → 4), IU10(`PATH`에 `lsof` 없음 → 4, `lsof`를 뺄 수 없으면 SKIP), IU11(한글이 든 worktree 경로: 프로세스 있음 → 6, 없음 → 0, `\xNN` 표기와 비교) |
| 제거 직전 재검사 (RC) | RC1(첫 판정 통과·재검사 일치 → 7, `[in-use]` 줄, 마지막 줄 `[partial] synced=yes originals=purged`, main done 있음·원본 없음·worktree 남음, `lsof` 2회 호출; 일치 없는 대역으로 재실행 → 0, `[result] synced=yes originals=absent discarded=0`, worktree 제거), RC2(재검사에서 출력 없이 비-0 → 7, `[undecidable]` 한 줄, `[partial]` 줄, worktree 남음), RC3(`--keep-worktree`는 재검사하지 않음, `lsof` 호출 0회), RC4(`--keep-original` + 재검사 일치 → `[partial] synced=yes originals=kept`), RC5(done 없음 + `--discard-unarchived` + 재검사 판정 불가 → `[partial] synced=no originals=untouched`, worktree 파일 유지) |
| 토픽 이름 (TN) | `../<topic>`·`a/b`·`-x`·`null`·`a$b` → exit 2, `invalid topic name`, main·worktree 불변 |
| 경로 변환 실패 (PF1) | 실패하는 `perl` stub → exit 4, `cannot encode worktree path`, main·worktree 불변 |

IU 시나리오 중 실제 `lsof`로 프로세스를 찾는 IU1~IU6·IU11은 `lsof`가 없으면 건너뛴다. IU7~IU9는 `-F pcn` 형식을 내는 `lsof` 대역을, RC 시나리오는 호출 횟수를 세는 대역(1번째 호출 통과, 2번째부터 시나리오별 출력)을 `PATH` 앞에 둔다. Y1·Y2는 서브셸에서 스크립트를 source한 뒤 `phys_dir`를 재정의한다. 스크립트 본문은 `main()`이고, 직접 실행할 때만(`BASH_SOURCE[0]`가 `$0`과 같을 때) 호출된다. I·O는 root로 실행하면 SKIP한다.

## Constraints

- 보호 대상은 worktree의 아카이브 디렉토리와 `docs/_local/{backlog,active}/<topic>` 아래 일반 파일뿐이다. 다른 토픽 이름이 `<topic>-<숫자 14자리>` 형태면 이 토픽의 아카이브로 함께 복사한다. 토픽 폴더 밖 `docs/_local` 파일(worktree `dev-context.json` 등), 심볼릭 링크·특수 파일, `docs/_local/` 밖의 gitignored 파일은 보호하지 않는다.
- worktree에 미커밋 변경이 있으면 `flow-worktree` T4가 첫 실행에서 `--force`를 자동으로 붙이므로, 커밋하지 않은 소스 변경은 확인 없이 지워진다. 아카이브 가드와 사용 중 판정은 이 경로를 막지 않는다.
- sync-back과 원본 폐기는 `git worktree remove`보다 먼저 한다. git이 제거를 거부하면(종료 코드 1) main은 이미 바뀐 상태로 남는다. 재검사가 실패하면(종료 코드 7) 같은 상태에서 worktree만 남으며, 같은 인자로 다시 실행해도 안전하다.
- 사용 중 판정은 판정 시점과 `git worktree remove` 직전, 두 번 한다. 재검사와 제거 사이에 새로 들어오는 프로세스는 막지 않고, 파일 잠금 같은 진입 차단은 하지 않는다. 판정 뒤 제거 전에 worktree에 새로 쓴 파일도 가드가 보지 못한다.
- 사용 중 판정은 macOS 기본 `lsof`를 쓰며 단일 사용자 환경을 가정한다. `lsof`가 없으면 `--keep-worktree`가 아닌 teardown은 종료 코드 4로 끝난다. 다른 사용자의 프로세스를 보지 못하는 경우는 고려하지 않는다.
- 판정 뒤 main 아카이브 경로에 생긴 항목은 덮어쓰지 않고, 복사 결과가 원본과 다르면 원본 폐기·제거 전에 멈춘다. 검증과 제거 사이에 main을 바꾸는 경우는 막지 않는다.
- `flow-worktree`는 사용자가 지정한 세션(`--workspace`·`--surface`)만 닫는다. workspace 이름이 토픽과 같아도, tty 대조로 찾은 workspace여도 닫지 않고 안내만 한다. tty 대조로 worktree를 쓰는 cmux 밖 프로세스(다른 터미널, 개발 서버)는 목록만 보여 주고 종료하지 않는다.
- 세션 종료는 `cmux --json tree --all` 목록에서 ref가 사라진 것으로만 확인한다. workspace의 유일한 surface는 `close-surface`로 닫을 수 없다(`last_surface`). surface 절차는 강제 종료하지 않는다.
- `cmux`의 `list-status` 값 형식(`claude_code=Idle` 등)이 바뀌면 판정이 강제 없는 닫기(workspace 절차 행 6)로 떨어진다. 강제 종료하지 않는 쪽이라 안전하다. cmux 버전 확인은 하지 않는다.
- `teardown.sh`와 `flow-worktree` T1이 같은 토픽 이름 규칙으로 각각 검사한다.
- bash `printf '%q'`는 비 ASCII 파일명을 `$'\NNN'` 형태로 이스케이프한다.
- macOS 전용이다(bash 3.2 호환). sync-back의 파일·링크 생성에 macOS 기본 `perl`을 쓴다.
- 복사 도중 프로세스가 강제 종료되어 main에 일부만 쓰인 파일이 남으면, 재실행 때 그 파일이 내용 불일치로 잡혀 종료 코드 5가 된다. 해당 main 파일을 확인해 지운 뒤 다시 실행한다. 쓰기 오류로 실패한 경우는 스크립트가 지운다.
- 상위 디렉토리 고정은 판정 뒤 경로가 심볼릭 링크로 바뀌는 경우를 막는다. 파일 하나를 쓰는 도중 고정한 디렉토리 자체를 `mv`로 main 밖에 옮기면 그 파일은 옮긴 곳에 써진다. 다음 항목의 고정이나 검증에서 실패해 원본 폐기와 worktree 제거는 일어나지 않는다.
