---
version: 15
name: wf-worktree-context
description: Provision an isolated sibling git worktree for a confirmed topic and inject the git-untracked harness context (shared tooling symlinks, .harness copy, per-worktree docs/_local, local topic folder copy, env, dev-context isolation; topic documents come from the base checkout after a commit check), then tear it down with a docs/_local/done sync-back. Use when a topic moves to worktree-rooted implementation so /flow-* runs isolated from the main hub's dev-context, or when removing such a worktree. Not for browser/cmux control — pane targeting stays with the caller.
origin: harness
---

# wf-worktree-context

> **Platform**: macOS only — requires cmux and symlink support (Windows not supported).

토픽 하나를 repo 밖 sibling worktree 에서 격리 작업하기 위해, git-미추적 하네스 컨텍스트를 주입한다. 하네스(`.claude`·`.harness`·`.codex` 등)가 git-미추적인 프로젝트에서는 fresh worktree 체크아웃에 이들이 없다. 이 스킬이 실증 교정된 매니페스트대로 주입·핸드오프·부트스트랩하고, 종료 시 아카이브를 메인으로 sync-back 한다.

정본 근거: 원 출처 marketing-strategist(2026-07-03/07-06 실증 교정) → muhan → 하네스 정본. 프로젝트별 차이(어떤 컨텍스트가 tracked 인지, `.serena`·`.secrets` 유무 등)는 **자동 적응**되므로 매니페스트 하드코딩·분기가 없다(아래 참조).

Boundary: 이 스킬은 worktree 프로비저닝·teardown 만 한다. `git worktree add`/`remove`·컨텍스트 주입·생성물 복원·sync-back 이 범위다. 대상 터미널(cmux surface) 지정·Claude 세션 기동은 호출자 소관이다.

## When to Activate

- 토픽이 `spec:confirmed`·`plan:confirmed` 이후로 worktree-rooted 구현에 들어갈 때
- 병렬 토픽을 각자 worktree(dev-context 격리)로 진행할 때
- worktree 작업이 끝나(`pr:created`·`/flow-done` 후) worktree 를 제거할 때 — teardown 으로 아카이브 sync-back 선행

## Provisioning Manifest

각 대상의 주입 방식과 근거. 2개 실증 블로커가 방식을 결정하고, tracked 여부는 프로젝트마다 자동 적응된다.

| 대상 | 방식 | 근거 |
|------|------|------|
| `.claude`·`.agents`·`.harness`·`AGENTS.md` (하네스 원본 저장소일 때만 — `scripts/deploy-harness.sh` 파일과 `src/.claude` 디렉토리가 함께 있음) | 1b: worktree 안 self-sync(`deploy-harness.sh --no-backup`) → `CLAUDE.md` 가 HEAD 에 있으면 HEAD 내용으로 복원 → main `.claude/settings.local.json` 복사 → 완료 표식 `<git-dir>/provision-self-sync.done` | worktree 가 자기 `src/`(base 기준)에서 하네스 실파일을 만들어 main 의 미병합 변경과 분리한다. 링크를 거친 main 덮어쓰기를 막는다. 다섯 항목(`.claude`·`.agents`·`.harness`·`AGENTS.md`·`CLAUDE.md`) 중 하나라도 링크면 teardown 뒤 다시 프로비저닝하라는 오류로 멈춘다. 표식이 있으면 건너뛴다(멱등). 1b 가 만든 항목은 아래 링크·복사 단계의 존재 검사가 skip 한다 |
| `.claude`·`.codex`·`.agents`·`.mcp.json`·`AGENTS.md`·`CLAUDE.md`·`.serena` | symlink→main (자동) | 큰 공유 툴링. 읽기 전용/cwd 기준 경로라 symlink 안전. **자동 적응**: `git worktree add` 가 git-tracked 항목을 이미 체크아웃하므로, tracked 컨텍스트(예: 커밋된 `CLAUDE.md`)는 `link()` 의 존재 검사가 skip 하고 gitignored/absent 항목만 symlink 된다. main 에 없는 항목도 self-skip |
| `.harness` | copy | 🔴blocker-2: `.harness/scripts/dev-context.js` 가 `join(__dirname, '../../docs/_local/dev-context.json')` 로 경로 계산 → symlink 면 node 가 `__dirname` 을 main 으로 해석해 worktree 실행이 main dev-context 를 읽어 격리 붕괴. copy 면 실경로. tracked 면 worktree add 가 실파일로 제공 → skip |
| `.secrets` | copy | 값 변경 격리. never-tracked → 있으면 copy(멱등·guard) |
| `docs/topics/<topic>/` (spec·implementation-plan·spec-decisions) | 체크아웃 제공 (복사 없음) | git 추적 문서라 base 체크아웃에 들어 있다. 새 worktree 를 만들기 전에 `topic-docs.js check --topic --ref=<base>` 로 스펙·계획(결정 기록은 있을 때)이 base 에 커밋돼 있고 main 작업 트리와 같은지 확인하고, 아니면 worktree 를 만들지 않고 종료 코드 3 으로 멈춘다(확인 출력은 stderr). 확인 명령이 실행되지 못해도 같은 종료 코드로 멈추고 실행 실패를 안내한다. 이미 있는 worktree 의 재실행은 확인하지 않는다 |
| `docs/_local/topics/` | per-worktree 실디렉토리 | 🔴blocker-1: codex `workspace-write` 샌드박스가 worktree 밖으로 나가는 symlink 쓰기를 차단. plan-review·adversarial·Story 보고서를 여기 씀 |
| `docs/_local/topics/<topic>/` (spec-review·plan-review…) | copy | main 의 로컬 토픽 폴더를 worktree 에 없을 때만 복사한다. main 에 없으면 빈 `docs/_local/topics/` 만 둔다 |
| `docs/_local/dev-context.json` | per-worktree | flow 상태 격리. main 사본으로 init(상대경로 그대로 해석). main 에 없으면(`/flow-spec` 전) skip + WARN. `current_topic` 은 실행마다 대상 토픽으로 쓴다. base 결정(`resolve-base`)과 `current_topic` 쓰기는 `DEV_CONTEXT_PATH` 로 상태 파일을 고정한다. 격리 프로브만 이 변수를 지우고 스크립트 위치로 상태 파일을 찾는다(blocker-2 회귀 검출) |
| `node_modules` | 재생성 | `pnpm install`. `package.json` 없으면 skip |

- **base**: main 상태 파일 기준 `dev-context.js resolve-base` 로 토픽 기록(`baseBranch`) → `--base` → `config.git.baseBranch` 순서로 정한다. 기록과 다른 `--base` 는 거부하고(종료 코드 3), 셋 다 없으면 `/flow-setup git` 안내와 함께 멈춘다(기본값 없음). 새 worktree 를 만들 때는 `rev-parse --verify` 로 base 존재를 확인하고 `worktree add` 가 성공한 뒤에 `resolve-base --pin` 으로 토픽에 고정한다(존재 확인·생성 실패 시 고정하지 않음). 배치는 `<repo>.worktrees/<topic>`, 브랜치 `feature/<topic>`.
- **git status 누출**: 공용 `$MAIN/.git/info/exclude`(브랜치 독립·전 worktree 적용)에 **실제 주입한 항목만** slash-less 로 등록해 `?? .claude` 노출을 막는다. 커밋된 `.gitignore` 상태와 무관하게 동작한다. tracked 항목은 주입되지 않으므로 exclude 에도 들어가지 않는다(정상 변경이 exclude 로 가려지는 사고 없음). `provision.sh` 가 멱등 보장.

## Procedure — Provision

### Step 1 — 전제 확인

토픽이 dev-context 에 등록되고 확정 단계인지 확인한다. `phase:status` 가 `spec:confirmed` 이상이면 진행한다.

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

### Step 2 — 프로비저닝 실행

번들 스크립트를 실행한다. 멱등이라 재실행 시 누락분만 채운다.

```bash
bash .claude/skills/wf-worktree-context/scripts/provision.sh <topic>
# Options: --base <branch> (order: topic record → --base → config.git.baseBranch; stops when none is set) --main <path>
```

스크립트가 수행: (새 worktree 일 때) 토픽 문서 커밋 확인 → worktree 생성 → 하네스 원본 저장소면 1b self-sync → symlink/copy 주입(tracked 자동 skip) → 로컬 토픽 폴더+dev-context 복사와 `current_topic` 기록 → 공용 exclude 보정(주입분만) → `pnpm install`(package.json 있으면) → 알려진 stale lockfile drift revert → 격리 프로브+git status 출력.

종료 코드 3 이면서 stderr 에 `not-committed`·`field-not-set`·`outside-topic-dir` 문제가 있으면 토픽 문서가 base 에 커밋되지 않은 것이다. 스펙·계획 확정 커밋(`/flow-spec`·`/flow-plan`)으로 base 에 올린 뒤 다시 실행한다.

### Step 3 — 검증

스크립트 말미 출력 두 줄을 확인한다.

- isolation probe: `current_topic` 이 대상 토픽으로 나오면 blocker-2 격리 정상(worktree 의 `.harness` 가 자신의 dev-context 를 읽음). 프로브는 `DEV_CONTEXT_PATH` 를 지우고 실행하므로, `.harness` 가 main 링크면 main 의 `current_topic` 이 나와 실패한다.
- git status: **clean** 이면 통과. `?? .claude` 등이 보이면 공용 exclude 보정 실패 — `.git/info/exclude` 에 slash-less 항목 확인.

### Step 4 — worktree-rooted 세션 기동 (호출자)

프로비저닝 후 그 worktree 디렉토리에서 Claude 세션을 연다. 기동 위치(새 cmux workspace 또는 지정 surface)와 방법은 호출자가 정한다 — 예: `flow-worktree` 는 `cmux new-workspace --cwd <worktree> --command claude` 또는 `cmux send` 로 `cd <worktree> && claude` 를 쓴다. 세션 상태줄에 토픽 pin 이 뜨면 dev-context 격리 확인.

## Operating Rule

worktree 프로비저닝 후 그 토픽의 `/flow-*` 는 **worktree-rooted 세션에서만** 실행한다. main hub 세션에서 그 토픽의 `/flow-plan`·`/flow-impl` 등을 돌리면 main dev-context 를 건드려 격리가 깨진다. main hub 는 `/flow-spec`(탐색적·리뷰 루프성) 까지만 담당하고, plan 이후는 worktree 세션이 소유한다.

## Procedure — Teardown

worktree 제거 전 아카이브를 메인으로 sync-back 한다. `docs/_local` 이 per-worktree 실디렉토리라, `/flow-done` 이 만든 `docs/_local/done/<topic>/`(spec·plan·review-report·spec-review·plan-review)가 worktree 에만 존재한다. `docs/_local` 은 gitignored 라 `git worktree remove` 가 `--force` 없이도 함께 지우므로, 제거 여부는 스크립트가 판정한다(호출자가 done 디렉토리를 직접 보고 판정하지 않는다).

```bash
bash .claude/skills/wf-worktree-context/scripts/teardown.sh <topic>
# options: --main <path>          (main hub root; default: git rev-parse --show-toplevel)
#          --force                (remove even with uncommitted changes; does NOT bypass the archive guard,
#                                  the in-use check, or the pre-removal recheck)
#          --discard-unarchived   (bypass the archive guard only; discards unarchived backlog/active files)
#          --keep-worktree        (sync-back only, keep the worktree; archive guard, in-use check and recheck not applied)
#          --keep-original        (keep main's original backlog/active handoff copies)
```

아카이브 디렉토리는 `docs/_local/done/<topic>/` 와 `docs/_local/done/<topic>-<yyyyMMddHHmmss>/`(앞 경로가 이미 있을 때 `/flow-done` 이 쓰는 경로, 타임스탬프는 숫자 14자리)다. 아카이브가 있다는 것은 이 디렉토리들 아래 일반 파일(`find -type f`, 숨김 포함, 빈 하위 디렉토리 제외)이 합해서 1개 이상이라는 뜻이다. 디렉토리만 있는 빈 `done/` 은 아카이브가 아니다.

스크립트는 다음 순서로 실행한다. 단계 1·2 는 판정만 하고 아무것도 바꾸지 않는다:

1. **worktree 경로 판정** — worktree 의 `docs/_local/done` 을 열거해(읽거나 탐색할 수 없으면 판정 불가) 모든 아카이브 디렉토리를 찾고, 그 디렉토리들과 `docs/_local/{backlog,active}/<topic>` 를 판정하고 일반 파일 수를 센다. 경로가 심볼릭 링크이거나 디렉토리가 아니거나, 상위가 심볼릭 링크·디렉토리 아님·탐색 불가이거나, 탐색이 실패하면 판정 불가다.
2. **main 경로 판정** (done 파일 1개 이상일 때) — main 의 원본 `backlog/<topic>`·`active/<topic>` 와 아카이브마다 같은 이름의 sync-back 목적지 `done/<name>` 를 같은 규칙으로 판정한다. 목적지(`docs/_local`, 없으면 가장 깊은 기존 상위)의 물리 경로가 worktree 안이거나 물리 경로를 얻지 못하면 판정 불가다. 1·2 중 하나라도 판정 불가면 종료 코드 4 다.
   이어서 **sync-back 가능 판정** — 원본 항목이 특수 파일(일반 파일·디렉토리·링크 밖)이거나, 읽을 수 없는 파일이거나, 읽거나 탐색할 수 없는 디렉토리면 거부한다. 그다음 아카이브의 모든 항목(아카이브 루트·하위 디렉토리·일반 파일·심볼릭 링크 등, 복사로 옮겨지는 전부)에 대해 main 목적지의 같은 경로를 본다. 디렉토리는 목적지가 없거나 탐색 가능한 실디렉토리면, 일반 파일은 목적지가 없거나 내용이 같은 일반 파일이면, 심볼릭 링크는 목적지가 없거나 같은 대상을 가리키는 링크면 통과한다. 목적지가 없어 새로 만들 항목은 가장 가까운 기존 상위가 쓸 수 있는 실디렉토리여야 한다(같은 상위는 한 번만 보고). 내용 비교가 읽기 오류로 실패해도 충돌이다. 충돌한 디렉토리 아래 항목은 다시 보고하지 않는다. 거부·충돌이 하나라도 있으면 경로와 사유를 stderr 에 쓰고 종료 코드 5 다. main 의 기존 아카이브를 덮어쓰지 않는다.
3. **아카이브 가드** (`--keep-worktree` 없을 때) — (a) done 파일이 0개이거나 (b) worktree 의 backlog·active 에 파일이 1개 이상이면, `--discard-unarchived` 가 없는 한 해당 조건(파일 수 포함)을, (b) 이면 유실될 파일 목록도 함께 stderr 에 쓰고 종료 코드 3 이다. `--force` 는 이 가드를 넘지 않는다.
4. **사용 중 판정** (`--keep-worktree` 없을 때) — `lsof -n -P -d cwd -F pcn` 을 `LC_ALL=C` 로 실행해 작업 디렉토리(cwd)가 worktree 의 물리 경로(`pwd -P`)와 같거나 그 아래(`<path>/`)인 프로세스를 찾는다. `p`(pid)·`c`(명령)·`n`(경로) 줄만 읽고 다른 줄은 무시한다. lsof 는 C 로케일에서 출력할 수 없는 바이트를 `\xNN` 으로 쓰므로 기준 경로의 ASCII 밖 바이트도 같은 규칙으로 바꿔 비교한다. 접두 비교에 `/` 를 붙이므로 형제 경로 `<topic>2` 는 일치하지 않는다. 결과는 다음 표의 첫 일치 행이다.

   | lsof 실행 결과 | 판정 |
   |---|---|
   | 실행 불가 (lsof 없음, 물리 경로를 얻지 못함, 경로에 제어 문자나 백슬래시가 있어 비교 불가) | 판정 불가 |
   | 일치 1개 이상 (종료 코드 무관) | 사용 중 |
   | 종료 코드 0, 출력 있음, 일치 0 | 통과 |
   | 그 밖 (비-0 이거나 빈 출력), 일치 0 | 판정 불가 |

   사용 중이면 프로세스마다 stderr 에 `[in-use]` 줄을 쓰고 종료 코드 6, 판정 불가면 사유를 stderr 에 쓰고 종료 코드 4 다. 두 경우 모두 main 과 worktree 를 바꾸지 않았다. lsof 가 없는 환경에서는 `--keep-worktree` 가 아닌 teardown 이 이 단계에 이르면 항상 4 로 끝난다.
5. **sync-back** (done 파일 1개 이상일 때만, `--keep-worktree` 포함, 아카이브마다 main 의 같은 이름 디렉토리에 항목별로 병합 복사. 이미 있는 항목은 다시 쓰지 않고, 복사와 검증은 perl 이 main 루트부터 상위 디렉토리를 구성요소마다 고정(`lstat`·`chdir`·dev/inode 비교)한 뒤 상대 이름으로 하므로 판정 뒤 상위가 링크로 바뀌어도 main 밖에 쓰지 않고, 새 항목은 이름이 이미 있으면 따라가지 않고 실패하는 방식(`sysopen` `O_CREAT|O_EXCL|O_NOFOLLOW`·`symlink`·`mkdir`)으로 만들고 쓰기 오류면 만들던 파일을 지우며, 링크는 대상 원문을 그대로 쓴다 — 재실행과 읽기 전용 파일에 안전하다) → **검증**(main 의 모든 항목이 원본과 같은지 다시 보고, 다르면 원본 폐기·제거 전에 종료 코드 1) → **원본 폐기**(sync-back 을 했고 `--keep-original` 이 없을 때, 단계 2 에서 디렉토리로 판정한 원본만) → `--keep-worktree` 면 종료 → **사용 중 재검사**(첫 사용 중 판정과 같은 판정을 `git worktree remove` 직전에 다시 한다. 사용 중이면 `[in-use]` 줄을, 판정 불가면 `[undecidable]` 줄 하나를 stderr 에 쓰고, stdout 마지막 줄에 `[partial]` 줄을 쓴 뒤 worktree 를 남기고 종료 코드 7. 판정 불가여도 4 가 아니라 7 이다 — 4 는 아무것도 바꾸지 않은 판정에만 쓴다. 재검사는 판정과 제거 사이의 경쟁 구간을 좁힐 뿐 없애지 않는다) → `git worktree remove`(`--force` 면 `--force`) → 제거에 성공했고 `--discard-unarchived` 로 넘겼고 버린 파일이 1개 이상이면 `[discard]` 헤더 줄과 그 backlog·active 파일 목록을 stdout 에 출력.

목록은 파일마다 bash `printf '  %q\n'` 형식 한 줄이다. 브랜치 `feature/<topic>` 는 남으므로 필요 시 `git branch -D` 로 별도 삭제한다.

| 종료 코드 | 뜻 |
|---|---|
| 0 | 성공. stdout 마지막 줄이 `[result]` 줄이다 |
| 1 | worktree 없음, sync-back 복사·검증 실패(main 원본과 worktree 는 남는다), 또는 `rm`·`git worktree remove` 실패(그때까지 한 변경은 되돌리지 않는다) |
| 2 | 사용법 오류 (토픽 이름이 `^[A-Za-z0-9_-]+$` 밖이거나 `-` 로 시작하거나 `null` 이면 포함) |
| 3 | 아카이브 가드 거부. main 과 worktree 를 바꾸지 않았다 |
| 4 | 판정 불가(경로 판정 불가, 또는 첫 사용 중 판정 불가). main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다 |
| 5 | sync-back 불가(main 충돌, 쓸 수 없는 목적지, 읽을 수 없거나 지원하지 않는 아카이브 항목). main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다 |
| 6 | 사용 중(첫 사용 중 판정). worktree 안에 작업 디렉토리를 둔 프로세스가 있다. main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다 |
| 7 | 제거 직전 재검사 실패(사용 중 또는 판정 불가). sync-back·원본 처리 단계를 지난 뒤 worktree 를 남겼다(무엇이 바뀌었는지는 `[partial]` 줄. `synced=no` 면 바뀐 것이 없다). 어떤 플래그도 넘지 않는다. 같은 인자로 다시 실행해도 안전하다 — sync-back 은 같은 항목을 다시 쓰지 않고 이어서 제거까지 진행한다 |

어떤 플래그도 사용 중 판정(6)과 제거 직전 재검사(7)를 넘지 않는다. `--keep-worktree` 는 두 판정을 하지 않는다.

사용 중(6·7)이면 프로세스마다 stderr 에 다음 한 줄을, 재검사가 판정 불가(7)면 stderr 에 다음 `[undecidable]` 줄 하나를 쓴다:

```text
[in-use] pid=<pid> cmd=<command>
[undecidable] <reason>
```

종료 코드 0 인 모든 실행의 stdout 마지막 줄:

```text
[result] synced=<yes|no> originals=<purged|kept|absent|untouched> discarded=<N>
```

- `synced`: sync-back 수행 여부.
- `originals`: 첫 일치 값 — sync-back 안 함 → `untouched`, 단계 2 에서 두 원본 모두 부재 → `absent`, `--keep-original` → `kept`, 그 밖 → `purged`.
- `discarded`: `--discard-unarchived` 로 제거하며 버린 backlog·active 일반 파일 수. 그 밖(`--keep-worktree` 포함)은 0.

종료 코드 7 인 실행의 stdout 마지막 줄(`synced`·`originals` 는 `[result]` 와 같은 규칙):

```text
[partial] synced=<yes|no> originals=<purged|kept|absent|untouched>
```

## Notes

- 스크립트는 zsh/bash 양쪽에서 실행되게 POSIX 지향으로 작성됐다(연상 배열·mapfile 미사용).
- 매니페스트 조정은 순수 프로비저닝이라 하네스 코드 변경 0 이다.
- 실증 이력: 원 매니페스트(docs/_local 전체 symlink + `.harness` symlink)는 2블로커로 실패 → 위 표로 교정(2026-07-03, marketing-strategist). plan:confirmed 핸드오프 변형은 2026-07-06 실증. muhan 이식 후 tracked-자동판별·exclude-주입파생으로 일반화해 하네스 정본에 편입.
- 배포 특성: 하네스가 git-미추적(`.claude`·`.harness` 등)인 프로젝트에서는 이 스킬 파일도 로컬 전용이라 커밋/PR 대상이 아니다. tracked 로 두는 프로젝트에서는 반대로 포함된다 — 두 경우 모두 provision 이 자동 적응한다.
