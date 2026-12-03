---
version: 9
name: flow-worktree
description: Manage a topic's isolated worktree lifecycle — provision + launch a worktree-rooted Claude session (start), or sync-back documents and remove the worktree (teardown). Delegates provisioning/teardown to wf-worktree-context; owns cmux launch, completion gate, and main dev-context reconciliation.
origin: harness
user-invocable: true
---

# /flow-worktree

> **Platform**: macOS only — requires cmux and symlink support (Windows not supported).

지정한 토픽의 격리 worktree 생애주기를 관리한다 — **start**(프로비저닝 + worktree 세션 기동)와 **teardown**(문서 sync-back + worktree 제거). 프로비저닝·제거 스크립트는 `wf-worktree-context` 에 위임하고, 이 스킬은 cmux 세션 기동·완료 게이트·브랜치 안전·main dev-context 정합화를 소유한다.

## Usage

```
/flow-worktree <topic>                        (start) 프로비저닝 + 호출 workspace 그룹의 새 workspace 에 세션 기동
/flow-worktree <topic> --surface <ref>        start — 기존 surface(예: surface:71)에 기동
/flow-worktree <topic> --base <branch>        start — worktree base 브랜치(생략 시 config.git.baseBranch, 없으면 develop)

/flow-worktree teardown <topic>               문서 sync-back + worktree 제거 + main dev-context 정합화
/flow-worktree teardown <topic> --delete-branch   + 머지된 feature/<topic> 브랜치 삭제
/flow-worktree teardown <topic> --surface <ref>   + worktree 세션 pane 닫기
/flow-worktree teardown <topic> --workspace <ref> + worktree 세션 workspace 닫기 (예: workspace:12)
/flow-worktree teardown <topic> --force           미커밋 변경이 있어도 제거 (아카이브 가드는 넘지 않음)
/flow-worktree teardown <topic> --discard-unarchived   아카이브되지 않은 backlog·active 산출물을 버리고 제거 (아카이브 가드만 넘음)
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

### S2. Gate — 확정 단계 확인

토픽의 `phase:status` 를 읽는다:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

`spec:confirmed` 이상(spec:confirmed·plan:* ·impl:* ·review:* 등)이면 진행한다. `spec:drafting`·`spec:reviewing` 이면 {{msg:SPEC_NOT_CONFIRMED}}을 출력하고 중단한다 (`{phase}`·`{status}`는 읽은 값).

### S3. 프로비저닝 — wf-worktree-context 위임

Load `.claude/skills/wf-worktree-context/SKILL.md` and follow its Procedure — Provision Step 1(전제 확인)과 Step 3(검증). Step 2 의 실행은 아래 호출 한 번으로 대신한다 — `provision.sh` 를 두 번 실행하지 않는다.

`--base <branch>` 가 주어졌으면 실행 전에 값이 `^[A-Za-z0-9._/-]+$` 에 맞고 `-` 로 시작하지 않는지 확인한다. 맞지 않으면 실행하지 않고 중단하며, 그 이유를 대화 언어로 알린다.

`provision.sh` 를 한 번만 실행한다. `--base <branch>` 가 주어졌으면 같은 호출 끝에 `--base '<branch>'`(작은따옴표로 감싼 값)를 붙이고, 주어지지 않았으면 붙이지 않는다(그때 base 는 `wf-worktree-context` 의 base 순서로 스크립트가 정한다).

아래 블록을 Bash 호출 한 번으로 실행한다. 셸 변수는 다음 Bash 호출로 이어지지 않으므로 실행·로그 읽기·로그 삭제를 이 호출 안에서 끝낸다. 표준 출력과 표준 오류는 `mktemp` 로 만든 로그 파일 하나에 받고, 종료 코드는 따로 저장한다. 실행이나 검증이 실패하면 블록이 로그 전문을 출력한 뒤 지운다:

```bash
LOG="$(mktemp)"
if bash .claude/skills/wf-worktree-context/scripts/provision.sh <topic> >"$LOG" 2>&1; then RC=0; else RC=$?; fi
WT=$(sed -n 's/^\[wf-worktree-context\] provisioned: //p' "$LOG")
BASE=$(sed -n 's/^\[wf-worktree-context\] base=\([^ ]*\) branch=.*/\1/p' "$LOG")
PROBE=$(awk '/^=== isolation probe/{getline; print; exit}' "$LOG")
STATUS=$(awk '/^=== worktree git status/{f=1; next} f && /^$/{exit} f{print}' "$LOG")
printf 'RC=%s\nWT=%s\nBASE=%s\nPROBE=%s\n' "$RC" "$WT" "$BASE" "$PROBE"
printf 'STATUS_BEGIN\n%s\nSTATUS_END\n' "$STATUS"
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

출력된 값으로 판정한다. 첫 일치 행을 적용한다:

| 상태 | 동작 |
|---|---|
| `RC` 가 0 이 아님 (실행 실패) | 블록이 출력한 로그를 그대로 보여 주고 중단한다(로그는 블록이 지웠다). S4 로 넘어가지 않는다 |
| `RC` 가 0 이고, `PROBE` 가 `<topic>` 과 다르거나 `STATUS_BEGIN`·`STATUS_END` 사이가 비어 있지 않음 (검증 실패) | 블록이 출력한 로그를 그대로 보여 주고 S4 전에 중단한다(로그는 블록이 지웠다) |
| `RC` 가 0 이고, `PROBE` 가 `<topic>` 이며 `STATUS_BEGIN`·`STATUS_END` 사이가 비어 있음 (검증 통과) | S4 로 간다. 이후 단계의 `$WT` 와 S6 의 `BASE` 에는 블록이 출력한 값을 그대로 넣는다 |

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

**수동 폴백**(cmux 불가 또는 workspace 생성 실패 — provision 은 이미 성공): {{msg:READY_MANUAL}}을 출력한다 (`{wt}`는 worktree 경로).

## Teardown 서브커맨드

worktree 작업이 끝났을 때(`/flow-pr`·`/flow-done` 후) 문서를 main 으로 이관하고 worktree 를 제거한다. **문서 이관은 두 갈래**다:

- `docs/specs/*.md`·코드(git-tracked) → **PR 머지**로 이관(파일 복사 아님, 브랜치에 커밋됨).
- `docs/_local/done/<topic>/`와 `docs/_local/done/<topic>-<yyyyMMddHHmmss>/`(git-ignored, worktree 에만 존재) → **sync-back**(teardown.sh). 이후 main 의 stale 원본 backlog/active 핸드오프본은 폐기된다.

### T1. 실행 위치 가드 — main hub 에서만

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

### T2. 완료 게이트 — done 아카이브 확인

이 단계는 done 디렉토리를 직접 확인하지 않고 판정하지도 않는다. 토픽 완료 여부(아카이브 유무, 미아카이브 산출물 잔여)는 T4 에서 실행하는 `teardown.sh` 가 판정하고, 그 종료 코드로 T4 의 상태 표가 진행·중단을 정한다(종료 코드 3 = 아카이브 가드 거부). 사용자가 `--discard-unarchived` 를 줬어도 여기서 멈추지 않고 T3·T4 로 진행한다.

### T3. 브랜치 머지 확인

`feature/<topic>` 가 base 에 머지됐는지 확인한다. base 는 main 상태 파일의 `config.git.baseBranch` 값이고, 읽기가 실패하거나 출력이 비면 develop 이다. remote 반영을 위해 먼저 fetch 한다:

이 블록은 T1 과 다른 Bash 호출에서 실행되므로 첫 줄에서 `MAIN` 을 다시 정한다:

```bash
MAIN="$(git rev-parse --show-toplevel)"
BASE="$(DEV_CONTEXT_PATH="$MAIN/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/dev-context.js" read --field=config.git.baseBranch 2>/dev/null || true)"
[ -n "$BASE" ] || BASE="develop"
case "$BASE" in
  -*|*[!A-Za-z0-9._/-]*) BASE_OK="" ;;
  *) BASE_OK=1 ;;
esac
if [ -z "$BASE_OK" ]; then
  printf 'BASE_INVALID=%s\n' "$BASE"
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

출력에 `BASE_INVALID=` 줄이 있으면 base 값이 `^[A-Za-z0-9._/-]+$` 에 맞지 않거나 `-` 로 시작하는 것이다. 이때 git 명령은 실행되지 않았다. T4 전에 중단하고, 그 이유와 `config.git.baseBranch` 를 고친 뒤 다시 실행하라는 안내를 대화 언어로 알린다. 그 밖에는 출력의 `BASE`·`MERGED` 값을 이후 단계에 쓴다.

이 단계는 경고를 출력하지 않는다. 미머지(`MERGED` 비어 있음)여도 worktree 제거는 진행(브랜치가 커밋을 보존)하되 브랜치는 삭제하지 않는다. 미머지 경고는 T4 가 종료 코드 0 으로 끝난 뒤 T5 처음에 출력한다 — T4 가 제거를 거부하는 실행에서 제거를 예고하는 경고가 먼저 나오지 않게 한다.

### T4. sync-back + 제거 — wf-worktree-context 위임

Load `.claude/skills/wf-worktree-context/SKILL.md` and follow its Procedure — Teardown. 실행은 아래 블록을 Bash 호출 한 번으로 대신한다 — `teardown.sh` 를 두 번 실행하지 않는다.

플래그 전달은 1:1 이다:

- 사용자 `--force` → 스크립트 `--force` 만. 아카이브 가드는 넘지 않는다.
- 사용자 `--discard-unarchived` → 스크립트 `--discard-unarchived` 만.
- worktree 에 미커밋 변경이 있으면 블록이 스크립트에 `--force` 만 자동으로 붙인다(기존 동작). `--force` 는 가드를 넘지 않으므로 안전하다. 자동 부착은 `--discard-unarchived` 를 붙이지 않는다.
- 사용자 `--keep-original` → 스크립트 `--keep-original`.

블록 첫머리 변수를 채운다: `TOPIC` 은 토픽, `WT` 는 T1 의 `$WT`, `USER_FORCE`·`USER_DISCARD`·`USER_KEEP_ORIGINAL` 은 사용자가 각각 `--force`·`--discard-unarchived`·`--keep-original` 을 줬으면 `1`, 아니면 빈 값이다. 블록은 스크립트의 표준 출력과 표준 오류를 `mktemp` 파일 두 개에 받고, 종료 코드를 `exit=<N>` 줄로 출력한 뒤 두 출력 전문을 구분 줄과 함께 출력하고 임시 파일을 지운다:

```bash
TEARDOWN_SH=".claude/skills/wf-worktree-context/scripts/teardown.sh"
TOPIC="<topic>"
WT="<WT>"
USER_FORCE=""
USER_DISCARD=""
USER_KEEP_ORIGINAL=""
set -- "$TOPIC"
if [ -n "$USER_FORCE" ] || [ -n "$(git -C "$WT" status --porcelain 2>/dev/null)" ]; then set -- "$@" --force; fi
if [ -n "$USER_DISCARD" ]; then set -- "$@" --discard-unarchived; fi
if [ -n "$USER_KEEP_ORIGINAL" ]; then set -- "$@" --keep-original; fi
OUT="$(mktemp)"
ERR="$(mktemp)"
if bash "$TEARDOWN_SH" "$@" >"$OUT" 2>"$ERR"; then RC=0; else RC=$?; fi
printf 'exit=%s\n' "$RC"
printf '=== teardown stdout ===\n'
cat "$OUT"
printf '=== teardown stderr ===\n'
cat "$ERR"
rm -f "$OUT" "$ERR"
```

출력된 `exit=` 값으로 판정한다. 첫 일치 행을 적용한다:

| 종료 코드 | 동작 |
|---|---|
| `3` (아카이브 가드 거부) | {{msg:NOT_DONE_YET}}을 출력하고, 이어서 블록이 출력한 스크립트 표준 오류(거부 조건·파일 목록)를 그대로 보여 준 뒤 중단한다. T5·T6·T7·T8 을 실행하지 않는다 |
| 그 밖의 비-0 (`1`·`2`·`4`·`5` 포함) | 블록이 출력한 스크립트 출력을 그대로 보여 주고 중단한다. T5·T6·T7·T8 을 실행하지 않는다 |
| `0` | T5 로 진행한다. 블록이 출력한 스크립트 표준 출력은 T8 에서 쓴다 |

`teardown.sh` 의 판정 순서(경로 판정 → 아카이브 충돌 → 아카이브 가드 → sync-back → 원본 폐기 → 제거)와 종료 코드의 뜻은 `wf-worktree-context` 소유다. 종료 코드 3·4·5 는 main 과 worktree 를 바꾸지 않은 상태다.

### T5. 브랜치 삭제 (선택)

T3 에서 미머지(`MERGED` 비어 있음)였으면 먼저 {{msg:NOT_MERGED_WARN}}으로 경고한다 (`{topic}`은 토픽, `{base}`는 T3 의 `BASE` 값).

`--delete-branch` 이고 T3 에서 머지 확인됐으면 안전 삭제(`-d`, 미머지면 자동 거부):

```bash
git -C "$MAIN" branch -d "feature/<topic>"
```

`--delete-branch` 인데 미머지면 삭제하지 않고 안내한다(강제 삭제는 하지 않는다).

### T6. main dev-context 정합화

worktree 의 `/flow-done` 은 worktree dev-context 에서만 토픽을 제거한다. main hub 의 dev-context 에는 프로비저닝 시점 상태(예: plan:confirmed)로 stale 하게 남는다. 토픽이 main 에 아직 있으면 제거한다:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase 2>/dev/null \
  && node .harness/scripts/dev-context.js remove-topic --topic=<topic>
```

### T7. cmux 세션 정리 (선택)

`--surface <ref>` 가 주어졌으면 그 worktree 세션 surface 를 닫는다:

```bash
cmux close-surface --workspace "${CMUX_WORKSPACE_ID}" --surface <ref>
```

`--workspace <ref>` 가 주어졌으면 그 worktree 세션 workspace 를 닫는다. 아래 블록의 `WS` 를 그 값으로 채우고 Bash 호출 한 번으로 실행한다. 블록은 값이 `^workspace:[0-9]+$` 형식인지, 그리고 caller workspace(이 teardown 을 실행하는 main hub 세션의 workspace)가 아닌지 확인한 뒤에만 닫는다:

```bash
WS="<ref>"
case "$WS" in
  workspace:*[!0-9]*|workspace:) printf 'WS_INVALID=%s\n' "$WS"; exit 0 ;;
  workspace:*) ;;
  *) printf 'WS_INVALID=%s\n' "$WS"; exit 0 ;;
esac
CALLER="$(cmux --json identify 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).caller.workspace_ref;process.stdout.write(typeof r==="string"?r:"")}catch(e){}})')"
if [ -z "$CALLER" ] || [ "$CALLER" = "$WS" ]; then printf 'WS_SKIPPED=%s CALLER=%s\n' "$WS" "$CALLER"; exit 0; fi
if CMUX_QUIET=1 cmux close-workspace --workspace "$WS"; then printf 'WS_CLOSED=%s\n' "$WS"; else printf 'WS_CLOSE_FAILED=%s\n' "$WS"; fi
```

출력 줄로 판정한다: `WS_CLOSED=` 면 닫힌 것이다. `WS_INVALID=` 면 형식이 맞지 않아 닫지 않았고, `WS_SKIPPED=` 면 caller workspace 를 알 수 없거나 caller 와 같아 닫지 않았으며, `WS_CLOSE_FAILED=` 면 cmux 가 실패했다. 닫지 않은 경우 그 이유를 대화 언어로 알린다. 어느 경우든 teardown 은 이미 끝났으므로 T8 로 진행한다.

`--surface`·`--workspace` 가 모두 없으면 닫지 않고 안내만 한다(어느 세션인지 확실치 않으면 닫지 않는다 — workspace 이름이 토픽과 같아도 이름으로 찾아 닫지 않는다).

### T8. 보고

T4 의 종료 코드가 `0` 일 때만 이 단계에 온다. T4 블록이 출력한 스크립트 표준 출력(`=== teardown stdout ===` 과 `=== teardown stderr ===` 사이)의 마지막 줄을 읽는다. 유효한 결과 줄은 정규식 `^\[result\] synced=(yes|no) originals=(purged|kept|absent|untouched) discarded=[0-9]+$` 에 맞는 줄이다. 첫 일치 행을 적용한다:

| 마지막 줄 | 동작 |
|---|---|
| 유효한 결과 줄 | {{msg:TEARDOWN_DONE}}을 출력하고 아래 값을 채운다 |
| 결과 줄이 아니거나 정규식에 맞지 않음 | {{msg:TEARDOWN_DONE}}을 출력하지 않고 값을 추정하지 않는다. 스크립트 표준 출력을 그대로 보여 준 뒤, T3·T5·T6 결과를 아래 `{merge_state}`·`{branch_state}`·`{context_state}` 값 메시지로 알린다 |

`TEARDOWN_DONE` 의 값:

- `{topic}`: 호출 대상 토픽.
- `{wt}`: T1 에서 정한 `$WT`.
- `{merge_state}`: T3 결과에 따라 {{msg:MERGE_MERGED}} 또는 {{msg:MERGE_NOT_MERGED}}.
- `{branch_state}`: T5 결과에 따라 {{msg:BRANCH_DELETED}} 또는 {{msg:BRANCH_KEPT}}.
- `{context_state}`: T6 결과에 따라 {{msg:CONTEXT_REMOVED}} 또는 {{msg:CONTEXT_NOT_APPLICABLE}}.
- `{sync_state}`: 결과 줄 `synced=yes` → {{msg:SYNC_DONE}}, `synced=no` → {{msg:SYNC_SKIPPED}}.
- `{originals}`: 결과 줄 `originals=purged` → {{msg:ORIGINALS_PURGED}}, `kept` → {{msg:ORIGINALS_KEPT}}, `absent` → {{msg:ORIGINALS_ABSENT}}, `untouched` → {{msg:ORIGINALS_UNTOUCHED}}.
- `{discard_state}`: 결과 줄 `discarded` 값을 정수로 해석해 0 이면 {{msg:DISCARD_NONE}}, 1 이상이면 {{msg:DISCARD_COUNT}} (`{count}` 는 그 정수).

`discarded` 가 1 이상이면 `TEARDOWN_DONE` 뒤에 스크립트 표준 출력의 `[discard]` 줄과 그 아래 파일 목록 줄을 그대로 보여 준다(버린 파일을 사용자가 확인할 수 있게).

결과 줄은 `{sync_state}`·`{originals}`·`{discard_state}` 만 정한다. 이 세 값을 플래그(`--keep-original` 등)나 가정으로 정하지 않는다.

## Operating Rule

worktree 프로비저닝 후 그 토픽의 `/flow-*`(plan 이후 — `/flow-impl`·`/flow-review`·`/flow-verify`·`/flow-docs`·`/flow-pr`·`/flow-done`)는 **worktree-rooted 세션에서만** 실행한다. main hub 세션에서 그 토픽의 flow 를 돌리면 main dev-context 를 건드려 격리가 깨진다. main hub 는 `/flow-spec` 과 `/flow-worktree`(start·teardown)만 담당한다. teardown 은 worktree 를 제거하므로 반드시 main hub 에서 실행한다.

## Notes

- 프로비저닝·sync-back·제거 로직은 `wf-worktree-context` 소유다. 이 스킬은 중복 정의하지 않고 위임하며, 완료 게이트·브랜치 안전·main dev-context 정합화·cmux 만 소유한다.
- cmux 는 별도 설치 대상(에이전트용 터미널 스킬)이다. 미설치 시 start 는 수동 폴백을 안내하고, teardown 의 cmux pane 정리(T7)는 건너뛴다.
- cmux 제어(workspace 생성·send·close)는 focus 를 바꾸지 않는다 — `new-workspace --focus false`, `send`·`close-surface`·`close-workspace` 는 focus 이동 없음. 사용자는 별도 workspace 를 보고 있을 수 있으므로 focus 를 뺏지 않는다.
- workspace 방식은 cmux 0.65.2 에서 확인했다: `new-workspace` 는 `--json` 을 줘도 `OK workspace:<N>` 한 줄을 출력하고, `--group-placement afterCurrent --group-reference <caller>` 로 그룹 안 caller 바로 뒤에 놓인다. `CMUX_QUIET=1` 은 legacy 명령 alias 안내문을 끈다.
- teardown 은 미머지 브랜치를 강제 삭제하지 않는다 — `-d`(안전 삭제)만 쓰고, docs/specs·코드가 브랜치에만 있는 상태에서 유실을 막는다.
