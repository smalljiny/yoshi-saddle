#!/usr/bin/env bash
# wf-worktree-context — sibling worktree 프로비저닝 (멱등·프로젝트 무관)
#
# 하네스(.claude·.harness·.codex 등)가 git-미추적인 프로젝트에서 fresh worktree
# 체크아웃엔 이들이 없다. 이 스크립트가 git-미추적 컨텍스트를 주입한다.
# 원 출처: marketing-strategist(2026-07-03/07-06 실증 교정) → muhan → 하네스 정본.
#
# 프로젝트별 자동 적응 (분기·하드코딩 없음):
#   `git worktree add <base>` 는 base 트리의 git-tracked 파일을 worktree 에 실제로
#   체크아웃한다. 따라서 tracked 컨텍스트(예: 커밋된 CLAUDE.md)는 이미 worktree 에
#   존재하고, 2단계는 git 이 추적하는 항목을 넣지 않는다(작업 트리에서 지워져 있어도 같다).
#   반대로 gitignored/absent 항목만 주입된다. 그래서 2단계의 주입 후보는 superset 으로 두고,
#   실제 주입 여부는 각 프로젝트의 tracked 상태가 결정한다. exclude 보정(6단계)은 이번 실행에서
#   넣었는지가 아니라 지금 미추적으로 드러나는 후보를 기준으로 하므로, tracked·무시 항목을
#   등록하지 않고 끊긴 실행도 재실행으로 채운다.
#
# 2단계가 넣는 방식:
#   복사 — .claude .agents AGENTS.md CLAUDE.md. 링크이면 Claude Code 가 작업 폴더 밖의 읽기로 보고
#          권한 창에서 멈춘다. main 으로 가는 옛 링크는 재실행이 복사본으로 바꾼다.
#   링크 — .codex .mcp.json .serena
#
# Usage:
#   provision.sh <topic> [--base <branch>] [--main <path>]
#
#   <topic>   dev-context.json 에 등록된 토픽명(^[A-Za-z0-9_-]+$)
#   --base    worktree base 브랜치. base 는 main docs/_local/dev-context.json 기준으로
#             토픽 기록(baseBranch) → --base → config.git.baseBranch 순서로 정한다.
#             기록과 다른 --base 는 거부하고, 셋 다 없으면 멈춘다(기본값 없음).
#             새 worktree 를 만들 때 존재를 확인한 base 를 토픽에 기록(고정)한다.
#   --main    메인 리포 경로 (기본: 이 스크립트에서 git 루트 자동 탐지)
#
# 토픽 문서(docs/topics/<topic>/ 의 스펙·계획·결정 기록)는 base 체크아웃이 제공하므로 복사하지 않는다.
# 새 worktree 를 만들기 전에 세 문서가 base 에 커밋돼 있고 main 작업 트리와 같은지 확인한다.
# 복사하는 것은 dev-context.json 과 로컬 토픽 폴더(docs/_local/topics/<topic>/)뿐이다.
#
# 종료 코드: 0 성공 · 1 자기 동기화 전 링크 발견·자기 동기화 중단·2단계의 임시 폴더 생성 실패·
#            docs/_local 경로의 링크 발견·2·6단계의 git 확인 실패·제외 목록 파일 생성 실패 · 2 인자·base 오류 · 3 base 미설정·토픽 미등록·
#            토픽 문서가 base 에 커밋되지 않음·커밋 확인 실행 실패(topic-docs.js check 출력을 stderr 로)·
#            worktree 상태 사본에 대상 토픽이 없음(사본은 바꾸지 않음)
#
# 각 주입 단계는 대상이 이미 있으면 skip 한다(멱등). 재실행하면 누락분만 채운다.
set -euo pipefail

TOPIC=""
BASE=""
MAIN=""

while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="$2"; shift 2 ;;
    --main) MAIN="$2"; shift 2 ;;
    --*) echo "unknown flag: $1" >&2; exit 2 ;;
    *) if [ -z "$TOPIC" ]; then TOPIC="$1"; shift; else echo "unexpected arg: $1" >&2; exit 2; fi ;;
  esac
done

if [ -z "$TOPIC" ]; then
  echo "usage: provision.sh <topic> [--base <branch>] [--main <path>]" >&2
  exit 2
fi
# case 패턴은 값 전체를 본다(줄 단위로 맞추는 grep 은 개행이 든 값을 통과시킨다).
case "$TOPIC" in
  -*|*[!A-Za-z0-9_-]*)
    echo "invalid topic name: $TOPIC (allowed: A-Za-z0-9_-)" >&2
    exit 2 ;;
esac
# 상태 CLI 가 값 null 을 JSON null 로 저장하므로 current_topic 을 이 토픽으로 맞출 수 없다.
if [ "$TOPIC" = "null" ]; then
  echo "invalid topic name: null (reserved)" >&2
  exit 2
fi

# MAIN 리포 루트 확정
if [ -z "$MAIN" ]; then
  MAIN="$(git rev-parse --show-toplevel)"
fi
MAIN="$(cd "$MAIN" && pwd)"

# --base 는 git 인자로 쓰이므로 옵션처럼 보이는 값과 브랜치 이름에 없는 문자를 먼저 거부한다.
if [ -n "$BASE" ]; then
  case "$BASE" in
    -*|*[!A-Za-z0-9._/-]*)
      echo "invalid base branch: $BASE (allowed: A-Za-z0-9._/-, no leading -)" >&2
      exit 2 ;;
  esac
fi

# resolve_base [args...] — main 상태 파일 기준 resolve-base 호출.
# 상태 파일은 DEV_CONTEXT_PATH 로 호출마다 고정한다(상위 환경 값 무시).
resolve_base() {
  DEV_CONTEXT_PATH="$MAIN/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/dev-context.js" resolve-base --topic="$TOPIC" "$@"
}

# base 결정 순서는 머리말 --base 설명을 따른다. 결과(V)는 검증된 브랜치 이름이다.
# set -u 아래 빈 "$@" 확장을 피하려고 --base 유무로 호출을 나눈다.
RB_ERR="$(mktemp)"
if [ -n "$BASE" ]; then
  if V="$(resolve_base --explicit="$BASE" 2>"$RB_ERR")"; then RB_RC=0; else RB_RC=$?; fi
else
  if V="$(resolve_base 2>"$RB_ERR")"; then RB_RC=0; else RB_RC=$?; fi
fi
RB_MSG="$(cat "$RB_ERR")"
rm -f "$RB_ERR"
if [ "$RB_RC" -ne 0 ]; then
  [ -n "$RB_MSG" ] && printf '%s\n' "$RB_MSG" >&2
  if [ "$RB_MSG" = "resolve-base: base branch not configured" ]; then
    echo "Set config.git.baseBranch with /flow-setup git, or pass --base <branch>." >&2
  fi
  exit "$RB_RC"
fi

# worktree 는 repo 밖 sibling (repo 내부는 부모 CLAUDE.md·rules 이중 로드)
WT="$(dirname "$MAIN")/$(basename "$MAIN").worktrees/$TOPIC"
BRANCH="feature/$TOPIC"

echo "[wf-worktree-context] MAIN=$MAIN"
echo "[wf-worktree-context] WT=$WT"
echo "[wf-worktree-context] base=$V branch=$BRANCH"

# --- 1. worktree 생성 (없을 때만) ---
if [ -d "$WT" ]; then
  echo "[1] worktree exists — skip create"
else
  if ! git -C "$MAIN" rev-parse --verify --quiet "$V" >/dev/null; then
    echo "base branch '$V' does not exist. Specify it with --base <branch>." >&2
    echo "If the topic already records this base, fix the record first: node .harness/scripts/dev-context.js set-field --topic=$TOPIC --field=baseBranch --value=<branch>" >&2
    exit 2
  fi
  # 토픽 문서는 base 체크아웃으로 받으므로 base 에 커밋돼 있어야 한다. 확인하지 못하면 만들지 않는다.
  # stdout(JSON 한 줄)과 stderr 를 따로 받는다(node 경고가 JSON 판정을 깨지 않게).
  CK_ERR="$(mktemp)"
  if CHECK_OUT="$(cd "$MAIN" && DEV_CONTEXT_PATH="$MAIN/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/topic-docs.js" check --topic="$TOPIC" --ref="$V" 2>"$CK_ERR")"; then CHECK_RC=0; else CHECK_RC=$?; fi
  CHECK_ERR="$(cat "$CK_ERR")"
  rm -f "$CK_ERR"
  if [ "$CHECK_RC" -ne 0 ]; then
    [ -n "$CHECK_OUT" ] && printf '%s\n' "$CHECK_OUT" >&2
    [ -n "$CHECK_ERR" ] && printf '%s\n' "$CHECK_ERR" >&2
    echo "topic-docs check failed to run (exit $CHECK_RC); the worktree was not created." >&2
    exit 3
  fi
  if ! printf '%s' "$CHECK_OUT" | node -e 'let s="";process.stdin.on("data",d=>{s+=d}).on("end",()=>{try{process.exit(JSON.parse(s).ok===true?0:1)}catch{process.exit(1)}})'; then
    printf '%s\n' "$CHECK_OUT" >&2
    echo "topic documents of '$TOPIC' are not committed to '$V'. Commit them to the base branch (confirm the spec and plan), then provision again." >&2
    exit 3
  fi
  git -C "$MAIN" worktree add "$WT" -b "$BRANCH" "$V"
  # worktree 를 만든 뒤에만 base 를 토픽에 고정한다(생성 실패 시 기록을 남기지 않는다.
  # 이미 기록이 있으면 resolve-base 가 쓰지 않는다).
  resolve_base --pin --explicit="$V" >/dev/null
  echo "[1] worktree added (base=$V)"
fi

# --- 1b. 하네스 원본 저장소면 worktree 안에서 self-sync (링크 주입 전) ---
# worktree 가 자기 src/(base 기준)에서 하네스 실파일을 만들어 main 의 미병합 변경과 분리한다.
# 링크가 남은 worktree 에서 self-sync 하면 링크를 거쳐 main 을 덮어쓰므로 멈춘다.
# 완료 표식은 worktree git 디렉토리(작업 트리 밖)에 두어 재실행을 멱등으로 만든다.
# self-sync 는 하네스 Python 환경도 설치하므로, 이번 실행에서 불렀으면 7단계가 다시 설치하지 않는다.
SELF_SYNCED=""
SOURCE_REPO=""
if [ -f "$WT/scripts/deploy-harness.sh" ] && [ -d "$WT/src/.claude" ]; then SOURCE_REPO="1"; fi
if [ -n "$SOURCE_REPO" ]; then
  MARKER="$(git -C "$WT" rev-parse --absolute-git-dir)/provision-self-sync.done"
  LINKED=""
  for item in .claude .agents .harness AGENTS.md CLAUDE.md; do
    if [ -L "$WT/$item" ]; then LINKED="$LINKED $item"; fi
  done
  if [ -n "$LINKED" ]; then
    echo "[1b] symlink found:$LINKED — run teardown, then provision again" >&2
    exit 1
  elif [ -f "$MARKER" ]; then
    echo "[1b] self-sync marker exists — skip"
  else
    bash "$WT/scripts/deploy-harness.sh" --no-backup
    SELF_SYNCED="1"
    # self-sync 가 덮어쓴 추적 파일 CLAUDE.md 를 HEAD 내용으로 되돌린다(인덱스 포함).
    if git -C "$WT" cat-file -e HEAD:CLAUDE.md 2>/dev/null; then
      git -C "$WT" checkout HEAD -- CLAUDE.md
    fi
    # src/ 에 없는 로컬 권한 설정은 main 에서 복사한다(파일·링크 모두 먼저 지움).
    if [ -f "$MAIN/.claude/settings.local.json" ]; then
      rm -f "$WT/.claude/settings.local.json"
      cp "$MAIN/.claude/settings.local.json" "$WT/.claude/settings.local.json"
    fi
    : > "$MARKER"
    echo "[1b] self-sync done"
  fi
else
  echo "[1b] not a harness source repo — skip"
fi

# --- 2. 하네스 배포물 복사 + 공유 도구 링크 ---
# 먼저 일곱 항목의 동작을 판정만 한 다음에 넣는다. 사본은 worktree 루트의 임시 폴더에 다 만든 뒤
# 이름을 바꾼다: 어디서 끊겨도 최종 이름의 항목은 온전하고, 재실행이 나머지를 채운다.
COPY_ITEMS=".claude .agents AGENTS.md CLAUDE.md"
LINK_ITEMS=".codex .mcp.json .serena"
# .claude 최상위에서 복사하지 않는 이름: main 세션의 기록과 작업 폴더
CLAUDE_SKIP="sessions checkpoints.log worktrees"

exists() { [ -e "$1" ] || [ -L "$1" ]; }

# is_tracked <item> — 항목이나 그 아래 파일이 worktree 인덱스에 있으면 참. 작업 트리에 있는지는 보지 않는다.
# 조건문에서 부른 함수에는 set -e 가 적용되지 않으므로 git 실패는 직접 끝낸다.
is_tracked() {
  local out
  out="$(git -C "$WT" ls-files -- "$1")" || { echo "git ls-files failed for $1 in $WT" >&2; exit 1; }
  [ -n "$out" ]
}

# in_main <item> — main 에 있으면 참. 복사 항목은 끊어진 링크도 2단계가 넣으므로 있는 것으로 본다.
in_main() {
  case " $COPY_ITEMS " in
    *" $1 "*) exists "$MAIN/$1" ;;
    *) [ -e "$MAIN/$1" ] ;;
  esac
}

# is_exposed <item> — git 이 추적하지도 무시하지도 않는 경로가 있으면 참. git 실패는 직접 끝낸다.
# --no-empty-directory: 안의 파일이 모두 무시되는 폴더(.claude/* 패턴 등)는 git status 에 없으므로 뺀다.
is_exposed() {
  local out
  out="$(git -C "$WT" ls-files --others --exclude-standard --directory --no-empty-directory -- "$1")" ||
    { echo "git ls-files --others failed for $1 in $WT" >&2; exit 1; }
  [ -n "$out" ]
}

# add_excludes <item>... — 없는 줄만 더한다. 파일이 없으면 만들고, 마지막 줄에 개행이 없으면 먼저 붙인다.
add_excludes() {
  local item
  if ! mkdir -p "$(dirname "$EXCLUDE")" || ! touch "$EXCLUDE" || [ ! -f "$EXCLUDE" ] || [ ! -r "$EXCLUDE" ]; then
    echo "[6] could not create or read $EXCLUDE" >&2
    exit 1
  fi
  for item in "$@"; do
    if grep -qxF -- "$item" "$EXCLUDE"; then continue; fi
    if [ -s "$EXCLUDE" ] && [ -n "$(tail -c 1 "$EXCLUDE")" ]; then printf '\n' >> "$EXCLUDE"; fi
    printf '%s\n' "$item" >> "$EXCLUDE"
  done
}

# register_exposed — 지금 미추적으로 드러나는 주입 후보를 공용 제외 목록에 등록한다(6단계).
register_exposed() {
  local common candidates item exc=""
  # main 의 .git 이 파일(연결된 worktree 등)이어도 git 이 읽는 공용 디렉토리를 쓴다.
  common="$(cd "$MAIN" && git rev-parse --git-common-dir)" || exit 1
  common="$(cd "$MAIN" && CDPATH= cd "$common" && pwd)" || exit 1
  EXCLUDE="$common/info/exclude"
  # 원본 저장소 형태에서는 1b 가 만드는 다섯 항목을 뺀다: 이름 패턴은 모든 깊이에 맞아 src/.claude 의
  # 새 파일까지 가린다. 이 항목들은 저장소의 .gitignore 가 맡는다.
  candidates="$COPY_ITEMS $LINK_ITEMS .harness .secrets"
  if [ -n "$SOURCE_REPO" ]; then candidates="$LINK_ITEMS .secrets"; fi
  for item in $candidates; do
    if ! in_main "$item"; then continue; fi
    # 일부 파일만 추적하는 폴더도 뺀다: 등록하면 그 폴더의 새 파일이 git status 에서 사라진다.
    if is_tracked "$item"; then continue; fi
    if is_exposed "$item"; then exc="$exc $item"; fi
  done
  if [ -n "$exc" ]; then
    # shellcheck disable=SC2086  # 공백으로 나눈 고정 이름 목록
    add_excludes $exc
    echo "[6] shared exclude ensured:$exc"
  else
    echo "[6] no injected items to exclude"
  fi
}

# on_exit — 6단계 전에 실패나 신호로 끝나면 그때까지 넣은 항목을 등록한다: 사본에는 settings.local.json·.secrets 가
# 있어 git status 에 드러난 채로 두면 커밋될 수 있다. 종료 코드는 바꾸지 않는다.
# 복사하는 동안은 umask 를 비우므로, 새로 만드는 제외 목록에 쓰이지 않게 되돌린다.
OLD_UMASK="$(umask)"
on_exit() {
  local rc=$?
  trap - EXIT
  trap '' HUP INT TERM
  umask "$OLD_UMASK"
  if [ "$rc" -ne 0 ]; then (register_exposed) >&2 || true; fi
  exit "$rc"
}
trap on_exit EXIT
# bash 3.2 는 신호로 끝날 때 EXIT trap 에 직전 명령의 종료 코드를 준다. 신호마다 종료 코드를 정한다.
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# links_to_main <item> — worktree 의 항목이 main 의 같은 항목을 가리키는 링크이면 참. 링크 문자열의
# 표기는 따지지 않는다. main 의 항목이 끊어진 링크이면 -ef 로 비교할 수 없어 링크 문자열로 확인한다.
links_to_main() {
  [ -L "$WT/$1" ] || return 1
  [ "$WT/$1" -ef "$MAIN/$1" ] || [ "$(readlink "$WT/$1")" = "$MAIN/$1" ]
}

# copy_except <from-dir> <to-dir> <name>... — 이름이 <name> 중 하나인 항목만 빼고 복사한다.
copy_except() {
  local from="$1" to="$2" entry name
  shift 2
  mkdir "$to"
  for entry in "$from"/* "$from"/.[!.]* "$from"/..?*; do
    exists "$entry" || continue
    for name in "$@"; do
      [ "${entry##*/}" != "$name" ] || continue 2
    done
    cp -R "$entry" "$to/"
  done
}

# copy_mode <from> <to> — GNU stat 과 BSD stat 의 형식을 차례로 쓴다.
copy_mode() {
  local mode
  mode="$(stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1")"
  chmod "$mode" "$2"
}

# add_dir_write <dir> — 폴더와 모든 하위 폴더에 소유자 쓰기 권한을 준다(링크는 따라가지 않는다).
add_dir_write() { find "$1" -type d -exec chmod u+w {} +; }

# clean_recorded_tmp — 끊긴 이전 실행의 임시 폴더를 지운다. 기록 파일에 적힌, 이 스크립트가 만든 이름의
# 실제 폴더만 지운다. 읽기 전용 폴더를 복사하다 끊겼을 수 있어 먼저 쓰기 권한을 준다.
clean_recorded_tmp() {
  local name
  exists "$TMP_RECORD" || return 0
  name="$(cat "$TMP_RECORD")"
  case "$name" in
    */*) ;;
    .provision-tmp.*)
      if [ -d "$WT/$name" ] && [ ! -L "$WT/$name" ]; then
        add_dir_write "$WT/$name"
        rm -rf "${WT:?}/$name"
      fi ;;
  esac
  rm -f "$TMP_RECORD"
}

# make_tmp — 임시 폴더를 만든 뒤 이름을 기록한다. 만들지 못하면 아무것도 바꾸지 않고 끝낸다.
make_tmp() {
  TMP_DIR="$(mktemp -d "$WT/.provision-tmp.XXXXXX")" || { echo "could not create a temporary folder in $WT" >&2; exit 1; }
  if ! printf '%s\n' "${TMP_DIR##*/}" > "$TMP_RECORD"; then
    rmdir "$TMP_DIR"
    rm -f "$TMP_RECORD"
    echo "could not write $TMP_RECORD" >&2
    exit 1
  fi
  # 끊겨서 남아도 안의 사본이 git status 에 드러나지 않게 폴더가 자신을 무시한다.
  printf '*\n' > "$TMP_DIR/.gitignore"
}

# finish_tmp — 사본을 모두 옮긴 임시 폴더와 기록을 지운다.
finish_tmp() {
  rm "$TMP_DIR/.gitignore"
  rmdir "$TMP_DIR"
  rm "$TMP_RECORD"
}

# stage_copy <item> — 임시 폴더에 사본을 만든다. 폴더 사본은 원본 권한에 소유자 쓰기를 더한다: macOS 는
# 읽기 전용 폴더를 다른 폴더로 옮기지 못하고 git worktree remove 는 지우지 못한다.
stage_copy() {
  local from="$MAIN/$1" to="$TMP_DIR/$1"
  if [ ! -d "$from" ]; then
    cp "$from" "$to"
    return
  fi
  if [ "$1" = .claude ]; then
    # shellcheck disable=SC2086  # 공백으로 나눈 고정 이름 목록
    copy_except "$from" "$to" $CLAUDE_SKIP
  else
    copy_except "$from" "$to"
  fi
  copy_mode "$from" "$to"
  add_dir_write "$to"
}

# 판정: 위에서부터 처음 맞는 경우를 적용한다.
TO_COPY=""
TO_CONVERT=""
TO_LINK=""
MAIN_LINKS=""
for item in $COPY_ITEMS; do
  if ! exists "$MAIN/$item"; then continue; fi
  if is_tracked "$item"; then continue; fi
  if [ -L "$MAIN/$item" ]; then
    MAIN_LINKS="$MAIN_LINKS $item"
    exists "$WT/$item" || TO_LINK="$TO_LINK $item"
  elif links_to_main "$item"; then
    TO_CONVERT="$TO_CONVERT $item"
  elif ! exists "$WT/$item"; then
    TO_COPY="$TO_COPY $item"
  fi
done
for item in $LINK_ITEMS; do
  if [ ! -e "$MAIN/$item" ] || exists "$WT/$item"; then continue; fi
  is_tracked "$item" || TO_LINK="$TO_LINK $item"
done

WT_GIT_DIR="$(git -C "$WT" rev-parse --absolute-git-dir)" || exit 1
TMP_RECORD="$WT_GIT_DIR/provision-tmp-path"
TMP_DIR=""
clean_recorded_tmp
if [ -n "$TO_COPY$TO_CONVERT" ]; then make_tmp; fi

for item in $TO_LINK; do ln -s "$MAIN/$item" "$WT/$item"; done
if [ -n "$TMP_DIR" ]; then
  # cp 는 umask 를 뺀 권한으로 만든다. 사본의 권한이 원본과 같도록 복사하는 동안만 비운다(임시 폴더는 700).
  umask 0
  for item in $TO_COPY $TO_CONVERT; do stage_copy "$item"; done
  umask "$OLD_UMASK"
  for item in $TO_COPY $TO_CONVERT; do
    if [ -L "$WT/$item" ]; then rm "$WT/$item"; fi
    mv "$TMP_DIR/$item" "$WT/$item"
  done
  finish_tmp
fi
echo "[2] copied:${TO_COPY:- (none — all tracked/present/absent)}"
if [ -n "$TO_CONVERT" ]; then echo "[2] converted:$TO_CONVERT"; fi
echo "[2] symlinks injected:${TO_LINK:- (none — all tracked/present/absent)}"
for item in $MAIN_LINKS; do
  if links_to_main "$item"; then
    echo "[2] WARN $item is a symlink in $MAIN, so it stays a symlink here — reading it from the shell can stop at a permission prompt" >&2
  fi
done

# --- 3. .harness copy (blocker-2: dev-context.js __dirname 기준 → symlink 시 main 격리붕괴) ---
# tracked 면 worktree add 가 실파일로 제공 → 아래 존재 검사가 skip(exclude 불요).
# 가상환경(.harness/runtime/.venv)은 경로에 묶여 있어 복사하지 않고 7단계에서 새로 설치한다.
# 임시 이름으로 복사한 뒤 이름을 바꾼다: 끊긴 실행이 불완전한 .harness 를 남기면 재실행이 있는 것으로 보고 건너뛴다.
HARNESS_TMP="$WT/.harness.provision-tmp"

copy_harness() {
  local from="$MAIN/.harness"
  # .harness 나 runtime 이 링크이면 링크만 복사되므로 가상환경이 딸려 오지 않는다.
  if [ -L "$from" ] || [ -L "$from/runtime" ] || [ ! -d "$from/runtime" ]; then
    cp -R "$from" "$HARNESS_TMP"
  else
    copy_except "$from" "$HARNESS_TMP" runtime
    copy_except "$from/runtime" "$HARNESS_TMP/runtime" .venv
    # 새로 만든 두 폴더의 권한을 원본과 맞춘다. 쓰기 권한이 없을 수 있어 복사가 끝난 뒤에 한다.
    copy_mode "$from/runtime" "$HARNESS_TMP/runtime"
    copy_mode "$from" "$HARNESS_TMP"
  fi
  mv "$HARNESS_TMP" "$WT/.harness"
}

rm -rf "${WT:?}/.harness.provision-tmp"
if [ -e "$WT/.harness" ] || [ -L "$WT/.harness" ]; then
  echo "[3] .harness exists — skip"
else
  copy_harness
  echo "[3] .harness copied"
fi

# --- 4. env copy (격리, 값 변경 안전). .secrets 는 never-tracked → 있으면 copy ---
# 2단계와 같은 임시 폴더에서 복사한 뒤 이름을 바꾼다: 일부만 복사된 .secrets 가 남으면 재실행이 건너뛴다.
if [ -e "$WT/.secrets" ]; then
  echo "[4] .secrets exists — skip"
elif [ -e "$MAIN/.secrets" ]; then
  make_tmp
  cp -R "$MAIN/.secrets" "$TMP_DIR/.secrets"
  # macOS 는 읽기 전용 폴더를 다른 폴더로 옮기지 못한다. 링크는 링크로 복사되므로 건드리지 않는다.
  if [ -d "$TMP_DIR/.secrets" ] && [ ! -L "$TMP_DIR/.secrets" ]; then add_dir_write "$TMP_DIR/.secrets"; fi
  mv "$TMP_DIR/.secrets" "$WT/.secrets"
  finish_tmp
  echo "[4] .secrets copied"
else
  echo "[4] no .secrets — skip"
fi

# --- 5. docs/_local per-worktree 실디렉토리 (blocker-1: codex workspace-write 가
#         worktree 밖 symlink 쓰기 차단) + 로컬 토픽 폴더(리뷰 보고서 등) copy ---
# 토픽 문서(docs/topics/<topic>/)는 base 체크아웃이 제공하므로 복사하지 않는다.
# docs·docs/_local·상태 사본이 링크면 쓰기(특히 scope-topic 의 토픽 삭제)가 링크를 거쳐 main 에 닿으므로 멈춘다.
LINKED=""
for item in docs docs/_local docs/_local/topics "docs/_local/topics/$TOPIC" docs/_local/dev-context.json; do
  if [ -L "$WT/$item" ]; then LINKED="$LINKED $item"; fi
done
if [ -n "$LINKED" ]; then
  echo "[5] symlink found:$LINKED — run teardown, then provision again" >&2
  exit 1
fi
mkdir -p "$WT/docs/_local/topics"
if [ -d "$MAIN/docs/_local/topics/$TOPIC" ]; then
  if [ ! -e "$WT/docs/_local/topics/$TOPIC" ]; then
    cp -R "$MAIN/docs/_local/topics/$TOPIC" "$WT/docs/_local/topics/$TOPIC"
    echo "[5] local topic folder copied: docs/_local/topics/$TOPIC"
  else
    echo "[5] local topic folder exists — skip"
  fi
else
  echo "[5] no local topic folder in main — skip"
fi
# dev-context.json per-worktree (대상 토픽만 남김). main 에 없으면(/flow-spec 전) 방어적 skip.
if [ ! -f "$WT/docs/_local/dev-context.json" ] && [ -f "$MAIN/docs/_local/dev-context.json" ]; then
  cp "$MAIN/docs/_local/dev-context.json" "$WT/docs/_local/dev-context.json"
  echo "[5] dev-context.json provisioned (per-worktree)"
elif [ ! -f "$MAIN/docs/_local/dev-context.json" ]; then
  echo "[5] WARN: main docs/_local/dev-context.json not found — re-provision after /flow-spec" >&2
fi
# 복사 여부와 무관하게 실행마다 사본을 대상 토픽만 남기도록 정리하고 current_topic 을 대상 토픽으로 둔다.
# worktree .harness 사본은 옛 버전일 수 있으므로, 실행 중인 provision.sh 와 같은 배포본인 hub CLI 를 쓴다.
# 상태 파일은 resolve_base 와 같이 DEV_CONTEXT_PATH 로 고정한다. 실패(대상 토픽 없음 → 3)는 set -e 로 그대로 종료한다.
if [ -f "$WT/docs/_local/dev-context.json" ]; then
  DEV_CONTEXT_PATH="$WT/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/dev-context.js" scope-topic --topic="$TOPIC"
  echo "[5] state copy scoped to $TOPIC"
fi

# --- 6. git status 누출 처리: 지금 미추적으로 드러나는 주입 후보를 공용 $MAIN/.git/info/exclude 에 등록.
#         공용 exclude 는 브랜치 독립·전 worktree 적용이라 커밋된 .gitignore 상태와
#         무관하게 worktree status 를 clean 하게 유지한다. symlink 는 slash-less 패턴만
#         매칭되므로 slash 없이 등록한다. 이번 실행에서 넣었는지는 보지 않는다. ---
# 여기서부터는 on_exit 가 할 일이 없다. 신호 처리도 되돌려 7단계의 설치 중에 신호를 받으면 바로 끝난다.
trap - EXIT HUP INT TERM
register_exposed

# --- 7. 생성물 복원: node_modules 재생성 (package.json 있을 때만) ---
# worktree 에서 git 이 추적하는 lockfile 로 패키지 관리자를 정하고 고정 설치한다(lockfile 을 쓰지 않음).
# 판별 불가(lockfile 없음·여러 관리자)·명령 없음·설치 실패는 [7] WARN 한 줄을 stderr 로 내고 계속한다.
# 추적되지 않는 lockfile 은 판별에 쓰지 않고 지우거나 옮기지도 않는다(9단계 git status 에 드러나
# 시작 검증이 멈춘다).

# detect_lockfiles — 추적 lockfile 목록(LOCKS)과 중복 없는 관리자 목록(PMS)을 공백 구분으로 채운다.
# 인덱스가 돌려준 경로가 루트의 후보 이름과 정확히 같을 때만 추적으로 본다(같은 이름 디렉터리 하위 파일 제외).
detect_lockfiles() {
  LOCKS=""
  PMS=""
  local f pm
  for f in pnpm-lock.yaml package-lock.json yarn.lock bun.lock bun.lockb; do
    [ "$(git -C "$WT" ls-files -- "$f")" = "$f" ] || continue
    case "$f" in
      pnpm-lock.yaml) pm=pnpm ;;
      package-lock.json) pm=npm ;;
      yarn.lock) pm=yarn ;;
      *) pm=bun ;;
    esac
    LOCKS="${LOCKS:+$LOCKS }$f"
    case " $PMS " in
      *" $pm "*) ;;
      *) PMS="${PMS:+$PMS }$pm" ;;
    esac
  done
}

# install_deps — detect_lockfiles 결과로 고정 설치한다. 명령은 고정 리터럴만 쓴다.
# 명령을 위치 매개변수로 두고 "$@" 로 실행해 bash·zsh 모두에서 단어 분리에 의존하지 않는다.
install_deps() {
  local pm cmd update_cmd
  if [ -z "$PMS" ]; then
    echo "[7] WARN no tracked lockfile (pnpm-lock.yaml, package-lock.json, yarn.lock, bun.lock, bun.lockb) — install skipped. Install dependencies manually in $WT." >&2
    return 0
  fi
  case "$PMS" in
    *" "*)
      echo "[7] WARN tracked lockfiles of more than one package manager ($LOCKS) — install skipped. Keep one package manager's lockfile, or install manually in $WT." >&2
      return 0 ;;
  esac
  pm="$PMS"
  case "$pm" in
    pnpm) set -- pnpm install --frozen-lockfile; update_cmd="pnpm install" ;;
    npm) set -- npm ci; update_cmd="npm install" ;;
    yarn) set -- yarn install --frozen-lockfile; update_cmd="yarn install" ;;
    bun) set -- bun install --frozen-lockfile; update_cmd="bun install" ;;
    *) echo "[7] WARN unknown package manager $pm — install skipped" >&2; return 0 ;;
  esac
  cmd="$*"
  if ! command -v "$pm" >/dev/null 2>&1; then
    echo "[7] WARN $pm not found in PATH — install skipped. Install $pm, then run in $WT: $cmd" >&2
    return 0
  fi
  if ( cd "$WT" && "$@" >/dev/null 2>&1 ); then
    echo "[7] $cmd done"
  else
    echo "[7] WARN $cmd failed (the lockfile may not match package.json) — run it in $WT to see the error. If the lockfile is stale, run $update_cmd there and commit the updated lockfile." >&2
  fi
}

if [ -f "$WT/package.json" ]; then
  detect_lockfiles
  install_deps
else
  echo "[7] no package.json — install skip"
fi

# 하네스 Python 환경 설치. 준비된 환경이면 setup.sh 가 아무것도 바꾸지 않는다. 실패하면 경고하고 계속한다.
# .harness 가 링크이면 main 의 환경을 바꾸게 되므로 실행하지 않는다.
setup_runtime() {
  local setup log reason code=0
  if [ -n "$SELF_SYNCED" ] || [ -L "$WT/.harness" ] || [ ! -f "$WT/.harness/runtime/setup.sh" ]; then
    return 0
  fi
  setup="$(cd "$WT" && pwd -P)/.harness/runtime/setup.sh"
  log="$(bash "$setup" 2>&1)" || code=$?
  if [ "$code" -eq 0 ]; then
    echo "[7] harness Python environment ready"
    return 0
  fi
  # LC_ALL=C: 출력에 깨진 글자가 있으면 sed 가 실패한다.
  reason="$(printf '%s\n' "$log" | LC_ALL=C sed -n 's/^harness-runtime setup: error: //p' | tail -n 1)" || reason=""
  echo "[7] WARN harness Python environment setup failed: ${reason:-setup.sh ended with exit code $code}; to repair it, run: bash '$(printf '%s' "$setup" | sed "s/'/'\\\\''/g")'" >&2
}
setup_runtime

# --- 9. 격리 프로브 + git status 검증 ---
echo "=== isolation probe (worktree .harness → worktree dev-context) ==="
# 상태 파일을 지정하지 않고 스크립트 위치(__dirname)로 찾게 해, .harness 가 main 링크가 된
# blocker-2 회귀를 잡는다. 상위 환경의 DEV_CONTEXT_PATH 는 지워 다른 파일을 읽지 않게 한다.
env -u DEV_CONTEXT_PATH node "$WT/.harness/scripts/dev-context.js" read --field=current_topic || true
echo "=== worktree git status (expect clean) ==="
git -C "$WT" status --short || true

echo ""
echo "[wf-worktree-context] provisioned: $WT"
echo "Next: run /flow-* in a worktree-rooted Claude session opened in that directory."
