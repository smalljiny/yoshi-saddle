# Worktree Teardown

> `wf-worktree-context`의 `teardown.sh`가 토픽 산출물의 아카이브 여부를 직접 판정한다. 아카이브되지 않은 산출물이 있거나 경로를 판정할 수 없으면 아무것도 바꾸지 않고 끝난다. `flow-worktree` teardown은 그 종료 코드와 `[result]` 줄로 진행 여부와 보고 내용을 정한다.

## Overview

worktree의 `docs/_local/`은 per-worktree 실디렉토리이고 gitignored다. `/flow-done`이 만든 `docs/_local/done/<topic>/` 아카이브는 worktree에만 있다. `git worktree remove`는 `--force` 없이도 이 디렉토리를 함께 지운다. 그래서 제거 전에 아카이브를 main으로 옮기고(sync-back), 아카이브되지 않은 산출물이 남아 있으면 제거를 거부해야 한다.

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
| 1 | worktree 없음, 또는 `cp`·`rm`·`git worktree remove` 실패 | 실패 전까지 한 변경은 되돌리지 않음 |
| 2 | 사용법 오류 | 바뀌지 않음 |
| 3 | 아카이브 가드 거부 | 바뀌지 않음 |
| 4 | 판정 불가 | 바뀌지 않음. 어떤 플래그도 넘지 않음 |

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

1. **worktree 경로 판정**: `$WT/docs/_local/{done,backlog,active}/<topic>`마다 경로 판정 규칙을 적용한다. 디렉토리로 존재하면 `find -type f -print0` 결과를 stage별 임시 파일에 받고, NUL 문자 수를 일반 파일 수로 센다. 숨김 파일은 세고 빈 하위 디렉토리와 심볼릭 링크는 세지 않는다. `find`가 실패하면 판정 불가다.
2. **main 경로 판정** (done 파일이 1개 이상일 때): main의 `docs/_local/{backlog,active}/<topic>`과 sync-back 목적지 `docs/_local/done/<topic>`에 같은 규칙을 적용한다. 내부는 탐색하지 않는다. 목적지의 물리 경로(`$MAIN/docs/_local`, 없으면 가장 깊은 기존 상위를 `cd -P`로 푼 경로)가 worktree 물리 경로와 같거나 그 아래이면 `destination inside worktree`로 판정 불가다. 물리 경로를 얻지 못하면 `cannot resolve physical path`로 판정 불가다.
3. 단계 1·2 중 하나라도 판정 불가면 경로와 사유를 stderr에 쓰고 종료 코드 4로 끝난다. 판정 불가는 가드 거부보다 우선한다.
4. **아카이브 가드** (`--keep-worktree`가 없고 `--discard-unarchived`도 없을 때): (a) done 파일이 0개이거나 (b) worktree backlog·active 파일이 1개 이상이면, 해당 조건과 파일 수를 stderr에 쓰고 종료 코드 3으로 끝난다. (b)이면 유실될 파일 목록도 쓴다.
5. **sync-back** (done 파일이 1개 이상일 때만): `done/<topic>`의 내용물을 main `done/<topic>`에 병합 복사한다. 목적지가 이미 있어도(재실행) `done/<topic>/<topic>`으로 중첩되지 않는다.
6. **원본 폐기**: sync-back을 했고 `--keep-original`이 없으면, 단계 2에서 디렉토리로 판정한 원본만 지운다.
7. `--keep-worktree`면 `[result]` 줄을 쓰고 끝난다.
8. `--discard-unarchived`로 가드를 넘겼고 버릴 파일이 1개 이상이면, `[discard]` 헤더 줄과 backlog·active 파일 목록을 stdout에 쓴다.
9. `git worktree remove`(`--force`면 `--force`)를 실행하고, 브랜치가 남는다는 안내 줄 뒤에 `[result]` 줄을 쓴다.

**경로 판정 규칙**: 상위(`docs`·`docs/_local`·`docs/_local/<stage>`)를 바깥부터 확인한다. 상위가 없으면 부재 확인이다. 상위가 심볼릭 링크이거나, 디렉토리가 아니거나, 탐색 권한이 없으면 판정 불가다. 상위가 모두 정상이면 대상을 본다. 없으면 부재 확인, 심볼릭 링크이거나 디렉토리가 아니면 판정 불가(`not a directory`), 그 밖이면 디렉토리로 존재다.

**파일 목록 형식**: 가드 거부의 stderr와 `--discard-unarchived`의 stdout 모두 파일마다 bash `printf '  %q\n'` 한 줄이다. 이름에 개행이나 제어 문자가 있어도 한 항목이 정확히 한 줄이다.

### flow-worktree teardown (T2·T4·T8)

- **T2**: done 디렉토리를 직접 확인하지 않는다. 완료 판정은 T4의 스크립트 종료 코드가 정한다. 사용자가 `--discard-unarchived`를 줘도 T2에서 멈추지 않는다.
- **T4**: Bash 호출 한 번으로 스크립트를 실행한다. 플래그는 1:1로 넘긴다. 사용자 `--force`는 스크립트 `--force`만, `--discard-unarchived`는 스크립트 `--discard-unarchived`만, `--keep-original`은 그대로 넘긴다. worktree에 미커밋 변경이 있으면 `--force`만 자동으로 붙인다(`--discard-unarchived`는 붙이지 않음). 블록은 stdout·stderr를 `mktemp` 파일 두 개에 받아 `exit=<N>` 줄과 두 출력 전문을 구분 줄과 함께 출력한다.

| 종료 코드 | T4 동작 |
|---|---|
| 3 | `NOT_DONE_YET`과 스크립트 stderr(거부 조건·파일 목록)를 보여 주고 중단. T5~T8 미실행 |
| 그 밖의 비-0 | 스크립트 출력을 그대로 보여 주고 중단. T5~T8 미실행 |
| 0 | T5로 진행 |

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
| 성공 (exit 0) | D, E(`--discard-unarchived`, sync-back 생략), G·J·W(`--keep-worktree`), H(`--force` 재실행, 아카이브 중첩 없음), M, P(`originals=absent`), S(`originals=kept`), U 우회 |
| 결과 줄 (L) | D·E·J·M·U 우회·W·P·S·H·G 조합의 마지막 줄이 정확한 문자열이고 `[result]` 줄이 1개 |

Y1·Y2는 서브셸에서 스크립트를 source한 뒤 `phys_dir`를 재정의한다. 스크립트 본문은 `main()`이고, 직접 실행할 때만(`BASH_SOURCE[0]`가 `$0`과 같을 때) 호출된다. I·O는 root로 실행하면 SKIP한다.

## Constraints

- 보호 대상은 worktree `docs/_local/{done,backlog,active}/<topic>` 아래 일반 파일뿐이다. 토픽 폴더 밖 `docs/_local` 파일(worktree `dev-context.json` 등), 심볼릭 링크·특수 파일, `docs/_local/` 밖의 gitignored 파일은 보호하지 않는다.
- worktree에 미커밋 변경이 있으면 `flow-worktree` T4가 `--force`를 자동으로 붙이므로, 커밋하지 않은 소스 변경은 확인 없이 지워진다. 아카이브 가드는 이 경로를 막지 않는다.
- sync-back과 원본 폐기는 `git worktree remove`보다 먼저 한다. git이 제거를 거부하면(종료 코드 1) main은 이미 바뀐 상태로 남는다.
- 판정 뒤 제거 전에 worktree에 새로 쓴 파일은 가드가 보지 못한다. teardown 전에 worktree 세션을 끝낸다.
- `teardown.sh`는 토픽 이름을 직접 검증하지 않는다. `flow-worktree`를 거치지 않고 직접 호출할 때는 `A-Za-z0-9_-` 이름만 쓴다.
- bash `printf '%q'`는 비 ASCII 파일명을 `$'\NNN'` 형태로 이스케이프한다.
- macOS 전용이다(bash 3.2 호환).
