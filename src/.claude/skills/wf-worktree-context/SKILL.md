---
version: 23
name: wf-worktree-context
description: Provision an isolated sibling git worktree for a confirmed topic and inject the git-untracked harness context (copies of the harness deliverables .claude, .agents, AGENTS.md, CLAUDE.md; symlinks for .codex, .mcp.json, .serena; .harness copy, per-worktree docs/_local, local topic folder copy, env, dev-context isolation; topic documents come from the base checkout after a commit check), then tear it down once the topic is gone from the worktree dev-context. Use when a topic moves to worktree-rooted implementation so /flow-* runs isolated from the main hub's dev-context, or when removing such a worktree. Not for browser/cmux control — pane targeting stays with the caller.
origin: harness
---

# wf-worktree-context

> **Platform**: macOS only — requires cmux and symlink support (Windows not supported).

토픽 하나를 repo 밖 sibling worktree 에서 격리 작업하기 위해, git-미추적 하네스 컨텍스트를 주입한다. 하네스(`.claude`·`.harness`·`.codex` 등)가 git-미추적인 프로젝트에서는 fresh worktree 체크아웃에 이들이 없다. 이 스킬이 실증 교정된 매니페스트대로 주입·핸드오프·부트스트랩하고, 종료 시 토픽이 worktree dev-context 에서 제거됐는지 확인한 뒤 worktree 를 지운다.

정본 근거: 원 출처 marketing-strategist(2026-07-03/07-06 실증 교정) → muhan → 하네스 정본. 프로젝트별 차이(어떤 컨텍스트가 tracked 인지, `.serena`·`.secrets` 유무 등)는 **자동 적응**되므로 매니페스트 하드코딩·분기가 없다(아래 참조).

Boundary: 이 스킬은 worktree 프로비저닝·teardown 만 한다. `git worktree add`/`remove`·컨텍스트 주입·생성물 복원·제거 판정이 범위다. 대상 터미널(cmux surface) 지정·Claude 세션 기동은 호출자 소관이다.

## When to Activate

- 토픽이 `plan:confirmed` 이후로 worktree-rooted 구현에 들어갈 때 (스펙·계획 확정 커밋이 base 에 있어야 한다)
- 병렬 토픽을 각자 worktree(dev-context 격리)로 진행할 때
- worktree 작업이 끝나(`pr:created`·`/flow-done` 후) worktree 를 제거할 때 — teardown 이 worktree dev-context 에서 토픽이 제거됐는지 먼저 확인

## Provisioning Manifest

각 대상의 주입 방식과 근거. 2개 실증 블로커가 방식을 결정하고, tracked 여부는 프로젝트마다 자동 적응된다.

| 대상 | 방식 | 근거 |
|------|------|------|
| `.claude`·`.agents`·`.harness`·`AGENTS.md` (하네스 원본 저장소일 때만 — `scripts/deploy-harness.sh` 파일과 `src/.claude` 디렉토리가 함께 있음) | 1b: worktree 안 self-sync(`deploy-harness.sh --no-backup`) → `CLAUDE.md` 가 HEAD 에 있으면 HEAD 내용으로 복원 → main `.claude/settings.local.json` 복사 → 완료 표식 `<git-dir>/provision-self-sync.done` | worktree 가 자기 `src/`(base 기준)에서 하네스 실파일을 만들어 main 의 미병합 변경과 분리한다. 링크를 거친 main 덮어쓰기를 막는다. 다섯 항목(`.claude`·`.agents`·`.harness`·`AGENTS.md`·`CLAUDE.md`) 중 하나라도 링크면 teardown 뒤 다시 프로비저닝하라는 오류로 멈춘다. 표식이 있으면 건너뛴다(멱등). 1b 가 만든 항목은 아래 링크·복사 단계의 존재 검사가 skip 한다 |
| `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md` | copy (step 2) | A session reads these files through the shell. When they are symlinks to main, Claude Code treats the read as outside the worktree and stops at a permission prompt. Each item is copied only when main has it, git does not track it in the worktree (`git ls-files` prints nothing for it, even when the tracked file is deleted from the working tree), and the worktree does not have it. When an untracked worktree item is a symlink that resolves to `<main>/<item>` and the item in main is not a symlink, a rerun replaces it with a copy once (`[2] converted:`); later runs leave the copy unchanged. A symlink to another place and a broken symlink stay as they are. The copy of `.claude` leaves out the top-level `sessions`, `checkpoints.log`, and `worktrees`, and includes `settings.local.json`. Every copied folder gets owner write permission; all other permissions match main. When the item in main is itself a symlink, the worktree gets a symlink to main only if it does not have the item; an existing item stays as it is. While the worktree item is a symlink to main, every run prints one `[2] WARN` line per item to stderr saying that a permission prompt can appear. Copies are made in the temporary folder `.provision-tmp.<random>` at the worktree root and then renamed. Its name is recorded in `<git-dir>/provision-tmp-path`, and the next run deletes only the recorded folder after an interruption. The folder holds a `.gitignore` with `*`, so a leftover folder does not show up in git status. Changes that a session makes to a copy do not reach main: they are deleted with the worktree |
| `.codex`·`.mcp.json`·`.serena` | symlink→main (step 2) | Settings and caches that tools read and write directly. Each item is linked only when main has it, git does not track it in the worktree, and the worktree does not have it |
| `.harness` | copy | 🔴blocker-2: `.harness/scripts/dev-context.js` 가 `join(__dirname, '../../docs/_local/dev-context.json')` 로 경로 계산 → symlink 면 node 가 `__dirname` 을 main 으로 해석해 worktree 실행이 main dev-context 를 읽어 격리 붕괴. copy 면 실경로. tracked 면 worktree add 가 실파일로 제공 → skip. The copy leaves out `.harness/runtime/.venv` and is made under the temporary name `.harness.provision-tmp`, then renamed, so an interrupted run leaves no partial `.harness`; the next run deletes the leftover temporary copy |
| `.harness/runtime/.venv` (harness Python environment) | installed per worktree | Runs the worktree's `.harness/runtime/setup.sh` in step 7. A ready environment is left as it is. Skipped when step 1b self-sync ran in the same run (it installs the environment itself), when `setup.sh` is missing (older harness), or when `.harness` is a symlink. A failed setup prints one `[7] WARN ` line with the cause and the repair command to stderr and provisioning continues. When self-sync ran the setup, the warning line starts with `[deploy-harness] warning: runtime setup failed` instead. Self-sync stops with a non-zero exit code when `.harness/runtime/.venv` was not created by the harness: the completion marker is not written; move or delete that folder, then provision again |
| `.secrets` | copy | 값 변경 격리. never-tracked → 있으면 copy(멱등·guard). The copy is made in the same kind of temporary folder as step 2 and then renamed, so a failed copy leaves no partial `.secrets` and the next run copies it again. A copied folder gets owner write permission |
| `docs/topics/<topic>/` (spec·implementation-plan·spec-decisions) | 체크아웃 제공 (복사 없음) | git 추적 문서라 base 체크아웃에 들어 있다. 새 worktree 를 만들기 전에 `topic-docs.js check --topic --ref=<base>` 로 스펙·계획(결정 기록은 있을 때)이 base 에 커밋돼 있고 main 작업 트리와 같은지 확인하고, 아니면 worktree 를 만들지 않고 종료 코드 3 으로 멈춘다(확인 출력은 stderr). 확인 명령이 실행되지 못해도 같은 종료 코드로 멈추고 실행 실패를 안내한다. 이미 있는 worktree 의 재실행은 확인하지 않는다 |
| `docs/_local/topics/` | per-worktree 실디렉토리 | 🔴blocker-1: codex `workspace-write` 샌드박스가 worktree 밖으로 나가는 symlink 쓰기를 차단. plan-review·adversarial·Story 보고서를 여기 씀 |
| `docs/_local/topics/<topic>/` (spec-review·plan-review…) | copy | main 의 로컬 토픽 폴더를 worktree 에 없을 때만 복사한다. main 에 없으면 빈 `docs/_local/topics/` 만 둔다 |
| `docs/_local/dev-context.json` | per-worktree | flow 상태 격리. main 사본으로 init(상대경로 그대로 해석). main 에 없으면(`/flow-spec` 전) skip + WARN. 실행마다 hub 의 `dev-context.js scope-topic --topic=<topic>` 으로 사본에 대상 토픽만 남기고 `current_topic` 을 대상 토픽으로 둔다(`config` 와 그 밖의 최상위 키는 유지). 그래서 worktree 에서 토픽을 제거하면 `current_topic` 이 다른 토픽이 아니라 null 이 된다. 사본에 대상 토픽이 없으면 종료 코드 3 으로 멈추고 사본은 바꾸지 않는다. worktree 의 `docs`·`docs/_local`·`docs/_local/topics`·`docs/_local/topics/<topic>`·`docs/_local/dev-context.json` 중 하나라도 링크면 쓰기가 main 에 닿으므로 링크 이름과 teardown 뒤 재프로비저닝 안내를 stderr 로 내고 종료 코드 1 로 멈춘다. worktree `.harness` 사본은 옛 버전일 수 있어 hub CLI 를 쓴다. base 결정과 사본 범위 정리(`resolve-base`·`scope-topic`)는 `DEV_CONTEXT_PATH` 로 상태 파일을 고정한다. 격리 프로브만 이 변수를 지우고 스크립트 위치로 상태 파일을 찾는다(blocker-2 회귀 검출) |
| `node_modules` | 재생성 | worktree 에서 git 이 추적하는 lockfile 로 관리자를 정해 고정 설치한다: `pnpm-lock.yaml` → `pnpm install --frozen-lockfile`, `package-lock.json` → `npm ci`, `yarn.lock` → `yarn install --frozen-lockfile`, `bun.lock`·`bun.lockb` → `bun install --frozen-lockfile`. 고정 설치는 lockfile 을 쓰지 않는다. lockfile 이 없거나 여러 관리자 것이거나 명령이 PATH 에 없거나 설치가 실패하면 `[7] WARN ` 한 줄(이유와 수동 설치 안내)을 stderr 로 내고 계속한다. 추적되지 않는 lockfile 은 판별에 쓰지 않고 지우지도 않는다. `package.json` 없으면 skip |

- **base**: main 상태 파일 기준 `dev-context.js resolve-base` 로 토픽 기록(`baseBranch`) → `--base` → `config.git.baseBranch` 순서로 정한다. 기록과 다른 `--base` 는 거부하고(종료 코드 3), 셋 다 없으면 `/flow-setup git` 안내와 함께 멈춘다(기본값 없음). 새 worktree 를 만들 때는 `rev-parse --verify` 로 base 존재를 확인하고 `worktree add` 가 성공한 뒤에 `resolve-base --pin` 으로 토픽에 고정한다(존재 확인·생성 실패 시 고정하지 않음). 배치는 `<repo>.worktrees/<topic>`, 브랜치 `feature/<topic>`.
- **git status leaks**: step 6 registers injected items in the shared `$MAIN/.git/info/exclude` (independent of the branch, applied to every worktree), one name per line without a trailing slash. The candidates are the seven step 2 items, `.harness`, and `.secrets`. A candidate is registered when all three conditions hold: main has it, git does not track it or any file under it in the worktree, and it currently shows up as untracked and not ignored. Whether this run injected the item does not matter, so a rerun fills in the entries that an interrupted run missed. When a run fails or receives HUP, INT, or TERM between step 2 and step 6, the script registers the items injected so far before it exits, with the exit code unchanged; a run stopped by `kill -9` needs a rerun. Tracked items, ignored items, and files that are not candidates are never registered. In the harness source repository the five step 1b items are not candidates, because a name pattern matches at every depth and would hide new files under `src/.claude`; the repository `.gitignore` covers them.

## Procedure — Provision

### Step 1 — 전제 확인

토픽이 dev-context 에 등록되고 계획이 확정됐는지 확인한다. `phase:status` 가 `plan:confirmed` 이상(`plan:confirmed`·`impl:in-progress`·`review:in-progress`·`docs:generated`·`pr:created`)이면 진행하고, `spec:*`·`plan:ready`·`plan:reviewing` 이면 main hub 에서 `/flow-plan` 으로 계획을 확정·커밋한 뒤 다시 실행한다.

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

The script runs these steps in order: check that the topic documents are committed (new worktree only) → create the worktree → step 1b self-sync (harness source repository only) → copy the harness deliverables and convert old symlinks, link `.codex`·`.mcp.json`·`.serena` (tracked items are skipped) → copy `.harness` and `.secrets` → copy the local topic folder and `dev-context.json`, then scope the state copy to the topic → register the candidates that show up as untracked in the shared exclude file → frozen install from the tracked lockfile (when `package.json` exists) → harness Python environment setup → print the isolation probe and git status.

종료 코드 3 이면서 stderr 에 `not-committed`·`field-not-set`·`outside-topic-dir` 문제가 있으면 토픽 문서가 base 에 커밋되지 않은 것이다. 스펙·계획 확정 커밋(`/flow-spec`·`/flow-plan`)으로 base 에 올린 뒤 다시 실행한다.

### Step 3 — 검증

스크립트 말미 출력 두 줄을 확인한다.

- isolation probe: `current_topic` 이 대상 토픽으로 나오면 blocker-2 격리 정상(worktree 의 `.harness` 가 자신의 dev-context 를 읽음). 프로브는 `DEV_CONTEXT_PATH` 를 지우고 실행하므로, `.harness` 가 main 링크면 main 의 `current_topic` 이 나와 실패한다.
- git status: **clean** means the check passes. When a run stopped before step 6, run the script again: the rerun registers every candidate that is still visible. When a completed run still shows an injected item such as `?? .claude`, another rerun does not change the result. In a deployed project the cause is one of these three cases:
  - Main no longer has the item. The script cannot tell whether it created the worktree copy, so it does not register it. Ask the user whether to delete the copy; while it stays, git status is not clean and the start check fails.
  - Git tracks some files of the folder. Registering the folder name would hide new files in it.
  - The project `.gitignore` includes the item again (for example `!/.mcp.json`). The entry is registered, but `.gitignore` takes precedence over the exclude file.
- In the harness source repository, a visible `.claude`, `.agents`, `.harness`, `AGENTS.md`, or `CLAUDE.md` means the repository `.gitignore` does not ignore it. Add the pattern there.
- git status 에 `?? pnpm-lock.yaml` 같은 추적되지 않는 lockfile 이 보이면 예전 프로비저닝이 남긴 파일일 수 있다. 사용자 파일이 아님을 확인하고 지운 뒤 다시 실행한다(스크립트는 지우지 않는다).

### Step 4 — worktree-rooted 세션 기동 (호출자)

프로비저닝 후 그 worktree 디렉토리에서 Claude 세션을 연다. 기동 위치(새 cmux workspace 또는 지정 surface)와 방법은 호출자가 정한다 — 예: `flow-worktree` 는 `cmux new-workspace --cwd <worktree> --command claude` 또는 `cmux send` 로 `cd <worktree> && claude` 를 쓴다. 세션 상태줄에 토픽 pin 이 뜨면 dev-context 격리 확인.

## Operating Rule

worktree 프로비저닝 후 그 토픽의 `/flow-*` 는 **worktree-rooted 세션에서만** 실행한다. main hub 세션에서 그 토픽의 `/flow-plan`·`/flow-impl` 등을 돌리면 main dev-context 를 건드려 격리가 깨진다. main hub 는 `/flow-spec`·`/flow-plan`(스펙·계획 작성, 리뷰 루프, base 브랜치 확정 커밋) 까지 담당하고, 계획 확정 뒤 `/flow-impl` 부터는 worktree 세션이 소유한다.

## Procedure — Teardown

Before teardown, move anything worth keeping from the copied `.claude`, `.agents`, `AGENTS.md`, and `CLAUDE.md` to main, for example a new skill under `.claude/skills/learned/` or a permission added to `.claude/settings.local.json`. The copies are in the shared exclude file, so teardown deletes them with the worktree and does not list them.

worktree 제거 여부는 스크립트가 판정한다(호출자가 worktree 의 파일을 직접 보고 판정하지 않는다). 토픽 문서(`docs/topics/<topic>/`)는 git 이 추적하므로 토픽 브랜치 커밋에 남고, 메인으로 옮길 아카이브는 없다. `/flow-done` 은 worktree 세션에서 실행되어 worktree 의 `docs/_local/dev-context.json` 에서 토픽을 지우고 로컬 토픽 폴더(`docs/_local/topics/<topic>/`)를 지운다. 그래서 가드는 worktree `dev-context.json` 에 토픽이 남아 있는지 하나만 본다. `docs/_local` 은 gitignored 라 `git worktree remove` 가 `--force` 없이도 함께 지운다.

```bash
bash .claude/skills/wf-worktree-context/scripts/teardown.sh <topic>
# options: --main <path>          (main hub root; default: git rev-parse --show-toplevel)
#          --force                (remove even with uncommitted git changes; does NOT bypass the topic guard,
#                                  an undecidable judgment, the in-use check, or the pre-removal recheck)
#          --discard-unfinished   (bypass the topic guard only; removes a topic that is still in the worktree
#                                  dev-context and lists the discarded local topic folder files)
```

| 옵션 | 넘는 것 | 넘지 않는 것 |
|---|---|---|
| `--force` | git 의 미커밋 변경 거부(`git worktree remove --force`) | 토픽 가드(3), 판정 불가(4), 사용 중(6), 재검사 실패(7) |
| `--discard-unfinished` | 토픽 가드(3) — `/flow-done` 전 토픽도 제거하고 로컬 토픽 폴더 파일을 버린다 | 판정 불가(4), 사용 중(6), 재검사 실패(7), git 미커밋 변경 거부 |

위 표와 `--main` 밖의 옵션(아카이브 시절의 옵션 포함)은 사용법 오류(종료 코드 2)다.

스크립트는 다음 순서로 실행한다. 단계 1–6 은 판정만 하고 아무것도 바꾸지 않는다:

1. **worktree 존재** — `<repo>.worktrees/<topic>` 이 없으면 종료 코드 1.
2. **토픽 판정** — worktree 의 `docs/_local/dev-context.json` 이 심볼릭 링크가 아닌 일반 파일이어야 한다(상위 `docs`·`docs/_local` 도 링크가 아니어야 한다). `DEV_CONTEXT_PATH=<that-file> node <main>/.harness/scripts/dev-context.js read --topic=<topic> --field=phase` 가 종료 코드 3 과 stderr `read: topic '<topic>' not found` 면 **제거됨**, 종료 코드 0 이면 **남음**, 그 밖(파일 없음·링크·디렉토리·JSON 파싱 실패·node 없음 등)은 판정 불가다. `dev-context.js` 는 `topics` 가 없거나 객체가 아니면 빈 목록으로 읽으므로, 그 전에 파일을 직접 읽어 최상위 `topics` 가 일반 객체가 아니면 판정 불가로 둔다(손상된 상태 파일을 제거됨으로 보지 않는다).
3. **로컬 폴더 판정** — worktree 의 `docs/_local/topics/<topic>` 아래 일반 파일(`find -type f`, 숨김 포함)을 센다. 경로가 심볼릭 링크이거나 디렉토리가 아니거나, 상위(`docs`·`docs/_local`·`docs/_local/topics`)가 심볼릭 링크·디렉토리 아님·탐색 불가이거나, 탐색이 실패하면 판정 불가다. 폴더가 없으면 0개다. 토픽이 제거됐는데 파일이 남아 있으면(정상 `/flow-done` 에서는 생기지 않는 상태) 제거 직전에 stderr 에 `note: topic already removed but <N> local files remain …` 과 파일 목록을 쓰고 진행한다(결과 줄은 `discarded=0`). 2·3 중 하나라도 판정 불가면 사유를 stderr 에 쓰고 종료 코드 4 다.
4. **토픽 가드** — 토픽이 남아 있고 `--discard-unfinished` 가 없으면, 토픽 이름과 유실될 로컬 토픽 폴더 파일 목록, `/flow-done` 또는 `--discard-unfinished` 안내를 stderr 에 쓰고 종료 코드 3 이다. `--force` 는 이 가드를 넘지 않는다.
5. **사용 중 판정** — `lsof -n -P -d cwd -F pcn` 을 `LC_ALL=C` 로 실행해 작업 디렉토리(cwd)가 worktree 의 물리 경로(`pwd -P`)와 같거나 그 아래(`<path>/`)인 프로세스를 찾는다. `p`(pid)·`c`(명령)·`n`(경로) 줄만 읽고 다른 줄은 무시한다. lsof 는 C 로케일에서 출력할 수 없는 바이트를 `\xNN` 으로 쓰므로 기준 경로의 ASCII 밖 바이트도 같은 규칙으로 바꿔 비교한다. 접두 비교에 `/` 를 붙이므로 형제 경로 `<topic>2` 는 일치하지 않는다. 결과는 다음 표의 첫 일치 행이다.

   | lsof 실행 결과 | 판정 |
   |---|---|
   | 실행 불가 (lsof 없음, 물리 경로를 얻지 못함, 경로에 제어 문자나 백슬래시가 있어 비교 불가) | 판정 불가 |
   | 일치 1개 이상 (종료 코드 무관) | 사용 중 |
   | 종료 코드 0, 출력 있음, 일치 0 | 통과 |
   | 그 밖 (비-0 이거나 빈 출력), 일치 0 | 판정 불가 |

   사용 중이면 프로세스마다 stderr 에 `[in-use]` 줄을 쓰고 종료 코드 6, 판정 불가면 사유를 stderr 에 쓰고 종료 코드 4 다. 두 경우 모두 main 과 worktree 를 바꾸지 않았다. lsof 가 없는 환경에서는 teardown 이 이 단계에 이르면 항상 4 로 끝난다.
6. **사용 중 재검사** — 5 와 같은 판정을 `git worktree remove` 직전에 다시 한다. 사용 중이면 `[in-use]` 줄을, 판정 불가면 `[undecidable]` 줄 하나를 stderr 에 쓰고 worktree 를 남긴 채 종료 코드 7 이다. 이 시점까지 바뀐 것은 없다. 판정 불가여도 4 가 아니라 7 이다. 재검사는 판정과 제거 사이의 경쟁 구간을 좁힐 뿐 없애지 않는다.
7. **제거** — `git worktree remove`(`--force` 면 `--force`). 실패하면 종료 코드 1. 제거에 성공했고 토픽이 남아 있었으면(`--discard-unfinished` 로 넘긴 경우) `[discard]` 헤더 줄과 버린 로컬 토픽 폴더 파일 목록을 stdout 에 출력한다.

목록은 파일마다 bash `printf '  %q\n'` 형식 한 줄이다. 추적 토픽 문서는 토픽 브랜치 커밋에 남으므로 버리지 않는다. 브랜치 `feature/<topic>` 는 남으므로 필요 시 `git branch -D` 로 별도 삭제한다. main 의 `docs/_local` 은 바꾸지 않는다.

| 종료 코드 | 뜻 |
|---|---|
| 0 | 성공. stdout 마지막 줄이 `[result]` 줄이다 |
| 1 | worktree 없음, 또는 `git worktree remove` 실패(예: `--force` 없이 git 미커밋 변경) |
| 2 | 사용법 오류 (없앤 옵션·알 수 없는 옵션, 토픽 이름이 `^[A-Za-z0-9_-]+$` 밖이거나 `-` 로 시작하거나 `null` 이면 포함) |
| 3 | 토픽 가드 거부 — worktree `dev-context.json` 에 토픽이 남아 있다. main 과 worktree 를 바꾸지 않았다 |
| 4 | 판정 불가(토픽 판정·로컬 폴더 판정 불가, 또는 첫 사용 중 판정 불가). main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다 |
| 6 | 사용 중(첫 사용 중 판정). worktree 안에 작업 디렉토리를 둔 프로세스가 있다. main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다 |
| 7 | 제거 직전 재검사 실패(사용 중 또는 판정 불가). worktree 를 남겼고 바뀐 것은 없다. 어떤 플래그도 넘지 않는다. 같은 인자로 다시 실행해도 안전하다 |

사용 중(6·7)이면 프로세스마다 stderr 에 다음 한 줄을, 재검사가 판정 불가(7)면 stderr 에 다음 `[undecidable]` 줄 하나를 쓴다:

```text
[in-use] pid=<pid> cmd=<command>
[undecidable] <reason>
```

종료 코드 0 인 모든 실행의 stdout 마지막 줄:

```text
[result] topic=<removed|discarded> discarded=<N>
```

- `topic`: worktree `dev-context.json` 에 토픽이 없었으면 `removed`, `--discard-unfinished` 로 남은 토픽을 버렸으면 `discarded`.
- `discarded`: `topic=discarded` 일 때 버린 로컬 토픽 폴더 일반 파일 수. `topic=removed` 면 0.

## Notes

- 스크립트는 zsh/bash 양쪽에서 실행되게 POSIX 지향으로 작성됐다(연상 배열·mapfile 미사용).
- 매니페스트 조정은 순수 프로비저닝이라 하네스 코드 변경 0 이다.
- 실증 이력: 원 매니페스트(docs/_local 전체 symlink + `.harness` symlink)는 2블로커로 실패 → 위 표로 교정(2026-07-03, marketing-strategist). plan:confirmed 핸드오프 변형은 2026-07-06 실증. muhan 이식 후 tracked-자동판별·exclude-주입파생으로 일반화해 하네스 정본에 편입.
- 배포 특성: 하네스가 git-미추적(`.claude`·`.harness` 등)인 프로젝트에서는 이 스킬 파일도 로컬 전용이라 커밋/PR 대상이 아니다. tracked 로 두는 프로젝트에서는 반대로 포함된다 — 두 경우 모두 provision 이 자동 적응한다.
