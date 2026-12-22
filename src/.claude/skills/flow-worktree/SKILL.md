---
version: 20
name: flow-worktree
description: Manage a topic's isolated worktree lifecycle — provision + launch a worktree-rooted Claude session for a plan-confirmed topic whose docs are committed (start), or remove the worktree once the topic is removed from it (teardown). Delegates provisioning/teardown to wf-worktree-context; owns cmux launch, session close before removal, completion gate, and main dev-context reconciliation.
origin: harness
user-invocable: true
disable-model-invocation: true
---

# /flow-worktree

> **Platform**: macOS only — requires cmux and symlink support (Windows not supported).

지정한 토픽의 격리 worktree 생애주기를 관리한다 — **start**(프로비저닝 + worktree 세션 기동)와 **teardown**(토픽 제거 확인 + worktree 제거). 프로비저닝·제거 스크립트는 `wf-worktree-context` 에 위임하고, 이 스킬은 cmux 세션 기동·세션 종료·완료 게이트·브랜치 안전·main dev-context 정합화를 소유한다.

## Usage

```
/flow-worktree <topic>                        (start) 프로비저닝 + 호출 workspace 그룹의 새 workspace 에 세션 기동
/flow-worktree <topic> --surface <ref>        start — 기존 surface(예: surface:71)에 기동
/flow-worktree <topic> --base <branch>        start — worktree base 브랜치(토픽 기록 → --base → config.git.baseBranch 순서, 모두 없으면 정지)

/flow-worktree teardown <topic>               worktree 제거 + main dev-context 정합화 (worktree dev-context 에서 토픽이 제거됐을 때만)
/flow-worktree teardown <topic> --delete-branch   + 머지된 feature/<topic> 브랜치 삭제
/flow-worktree teardown <topic> --surface <ref>   + worktree 가 사용 중이면 지정한 세션 pane 을 제거 전에 닫음 (아니면 제거 뒤 닫음)
/flow-worktree teardown <topic> --workspace <ref> + worktree 가 사용 중이면 지정한 세션 workspace 를 제거 전에 닫음 (아니면 제거 뒤 닫음, 예: workspace:12)
/flow-worktree teardown <topic> --force           미커밋 변경이 있어도 제거 (토픽 가드·사용 중 판정은 넘지 않음)
/flow-worktree teardown <topic> --discard-unfinished   토픽이 worktree 에 남아 있어도 로컬 토픽 파일을 버리고 제거 (토픽 가드만 넘음)
```

첫 인자가 `teardown` 이면 Teardown 을, 아니면 Start 를 실행한다. `<topic>` 을 생략하면 `current_topic` 을 쓴다.

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-worktree/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-worktree/templates/messages.en.md` and `.harness/i18n/<lang>/common.md` for the chosen language and `.harness/i18n/en/common.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

## Start (기본)

### S1. 토픽 해석

`<topic>` 인자가 있으면 그것을, 없으면 `current_topic` 을 읽는다:

```bash
node .harness/scripts/dev-context.js read --field=current_topic
```

토픽 이름이 `^[a-zA-Z0-9_-]+$` 에 맞지 않으면 {{msg:common:INVALID_TOPIC_NAME}}을 출력하고 중단한다. 이름이 `-` 로 시작하거나 `null` 이면(`provision.sh` 가 거부하는 이름) 같은 메시지를 출력하고, 그 이유(옵션처럼 보이는 이름, 또는 상태 파일에 JSON null 로 저장되는 예약어)를 대화 언어로 덧붙인 뒤 중단한다.

### S2. Gate — 계획 확정 확인

토픽의 `phase:status` 를 읽는다:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

Apply the first matching row. `{phase}`·`{status}` in the message are the values read above:

| `phase:status` | Action |
|---|---|
| `spec:*` (any status, including `spec:confirmed`) | Print {{msg:PLAN_NOT_CONFIRMED}} and stop |
| `plan:ready`, `plan:reviewing` | Print {{msg:PLAN_NOT_CONFIRMED}} and stop |
| `plan:confirmed`, `impl:in-progress`, `review:in-progress`, `docs:generated`, `pr:created` | Go to S3 |
| Anything else (empty, unknown phase or status) | Print {{msg:PLAN_NOT_CONFIRMED}} and stop |

The topic's spec, plan, and decision record are committed to the base branch when the plan is confirmed; S3 checks that commit before creating a new worktree.

### S3. 프로비저닝 — wf-worktree-context 위임

Load `.claude/skills/wf-worktree-context/SKILL.md` and follow its Procedure — Provision Step 1(전제 확인)과 Step 3(검증). Step 2 의 실행은 아래 호출 한 번으로 대신한다 — `provision.sh` 를 두 번 실행하지 않는다.

`--base <branch>` 가 주어졌으면 실행 전에 값이 `^[A-Za-z0-9._/-]+$` 에 맞고 `-` 로 시작하지 않는지 확인한다. 맞지 않으면 실행하지 않고 중단하며, 그 이유를 대화 언어로 알린다.

`provision.sh` 를 한 번만 실행한다. `--base <branch>` 가 주어졌으면 같은 호출 끝에 `--base '<branch>'`(작은따옴표로 감싼 값)를 붙이고, 주어지지 않았으면 붙이지 않는다(그때 base 는 `wf-worktree-context` 의 base 순서로 스크립트가 정한다).

아래 블록을 Bash 호출 한 번으로 실행한다. 셸 변수는 다음 Bash 호출로 이어지지 않으므로 실행·로그 읽기·로그 삭제를 이 호출 안에서 끝낸다. 표준 출력과 표준 오류는 `mktemp` 로 만든 로그 파일 하나에 받고, 종료 코드는 따로 저장한다. 실행이나 검증이 실패하면 블록이 로그 전문을 출력한 뒤 지운다. Call Bash with `timeout: 600000`: package installs, a wait of up to 300 seconds for the harness Python environment lock, and the first Python download can exceed the default limit:

```bash
LOG="$(mktemp)"
if bash .claude/skills/wf-worktree-context/scripts/provision.sh <topic> >"$LOG" 2>&1; then RC=0; else RC=$?; fi
WT=$(LC_ALL=C sed -n 's/^\[wf-worktree-context\] provisioned: //p' "$LOG")
BASE=$(LC_ALL=C sed -n 's/^\[wf-worktree-context\] base=\([^ ]*\) branch=.*/\1/p' "$LOG")
PROBE=$(LC_ALL=C awk '/^=== isolation probe/{getline; print; exit}' "$LOG")
STATUS=$(LC_ALL=C awk '/^=== worktree git status/{f=1; next} f && /^$/{exit} f{print}' "$LOG")
if grep -qE "^topic documents of '.*' are not committed to |^topic-docs check failed to run " "$LOG"; then DOCS=uncommitted; else DOCS=""; fi
INSTALL_WARN=$(grep -E '^(\[7\] WARN |\[deploy-harness\] warning: runtime setup failed)' "$LOG" || true)
printf 'RC=%s\nWT=%s\nBASE=%s\nPROBE=%s\nDOCS=%s\n' "$RC" "$WT" "$BASE" "$PROBE" "$DOCS"
printf 'STATUS_BEGIN\n%s\nSTATUS_END\n' "$STATUS"
printf 'INSTALL_WARN_BEGIN\n%s\nINSTALL_WARN_END\n' "$INSTALL_WARN"
if [ "$RC" -ne 0 ] || [ "$PROBE" != "<topic>" ] || [ -n "$STATUS" ]; then
  printf '=== provision log ===\n'
  cat "$LOG"
fi
rm -f "$LOG"
```

블록이 로그에서 읽는 값. 두 줄 형식은 `provision.sh` 의 실제 출력이다:

- `WT`: `[wf-worktree-context] provisioned: <path>` 줄의 `<path>`
- `BASE`: `[wf-worktree-context] base=<value> branch=<branch>` 줄의 `<value>`
- `PROBE`(격리 확인 값): `=== isolation probe` 줄 바로 다음 줄
- `STATUS`(git status 출력): `=== worktree git status` 줄 다음부터 첫 빈 줄 앞까지
- `INSTALL_WARN`: every line that starts with `[7] WARN ` (skipped or failed installs, from step 7 of `provision.sh`) or with `[deploy-harness] warning: runtime setup failed` (failed harness Python environment setup during self-sync). Empty when there is none
- `DOCS`: `uncommitted` when the log has the commit-check stop line of `provision.sh` (`topic documents of '<topic>' are not committed to …` or `topic-docs check failed to run …`), otherwise empty. `provision.sh` exits `3` on these lines before creating a new worktree; it also exits `3` for other base or registration errors, which have neither line

출력된 값으로 판정한다. 첫 일치 행을 적용한다:

| 상태 | 동작 |
|---|---|
| `RC` 가 3 이고 `DOCS` 가 `uncommitted` (토픽 문서가 base 에 커밋되지 않았거나 커밋 확인을 실행하지 못함) | 블록이 출력한 로그를 그대로 보여 준 뒤 {{msg:DOCS_NOT_COMMITTED}}을 출력하고 중단한다 (`{topic}`은 토픽). worktree 는 만들어지지 않았다. S4 로 넘어가지 않는다 |
| `RC` 가 0 이 아님 (실행 실패) | 블록이 출력한 로그를 그대로 보여 주고 중단한다(로그는 블록이 지웠다). S4 로 넘어가지 않는다 |
| `RC` 가 0 이고, `PROBE` 가 `<topic>` 과 다르거나 `STATUS_BEGIN`·`STATUS_END` 사이가 비어 있지 않음 (검증 실패) | 블록이 출력한 로그를 그대로 보여 주고 S4 전에 중단한다(로그는 블록이 지웠다) |
| `RC` 가 0 이고, `PROBE` 가 `<topic>` 이며 `STATUS_BEGIN`·`STATUS_END` 사이가 비어 있음 (검증 통과) | S4 로 간다. 이후 단계의 `$WT` 와 S6 의 `BASE` 에는 블록이 출력한 값을 그대로 넣는다. `INSTALL_WARN_BEGIN`·`INSTALL_WARN_END` 사이 내용을 S6 에 넘긴다 |

검증 통과 조건(격리 확인 값이 대상 토픽, git status clean)은 `wf-worktree-context` Step 3 의 통과 조건과 같다.

### S4. 기동 대상 해석

cmux 환경 여부를 확인한다:

```bash
printf 'workspace=%s\nsurface=%s\n' "${CMUX_WORKSPACE_ID:-}" "${CMUX_SURFACE_ID:-}"
cmux ping
```

`cmux ping` 이 실패하거나 `CMUX_WORKSPACE_ID` 가 비어 있으면 **수동 폴백**(아래)을 출력하고 중단한다.

기동 방식을 정한다. 첫 일치 행을 적용한다:

| 조건 | 방식 |
|---|---|
| `--surface <ref>` 가 주어졌고 그 ref 가 caller surface(`CMUX_SURFACE_ID`)와 같음 | {{msg:SAME_SURFACE}}를 출력하고 중단한다(현재 에이전트 세션에 `claude` 를 보내면 세션이 중첩된다) |
| `--surface <ref>` 가 주어짐 | **surface 방식**: `TARGET` 은 그 ref 다. S5 에서 명령을 보낸다 |
| `--surface` 가 없음 | **workspace 방식**: 아래 블록으로 새 workspace 를 만든다. workspace 생성과 세션 기동이 이 블록 한 번에 끝난다 |

workspace 방식 블록 — 첫머리 `TOPIC`·`WT` 를 토픽과 S3 의 `WT` 값으로 채우고 Bash 호출 한 번으로 실행한다. caller workspace ref 를 `cmux identify` 로 얻고, 그 ref 를 멤버로 가진 workspace 그룹을 찾는다. 그룹이 있으면 그 그룹 안 caller 바로 뒤에, 없으면 그룹 밖에 새 workspace 를 만든다(focus 이동 없음). 새 workspace 는 이름이 토픽이고, 작업 디렉토리가 `WT` 이며, 첫 명령으로 `claude` 를 실행한다:

```bash
TOPIC="<topic>"
WT="<WT>"
CALLER="$(cmux --json identify 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).caller.workspace_ref;process.stdout.write(typeof r==="string"?r:"")}catch(e){}})')"
GROUP_INFO="$(CMUX_QUIET=1 cmux --json workspace-group list 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const c=process.argv[1];const g=c?(JSON.parse(s).groups||[]).find(g=>Array.isArray(g.member_workspace_refs)&&g.member_workspace_refs.includes(c)):null;if(g)process.stdout.write(g.ref+"\n"+String(g.name).replace(/\n/g," "))}catch(e){}})' "$CALLER")"
GROUP_REF="$(printf '%s\n' "$GROUP_INFO" | sed -n 1p)"
GROUP_NAME="$(printf '%s\n' "$GROUP_INFO" | sed -n 2p)"
set -- --name "$TOPIC" --cwd "$WT" --command claude --focus false
if [ -n "$GROUP_REF" ]; then set -- "$@" --group "$GROUP_REF" --group-placement afterCurrent --group-reference "$CALLER"; fi
if OUT="$(CMUX_QUIET=1 cmux new-workspace "$@" 2>&1)"; then RC=0; else RC=$?; fi
TARGET="$(printf '%s\n' "$OUT" | sed -n 's/^OK \(workspace:[0-9][0-9]*\)$/\1/p' | head -n 1)"
printf 'RC=%s\nCALLER=%s\nGROUP_REF=%s\nGROUP_NAME=%s\nTARGET=%s\n' "$RC" "$CALLER" "$GROUP_REF" "$GROUP_NAME" "$TARGET"
if [ "$RC" -ne 0 ] || [ -z "$TARGET" ]; then
  printf '=== cmux output ===\n%s\n' "$OUT"
fi
```

출력된 값으로 판정한다. 첫 일치 행을 적용한다:

| 상태 | 동작 |
|---|---|
| `RC` 가 0 이 아니거나 `TARGET` 이 비어 있음 | 블록이 출력한 cmux 출력을 그대로 보여 주고, **수동 폴백**(S6)을 출력한 뒤 중단한다 |
| 그 밖 | S5 를 건너뛰고 S6 으로 간다(세션은 `--command claude` 로 이미 기동됐다) |

`CALLER` 가 비거나(identify 실패) 그룹을 찾지 못하면 `GROUP_REF` 가 비고, 블록은 그룹 밖에 workspace 를 만든다.

### S5. 세션 기동 (surface 방식만)

surface 방식이면 대상 surface 에 worktree 진입 + Claude 기동 명령을 보낸다(focus 이동 없음):

```bash
cmux send --surface <TARGET> "cd $WT && claude
"
```

workspace 방식이면 이 단계를 실행하지 않는다.

### S6. 보고

{{msg:READY}}를 출력한다. `{wt}`는 worktree 경로(`WT`), `{topic}`은 토픽, `{branch}`는 S3 이 로그에서 읽은 `BASE`(이번 호출의 요청 base)다. 이미 있는 worktree 를 다시 프로비저닝한 호출이면 `{branch}`는 처음 만들 때 쓴 base 와 다를 수 있다. `{target}`은 방식에 따라 정한다:

- surface 방식: surface ref(`TARGET`) 그대로.
- workspace 방식이고 `GROUP_REF` 가 비어 있지 않음: {{msg:TARGET_WORKSPACE_IN_GROUP}} (`{workspace}`는 `TARGET`, `{group}`은 `GROUP_NAME`, `{group_ref}`는 `GROUP_REF`).
- workspace 방식이고 `GROUP_REF` 가 비어 있음: {{msg:TARGET_WORKSPACE_UNGROUPED}} (`{workspace}`는 `TARGET`).

workspace 방식이면 `READY` 뒤에 {{msg:TEARDOWN_WORKSPACE_HINT}}를 출력한다 (`{topic}`은 토픽, `{workspace}`는 `TARGET`).

**수동 폴백**(cmux 불가 또는 workspace 생성 실패 — provision 은 이미 성공): {{msg:READY_MANUAL}}을 출력한다 (`{wt}`는 worktree 경로). S4 에서 수동 폴백으로 중단할 때도 이어서 아래 설치 경고를 적용한다.

**설치 경고**: S3 이 넘긴 `INSTALL_WARN_BEGIN`·`INSTALL_WARN_END` 사이가 비어 있지 않으면, 이 단계의 마지막 출력(`READY` 뒤, workspace 방식이면 `TEARDOWN_WORKSPACE_HINT` 뒤, 수동 폴백이면 `READY_MANUAL` 뒤) 다음에 {{msg:INSTALL_WARNINGS}}를 한 번 출력하고, 이어서 그 사이의 줄을 순서대로 고치지 않고 그대로 보여 준다. 비어 있으면 아무것도 출력하지 않는다.

## Teardown 서브커맨드

worktree 작업이 끝났을 때(worktree 세션에서 `/flow-pr`·`/flow-done` 후) worktree 를 제거한다. main 으로 복사하는 파일은 없다:

- 추적 문서(토픽 문서 `docs/topics/<topic>/`·`docs/specs/*.md`)와 코드 → 브랜치에 커밋돼 있어 **PR 병합**으로 main 에 들어간다.
- 로컬 보고서(`docs/_local/topics/<topic>/`, git-ignored) → **버린다**. start 가 hub 의 로컬 폴더를 worktree 로 복사하므로 hub 와 worktree 두 곳에 있다. worktree 사본은 `/flow-done` 이 지우고(`--discard-unfinished` 로 `/flow-done` 전에 제거하면 teardown 이 버린 파일 목록을 보여 준다), hub 사본은 T6 이 결과 줄 `topic=removed` 일 때 hub 토픽의 `localDir` 를 확인한 뒤 지운다.
- `--discard-unfinished` 로 버린 토픽(결과 줄 `topic=discarded`)은 hub 의 토픽 등록·로컬 폴더와 기준 브랜치의 추적 문서 `docs/topics/<topic>/` 를 그대로 남긴다. T6 이 정리 방법을 안내한다.

제거 가드는 worktree `dev-context.json` 에서 토픽이 제거됐는지(`/flow-done` 완료) 하나다. 판정은 `teardown.sh` 가 한다.

### Teardown flow

Run the steps in this order. Each arrow is a fixed order; no step runs earlier or later than shown.

- T1 → T2 → T3 → T4 first run of `teardown.sh`, then branch on its exit code with the T4 state table:
  - `0` → T7 (post-removal session close, only when `--workspace` or `--surface` was given) → T5 → T6 → T8. T7 always runs before T5 and never after T6.
  - `6`, or `7` with a stderr `[in-use]` line → in-use branch (T4): close the given session with the session close procedure (TS), then run `teardown.sh` once more with the first run's arguments and judge that rerun with the same state table. A rerun exit `0` continues T5 → T6 → T8 (T7 is skipped). Every other rerun result stops.
  - `7` with only `[undecidable]` → report and stop without touching the session.
  - `3`, `1`, `2`, `4` → report and stop without touching the session.
- `teardown.sh` runs at most twice per teardown invocation (first run + one rerun). The session close procedure runs at most once per teardown invocation.
- Every stop in the in-use branch, every rerun stop, and the `[undecidable]`-only `7` stop end with exactly one change report (T4 change report).

Teardown 은 worktree 안에 작업 디렉토리를 둔 프로세스가 없을 때만 worktree 를 제거한다(`teardown.sh` 의 사용 중 판정). 지정한 세션은 TS 의 판정 표가 허용할 때만 닫고, 강제 종료는 surface 가 하나뿐이고 Claude 줄이 유휴 Claude 줄 하나뿐이며 바쁨 신호가 없는 workspace 에만 쓴다(유휴 정의는 TS 의 `list-status` 판독 규칙).

### T1. 실행 위치 가드 — main hub 에서만

Before running any block in this procedure, check the topic name with the S1 rule (`^[a-zA-Z0-9_-]+$`, not starting with `-`, not `null`). If it fails, output {{msg:common:INVALID_TOPIC_NAME}} and stop without running any block; the topic is substituted into the shell blocks below and into paths that `teardown.sh` deletes.

worktree 안에서 실행하면 자기가 앉은 디렉토리를 제거하려다 실패한다. 현재 git 루트가 worktree 면 중단한다:

```bash
TOP=$(git rev-parse --show-toplevel)
case "$TOP" in
  *.worktrees/*) echo "Running inside a worktree. Move to the main hub, then run teardown: cd \$(git rev-parse --git-common-dir)/.. "; exit 1 ;;
esac
MAIN="$TOP"
WT="$(dirname "$MAIN")/$(basename "$MAIN").worktrees/<topic>"
```

worktree 디렉토리(`$WT`)가 없으면 {{msg:WT_MISSING}}을 출력하고 중단한다 (`{wt}`는 `$WT`). 위 실행 코드의 영어 출력은 대화 언어로 옮겨 전달한다.

### T2. 완료 게이트 — 토픽 제거 확인

이 단계는 worktree 의 `dev-context.json` 을 직접 읽지 않고 판정하지도 않는다. 토픽 완료 여부(worktree `dev-context.json` 에서 토픽이 제거됐는지)는 T4 에서 실행하는 `teardown.sh` 가 판정하고, 그 종료 코드로 T4 의 상태 표가 진행·중단을 정한다(종료 코드 3 = 토픽이 worktree 에 아직 남아 있음). 사용자가 `--discard-unfinished` 를 줬어도 여기서 멈추지 않고 T3·T4 로 진행한다.

### T3. 브랜치 머지 확인

`feature/<topic>` 가 base 에 머지됐는지 확인한다. base 는 main 상태 파일을 대상으로 한 `resolve-base --topic=<topic>`(고정 없음)의 출력이다(토픽 기록 → `config.git.baseBranch`, 기본값 없음). remote 반영을 위해 먼저 fetch 한다:

이 블록은 T1 과 다른 Bash 호출에서 실행되므로 첫 줄에서 `MAIN` 을 다시 정한다:

```bash
MAIN="$(git rev-parse --show-toplevel)"
ERR="$(mktemp)"
if BASE="$(DEV_CONTEXT_PATH="$MAIN/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/dev-context.js" resolve-base --topic=<topic> 2>"$ERR")"; then RB_RC=0; else RB_RC=$?; fi
RB_MSG="$(head -n 1 "$ERR")"
rm -f "$ERR"
if [ "$RB_RC" -ne 0 ]; then
  if [ "$RB_MSG" = "resolve-base: base branch not configured" ]; then
    printf 'BASE_UNSET=1\n'
  else
    printf 'BASE_ERROR=%s (exit %s)\n' "$RB_MSG" "$RB_RC"
  fi
else
  git -C "$MAIN" fetch --quiet origin "$BASE" 2>/dev/null || true
  if git -C "$MAIN" merge-base --is-ancestor "feature/<topic>" "origin/$BASE" 2>/dev/null \
     || git -C "$MAIN" merge-base --is-ancestor "feature/<topic>" "$BASE" 2>/dev/null; then
    MERGED=1
  else
    MERGED=""
  fi
  printf 'BASE=%s\nMERGED=%s\n' "$BASE" "$MERGED"
fi
```

`resolve-base` 가 0 이 아닌 코드로 끝나면 git 명령은 실행되지 않는다. 출력에 따라 처리한다:
- `BASE_UNSET=` 줄: {{msg:BASE_NOT_CONFIGURED}}를 출력하고 T4 전에 중단한다.
- `BASE_ERROR=` 줄: 그 값(`resolve-base` 의 stderr 첫 줄과 종료 코드, 예: `topic not found`·규칙 위반)을 보여 주고 T4 전에 중단한다.
- 그 밖에는 출력의 `BASE`·`MERGED` 값을 이후 단계에 쓴다.

이 단계는 경고를 출력하지 않는다. 미머지(`MERGED` 비어 있음)여도 worktree 제거는 진행(브랜치가 커밋을 보존)하되 브랜치는 삭제하지 않는다. 미머지 경고는 T4 의 마지막 `teardown.sh` 실행이 종료 코드 0 으로 끝난 뒤 T5 처음에 출력한다 — T4 가 제거를 거부하는 실행에서 제거를 예고하는 경고가 먼저 나오지 않게 한다.

### T4. 제거 — wf-worktree-context 위임

Load `.claude/skills/wf-worktree-context/SKILL.md` and follow its Procedure — Teardown. The block below replaces running the script by hand.

Run the block once as the **first run**. Run it a second time only as the **rerun** defined in the in-use branch below. No other path runs `teardown.sh`; it runs at most twice per teardown invocation.

플래그 전달은 1:1 이다:

- 사용자 `--force` → 스크립트 `--force` 만. 토픽 가드·판정 불가·사용 중 판정·제거 직전 재검사는 넘지 않는다.
- 사용자 `--discard-unfinished` → 스크립트 `--discard-unfinished` 만.
- worktree 에 미커밋 변경이 있으면 첫 실행에서 블록이 스크립트에 `--force` 만 자동으로 붙인다(기존 동작). `--force` 는 가드를 넘지 않으므로 안전하다. 자동 부착은 `--discard-unfinished` 를 붙이지 않는다.

Fill the variables at the top of the block:

- First run: `RERUN` is empty. `TOPIC` is the topic, `WT` is `$WT` from T1, and `USER_FORCE`·`USER_DISCARD` are `1` when the user gave `--force`·`--discard-unfinished`, otherwise empty. Leave `ARG_FORCE`·`ARG_DISCARD` empty; the block computes them, including the automatic `--force` from `git status`.
- Rerun: `RERUN` is `1`. Fill `TOPIC` and `WT` as in the first run, and copy `ARG_FORCE`·`ARG_DISCARD` exactly from the first run's printed `ARG_FORCE=`·`ARG_DISCARD=` lines. With `RERUN=1` the block skips the argument computation and the `git status` check, so the rerun uses the first run's arguments, including an automatically attached `--force`.

The block captures the script's stdout and stderr in two `mktemp` files, prints `exit=<N>` and the arguments it used, prints both outputs with separator lines, and removes the temporary files:

```bash
TEARDOWN_SH=".claude/skills/wf-worktree-context/scripts/teardown.sh"
TOPIC="<topic>"
WT="<WT>"
RERUN=""
USER_FORCE=""
USER_DISCARD=""
ARG_FORCE=""
ARG_DISCARD=""
if [ -z "$RERUN" ]; then
  ARG_FORCE="$USER_FORCE"
  if [ -n "$(git -C "$WT" status --porcelain 2>/dev/null)" ]; then ARG_FORCE=1; fi
  ARG_DISCARD="$USER_DISCARD"
fi
set -- "$TOPIC"
if [ -n "$ARG_FORCE" ]; then set -- "$@" --force; fi
if [ -n "$ARG_DISCARD" ]; then set -- "$@" --discard-unfinished; fi
OUT="$(mktemp)"
ERR="$(mktemp)"
if bash "$TEARDOWN_SH" "$@" >"$OUT" 2>"$ERR"; then RC=0; else RC=$?; fi
printf 'exit=%s\n' "$RC"
printf 'ARG_FORCE=%s\nARG_DISCARD=%s\n' "$ARG_FORCE" "$ARG_DISCARD"
printf '=== teardown stdout ===\n'
cat "$OUT"
printf '=== teardown stderr ===\n'
cat "$ERR"
rm -f "$OUT" "$ERR"
```

**Run record.** After each run (first run and rerun), record from the block output: the exit code (`exit=`); the last stdout line when it starts with `[result]` (stdout is the text between `=== teardown stdout ===` and `=== teardown stderr ===`); every stderr `[in-use] pid=<pid> cmd=<command>` line and every `[undecidable] <reason>` line (stderr is the text after `=== teardown stderr ===`); and, for an exit `0` run, the full stdout including the `[discard]` line and the file list lines under it. Keep the records of both runs until T8; the change report and T8 read them.

Judge each run by its `exit=` value and its stderr lines. Apply the first matching row. The first-run column applies to the first run; the rerun column applies to the rerun:

| Row | Run result | First run | Rerun |
|---|---|---|---|
| 1 | `3` (the topic is not removed from the worktree yet) | Print {{msg:NOT_DONE_YET}}, then the script stderr from the block (topic name, local topic folder file list) as-is. Stop; do not run T5·T6·T7·T8 | Print {{msg:NOT_DONE_YET}} and the script stderr as-is, then the change report once. Stop |
| 2 | `6`, or `7` with at least one stderr `[in-use]` line | In-use branch (below) | Print {{msg:RERUN_STILL_IN_USE}}, then the rerun's stderr `[in-use]` lines as-is, then the change report. Stop |
| 3 | `7` with no stderr `[in-use]` line (only `[undecidable]`) | Do not close any session. Print {{msg:RECHECK_UNDECIDABLE}}, then the change report. Stop | Do not close any other session. Print {{msg:RERUN_RECHECK_UNDECIDABLE}}, then the change report. Stop |
| 4 | Any other non-zero (`1`·`2`·`4`) | Show the script output from the block as-is. Stop; do not run T5·T6·T7·T8 | Show the script output from the block as-is, then the change report. Stop |
| 5 | `0` | Go to T7, then T5 → T6 → T8. The script stdout is used in T8 | Go to T5 → T6 → T8 (skip T7). The rerun's stdout is used in T8 |

In row 3, `{reason}` is the text after `[undecidable] ` on the stderr line of the judged run. In {{msg:RERUN_RECHECK_UNDECIDABLE}}, `{session_state}` is the in-use branch's procedure result: `closed` → {{msg:SESSION_CLOSED}}, `already_closed` → {{msg:SESSION_ALREADY_CLOSED}}, with `{session}` the ref given to the procedure. "Stop" in every row means: do not run T5, T6, T7, or T8, do not run the session close procedure, and do not run `teardown.sh` again. The rerun column never starts the session close procedure or another `teardown.sh` run.

**In-use branch** (row 2, first run only). Apply the first matching row:

| Condition | Action |
|---|---|
| `--workspace <ref>` was given (with or without `--surface`) | Run the workspace close procedure (TS) with that ref. `--surface` is ignored |
| Only `--surface <ref>` was given | Run the surface close procedure (TS) with that ref |
| Neither was given | Run the tty lookup (below). Do not close any session. Then print the change report and stop |

Then act on the procedure's `RESULT`:

| `RESULT` | Action |
|---|---|
| `closed` or `already_closed` | Keep the result for T8 (`{session_state}`). Run the T4 block once more as the rerun (`RERUN=1`, the first run's `ARG_*` values). Judge the rerun with the state table's rerun column |
| `stopped` or `undecidable` | Print {{msg:SESSION_CLOSE_STOPPED}}, then the change report. Stop (no rerun, no T5·T6·T7·T8) |

In {{msg:SESSION_CLOSE_STOPPED}}, `{session}` is the ref given to the procedure and `{reason}` is the reason message for the procedure's `REASON` (TS, reason map).

**tty lookup** (in-use branch without a session ref). Collect the pids from the first run's stderr `[in-use] pid=<pid> cmd=<command>` lines. Drop every pid that does not match `^[0-9]+$` before writing anything into the block; a dropped pid is never put in the block and is reported in step 2 with {{msg:TTY_PROCESS}}. When there is no `[in-use]` line, skip the block and print only {{msg:IN_USE_NO_SESSION}} and the change report. When `[in-use]` lines exist but no pid remains after dropping, skip the block and report as in the `CMUX=unavailable` case below. Otherwise write each remaining pid as a separate word after `for PID in` and run the block once:

```bash
CALLER="$(cmux --json identify 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).caller.workspace_ref;process.stdout.write(typeof r==="string"?r:"")}catch(e){}})')"
printf 'CALLER=%s\n' "$CALLER"
TTY_JS='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let j=null;try{j=JSON.parse(s)}catch(e){}if(j===null||typeof j!=="object"){process.stdout.write("CMUX=unavailable\n");return}const surf=[];let nws=0;const walk=(o,w)=>{if(Array.isArray(o)){o.forEach(x=>walk(x,w));return}if(!o||typeof o!=="object")return;let c=w;const r=typeof o.ref==="string"?o.ref:"";if(/^workspace:[0-9]+$/.test(r)){nws++;c={ref:r,name:String(o.title??o.name??"").replace(/\s+/g," ")}}else if(/^surface:[0-9]+$/.test(r)&&w&&typeof o.tty==="string"){surf.push({ws:w,ref:r,tty:o.tty.replace(/^\/dev\//,"")})}for(const k of Object.keys(o)){if(o[k]&&typeof o[k]==="object")walk(o[k],c)}};walk(j,null);if(nws===0){process.stdout.write("CMUX=unavailable\n");return}process.stdout.write("CMUX=ok\n");for(const a of process.argv.slice(1)){const i=a.indexOf(":");const pid=a.slice(0,i);const tty=a.slice(i+1).replace(/^\/dev\//,"");const m=(tty&&tty!=="??")?surf.find(x=>x.tty===tty):null;process.stdout.write(m?"MATCH pid="+pid+" workspace="+m.ws.ref+" surface="+m.ref+" name="+m.ws.name+"\n":"OUTSIDE pid="+pid+" tty="+(tty||"none")+"\n")}})'
set --
for PID in <pids>; do
  TTY="$(ps -o tty= -p "$PID" 2>/dev/null | tr -d ' ')"
  set -- "$@" "$PID:$TTY"
done
if TREE="$(cmux --json tree --all 2>/dev/null)"; then :; else TREE=""; fi
printf '%s' "$TREE" | node -e "$TTY_JS" "$@"
```

Report from the block output, in this order:

1. Print {{msg:IN_USE_NO_SESSION}}.
2. When the output has `CMUX=ok`: for each `MATCH` line print {{msg:TTY_MATCH}}, and for each `OUTSIDE` line print {{msg:TTY_OUTSIDE}}, one line per process in pid order. When the output has `CMUX=unavailable` (or no `CMUX=` line), or the block was skipped because no pid remained: print {{msg:TTY_PROCESS}} for each `[in-use]` line instead. In every case, print {{msg:TTY_PROCESS}} for each `[in-use]` line whose pid was dropped.
3. For each distinct `workspace=` value among the `MATCH` lines: when it equals the block's `CALLER=` value (the workspace running this teardown), print {{msg:TTY_CALLER_WORKSPACE}} once and no rerun hint for it; otherwise print {{msg:TTY_RERUN_HINT}} once. When `CALLER=` is empty, no value equals it.
4. Print the change report. Stop. Do not close any session, including a matched one.

Values: `{pid}` is the pid, `{command}` is the `cmd=` value of that pid's `[in-use]` line, `{workspace}`·`{surface}`·`{name}` are the `workspace=`·`surface=`·`name=` values of the `MATCH` line, `{topic}` is the topic, and `{options}` is the user's other teardown flags (`--delete-branch`, `--force`, `--discard-unfinished`), each preceded by one space, or empty.

**Change report.** Print it exactly once, after the stop reason (after the script output when the row shows it). Use the records of every run so far and apply the first matching row:

| Runs so far | Message |
|---|---|
| The last run exited `1` (`git worktree remove` failed and may have removed part of the worktree) | {{msg:CHANGE_UNCONFIRMED}} |
| Otherwise (every run exited `6`·`7`, or `6`·`7` followed by `2`·`3`·`4`·`6`·`7`) | {{msg:CHANGE_NONE}} |

A run that stops before removal changes nothing: exits `2`·`3`·`4`·`6`·`7` leave main and the worktree unchanged. Only a `1` run can have changed the worktree.

`teardown.sh` 의 판정 순서(worktree 존재 → 토픽 판정 → 로컬 폴더 판정 → 토픽 가드 → 사용 중 판정 → 제거 직전 재검사 → 제거)와 종료 코드의 뜻은 `wf-worktree-context` 소유다. Exit codes: `0` success; `1` worktree missing or `git worktree remove` failure; `2` usage error (any option other than `--main`, `--force`, `--discard-unfinished`); `3` the topic is still in the worktree `dev-context.json`; `4` undecidable; `6` in use; `7` pre-removal recheck failed. `2`·`3`·`4`·`6`·`7` left main and the worktree unchanged. After `7` the worktree is kept, and running the same arguments again is safe. On stderr, `teardown.sh` may print `note: topic already removed but <N> local files remain …` with a file list and still continue; show it with the script output.

### T7. Post-removal session close (after T4, before T5)

This step sits between T4 and T5 and runs only on this path: the first `teardown.sh` run exited `0`. The order on that path is fixed: `teardown.sh` exit `0` → T7 → T5 → T6 → T8. T7 does not run after T6, and it does not run when T4 reached `0` on the rerun (the in-use branch already handled the session).

Apply the first matching row:

| Condition | Action | `{session_state}` for T8 |
|---|---|---|
| `--workspace <ref>` was given (with or without `--surface`) | Run the workspace close procedure (TS) with that ref once | From the result (below) |
| Only `--surface <ref>` was given | Run the surface close procedure (TS) with that ref once | From the result (below) |
| Neither was given | Close nothing (a session is not looked up by name, even when a workspace is named after the topic) | {{msg:SESSION_NOT_SPECIFIED}} |

Result mapping: `closed` → {{msg:SESSION_CLOSED}}; `already_closed` → {{msg:SESSION_ALREADY_CLOSED}}; `stopped` or `undecidable` → {{msg:SESSION_NOT_CLOSED}}, where `{reason}` is the reason message for the procedure's `REASON` (TS, reason map). In all three, `{session}` is the ref given to the procedure.

Every result, including `stopped` and `undecidable`, continues to T5 and T6. T7 never stops the teardown: the worktree is already removed, and `teardown.sh` confirmed no process had its working directory inside it.

### T5. 브랜치 삭제 (선택)

T3 에서 미머지(`MERGED` 비어 있음)였으면 먼저 {{msg:NOT_MERGED_WARN}}으로 경고한다 (`{topic}`은 토픽, `{base}`는 T3 의 `BASE` 값).

`--delete-branch` 이고 T3 에서 머지 확인됐으면 안전 삭제(`-d`, 미머지면 자동 거부):

```bash
git -C "$MAIN" branch -d "feature/<topic>"
```

`--delete-branch` 인데 미머지면 삭제하지 않고 안내한다(강제 삭제는 하지 않는다).

### T6. main dev-context 정합화

The worktree's `/flow-done` removes the topic only from the worktree `dev-context.json` and deletes only the worktree copy of the local folder. The main hub keeps the topic at its provisioning state (for example `plan:confirmed`) and keeps its own copy of `docs/_local/topics/<topic>/`, which start copied into the worktree. This step reconciles the hub from the hub root (`$MAIN`, the current directory after T1).

Read the last line of the successful run's script stdout, as T8 does (the last `teardown.sh` run of T4 that exited `0`). A valid result line matches `^\[result\] topic=(removed|discarded) discarded=[0-9]+$`. Apply the first matching row; the table is exhaustive:

| Result line | Action | `{context_state}` for T8 |
|---|---|---|
| Valid, `topic=removed` | Run the removal sequence below | From the removal sequence |
| Valid, `topic=discarded` | Do not remove the hub topic and do not delete anything. Print {{msg:DISCARDED_TOPIC_KEPT}} | {{msg:CONTEXT_KEPT_DISCARDED}} |
| Not a valid result line | Do not remove the hub topic and do not delete anything | {{msg:CONTEXT_SKIPPED_NO_RESULT}} |

In {{msg:DISCARDED_TOPIC_KEPT}}, `{topic}` is the topic and `{base}` is the `BASE` value from T3.

**Removal sequence** (`topic=removed` only). Run the steps in order:

1. Check whether the hub still has the topic:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
   ```
   A non-zero exit means the hub has no such topic: do not delete anything, set `{context_state}` to {{msg:CONTEXT_NOT_APPLICABLE}}, and end T6.
2. Read the hub topic's local folder:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir
   ```
   Compare the output (trailing newline removed) with the expected value `docs/_local/topics/<topic>`:
   - Exactly equal: when the folder exists, remove it with `rm -rf -- 'docs/_local/topics/<topic>'` and print {{msg:HUB_LOCAL_DIR_REMOVED}}; when it does not exist, skip the removal and print nothing. When `rm` exits non-zero, print {{msg:common:COMMAND_FAILED}} (`{command}` is the `rm` command, `{error}` is its stderr), do not remove the hub topic, set `{context_state}` to {{msg:CONTEXT_FAILED}}, and end T6.
   - Empty, a non-zero exit, or any other value: do not delete anything. Print {{msg:HUB_LOCAL_DIR_UNEXPECTED}} (`{local_dir}` is the output, or `-` when it is empty or the read failed) and continue to step 3.

   `{local_dir}` in {{msg:HUB_LOCAL_DIR_REMOVED}} and `{expected}` in {{msg:HUB_LOCAL_DIR_UNEXPECTED}} are `docs/_local/topics/<topic>`.
3. Remove the hub topic:
   ```bash
   node .harness/scripts/dev-context.js remove-topic --topic=<topic>
   ```
   Exit `0` → set `{context_state}` to {{msg:CONTEXT_REMOVED}}. Non-zero → print {{msg:common:COMMAND_FAILED}} (`{command}` is the `remove-topic` command, `{error}` is its stderr) and set `{context_state}` to {{msg:CONTEXT_FAILED}}.

T6 never stops the teardown: every row and step continues to T8.

### T8. 보고

This step runs only when the last `teardown.sh` run of T4 exited `0` (the first run, or the rerun of the in-use branch). That run is the **successful run**. Read the last line of the successful run's script stdout (between `=== teardown stdout ===` and `=== teardown stderr ===`). A valid result line matches the regex `^\[result\] topic=(removed|discarded) discarded=[0-9]+$`. Apply the first matching row:

| 마지막 줄 | 동작 |
|---|---|
| 유효한 결과 줄 | {{msg:TEARDOWN_DONE}}을 출력하고 아래 값을 채운다 |
| 결과 줄이 아니거나 정규식에 맞지 않음 | {{msg:TEARDOWN_DONE}}을 출력하지 않고 값을 추정하지 않는다. 스크립트 표준 출력을 그대로 보여 준 뒤, T3·T5·T6 결과를 아래 `{merge_state}`·`{branch_state}`·`{context_state}` 값 메시지로 알리고, 세션 결과를 아래 `{session_state}` 값 메시지로 한 줄 따로 알린다 |

In the second row, "script stdout" is the successful run's stdout, and the session result line is the `{session_state}` value message chosen by the path rule below ({{msg:SESSION_CLOSED}}, {{msg:SESSION_ALREADY_CLOSED}}, {{msg:SESSION_NOT_SPECIFIED}}, or {{msg:SESSION_NOT_CLOSED}}), printed on its own line after the `{context_state}` message. Do not fill `{topic_state}`·`{discard_state}` from flags or other lines, and do not print {{msg:TEARDOWN_DONE}} with guessed values.

`TEARDOWN_DONE` 의 값:

- `{topic}`: 호출 대상 토픽.
- `{wt}`: T1 에서 정한 `$WT`.
- `{merge_state}`: T3 결과에 따라 {{msg:MERGE_MERGED}} 또는 {{msg:MERGE_NOT_MERGED}}.
- `{branch_state}`: T5 결과에 따라 {{msg:BRANCH_DELETED}} 또는 {{msg:BRANCH_KEPT}}.
- `{context_state}`: the value T6 set ({{msg:CONTEXT_REMOVED}}, {{msg:CONTEXT_NOT_APPLICABLE}}, {{msg:CONTEXT_KEPT_DISCARDED}}, {{msg:CONTEXT_SKIPPED_NO_RESULT}}, or {{msg:CONTEXT_FAILED}}).
- `{topic_state}`: the successful run's result line `topic` value: `removed` → {{msg:TOPIC_REMOVED}}, `discarded` → {{msg:TOPIC_DISCARDED}}.
- `{discard_state}`: the successful run's result line `discarded` value as an integer: 0 → {{msg:DISCARD_NONE}}, 1 or more → {{msg:DISCARD_COUNT}} (`{count}` is that integer).
- `{session_state}`: the session result, by path:
  - First run exited `0`: the value T7 set ({{msg:SESSION_CLOSED}}, {{msg:SESSION_ALREADY_CLOSED}}, {{msg:SESSION_NOT_SPECIFIED}}, or {{msg:SESSION_NOT_CLOSED}}).
  - Rerun exited `0`: from the in-use branch's procedure result, `closed` → {{msg:SESSION_CLOSED}}, `already_closed` → {{msg:SESSION_ALREADY_CLOSED}}, with `{session}` the ref given to the procedure. {{msg:SESSION_NOT_CLOSED}} does not occur on this path.

`discarded` 가 1 이상이면 `TEARDOWN_DONE` 뒤에 성공 실행의 스크립트 표준 출력의 `[discard]` 줄과 그 아래 파일 목록 줄을 그대로 보여 준다(버린 파일을 사용자가 확인할 수 있게). 성공 실행의 표준 오류에 `note: topic already removed but` 로 시작하는 줄이 있으면 그 표준 오류를 그대로 이어서 보여 준다.

결과 줄은 `{topic_state}`·`{discard_state}` 만 정한다. 이 두 값을 플래그(`--discard-unfinished` 등)나 가정으로 정하지 않는다.

### TS. Session close procedure (used by T4 and T7)

The procedure closes one given session and returns `RESULT=<closed|already_closed|stopped|undecidable>` and `REASON=<code>`. Each procedure is one Bash call; run the block once per procedure call and read `RESULT=`, `REASON=`, and `ACTION=` from its output.

Results:

- `closed`: the close command ran and the lookup no longer lists the ref.
- `already_closed`: the lookup did not list the ref before any close command ran.
- `stopped`: the procedure did not close the session, or the session is still listed after the close command.
- `undecidable`: a cmux query failed; treated like `stopped` (T4 stops, T7 reports it as not closed).

**cmux lookup classification.** The lookup is `cmux --json tree --all`, the full list of every window's workspaces and surfaces. Classify each lookup, `list-status`, and `identify` result:

| Class | Condition |
|---|---|
| success | Exit code `0` and the output (parsed as JSON for `--json`) is readable. For the lookup: the target ref is in the list |
| absent | The lookup succeeded and no workspace in the list is (for a surface: contains a surface with) the target ref |
| undecidable | Anything else: non-zero exit, parse failure, no workspace in the parsed list, cmux missing, caller not identified |

"Already closed" comes only from the `absent` class of a successful lookup. Do not judge it from the exit code or error text of `close-workspace`, `close-surface`, or `tree` (cmux returns exit `1` both for a refused close and for a missing ref).

**`list-status` lines.** A line starting with `claude_code=` is a Claude line. Its value is the text after `claude_code=` up to the first ` icon=` (or the end of the line) and may contain spaces (`Needs input`, `대기 중`). A Claude line is idle when its value is exactly `Idle` or the line has the token `icon=pause.circle.fill`: cmux 0.65.2 shows an idle Claude that finished a long response as a localized value with the same icon (`claude_code=대기 중 icon=pause.circle.fill`), while working, waiting, and input-needed states use other icons (`bolt.fill`, `hourglass`, `bell.fill`). Any other Claude line is busy. A line starting with `program_status=claude-code` is an input-request signal only when `list-status` has no `claude_code=` line at all (cmux 0.65.2 shows the folder-trust prompt this way); when a `claude_code=` line exists, `program_status` lines are general progress lines (an idle Claude that finished work keeps a "done" progress line) and are not used — a pending permission prompt shows `claude_code=Needs input`. Other metadata (`color=`, `work=`, `priority=`) is not used. A busy Claude line and an input-request signal are busy signals; any busy signal wins over idle Claude lines.

**Force close and its scope.** `--force` is used only by the workspace procedure, only when the lookup shows exactly one surface in that workspace, the Claude lines of `list-status` are exactly one idle Claude line, and there is no busy signal. Force close ends the idle Claude session on that surface together with the child processes it started (background shells, dev servers, MCP servers); a removed worktree would break them anyway. It never runs when another surface exists, when Claude is working or waiting for input, or for a non-Claude foreground command — those are protected.

**Workspace close procedure** (`--workspace <ref>`). Before filling the block, check in the conversation that the ref matches `^workspace:[0-9]+$`; when it does not, do not run the block and take `RESULT=stopped REASON=invalid_ref`. Otherwise set `WS` to the ref and run the block once. Pre-checks in order: format (`stopped`, `invalid_ref`), cmux present (`undecidable`, `cmux_unavailable`), caller workspace from `cmux --json identify` (`undecidable`, `identify_failed` when it cannot be read), target equals caller (`stopped`, `caller`). Then the first matching row:

| Row | Condition | Action | Result |
|---|---|---|---|
| 1 | Lookup is absent | — | `already_closed` (`absent`) |
| 2 | Lookup is undecidable | — | `undecidable` (`tree_failed`) |
| 3 | `list-status --workspace <ref>` is undecidable (non-zero exit) | — | `undecidable` (`status_failed`) |
| 4 | `list-status` has a busy signal (a busy Claude line, or a `program_status=claude-code` line when there is no `claude_code=` line), even alongside an `Idle` line | Do not close | `stopped` (`claude_busy`) |
| 5 | The lookup shows one surface in that workspace and the Claude lines are exactly one idle Claude line | `close-workspace --force`, then lookup | absent → `closed`; still listed → `stopped` (`blocked`); lookup undecidable → `undecidable` (`tree_failed`) |
| 6 | Otherwise (no Claude signal, or two or more surfaces) | `close-workspace` without `--force`, then lookup | absent → `closed`; still listed → `stopped` (`blocked`, a running process refused the close); lookup undecidable → `undecidable` (`tree_failed`) |

```bash
WS="<ref>"
TREE_JS='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let j;try{j=JSON.parse(s)}catch(e){return}const t=process.argv[1];const ws=new Map();const walk=(o,cur)=>{if(Array.isArray(o)){o.forEach(x=>walk(x,cur));return}if(!o||typeof o!=="object")return;let c=cur;const r=typeof o.ref==="string"?o.ref:"";if(/^workspace:[0-9]+$/.test(r)){c=ws.get(r)||{ref:r,surfaces:new Set()};ws.set(r,c)}else if(/^surface:[0-9]+$/.test(r)&&cur){cur.surfaces.add(r)}for(const k of Object.keys(o)){if(o[k]&&typeof o[k]==="object")walk(o[k],c)}};walk(j,null);if(!ws.size)return;const hit=[...ws.values()].find(w=>w.ref===t||w.surfaces.has(t));process.stdout.write(hit?"found "+hit.ref+" "+hit.surfaces.size:"absent")})'
lookup() {
  TREE_OUT="$(cmux --json tree --all 2>/dev/null)" || return 0
  printf '%s' "$TREE_OUT" | node -e "$TREE_JS" "${1}"
}
# cmux shows a close in the list after a short delay: while the ref is still listed, look again (10 tries, 0.5 s apart).
lookup_after_close() {
  n=0
  while :; do
    out="$(lookup "${1}")"
    case "$out" in "found "*) ;; *) printf '%s' "$out"; return 0 ;; esac
    n=$((n + 1))
    if [ "$n" -ge 10 ]; then printf '%s' "$out"; return 0; fi
    sleep 0.5
  done
}
result() { printf 'RESULT=%s\nREASON=%s\nACTION=%s\n' "${1}" "${2}" "${3:-none}"; }
case "$WS" in
  workspace:*[!0-9]*|workspace:) result stopped invalid_ref; exit 0 ;;
  workspace:*) ;;
  *) result stopped invalid_ref; exit 0 ;;
esac
if ! command -v cmux >/dev/null 2>&1; then result undecidable cmux_unavailable; exit 0; fi
CALLER="$(cmux --json identify 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).caller.workspace_ref;process.stdout.write(typeof r==="string"?r:"")}catch(e){}})')"
if [ -z "$CALLER" ]; then result undecidable identify_failed; exit 0; fi
if [ "$CALLER" = "$WS" ]; then result stopped caller; exit 0; fi
L="$(lookup "$WS")"
case "$L" in
  absent) result already_closed absent; exit 0 ;;
  "found "*) NSURF="${L##* }" ;;
  *) result undecidable tree_failed; exit 0 ;;
esac
if ! STATUS="$(cmux list-status --workspace "$WS" 2>/dev/null)"; then result undecidable status_failed; exit 0; fi
COUNTS="$(printf '%s\n' "$STATUS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let i=0,b=0,p=0;for(const l of s.split("\n")){if(l.startsWith("claude_code=")){let v=l.slice(12);const k=v.indexOf(" icon=");if(k>=0)v=v.slice(0,k);if(v==="Idle"||(l+" ").includes(" icon=pause.circle.fill "))i++;else b++;continue}if(l.startsWith("program_status=claude-code"))p++}if(i+b===0)b+=p;process.stdout.write(i+" "+b)})')"
IDLE="${COUNTS% *}"
BUSY="${COUNTS#* }"
printf 'SURFACES=%s\nIDLE=%s\nBUSY=%s\n' "$NSURF" "$IDLE" "$BUSY"
if [ "$BUSY" -gt 0 ]; then result stopped claude_busy; exit 0; fi
if [ "$NSURF" = "1" ] && [ "$IDLE" = "1" ]; then
  ACTION=close_force
  CMUX_QUIET=1 cmux close-workspace --workspace "$WS" --force >/dev/null 2>&1 || true
else
  ACTION=close
  CMUX_QUIET=1 cmux close-workspace --workspace "$WS" >/dev/null 2>&1 || true
fi
L="$(lookup_after_close "$WS")"
case "$L" in
  absent) result closed closed "$ACTION" ;;
  "found "*) result stopped blocked "$ACTION" ;;
  *) result undecidable tree_failed "$ACTION" ;;
esac
```

**Surface close procedure** (`--surface <ref>`). The surface procedure never uses `--force`: `list-status` is per workspace, so it cannot show that one surface is idle. Before filling the block, check in the conversation that the ref matches `^surface:[0-9]+$`; when it does not, do not run the block and take `RESULT=stopped REASON=invalid_ref`. Otherwise set `SF` to the ref and run the block once. Pre-checks in order: format (`stopped`, `invalid_ref`), cmux present (`undecidable`, `cmux_unavailable`), caller surface from `cmux --json identify` (`caller.surface_ref`, a `surface:<N>` ref; `undecidable`, `identify_failed` when it cannot be read), target equals caller (`stopped`, `caller`). Do not compare with `CMUX_SURFACE_ID`: it holds a UUID, not a `surface:<N>` ref. Then the first matching row:

| Row | Condition | Action | Result |
|---|---|---|---|
| 1 | Lookup is absent | — | `already_closed` (`absent`) |
| 2 | Lookup is undecidable | — | `undecidable` (`tree_failed`) |
| 3 | Otherwise | `close-surface --workspace <the workspace that contains the surface> --surface <ref>` without `--force`, then lookup | absent → `closed`; still listed → `stopped` (`last_surface` when that workspace had one surface, otherwise `blocked`); lookup undecidable → `undecidable` (`tree_failed`) |

```bash
SF="<ref>"
TREE_JS='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let j;try{j=JSON.parse(s)}catch(e){return}const t=process.argv[1];const ws=new Map();const walk=(o,cur)=>{if(Array.isArray(o)){o.forEach(x=>walk(x,cur));return}if(!o||typeof o!=="object")return;let c=cur;const r=typeof o.ref==="string"?o.ref:"";if(/^workspace:[0-9]+$/.test(r)){c=ws.get(r)||{ref:r,surfaces:new Set()};ws.set(r,c)}else if(/^surface:[0-9]+$/.test(r)&&cur){cur.surfaces.add(r)}for(const k of Object.keys(o)){if(o[k]&&typeof o[k]==="object")walk(o[k],c)}};walk(j,null);if(!ws.size)return;const hit=[...ws.values()].find(w=>w.ref===t||w.surfaces.has(t));process.stdout.write(hit?"found "+hit.ref+" "+hit.surfaces.size:"absent")})'
lookup() {
  TREE_OUT="$(cmux --json tree --all 2>/dev/null)" || return 0
  printf '%s' "$TREE_OUT" | node -e "$TREE_JS" "${1}"
}
# cmux shows a close in the list after a short delay: while the ref is still listed, look again (10 tries, 0.5 s apart).
lookup_after_close() {
  n=0
  while :; do
    out="$(lookup "${1}")"
    case "$out" in "found "*) ;; *) printf '%s' "$out"; return 0 ;; esac
    n=$((n + 1))
    if [ "$n" -ge 10 ]; then printf '%s' "$out"; return 0; fi
    sleep 0.5
  done
}
result() { printf 'RESULT=%s\nREASON=%s\nACTION=%s\nWORKSPACE=%s\n' "${1}" "${2}" "${3:-none}" "${WSREF:-}"; }
WSREF=""
case "$SF" in
  surface:*[!0-9]*|surface:) result stopped invalid_ref; exit 0 ;;
  surface:*) ;;
  *) result stopped invalid_ref; exit 0 ;;
esac
if ! command -v cmux >/dev/null 2>&1; then result undecidable cmux_unavailable; exit 0; fi
CALLER="$(cmux --json identify 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).caller.surface_ref;process.stdout.write(typeof r==="string"?r:"")}catch(e){}})')"
if [ -z "$CALLER" ]; then result undecidable identify_failed; exit 0; fi
if [ "$CALLER" = "$SF" ]; then result stopped caller; exit 0; fi
L="$(lookup "$SF")"
case "$L" in
  absent) result already_closed absent; exit 0 ;;
  "found "*) REST="${L#found }"; WSREF="${REST%% *}"; NSURF="${REST##* }" ;;
  *) result undecidable tree_failed; exit 0 ;;
esac
CMUX_QUIET=1 cmux close-surface --workspace "$WSREF" --surface "$SF" >/dev/null 2>&1 || true
L="$(lookup_after_close "$SF")"
case "$L" in
  absent) result closed closed close ;;
  "found "*) if [ "$NSURF" = "1" ]; then result stopped last_surface close; else result stopped blocked close; fi ;;
  *) result undecidable tree_failed close ;;
esac
```

**Reason map** (`REASON` → reason message used as `{reason}`):

| `REASON` | Message |
|---|---|
| `invalid_ref` | {{msg:CLOSE_REASON_INVALID_REF}} |
| `caller` | {{msg:CLOSE_REASON_CALLER}} |
| `claude_busy` | {{msg:CLOSE_REASON_CLAUDE_BUSY}} |
| `blocked` | {{msg:CLOSE_REASON_BLOCKED}} |
| `last_surface` | {{msg:CLOSE_REASON_LAST_SURFACE}} (`{workspace}` is the block's `WORKSPACE=` value) |
| `cmux_unavailable`, `identify_failed`, `tree_failed`, `status_failed` | {{msg:CLOSE_REASON_UNDECIDABLE}} (`{detail}` is the `REASON` code) |

`absent` and `closed` are not stop reasons and have no message.

## Operating Rule

worktree 프로비저닝 후 그 토픽의 `/flow-*`(plan 이후 — `/flow-impl`·`/flow-review`·`/flow-verify`·`/flow-docs`·`/flow-pr`·`/flow-done`)는 **worktree-rooted 세션에서만** 실행한다. main hub 세션에서 그 토픽의 flow 를 돌리면 main dev-context 를 건드려 격리가 깨진다. main hub 는 `/flow-spec` 과 `/flow-worktree`(start·teardown)만 담당한다. teardown 은 worktree 를 제거하므로 반드시 main hub 에서 실행한다.

## Notes

- 프로비저닝·토픽 제거 판정·제거 로직은 `wf-worktree-context` 소유다. 이 스킬은 중복 정의하지 않고 위임하며, 완료 게이트·브랜치 안전·main dev-context 정합화(hub 토픽 제거와 hub 로컬 폴더 삭제)·cmux(세션 기동·세션 종료)만 소유한다.
- cmux 는 별도 설치 대상(에이전트용 터미널 스킬)이다. 미설치 시 start 는 수동 폴백을 안내한다. teardown 은 worktree 가 사용 중이면 지정한 세션을 닫은 뒤 한 번 다시 실행하는데, cmux 를 쓸 수 없으면 세션 종료 절차가 판정 불가로 끝나 멈춘다(세션 ref 가 없을 때는 tty 대조 대신 `[in-use]` 프로세스 목록만 보여 준다). 제거가 먼저 끝난 경우(첫 실행 0)의 세션 종료 실패는 T8 에 닫지 못함으로 보고된다.
- teardown 은 사용자가 지정하지 않은 세션을 닫지 않는다 — workspace 이름이 토픽과 같아도, tty 대조로 찾은 workspace 여도 닫지 않고 안내만 한다.
- cmux 제어(workspace 생성·send·close)는 focus 를 바꾸지 않는다 — `new-workspace --focus false`, `send`·`close-surface`·`close-workspace` 는 focus 이동 없음. 사용자는 별도 workspace 를 보고 있을 수 있으므로 focus 를 뺏지 않는다.
- workspace 방식은 cmux 0.65.2 에서 확인했다: `new-workspace` 는 `--json` 을 줘도 `OK workspace:<N>` 한 줄을 출력하고, `--group-placement afterCurrent --group-reference <caller>` 로 그룹 안 caller 바로 뒤에 놓인다. `CMUX_QUIET=1` 은 legacy 명령 alias 안내문을 끈다.
- cmux 0.65.2 는 닫기 거부(`confirmation_required`)와 대상 없음(`Workspace ref not found`)을 같은 종료 코드 1 로 낸다. 그래서 TS 는 닫힘을 `tree --all` 목록 부재로만 판정한다. workspace 의 유일한 surface 는 `close-surface` 로 닫을 수 없다.
- teardown 은 미머지 브랜치를 강제 삭제하지 않는다 — `-d`(안전 삭제)만 쓰고, docs/specs·코드가 브랜치에만 있는 상태에서 유실을 막는다.
