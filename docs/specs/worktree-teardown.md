# Worktree Teardown

> `wf-worktree-context`의 `teardown.sh`가 worktree `dev-context.json`에서 토픽이 제거됐는지(`/flow-done` 완료)와 worktree 사용 여부를 직접 판정한다. 토픽이 남아 있거나, 상태를 판정할 수 없거나, worktree 안에 작업 디렉토리를 둔 프로세스가 있으면 아무것도 바꾸지 않고 끝난다. `flow-worktree` teardown은 종료 코드와 `[result]` 줄로 진행 여부와 보고 내용을 정하고, 제거가 끝나면 main hub의 토픽 등록과 로컬 폴더를 정합화한다.

## Overview

토픽 문서는 두 곳에 있다. 추적 문서(`docs/topics/<topic>/`)와 코드는 토픽 브랜치 커밋에 남아 PR 병합으로 main에 들어간다. 로컬 토픽 폴더(`docs/_local/topics/<topic>/`)는 gitignored이고, worktree와 main hub 두 곳에 사본이 있다(프로비저닝이 hub의 폴더를 worktree로 복사한다). worktree의 `docs/_local/`은 per-worktree 실디렉토리라 `git worktree remove`가 `--force` 없이도 함께 지운다. teardown은 worktree에서 main으로 옮기는 파일이 없다(sync-back 없음). 보호할 것은 `/flow-done`을 거치지 않은 로컬 토픽 폴더뿐이며 아카이브 폴더(`done/`)는 없다.

그래서 제거 전에 다음을 보장해야 한다.

- worktree의 `docs/_local/dev-context.json`에서 토픽이 제거됐는지(`/flow-done`이 worktree 세션에서 토픽과 로컬 폴더를 지웠는지) 확인한다. 남아 있으면 제거를 거부한다.
- worktree 안에 작업 디렉토리를 둔 프로세스가 있으면 제거를 거부한다.

판정은 스크립트가 한다. `flow-worktree`는 worktree의 상태 파일이나 프로세스를 직접 보고 판정하지 않는다. 판정 주체가 둘이면 어긋날 수 있다.

사용 중 판정은 두 번 한다. 첫 판정은 토픽 가드 다음에, 두 번째(재검사)는 `git worktree remove` 직전에 한다. 재검사와 제거 사이에 새로 들어오는 프로세스는 막지 않는다(진입 차단은 하지 않는다).

세션 종료는 `flow-worktree`가 맡는다. worktree가 사용 중이면(종료 코드 6, 또는 `[in-use]` 줄이 있는 7) 지정한 세션을 제거 전에 닫고 `teardown.sh`를 한 번 다시 실행한다. 사용 중이 아니어서 제거가 먼저 끝나면(첫 실행 종료 코드 0) 지정한 세션을 제거 뒤에 닫는다.

## Structure / Schema

```
src/.claude/skills/wf-worktree-context/
├── SKILL.md                  Procedure — Teardown (옵션·판정 순서·종료 코드·[result] 줄)
└── scripts/
    ├── teardown.sh           worktree 존재 → 토픽 판정 → 로컬 폴더 판정 → 토픽 가드 → 사용 중 판정 → 재검사 → 제거
    └── teardown.test.sh      임시 git 저장소 기반 셸 테스트
src/.claude/skills/flow-worktree/
├── SKILL.md                  teardown T1–T8, TS(세션 종료 절차)
└── templates/messages.{en,ko}.md   NOT_DONE_YET, TEARDOWN_DONE, 세션·변경 보고·tty·hub 정합화 메시지, 값 메시지
```

`teardown.sh <topic> [--main <path>] [--force] [--discard-unfinished]`

| 옵션 | 동작 |
|---|---|
| `--main <path>` | main hub 루트. 생략하면 `git rev-parse --show-toplevel` |
| `--force` | `git worktree remove --force`로 git 미커밋 변경이 있어도 제거한다. 토픽 가드·판정 불가·사용 중 판정·재검사는 넘지 않는다 |
| `--discard-unfinished` | 토픽 가드만 넘는다. 토픽이 worktree dev-context에 남아 있어도(`/flow-done` 전) 제거하고, 버린 로컬 토픽 폴더 파일 목록을 stdout에 남긴다. 판정 불가(4)·사용 중(6)·재검사 실패(7)는 넘지 않는다 |

이 밖의 옵션(아카이브 시절의 옵션 포함)은 `unknown flag`와 사용법을 stderr에 쓰고 종료 코드 2로 끝난다. 값 없는 `--main`이나 둘째 위치 인자도 종료 코드 2다.

worktree 경로는 `$(dirname "$MAIN")/$(basename "$MAIN").worktrees/<topic>`이다.

토픽 이름은 `^[A-Za-z0-9_-]+$`에 맞아야 하고 `-`로 시작하거나 `null`이면 안 된다. 맞지 않으면 아무것도 바꾸지 않고 `invalid topic name`을 stderr에 쓰고 종료 코드 2로 끝난다. 토픽이 상태 파일 판정과 로컬 폴더 경로 조립에 쓰이기 때문이다.

| 종료 코드 | 뜻 | main·worktree |
|---|---|---|
| 0 | 성공. stdout 마지막 줄이 `[result]` 줄 | worktree 제거됨 |
| 1 | worktree 없음, 또는 `git worktree remove` 실패 | 제거 실패면 git이 일부를 지웠을 수 있음 |
| 2 | 사용법 오류(알 수 없는 옵션, 토픽 이름 규칙 위반 포함) | 바뀌지 않음 |
| 3 | 토픽 가드 거부. worktree dev-context에 토픽이 남아 있음 | 바뀌지 않음 |
| 4 | 판정 불가(토픽 판정·로컬 폴더 판정 불가, 또는 첫 사용 중 판정 불가) | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 6 | 사용 중(첫 사용 중 판정). worktree 안에 작업 디렉토리를 둔 프로세스가 있음 | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 7 | 제거 직전 재검사 실패(사용 중 또는 판정 불가) | worktree를 남김, 바뀐 것 없음. 어떤 플래그도 넘지 않음. 같은 인자로 다시 실행해도 안전 |

`--force`·`--discard-unfinished`는 판정 불가(4)·사용 중(6)·재검사 실패(7)를 넘지 않는다. 종료 코드 5는 쓰지 않는다.

stdout 마지막 줄은 종료 코드 0에서만 `[result]` 줄이다.

```
[result] topic=<removed|discarded> discarded=<N>
```

| 필드 | 값 |
|---|---|
| `topic` | worktree dev-context에 토픽이 없었으면 `removed`, `--discard-unfinished`로 남은 토픽을 버렸으면 `discarded` |
| `discarded` | `topic=discarded`일 때 버린 로컬 토픽 폴더 일반 파일 수. `topic=removed`면 0 |

종료 코드 0의 stdout은 `worktree removed: <path>`로 시작한다. `topic=discarded`면 이어서 `[discard]` 헤더 줄과 버린 파일 목록이 오고, 그다음 브랜치 `feature/<topic>`가 남는다는 안내 줄, 마지막으로 `[result]` 줄이 온다.

사용 중(6·7)이면 stderr에 프로세스마다 다음 한 줄을 쓴다. 재검사가 판정 불가인 7이면 `[in-use]` 줄 대신 `[undecidable]` 줄 하나를 쓴다(`<reason>`의 개행은 공백으로 바뀐다).

```
[in-use] pid=<pid> cmd=<command>
[undecidable] <reason>
```

## Behavior

### 판정 순서

단계 1–6은 판정만 하고 아무것도 바꾸지 않는다.

1. **worktree 존재**: `<repo>.worktrees/<topic>`이 없으면 `worktree not found`와 함께 종료 코드 1.
2. **토픽 판정**: worktree `docs/_local/dev-context.json`은 심볼릭 링크가 아닌 일반 파일이어야 하고(상위 `docs`·`docs/_local`도 링크가 아니어야 한다) `node`가 있어야 한다. `DEV_CONTEXT_PATH=<그 파일> node <main>/.harness/scripts/dev-context.js read --topic=<topic> --field=phase`가 종료 코드 3과 stderr `read: topic '<topic>' not found`이면 **제거됨**, 종료 코드 0이면 **남음**, 그 밖(파일 없음·링크·디렉토리·JSON 파싱 실패 등)은 판정 불가다. `dev-context.js`는 `topics`가 없거나 객체가 아니면 빈 목록으로 읽으므로, 그 전에 파일을 직접 읽어 최상위 `topics`가 일반 객체(배열 아님)가 아니면 판정 불가로 둔다. 손상된 상태 파일을 제거됨으로 보지 않기 위해서다.
3. **로컬 폴더 판정**: worktree `docs/_local/topics/<topic>` 아래 일반 파일(`find -type f -print0`, 숨김 포함)의 수를 센다. NUL 문자 수를 `LC_ALL=C tr`로 세므로 로케일과 무관하다. 폴더가 없으면 0개다. 상위(`docs`·`docs/_local`·`docs/_local/topics`)를 바깥부터 확인해, 상위가 없으면 부재다. 상위가 심볼릭 링크이거나, 디렉토리가 아니거나, 탐색 권한이 없으면 판정 불가다. 폴더 경로 자체가 심볼릭 링크이거나 디렉토리가 아니면 판정 불가(`not a directory`), `find`가 실패해도 판정 불가다.
4. 단계 2·3 중 하나라도 판정 불가면 항목마다 경로와 사유를 stderr에 쓰고 종료 코드 4로 끝난다. 판정 불가는 토픽 가드보다 우선하며 어떤 플래그도 넘지 않는다.
5. **토픽 가드**(`--discard-unfinished`가 없을 때): 토픽이 남아 있으면 토픽 이름과 상태 파일 경로, 유실될 로컬 토픽 폴더 파일 목록(있을 때), `/flow-done` 또는 `--discard-unfinished` 안내를 stderr에 쓰고 종료 코드 3으로 끝난다. `--force`는 이 가드를 넘지 않는다.
6. **사용 중 판정**(어떤 플래그도 넘지 않는다): 아래 "사용 중 판정" 절의 결과가 사용 중이면 종료 코드 6, 판정 불가이면 종료 코드 4로 끝난다. 두 경우 모두 main과 worktree를 바꾸지 않았다. 사용 중 판정은 토픽 가드 다음이므로, 토픽이 남아 있으면 프로세스가 있어도 먼저 종료 코드 3으로 거부된다.
7. **사용 중 재검사**: 단계 6과 같은 판정을 `git worktree remove` 직전에 한 번 더 한다. 사용 중이면 stderr에 `[in-use]` 줄, 판정 불가이면 `[undecidable]` 줄 하나를 쓰고, 어느 경우든 worktree를 남긴 채 종료 코드 7로 끝난다. 판정 불가여도 4가 아니라 7이다. 이 시점까지 바뀐 것은 없다. 재검사는 판정과 제거 사이의 경쟁 구간을 좁힐 뿐 없애지 않는다.
8. 토픽이 제거됐는데 로컬 폴더에 파일이 남아 있으면(정상 `/flow-done`에서는 생기지 않는 상태) stderr에 `note: topic already removed but <N> local files remain …`과 파일 목록을 쓰고 진행한다. 이 파일은 worktree와 함께 지워지며 결과 줄은 `discarded=0`이다.
9. **제거**: `git worktree remove`(`--force`면 `--force`)를 실행한다. 실패하면 `git worktree remove failed`를 stderr에 쓰고 종료 코드 1이다.
10. `worktree removed: <path>`를 stdout에 쓴다. 토픽이 남아 있었다면(`--discard-unfinished`로 넘긴 경우) `[discard] unfinished topic '<topic>' removed; local topic files discarded (<N>):` 헤더 줄과 버린 로컬 토픽 폴더 파일 목록을 쓴다. 이어서 브랜치가 남는다는 안내 줄 뒤에 `[result]` 줄을 쓴다.

파일 목록은 가드 거부의 stderr, `[discard]`, `note:` 모두 파일마다 bash `printf '  %q\n'` 한 줄이다. 이름에 개행이나 제어 문자가 있어도 한 항목이 정확히 한 줄이다. 추적 토픽 문서는 토픽 브랜치 커밋에 남으므로 버리지 않는다. 브랜치 `feature/<topic>`는 남으므로 필요하면 `git branch -D`로 따로 지운다. main의 `docs/_local`은 바꾸지 않는다.

### 사용 중 판정

`lsof -n -P -d cwd -F pcn`을 `LC_ALL=C`로 실행해 `p`(pid)·`c`(명령)·`n`(경로) 줄만 읽고 다른 접두 줄은 무시한다. 경로가 worktree 물리 경로(`pwd -P`)와 같거나 `<경로>/`로 시작하면 사용 중 프로세스다. `/`를 붙여 비교하므로 형제 경로 `<topic>2`는 일치하지 않는다. `lsof`는 C 로케일에서 출력할 수 없는 바이트를 `\xNN`으로 쓰므로, 기준 경로의 ASCII 밖 바이트도 같은 규칙(`perl`)으로 바꿔 비교한다. 기준 경로에 제어 문자나 백슬래시가 있으면 `lsof` 표기와 대응을 확정할 수 없어 판정 불가다.

| `lsof` 실행 결과 | 판정 |
|---|---|
| 실행 불가(`lsof` 없음, 물리 경로를 얻지 못함, 경로에 제어 문자·백슬래시, 기준 경로의 `\xNN` 변환(perl) 실패) | 판정 불가 |
| 일치 1개 이상(종료 코드 무관) | 사용 중 |
| 종료 코드 0, 출력 있음, 일치 0 | 통과 |
| 그 밖(비-0이거나 빈 출력), 일치 0 | 판정 불가 |

사용 중이면 프로세스마다 stderr에 `[in-use]` 줄을 쓰고(첫 판정은 이어서 사용 중 안내 두 줄) 종료 코드 6, 판정 불가면 사유를 stderr에 쓰고 종료 코드 4다. `lsof`가 없는 환경에서는 teardown이 이 단계에 이르면 항상 4로 끝난다. 일치한 프로세스는 부분 출력이어도 실제로 있으므로 일치가 있으면 종료 코드와 무관하게 사용 중이다.

### flow-worktree teardown 흐름

```
T1 위치 가드 → T2 완료 게이트(스크립트에 위임) → T3 머지 확인 → T4 teardown.sh 첫 실행
  ├─ 0 → T7(--workspace·--surface가 있을 때만 세션 닫기) → T5 → T6 → T8
  ├─ 6, 또는 stderr에 [in-use] 줄이 있는 7 → 사용 중 분기: 세션 종료 절차(TS) → teardown.sh 한 번 재실행
  │      └─ 재실행 0 → T5 → T6 → T8 (T7 생략)   그 밖의 재실행 결과 → 멈춤
  ├─ 7 ([undecidable]만) → 변경 보고 후 멈춤 (세션은 건드리지 않음)
  └─ 3·1·2·4 → 보고 후 멈춤 (세션은 건드리지 않음)
```

- `teardown.sh`는 한 번의 teardown 호출에서 최대 두 번(첫 실행 + 재실행 한 번) 실행하고, 세션 종료 절차는 최대 한 번 실행한다.
- T7은 첫 실행이 0일 때만 실행하며 항상 T5 앞이다.
- 사용 중 분기의 모든 멈춤, 재실행의 모든 멈춤, `[undecidable]`만 있는 7의 멈춤은 변경 보고를 정확히 한 번 출력하며 끝난다.

**T1**: 셸 블록을 실행하기 전에 토픽 이름을 검사한다(`^[a-zA-Z0-9_-]+$`, `-`로 시작하지 않음, `null` 아님). 맞지 않으면 `INVALID_TOPIC_NAME`을 출력하고 블록을 실행하지 않고 멈춘다. 이어서 현재 git 루트가 worktree(`*.worktrees/*`)이면 중단하고(자기가 앉은 디렉토리를 지울 수 없다), `$WT`가 없으면 `WT_MISSING`을 출력하고 중단한다.

**T2**: worktree의 `dev-context.json`을 직접 읽거나 판정하지 않는다. 완료 판정은 T4의 스크립트 종료 코드가 정한다(종료 코드 3 = 토픽이 worktree에 남아 있음). 사용자가 `--discard-unfinished`를 줘도 T2에서 멈추지 않는다.

**T3**: 머지 여부(`BASE`·`MERGED`)만 확인하고 경고는 출력하지 않는다. base는 main 상태 파일을 대상으로 한 `resolve-base --topic=<topic>`(고정 없음)으로 정한다. 미설정이면 `BASE_NOT_CONFIGURED`, 그 밖의 실패(`BASE_ERROR`)면 그 값을 보여 주고 T4 전에 중단한다.

**T4**: Bash 호출 한 번으로 스크립트를 실행한다. 블록은 stdout·stderr를 `mktemp` 파일 두 개에 받아 `exit=<N>`, 사용한 `ARG_*` 값, 두 출력 전문을 구분 줄과 함께 출력한다. 플래그는 1:1로 넘긴다. 사용자 `--force`는 스크립트 `--force`만, `--discard-unfinished`는 스크립트 `--discard-unfinished`만 넘긴다. 첫 실행에서 worktree에 git 미커밋 변경이 있으면 `--force`만 자동으로 붙인다(`--discard-unfinished`는 붙이지 않음). 재실행(`RERUN=1`)은 인자 계산과 `git status` 검사를 건너뛰고 첫 실행이 출력한 `ARG_*` 값을 그대로 쓴다.

**실행 기록**: 실행마다(첫 실행·재실행) 종료 코드, stdout 마지막 줄이 `[result]`로 시작하면 그 줄, stderr의 모든 `[in-use]`·`[undecidable]` 줄, 종료 코드 0이면 `[discard]` 줄과 파일 목록을 포함한 stdout 전문을 기록해 T8까지 둔다.

**T4 상태 표**: 실행 결과마다 첫 일치 행을 적용한다.

| 행 | 실행 결과 | 첫 실행 | 재실행 |
|---|---|---|---|
| 1 | 3 | `NOT_DONE_YET`과 스크립트 stderr(토픽 이름·로컬 폴더 파일 목록)를 보여 주고 중단. T5~T8 미실행 | `NOT_DONE_YET`과 stderr를 보여 준 뒤 변경 보고를 한 번 출력하고 멈춤 |
| 2 | 6, 또는 `[in-use]` 줄이 하나 이상 있는 7 | 사용 중 분기 | `RERUN_STILL_IN_USE`, 재실행 stderr의 `[in-use]` 줄, 변경 보고를 출력하고 멈춤 |
| 3 | `[in-use]` 줄 없이 `[undecidable]`만 있는 7 | 세션을 닫지 않고 `RECHECK_UNDECIDABLE`, 변경 보고를 출력하고 멈춤 | 다른 세션을 닫지 않고 `RERUN_RECHECK_UNDECIDABLE`(`{session_state}`는 사용 중 분기의 세션 결과), 변경 보고를 출력하고 멈춤 |
| 4 | 그 밖의 비-0(1·2·4) | 스크립트 출력을 그대로 보여 주고 중단 | 스크립트 출력을 그대로 보여 준 뒤 변경 보고를 출력하고 멈춤 |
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
| 마지막 실행이 1(`git worktree remove`가 실패해 worktree 일부가 지워졌을 수 있음) | `CHANGE_UNCONFIRMED` |
| 그 밖(모든 실행이 6·7, 또는 6·7 다음 2·3·4·6·7) | `CHANGE_NONE` |

제거 전에 멈추는 실행(종료 코드 2·3·4·6·7)은 main과 worktree를 바꾸지 않는다. worktree를 바꿨을 수 있는 것은 종료 코드 1 실행뿐이다.

**T7** (첫 실행이 0일 때만, T4와 T5 사이): `--workspace`가 있으면 workspace 종료 절차를, `--surface`만 있으면 surface 종료 절차를 한 번 실행한다. 둘 다 없으면 아무것도 닫지 않고(토픽 이름과 같은 workspace가 있어도 이름으로 찾지 않는다) `{session_state}`는 `SESSION_NOT_SPECIFIED`다. 결과 매핑은 `closed` → `SESSION_CLOSED`, `already_closed` → `SESSION_ALREADY_CLOSED`, `stopped`·`undecidable` → `SESSION_NOT_CLOSED`(`{reason}`은 `REASON`의 사유 메시지)다. 어떤 결과여도 T5·T6으로 계속한다. worktree가 이미 제거됐고 `teardown.sh`가 worktree 안에 프로세스가 없음을 확인했기 때문이다.

**T5**: T3에서 미머지였으면 먼저 `NOT_MERGED_WARN`을 출력한다. `--delete-branch`이고 머지 확인됐으면 `git branch -d feature/<topic>`(안전 삭제), 미머지면 삭제하지 않고 안내한다.

**T6 (main dev-context 정합화)**: worktree의 `/flow-done`은 worktree `dev-context.json`과 worktree 쪽 로컬 폴더만 지운다. main hub에는 프로비저닝 시점 상태(예: `plan:confirmed`)의 토픽 등록과 hub 자신의 `docs/_local/topics/<topic>/` 사본이 남는다. T6은 마지막 성공 실행(종료 코드 0)의 stdout 마지막 줄을 읽고 첫 일치 행을 적용한다. 유효한 결과 줄은 `^\[result\] topic=(removed|discarded) discarded=[0-9]+$`에 맞는 줄이다.

| 결과 줄 | 동작 | `{context_state}` |
|---|---|---|
| 유효, `topic=removed` | 아래 제거 순서 실행 | 제거 순서의 결과 |
| 유효, `topic=discarded` | hub 토픽 등록과 hub 로컬 폴더를 지우지 않고 기준 브랜치의 추적 문서 `docs/topics/<topic>/`도 그대로 둔다. `DISCARDED_TOPIC_KEPT`로 정리 방법을 안내한다(`{base}`는 T3의 `BASE`) | `CONTEXT_KEPT_DISCARDED` |
| 유효하지 않음 | 아무것도 지우지 않고 hub 토픽을 제거하지 않는다 | `CONTEXT_SKIPPED_NO_RESULT` |

제거 순서(`topic=removed`만, 순서대로):

1. hub에서 `dev-context.js read --topic=<topic> --field=phase`를 실행한다. 비-0이면 hub에 그 토픽이 없으므로 아무것도 지우지 않고 `CONTEXT_NOT_APPLICABLE`로 T6을 끝낸다.
2. hub 토픽의 `localDir`을 읽어(`dev-context.js read --topic=<topic> --field=localDir`, 끝의 개행 제거) 기대값 `docs/_local/topics/<topic>`과 비교한다.
   - 정확히 같으면: 폴더가 있을 때 `rm -rf -- 'docs/_local/topics/<topic>'`로 지우고 `HUB_LOCAL_DIR_REMOVED`를 출력한다. 폴더가 없으면 지우지 않고 아무것도 출력하지 않는다. `rm`이 비-0으로 끝나면 `COMMAND_FAILED`를 출력하고 hub 토픽을 제거하지 않으며 `CONTEXT_FAILED`로 T6을 끝낸다.
   - 비어 있거나, 읽기가 비-0이거나, 다른 값이면: 아무것도 지우지 않고 `HUB_LOCAL_DIR_UNEXPECTED`(`{local_dir}`은 읽은 값, 비어 있거나 읽기 실패면 `-`)를 출력한 뒤 3으로 계속한다.
3. `dev-context.js remove-topic --topic=<topic>`를 실행한다. 종료 코드 0이면 `CONTEXT_REMOVED`, 비-0이면 `COMMAND_FAILED`를 출력하고 `CONTEXT_FAILED`다.

T6은 teardown을 멈추지 않는다. 모든 행과 단계가 T8로 이어진다.

**T8**: 마지막 `teardown.sh` 실행이 종료 코드 0일 때만(성공 실행) 실행한다. 성공 실행 stdout의 마지막 줄이 `^\[result\] topic=(removed|discarded) discarded=[0-9]+$`에 맞을 때만 `TEARDOWN_DONE`을 출력한다. 맞지 않으면 값을 추정하지 않고 스크립트 stdout을 그대로 보여 준 뒤 T3·T5·T6 결과와 세션 결과를 한 줄씩 알린다. `{topic_state}`·`{discard_state}`를 플래그나 다른 줄에서 채우지 않는다.

| 플레이스홀더 | 값 |
|---|---|
| `{topic}`·`{wt}` | 호출 토픽, T1의 `$WT` |
| `{merge_state}`·`{branch_state}`·`{context_state}` | T3·T5·T6 결과(`{context_state}`는 `CONTEXT_REMOVED`·`CONTEXT_NOT_APPLICABLE`·`CONTEXT_KEPT_DISCARDED`·`CONTEXT_SKIPPED_NO_RESULT`·`CONTEXT_FAILED` 중 하나) |
| `{topic_state}` | 성공 실행 결과 줄의 `topic`: `removed` → `TOPIC_REMOVED`, `discarded` → `TOPIC_DISCARDED` |
| `{discard_state}` | 성공 실행의 `discarded` 정수가 0 → `DISCARD_NONE`, 1 이상 → `DISCARD_COUNT`(`{count}`) |
| `{session_state}` | 첫 실행이 0이면 T7이 정한 값(`SESSION_CLOSED`·`SESSION_ALREADY_CLOSED`·`SESSION_NOT_SPECIFIED`·`SESSION_NOT_CLOSED`). 재실행이 0이면 사용 중 분기의 절차 결과(`closed` → `SESSION_CLOSED`, `already_closed` → `SESSION_ALREADY_CLOSED`). 이 경로에서 `SESSION_NOT_CLOSED`는 나오지 않는다 |

`discarded`가 1 이상이면 `TEARDOWN_DONE` 뒤에 성공 실행 stdout의 `[discard]` 줄과 파일 목록을 그대로 보여 준다. 성공 실행의 stderr에 `note: topic already removed but`로 시작하는 줄이 있으면 그 stderr도 그대로 이어서 보여 준다.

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

`bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh`는 `mktemp -d` 아래 픽스처 저장소(`.harness/`·`docs/_local/`을 무시하는 main + `git worktree add`)에서 스크립트를 실행한다. worktree의 `docs/_local/dev-context.json`은 기본으로 토픽이 제거된 상태다. "불변"은 main `docs/`와 worktree 디렉토리 전체의 경로·종류·내용 해시 스냅샷 비교다. FAIL이 하나라도 있으면 종료 코드 1이다. `TEARDOWN=<path>`로 대상 스크립트를 바꿀 수 있다.

| 분류 | 시나리오 |
|---|---|
| 토픽 제거 판정 | g1(토픽 없음 → exit 0, 제거, `[result] topic=removed discarded=0`), g2(토픽 남음 → exit 3, 토픽 이름·`/flow-done`·`--discard-unfinished` 안내, 불변), g3(`--discard-unfinished` → exit 0, `[discard]` 목록 `%q`, `topic=discarded`), g4(`--force`도 가드를 넘지 못함, exit 3), g5(상태 파일 없음·링크·JSON 깨짐·디렉토리·`topics`가 객체 아님·상위 링크 → exit 4, `--discard-unfinished`도 4), g11(토픽 없음 + 로컬 파일 남음 → `note:` 안내 후 exit 0, `discarded=0`), g6(없앤 옵션 → exit 2), g7(사용 중 → 6), g8(재검사 사용 중 → 7, worktree 유지), g9(git 미커밋 변경: `--force` 없으면 비-0, 있으면 0), g10(main `docs/_local`에 `done/`·`backlog/`·`active/`가 생기지 않음) |
| 로컬 폴더 판정 (L) | L1(폴더 읽기 불가 → 4), L2(`docs/_local/topics` 탐색 불가 → 4), L3(경로가 일반 파일 → 4, `not a directory`), L4(토픽 없음 + `--discard-unfinished` → `[discard]` 없음, `topic=removed`) |
| 파일 계수 (Z4) | `LC_ALL=C`로 로케일과 무관하게 센다 |
| 사용 중 판정 (IU) | IU1(실제 프로세스, exit 6, `[in-use]` 줄, 불변), IU2·IU3(`--force`·`--discard-unfinished`도 6), IU4(형제 경로 `<topic>2`의 프로세스는 거부하지 않음, exit 0), IU6(토픽 가드 조건에서는 프로세스가 있어도 3), IU7(`lsof` 대역: 일치 줄 + 비-0 → 6), IU8(일치 없는 줄 + 비-0 → 4), IU9(출력 없음 + 0 → 4), IU10(`PATH`에 `lsof` 없음 → 4, `lsof`를 뺄 수 없으면 SKIP), IU11(한글이 든 worktree 경로: 프로세스 있음 → 6, 없음 → 0, `\xNN` 표기와 비교) |
| 제거 직전 재검사 (RC) | RC1(첫 판정 통과·재검사 일치 → 7, `[in-use]` 줄, `[result]` 줄 없음, worktree 남음; 일치 없는 대역으로 재실행 → 0, `[result] topic=removed discarded=0`), RC2(재검사에서 출력 없이 비-0 → 7, `[undecidable]` 한 줄, worktree 남음), RC5(토픽 남음 + `--discard-unfinished` + 재검사 판정 불가 → 7, 로컬 파일 유지, `[discard]` 줄 없음) |
| 토픽 이름 (TN) | 규칙 밖 이름 → exit 2, `invalid topic name`, main·worktree 불변 |
| 경로 변환 실패 (PF1) | 실패하는 `perl` stub → exit 4, 불변 |

IU 시나리오 중 실제 `lsof`로 프로세스를 찾는 IU1~IU6·IU11은 `lsof`가 없으면 건너뛴다. IU7~IU9는 `-F pcn` 형식을 내는 `lsof` 대역을, RC 시나리오는 호출 횟수를 세는 대역(1번째 호출 통과, 2번째부터 시나리오별 출력)을 `PATH` 앞에 둔다. 스크립트 본문은 `main()`이고, 직접 실행할 때만(`BASH_SOURCE[0]`가 `$0`과 같을 때) 호출된다.
## Constraints

- 보호 대상은 worktree의 `docs/_local/topics/<topic>` 아래 일반 파일뿐이며, `topic=discarded`일 때만 버린 목록으로 알린다. 심볼릭 링크·특수 파일, 로컬 토픽 폴더 밖의 `docs/_local` 파일(worktree `dev-context.json` 등), `docs/_local/` 밖의 gitignored 파일은 보호하지 않는다. 추적 토픽 문서는 토픽 브랜치 커밋에 남으므로 보호 대상이 아니다.
- teardown은 worktree의 파일을 main으로 옮기지 않는다. main hub의 `docs/_local`은 T6에서 hub 토픽의 `localDir`이 정확히 `docs/_local/topics/<topic>`일 때만 해당 폴더를 지우고, 그 밖에는 바꾸지 않는다.
- `--discard-unfinished`로 제거한 토픽(`topic=discarded`)은 hub의 토픽 등록·로컬 폴더와 기준 브랜치의 추적 문서를 그대로 남긴다. 정리는 사용자가 한다.
- worktree에 git 미커밋 변경이 있으면 `flow-worktree` T4가 첫 실행에서 `--force`를 자동으로 붙이므로, 커밋하지 않은 소스 변경은 확인 없이 지워진다. 토픽 가드와 사용 중 판정은 이 경로를 막지 않는다.
- 사용 중 판정은 판정 시점과 `git worktree remove` 직전, 두 번 한다. 재검사와 제거 사이에 새로 들어오는 프로세스는 막지 않고, 파일 잠금 같은 진입 차단은 하지 않는다. 판정 뒤 제거 전에 worktree에 새로 쓴 파일도 가드가 보지 못한다.
- 사용 중 판정은 macOS 기본 `lsof`를 쓰며 단일 사용자 환경을 가정한다. `lsof`가 없으면 teardown은 종료 코드 4로 끝난다. 다른 사용자의 프로세스를 보지 못하는 경우는 고려하지 않는다.
- `git worktree remove`가 실패하면(종료 코드 1) git이 worktree 일부를 이미 지웠을 수 있어 변경 여부를 확정하지 못한다(`CHANGE_UNCONFIRMED`).
- `flow-worktree`는 사용자가 지정한 세션(`--workspace`·`--surface`)만 닫는다. workspace 이름이 토픽과 같아도, tty 대조로 찾은 workspace여도 닫지 않고 안내만 한다. tty 대조로 worktree를 쓰는 cmux 밖 프로세스(다른 터미널, 개발 서버)는 목록만 보여 주고 종료하지 않는다.
- 세션 종료는 `cmux --json tree --all` 목록에서 ref가 사라진 것으로만 확인한다. workspace의 유일한 surface는 `close-surface`로 닫을 수 없다(`last_surface`). surface 절차는 강제 종료하지 않는다.
- `cmux`의 `list-status` 값 형식(`claude_code=Idle` 등)이 바뀌면 판정이 강제 없는 닫기(workspace 절차 행 6)로 떨어진다. 강제 종료하지 않는 쪽이라 안전하다. cmux 버전 확인은 하지 않는다.
- `teardown.sh`와 `flow-worktree` T1이 같은 토픽 이름 규칙으로 각각 검사한다.
- bash `printf '%q'`는 비 ASCII 파일명을 `$'\NNN'` 형태로 이스케이프한다.
- macOS 전용이다(bash 3.2 호환). 사용 중 판정의 경로 변환에 macOS 기본 `perl`을 쓴다.
