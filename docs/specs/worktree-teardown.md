# Worktree Teardown

> `wf-worktree-context`의 `teardown.sh`가 토픽 산출물의 아카이브 여부를 직접 판정한다. 아카이브되지 않은 산출물이 있거나, 경로를 판정할 수 없거나, main의 기존 아카이브와 충돌하면 아무것도 바꾸지 않고 끝난다. `flow-worktree` teardown은 그 종료 코드와 `[result]` 줄로 진행 여부와 보고 내용을 정한다.

## Overview

worktree의 `docs/_local/`은 per-worktree 실디렉토리이고 gitignored다. `/flow-done`이 만든 아카이브는 worktree에만 있다. 아카이브 디렉토리는 `docs/_local/done/<topic>/`이고, 그 경로가 이미 있으면 `/flow-done`은 `docs/_local/done/<topic>-<yyyyMMddHHmmss>/`에 저장한다. teardown은 두 형태를 모두 아카이브로 본다(타임스탬프는 숫자 14자리). `git worktree remove`는 `--force` 없이도 이 디렉토리를 함께 지운다. 그래서 제거 전에 아카이브를 main으로 옮기고(sync-back), 아카이브되지 않은 산출물이 남아 있으면 제거를 거부해야 한다.

판정은 스크립트가 한다. `flow-worktree`는 done 디렉토리를 직접 보고 판정하지 않는다. 판정 주체가 둘이면 어긋날 수 있고, 모델이 빈 `done/` 디렉토리를 아카이브로 오판해 `active/<topic>/` 산출물이 유실된 사례(#81)가 있었다.

## Structure / Schema

```
src/.claude/skills/wf-worktree-context/
├── SKILL.md                  Procedure — Teardown (옵션·판정 순서·종료 코드·[result] 줄)
└── scripts/
    ├── teardown.sh           경로 판정 → 아카이브 가드 → sync-back → 원본 폐기 → 제거
    └── teardown.test.sh      임시 git 저장소 기반 셸 테스트
src/.claude/skills/flow-worktree/
├── SKILL.md                  teardown T1–T8 (T2·T4·T8이 스크립트 결과를 따른다)
└── templates/messages.{en,ko}.md   NOT_DONE_YET, TEARDOWN_DONE, 값 메시지
```

`teardown.sh <topic> [--main <path>] [--force] [--discard-unarchived] [--keep-worktree] [--keep-original]`

| 옵션 | 동작 |
|---|---|
| `--main <path>` | main hub 루트. 생략하면 `git rev-parse --show-toplevel` |
| `--force` | `git worktree remove --force`로 미커밋 변경이 있어도 제거한다. 아카이브 가드는 넘지 않는다 |
| `--discard-unarchived` | 아카이브 가드만 넘는다. 아카이브되지 않은 backlog·active 파일을 버리고 제거하며, 버린 파일 목록을 stdout에 남긴다 |
| `--keep-worktree` | sync-back(과 원본 폐기)만 하고 worktree를 남긴다. 아카이브 가드를 적용하지 않는다 |
| `--keep-original` | sync-back 후에도 main의 원본 backlog·active 핸드오프본을 남긴다 |

worktree 경로는 `$(dirname "$MAIN")/$(basename "$MAIN").worktrees/<topic>`이다.

| 종료 코드 | 뜻 | main·worktree |
|---|---|---|
| 0 | 성공. stdout 마지막 줄이 `[result]` 줄 | 바뀜 |
| 1 | worktree 없음, sync-back 복사·검증 실패, 또는 `rm`·`git worktree remove` 실패 | 실패 전까지 한 변경은 되돌리지 않음. 복사·검증 실패면 main 원본과 worktree는 남음 |
| 2 | 사용법 오류 | 바뀌지 않음 |
| 3 | 아카이브 가드 거부 | 바뀌지 않음 |
| 4 | 판정 불가 | 바뀌지 않음. 어떤 플래그도 넘지 않음 |
| 5 | sync-back 불가 (main 충돌, 쓸 수 없는 목적지, 읽을 수 없거나 지원하지 않는 아카이브 항목) | 바뀌지 않음. 어떤 플래그도 넘지 않음 |

종료 코드 0인 모든 실행의 stdout 마지막 줄:

```
[result] synced=<yes|no> originals=<purged|kept|absent|untouched> discarded=<N>
```

| 필드 | 값 |
|---|---|
| `synced` | sync-back을 했으면 `yes` |
| `originals` | 첫 일치: sync-back 안 함 → `untouched`, 두 원본 모두 부재 → `absent`, `--keep-original` → `kept`, 그 밖 → `purged` |
| `discarded` | `--discard-unarchived`로 제거하며 버린 backlog·active 일반 파일 수. 그 밖(`--keep-worktree` 포함)은 0 |

## Behavior

### 판정 순서

단계 1·2는 판정만 하고 아무것도 바꾸지 않는다.

1. **worktree 경로 판정**: `$WT/docs/_local/done`을 열거해 아카이브 디렉토리를 찾는다. 이 디렉토리를 읽거나 탐색할 수 없으면 아카이브를 놓치거나 없는 것으로 오판할 수 있으므로 `cannot list`로 판정 불가다. 모든 아카이브 디렉토리와 `$WT/docs/_local/{backlog,active}/<topic>`마다 경로 판정 규칙을 적용한다. 디렉토리로 존재하면 `find -type f -print0` 결과를 stage별 임시 파일에 받고, NUL 문자 수를 일반 파일 수로 센다. 숨김 파일은 세고 빈 하위 디렉토리와 심볼릭 링크는 세지 않는다. `find`가 실패하면 판정 불가다.
2. **main 경로 판정** (done 파일이 1개 이상일 때): main의 `docs/_local/{backlog,active}/<topic>`과 아카이브마다 같은 이름의 sync-back 목적지 `docs/_local/done/<name>`에 같은 규칙을 적용한다. 내부는 탐색하지 않는다. 목적지의 물리 경로(`$MAIN/docs/_local`, 없으면 가장 깊은 기존 상위를 `cd -P`로 푼 경로)가 worktree 물리 경로와 같거나 그 아래이면 `destination inside worktree`로 판정 불가다. 물리 경로를 얻지 못하면 `cannot resolve physical path`로 판정 불가다.
3. 단계 1·2 중 하나라도 판정 불가면 경로와 사유를 stderr에 쓰고 종료 코드 4로 끝난다. 판정 불가는 가드 거부보다 우선한다.
4. **sync-back 가능 판정** (done 파일이 1개 이상일 때): 아카이브의 모든 항목(아카이브 루트·하위 디렉토리·일반 파일·심볼릭 링크)마다 복사할 수 있는지와 main 목적지의 같은 경로를 본다(아래 "sync-back 가능 판정" 표). 재실행처럼 목적지가 없거나 같으면 통과한다. 하나라도 걸리면 stderr에 쓰고 종료 코드 5로 끝난다. main의 기존 아카이브는 덮어쓰지 않는다.
5. **아카이브 가드** (`--keep-worktree`가 없고 `--discard-unarchived`도 없을 때): (a) done 파일이 0개이거나 (b) worktree backlog·active 파일이 1개 이상이면, 해당 조건과 파일 수를 stderr에 쓰고 종료 코드 3으로 끝난다. (b)이면 유실될 파일 목록도 쓴다.
6. **sync-back** (done 파일이 1개 이상일 때만): 단계 1의 항목 목록대로 main의 같은 이름 디렉토리에 하나씩 복사한다. 디렉토리는 만들고, 링크는 대상 원문(끝의 개행 포함, `readlink -n`)을 그대로 쓴 링크로 만들고, 파일은 원본 내용과 모드로 새로 만든다. 복사와 아래 검증은 perl 프로세스가 경로 문자열이 아니라 고정한 디렉토리를 기준으로 한다. main 루트부터 `docs/_local/done/<상위...>`의 구성요소마다 `lstat`으로 실디렉토리인지 보고 `chdir`한 뒤, 들어간 디렉토리의 dev·inode가 `lstat` 결과와 같은지 확인한다. 그래서 판정 뒤 상위 디렉토리가 링크로 바뀌어도 따라가 main 밖에 쓰지 않고 종료 코드 1로 멈춘다. 마지막 이름은 `sysopen`(`O_CREAT|O_EXCL|O_NOFOLLOW`)·`symlink`·`mkdir`로 만들어, 이름이 이미 있으면 따라가지 않고 실패한다. perl 인자는 `--` 뒤에 두어 `-`로 시작하는 값도 옵션으로 해석되지 않는다. 목적지에 이미 있는 항목은 건너뛰므로 재실행해도 중첩되거나 읽기 전용 파일 때문에 실패하지 않는다. 새 항목을 만들 수 없으면(판정 뒤 그 경로에 main 항목이 생긴 경우와 쓰기 오류 포함) 원인(`errno` 문구)을 stderr에 쓰고 종료 코드 1이다. 파일을 쓰다 실패하면 만들던 파일을 지우므로, 잘린 파일이 main에 남아 재실행을 막지 않는다.
   이어서 **검증**: 원본 폐기와 제거 전에, 같은 방식으로 상위를 고정해 모든 항목이 main에서 원본과 같은지(디렉토리, 같은 내용의 일반 파일, 같은 대상의 링크) 다시 본다. 다르면 `sync-back verification failed`와 경로를 stderr에 쓰고 종료 코드 1이다. main 원본과 worktree는 남는다.
7. **원본 폐기**: sync-back을 했고 `--keep-original`이 없으면, 단계 2에서 디렉토리로 판정한 원본만 지운다.
8. `--keep-worktree`면 `[result]` 줄을 쓰고 끝난다.
9. `git worktree remove`(`--force`면 `--force`)를 실행한다. 실패하면 종료 코드 1이다.
10. 제거에 성공했고 `--discard-unarchived`로 가드를 넘겼고 버린 파일이 1개 이상이면, `[discard]` 헤더 줄과 backlog·active 파일 목록을 stdout에 쓴다. 이어서 브랜치가 남는다는 안내 줄 뒤에 `[result]` 줄을 쓴다.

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

### flow-worktree teardown (T2·T3·T4·T5·T8)

- **T2**: done 디렉토리를 직접 확인하지 않는다. 완료 판정은 T4의 스크립트 종료 코드가 정한다. 사용자가 `--discard-unarchived`를 줘도 T2에서 멈추지 않는다.
- **T3**: 머지 여부(`BASE`·`MERGED`)만 확인하고 경고는 출력하지 않는다. base 값이 규칙에 맞지 않으면(`BASE_INVALID`) T4 전에 중단한다.
- **T4**: Bash 호출 한 번으로 스크립트를 실행한다. 플래그는 1:1로 넘긴다. 사용자 `--force`는 스크립트 `--force`만, `--discard-unarchived`는 스크립트 `--discard-unarchived`만, `--keep-original`은 그대로 넘긴다. worktree에 미커밋 변경이 있으면 `--force`만 자동으로 붙인다(`--discard-unarchived`는 붙이지 않음). 블록은 stdout·stderr를 `mktemp` 파일 두 개에 받아 `exit=<N>` 줄과 두 출력 전문을 구분 줄과 함께 출력한다.

| 종료 코드 | T4 동작 |
|---|---|
| 3 | `NOT_DONE_YET`과 스크립트 stderr(거부 조건·파일 목록)를 보여 주고 중단. T5~T8 미실행 |
| 그 밖의 비-0 (1·2·4·5) | 스크립트 출력을 그대로 보여 주고 중단. T5~T8 미실행 |
| 0 | T5로 진행 |

- **T5**: T3에서 미머지였으면 처음에 `NOT_MERGED_WARN`을 출력한다. T4가 제거를 거부한 실행에서는 이 경고가 나오지 않는다.

- **T8**: 스크립트 stdout의 마지막 줄이 `^\[result\] synced=(yes|no) originals=(purged|kept|absent|untouched) discarded=[0-9]+$`에 맞을 때만 `TEARDOWN_DONE`을 출력한다. 맞지 않으면 값을 추정하지 않고 스크립트 stdout을 그대로 보여 준 뒤 T3·T5·T6 결과만 알린다.

| 플레이스홀더 | 값 |
|---|---|
| `{topic}`·`{wt}` | 호출 토픽, T1의 `$WT` |
| `{merge_state}`·`{branch_state}`·`{context_state}` | T3·T5·T6 결과 |
| `{sync_state}` | `synced=yes` → `SYNC_DONE`, `no` → `SYNC_SKIPPED` |
| `{originals}` | `purged`·`kept`·`absent`·`untouched` → `ORIGINALS_PURGED`·`ORIGINALS_KEPT`·`ORIGINALS_ABSENT`·`ORIGINALS_UNTOUCHED` |
| `{discard_state}` | `discarded` 정수가 0 → `DISCARD_NONE`, 1 이상 → `DISCARD_COUNT`(`{count}`) |

`discarded`가 1 이상이면 `TEARDOWN_DONE` 뒤에 스크립트 stdout의 `[discard]` 줄과 파일 목록을 그대로 보여 준다.

### 테스트

`bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh`는 `mktemp -d` 아래 픽스처 저장소(`docs/_local/`을 무시하는 커밋 + `git worktree add`)에서 스크립트를 실행한다. "불변"은 main `docs/`와 worktree 디렉토리 전체의 경로·종류·내용 해시 스냅샷 비교다. FAIL이 하나라도 있으면 종료 코드 1이다. `TEARDOWN=<path>`로 대상 스크립트를 바꿀 수 있다.

| 분류 | 시나리오 |
|---|---|
| 가드 거부 (exit 3) | A(done 없음), B(빈 done), C(잔여 active 파일), F(`--force`도 거부), N(개행 파일명 `%q` 한 줄), U(backlog·active 경로 각 1번), V(조건 (a)·(b) 동시) |
| 판정 불가 (exit 4) | I(읽기 불가), K(done이 일반 파일), O(탐색 불가), Q(main 원본이 일반 파일), R(가드 거부보다 우선), T(main `done` 링크가 worktree 안), X·X2(main이 worktree 안 디렉토리), Y1·Y2(물리 경로 해석 실패) |
| 아카이브 충돌 (exit 5) | Z1(같은 이름·다른 내용, `--force --discard-unarchived`도 거부), Z1c(main 목적지가 디렉토리), Z2c(타임스탬프 아카이브 충돌), Z5(아카이브의 링크 vs main 파일), Z6(빈 디렉토리 vs main 파일), Z7(main 하위 디렉토리 탐색 불가), Z8(상위 충돌은 한 줄), Z9(main 파일 읽기 실패), Z11(다른 대상의 링크), Z13(쓸 수 없는 main 디렉토리에 새 파일), Z14(특수 파일), Z15(읽을 수 없는 아카이브 파일), Z16(main `done/` 없음 + 상위 쓰기 불가), Z17(쓰기 불가 상위는 한 줄) |
| 재실행 (exit 0) | Z11(링크가 든 아카이브), Z12(읽기 전용 파일), Z13(쓸 수 없는 디렉토리지만 쓸 항목 없음), Z19(끝에 개행이 든 링크 대상 보존, 개행 없는 대상은 충돌) |
| 복사·검증 (단위) | Z21A(main 상위 `done/<topic>`이 바깥 링크 — 복사·검증 모두 실패, main 밖에 쓰지 않음), Z21B(목적지 이름이 끊긴 링크 — 따라가지 않음, 검증 실패), Z21C(목적지 이름이 디렉토리 — 그 안에 쓰지 않음, 검증 실패), Z21D(새 파일 내용·모드 보존), Z21E(쓰기 오류 — 잘린 파일을 지우고 원인 보고) |
| 링크 대상 `-` (exit 0) | Z22(`current -> -draft.md` 복사) |
| 검증 실패 (exit 1) | Z18(판정 뒤 main에 다른 내용 파일이 생김 — source 후 `check_conflicts`를 감싸 재현. 원본·worktree 유지, `[result]` 없음) |
| 판정 불가 (exit 4) 추가 | Z20(`done/` 탐색 불가 — 기본 실행과 `--discard-unarchived --keep-worktree` 모두) |
| 판정 불가 추가 | Z2d(타임스탬프 이름의 일반 파일), Z10(`done/` 열거 불가 — main 원본 유지) |
| 성공 (exit 0) | Z1b(같은 내용 + main에만 있는 파일 보존), Z2(기본·타임스탬프 아카이브 모두 복사), Z2b(타임스탬프 아카이브만), D, E(`--discard-unarchived`, sync-back 생략), G·J·W(`--keep-worktree`), H(`--force` 재실행, 아카이브 중첩 없음), M, P(`originals=absent`), S(`originals=kept`), U 우회 |
| 제거 실패 (exit 1) | Z3(`--discard-unarchived` 단독 + 미커밋 변경 — `[discard]` 목록 없음) |
| 결과 줄 (L) | D·E·J·M·U 우회·W·P·S·H·G 조합의 마지막 줄이 정확한 문자열이고 `[result]` 줄이 1개 |

Y1·Y2는 서브셸에서 스크립트를 source한 뒤 `phys_dir`를 재정의한다. 스크립트 본문은 `main()`이고, 직접 실행할 때만(`BASH_SOURCE[0]`가 `$0`과 같을 때) 호출된다. I·O는 root로 실행하면 SKIP한다.

## Constraints

- 보호 대상은 worktree의 아카이브 디렉토리와 `docs/_local/{backlog,active}/<topic>` 아래 일반 파일뿐이다. 다른 토픽 이름이 `<topic>-<숫자 14자리>` 형태면 이 토픽의 아카이브로 함께 복사한다. 토픽 폴더 밖 `docs/_local` 파일(worktree `dev-context.json` 등), 심볼릭 링크·특수 파일, `docs/_local/` 밖의 gitignored 파일은 보호하지 않는다.
- worktree에 미커밋 변경이 있으면 `flow-worktree` T4가 `--force`를 자동으로 붙이므로, 커밋하지 않은 소스 변경은 확인 없이 지워진다. 아카이브 가드는 이 경로를 막지 않는다.
- sync-back과 원본 폐기는 `git worktree remove`보다 먼저 한다. git이 제거를 거부하면(종료 코드 1) main은 이미 바뀐 상태로 남는다.
- 판정 뒤 제거 전에 worktree에 새로 쓴 파일은 가드가 보지 못한다. teardown 전에 worktree 세션을 끝낸다.
- 판정 뒤 main 아카이브 경로에 생긴 항목은 덮어쓰지 않고, 복사 결과가 원본과 다르면 원본 폐기·제거 전에 멈춘다. 검증과 제거 사이에 main을 바꾸는 경우는 막지 않는다.
- `teardown.sh`는 토픽 이름을 직접 검증하지 않는다. `flow-worktree`를 거치지 않고 직접 호출할 때는 `A-Za-z0-9_-` 이름만 쓴다.
- bash `printf '%q'`는 비 ASCII 파일명을 `$'\NNN'` 형태로 이스케이프한다.
- macOS 전용이다(bash 3.2 호환). sync-back의 파일·링크 생성에 macOS 기본 `perl`을 쓴다.
- 복사 도중 프로세스가 강제 종료되어 main에 일부만 쓰인 파일이 남으면, 재실행 때 그 파일이 내용 불일치로 잡혀 종료 코드 5가 된다. 해당 main 파일을 확인해 지운 뒤 다시 실행한다. 쓰기 오류로 실패한 경우는 스크립트가 지운다.
- 상위 디렉토리 고정은 판정 뒤 경로가 심볼릭 링크로 바뀌는 경우를 막는다. 파일 하나를 쓰는 도중 고정한 디렉토리 자체를 `mv`로 main 밖에 옮기면 그 파일은 옮긴 곳에 써진다. 다음 항목의 고정이나 검증에서 실패해 원본 폐기와 worktree 제거는 일어나지 않는다.
