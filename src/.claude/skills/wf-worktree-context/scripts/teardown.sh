#!/usr/bin/env bash
# wf-worktree-context — worktree teardown (토픽 제거 판정 → 로컬 폴더 판정 → 가드 → 사용 중 판정 → 제거)
#
# /flow-done 은 worktree 세션에서 실행되어 worktree 의 docs/_local/dev-context.json 에서 토픽을 지우고
# 로컬 토픽 폴더(docs/_local/topics/<topic>/)를 지운다. 추적 토픽 문서는 토픽 브랜치 커밋에 남으므로
# worktree 를 지워도 잃지 않는다. 그래서 가드는 "worktree dev-context 에 토픽이 남아 있는가" 하나다.
# docs/_local 은 gitignored 라 git worktree remove 가 --force 없이도 함께 지운다.
#
# 판정 순서 (단계 1–6 은 판정만 하고 아무것도 바꾸지 않는다):
#   1. worktree 존재
#   2. 토픽 판정 — $WT/docs/_local/dev-context.json 이 심볼릭 링크가 아닌 일반 파일이어야 하고
#      (상위 docs·docs/_local 도 링크가 아니어야 한다),
#      DEV_CONTEXT_PATH=<그 파일> node $MAIN/.harness/scripts/dev-context.js read --topic=<topic> --field=phase 가
#      exit 3 + stderr "read: topic '<topic>' not found" 면 제거됨, exit 0 이면 남음, 그 밖은 판정 불가(4).
#      dev-context.js 는 topics 가 없거나 객체가 아니면 빈 목록으로 읽으므로, 그 전에 파일을 직접 읽어
#      최상위 topics 가 일반 객체인지 확인한다(아니면 판정 불가 — 손상된 상태 파일을 "제거됨"으로 보지 않는다)
#   3. 로컬 폴더 판정 — $WT/docs/_local/topics/<topic> 의 일반 파일 목록. 판정 불가면 4
#   4. 토픽 가드 — 토픽이 남아 있고 --discard-unfinished 가 없으면 거부(3)
#   5. 사용 중 판정 — lsof -n -P -d cwd -F pcn 으로 worktree 물리 경로와 같거나
#      그 아래(<경로>/)에 작업 디렉토리를 둔 프로세스를 찾는다 (형제 경로 <topic>2 는 제외).
#      lsof 는 LC_ALL=C 로 실행하고, 기준 경로의 ASCII 밖 바이트는 lsof 와 같이 \xNN 으로 바꿔 비교한다.
#      있으면 거부(6). lsof 없음·물리 경로를 얻지 못함·경로에 제어 문자나 백슬래시가 있음·
#      비-0 이면서 일치 없음·빈 출력이면 판정 불가(4)
#   6. 제거 직전 재검사 — 5 와 같은 판정을 git worktree remove 직전에 다시 한다.
#      사용 중이거나 판정 불가면 worktree 를 남기고 7
#   7. worktree 제거 → (--discard-unfinished 이고 토픽이 남아 있었으면) [discard] 목록 → [result] 줄
#
# Usage:
#   teardown.sh <topic> [--main <path>] [--force] [--discard-unfinished]
#
#   --force               worktree 에 git 미커밋 변경이 있어도 제거 (git worktree remove --force).
#                         토픽 가드·판정 불가·사용 중 판정·제거 직전 재검사는 넘지 않는다
#   --discard-unfinished  토픽 가드만 넘는다 — 토픽이 남아 있어도(/flow-done 전) 제거하고, 버린 로컬 토픽
#                         폴더 파일 목록을 stdout 에 남긴다. 판정 불가(4)·사용 중(6)·재검사 실패(7)는 넘지 않는다
#   그 밖의 옵션(아카이브 시절의 옵션 포함)은 알 수 없는 옵션이라 사용법 오류(2)다.
#
# 종료 코드 (exit code):
#   0  성공
#   1  worktree 없음, 또는 git worktree remove 실패
#   2  사용법 오류 (알 수 없는 옵션, 토픽 이름이 A-Za-z0-9_- 밖이거나 - 로 시작하거나 null 이면 포함)
#   3  토픽 가드 거부 — worktree dev-context 에 토픽이 남아 있다. main 과 worktree 를 바꾸지 않았다
#   4  판정 불가 (worktree dev-context 없음·링크·파싱 실패, 로컬 폴더 경로 유형 오류·탐색 실패,
#      사용 중 판정 불가) — main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다
#   6  사용 중 — worktree 안에 작업 디렉토리를 둔 프로세스가 있다. main 과 worktree 를 바꾸지 않았다.
#      어떤 플래그도 넘지 않는다. 프로세스마다 stderr 에 다음 한 줄을 쓴다.
#        [in-use] pid=<pid> cmd=<command>
#   7  제거 직전 재검사 실패 — worktree 를 남겼고 바뀐 것은 없다. 어떤 플래그도 넘지 않는다.
#      사용 중이면 프로세스마다 stderr 에 [in-use] 줄을, 판정 불가면 stderr 에 다음 한 줄을 쓴다.
#        [undecidable] <reason>
#      같은 인자로 다시 실행해도 안전하다.
#
# 결과 줄: 종료 코드 0 인 모든 실행은 stdout 마지막 줄에 다음 한 줄을 쓴다.
#   [result] topic=<removed|discarded> discarded=<N>
#   removed   worktree dev-context 에 토픽이 없었다 (N=0)
#   discarded --discard-unfinished 로 남은 토픽을 버렸다 (N=버린 로컬 토픽 폴더 파일 수)

USAGE="usage: teardown.sh <topic> [--main <path>] [--force] [--discard-unfinished]"

# 판정 불가 사유 누적 (한 항목 한 줄).
note_undecidable() {
  UNDECIDABLE="${UNDECIDABLE}$(printf '  %q: %s' "$1" "$2")"$'\n'
}

# judge_path <path> <parent>... — 상위를 바깥부터 확인한 뒤 경로를 판정해 JUDGE 에 넣는다.
#   absent      상위나 경로가 없음 (부재 확인)
#   dir         디렉토리로 존재
#   undecidable 판정 불가 (사유는 UNDECIDABLE 에 기록)
judge_path() {
  local p="$1" parent
  shift
  for parent in "$@"; do
    if [ ! -e "$parent" ] && [ ! -L "$parent" ]; then JUDGE="absent"; return 0; fi
    if [ -L "$parent" ]; then
      note_undecidable "$parent" "parent is a symbolic link"; JUDGE="undecidable"; return 0
    fi
    if [ ! -d "$parent" ]; then
      note_undecidable "$parent" "parent is not a directory"; JUDGE="undecidable"; return 0
    fi
    if [ ! -x "$parent" ]; then
      note_undecidable "$parent" "parent is not searchable"; JUDGE="undecidable"; return 0
    fi
  done
  if [ ! -e "$p" ] && [ ! -L "$p" ]; then JUDGE="absent"; return 0; fi
  if [ -L "$p" ] || [ ! -d "$p" ]; then
    note_undecidable "$p" "not a directory"; JUDGE="undecidable"; return 0
  fi
  JUDGE="dir"
}

# judge_topic — 단계 2: worktree dev-context 로 토픽이 남았는지 판정해 TOPIC_STATE 에 넣는다.
#   removed  dev-context.js read 가 exit 3 + "read: topic '<topic>' not found"
#   remaining  exit 0
#   (빈 값)  판정 불가 (사유는 UNDECIDABLE 에 기록)
judge_topic() {
  local ctx="$WT/docs/_local/dev-context.json" parent err rc=0
  TOPIC_STATE=""
  for parent in "$WT/docs" "$WT/docs/_local"; do
    if [ -L "$parent" ]; then note_undecidable "$parent" "parent is a symbolic link"; return 0; fi
  done
  if [ -L "$ctx" ]; then note_undecidable "$ctx" "is a symbolic link"; return 0; fi
  if [ ! -e "$ctx" ]; then note_undecidable "$ctx" "not found"; return 0; fi
  if [ ! -f "$ctx" ]; then note_undecidable "$ctx" "not a regular file"; return 0; fi
  if ! command -v node >/dev/null 2>&1; then note_undecidable "$ctx" "node not found"; return 0; fi
  # dev-context.js 는 topics 가 없거나 객체가 아니면 {} 로 정규화해 "not found" 를 낸다.
  # 그 경우를 "제거됨"으로 보지 않도록 최상위 topics 가 일반 객체인지 먼저 확인한다.
  if ! node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const t=j&&typeof j==="object"?j.topics:undefined;process.exit(t&&typeof t==="object"&&!Array.isArray(t)?0:1)' "$ctx" >/dev/null 2>&1; then
    note_undecidable "$ctx" "unreadable, or top-level topics is not an object"
    return 0
  fi
  # stdout 은 버리고 stderr 만 받는다 (판정 근거는 종료 코드와 stderr 한 줄).
  err="$(DEV_CONTEXT_PATH="$ctx" node "$MAIN/.harness/scripts/dev-context.js" \
    read --topic="$TOPIC" --field=phase 2>&1 >/dev/null)" || rc=$?
  if [ "$rc" -eq 0 ]; then
    TOPIC_STATE="remaining"
  elif [ "$rc" -eq 3 ] && [ "$err" = "read: topic '$TOPIC' not found" ]; then
    TOPIC_STATE="removed"
  else
    note_undecidable "$ctx" "cannot read the topic state (dev-context.js exit $rc: ${err//$'\n'/ })"
  fi
}

# scan_local — 단계 3: 로컬 토픽 폴더의 일반 파일을 NUL 목록으로 LIST_LOCAL 에 받고
# 파일 수를 N_LOCAL 에 넣는다. 폴더가 없으면 0.
scan_local() {
  local p="$WT/docs/_local/topics/$TOPIC"
  N_LOCAL=0
  : > "$LIST_LOCAL"
  judge_path "$p" "$WT/docs" "$WT/docs/_local" "$WT/docs/_local/topics"
  if [ "$JUDGE" != "dir" ]; then return 0; fi
  if find "$p" -type f -print0 > "$LIST_LOCAL" 2>/dev/null; then
    N_LOCAL=$(( $(LC_ALL=C tr -cd '\0' < "$LIST_LOCAL" | wc -c) ))
  else
    : > "$LIST_LOCAL"
    note_undecidable "$p" "cannot traverse (find failed)"
  fi
}

# topic_guard — 단계 4: 토픽이 남아 있으면 stderr 에 이유·잃을 파일 목록을 쓰고 exit 3.
topic_guard() {
  {
    echo "topic guard: refusing to remove the worktree; topic '$TOPIC' is still in $WT/docs/_local/dev-context.json (exit 3)"
    if [ "$N_LOCAL" -ge 1 ]; then
      echo "local topic files that would be lost ($N_LOCAL):"
      print_list "$LIST_LOCAL"
    fi
    echo "Finish the topic with /flow-done in the worktree session, or pass --discard-unfinished to remove it anyway."
  } >&2
  exit 3
}

# print_list <list-file> — NUL 목록을 한 항목 한 줄(%q)로 출력한다.
print_list() {
  local f
  while IFS= read -r -d '' f; do printf '  %q\n' "$f"; done < "$1"
}

# phys_dir <dir> — 심볼릭 링크를 모두 푼 물리 경로. 실패하면 비-0.
phys_dir() {
  (cd -P -- "$1" 2>/dev/null && pwd -P)
}

# in_use_scan — worktree 물리 경로 안(같거나 <경로>/ 아래)에 작업 디렉토리를 둔 프로세스를 찾는다.
# lsof -n -P -d cwd -F pcn 의 p(pid)·c(명령)·n(경로) 줄만 읽고 다른 접두 줄은 무시한다.
# 결과 (첫 일치 행):
#   실행 불가 (lsof 없음·물리 경로 불가)          → IN_USE=undecidable
#   일치 1개 이상 (종료 코드 무관)                → IN_USE=busy, IN_USE_LINES 에 [in-use] 줄
#   (실행 불가에는 경로에 제어 문자·백슬래시가 있어 lsof 표기와 비교할 수 없는 경우도 든다)
#   exit 0 이고 출력 있음·일치 0                  → IN_USE=pass
#   그 밖 (비-0 이거나 빈 출력)·일치 0            → IN_USE=undecidable
# 판정 불가 사유는 IN_USE_REASON 에 넣는다.
in_use_scan() {
  local base out rc=0 line pid="" cmd=""
  IN_USE="undecidable"
  IN_USE_LINES=""
  IN_USE_REASON=""
  if ! command -v lsof >/dev/null 2>&1; then IN_USE_REASON="lsof not found"; return 0; fi
  if ! base=$(phys_dir "$WT"); then IN_USE_REASON="cannot resolve physical path of $WT"; return 0; fi
  # lsof 는 C 로케일에서 출력할 수 없는 바이트를 \xNN 으로 바꿔 쓴다. 기준 경로도 같은 규칙으로 바꾼다.
  # 제어 문자·백슬래시는 lsof 표기와 대응을 확정할 수 없으므로 판정 불가로 둔다.
  if [ -n "$(printf '%s' "$base" | LC_ALL=C tr -d '\040-\133\135-\176\200-\377')" ]; then
    IN_USE_REASON="worktree path has control characters or a backslash; cannot compare with lsof output"; return 0
  fi
  # set -e 아래에서 perl 실패가 스크립트를 끝내지 않도록 실패를 빈 값으로 받아 판정 불가로 돌린다.
  base="$(printf '%s' "$base" | LC_ALL=C perl -pe 's/([\x80-\xff])/sprintf("\\x%02x", ord $1)/ge' 2>/dev/null)" || base=""
  if [ -z "$base" ]; then IN_USE_REASON="cannot encode worktree path for lsof comparison"; return 0; fi
  out="$(LC_ALL=C lsof -n -P -d cwd -F pcn 2>/dev/null)" || rc=$?
  while IFS= read -r line; do
    case "$line" in
      p*) pid="${line#p}"; cmd="" ;;
      c*) cmd="${line#c}" ;;
      n*)
        case "${line#n}" in
          "$base"|"$base"/*) IN_USE_LINES="${IN_USE_LINES}[in-use] pid=$pid cmd=$cmd"$'\n' ;;
        esac ;;
    esac
  done <<< "$out"
  if [ -n "$IN_USE_LINES" ]; then IN_USE="busy"
  elif [ "$rc" -eq 0 ] && [ -n "$out" ]; then IN_USE="pass"
  elif [ -z "$out" ]; then IN_USE_REASON="lsof exited $rc with no output"
  else IN_USE_REASON="lsof exited $rc without a matching entry"
  fi
}

# in_use_guard — 단계 5: 사용 중이면 exit 6, 판정 불가면 exit 4. 아무것도 바꾸지 않는다.
in_use_guard() {
  in_use_scan
  case "$IN_USE" in
    pass) return 0 ;;
    busy)
      {
        printf '%s' "$IN_USE_LINES"
        echo "worktree is in use: the processes above have their working directory inside $WT; nothing was changed (exit 6)."
        echo "Close those sessions or processes and run teardown again. No flag bypasses this check."
      } >&2
      exit 6 ;;
    *)
      {
        echo "cannot judge whether the worktree is in use; nothing was changed (exit 4):"
        echo "  $IN_USE_REASON"
        echo "Fix the cause above and run teardown again. No flag bypasses this check."
      } >&2
      exit 4 ;;
  esac
}

# in_use_recheck — git worktree remove 직전 재검사. 통과가 아니면 stderr 에 [in-use] 줄
# 또는 [undecidable] 줄을 쓰고 exit 7. 이 시점까지 바뀐 것은 없다.
in_use_recheck() {
  in_use_scan
  if [ "$IN_USE" = "pass" ]; then return 0; fi
  if [ "$IN_USE" = "busy" ]; then
    {
      printf '%s' "$IN_USE_LINES"
      echo "worktree is in use; the worktree was kept and nothing was changed (exit 7)."
    } >&2
  else
    {
      printf '[undecidable] %s\n' "${IN_USE_REASON//$'\n'/ }"
      echo "cannot judge whether the worktree is in use; the worktree was kept and nothing was changed (exit 7)."
    } >&2
  fi
  echo "Run the same teardown again after fixing the cause." >&2
  exit 7
}

main() {
  set -euo pipefail

  TOPIC=""
  MAIN=""
  FORCE=""
  DISCARD=""

  while [ $# -gt 0 ]; do
    case "$1" in
      --main)
        if [ $# -lt 2 ]; then echo "$USAGE" >&2; exit 2; fi
        MAIN="$2"; shift 2 ;;
      --force) FORCE="1"; shift ;;
      --discard-unfinished) DISCARD="1"; shift ;;
      --*) echo "unknown flag: $1" >&2; echo "$USAGE" >&2; exit 2 ;;
      *) if [ -z "$TOPIC" ]; then TOPIC="$1"; shift; else echo "unexpected arg: $1" >&2; exit 2; fi ;;
    esac
  done

  if [ -z "$TOPIC" ]; then
    echo "$USAGE" >&2
    exit 2
  fi
  # provision.sh 와 같은 토픽 이름 규칙. 경로 조립에 쓰이므로 ../ 같은 값을 막는다.
  case "$TOPIC" in
    -*|*[!A-Za-z0-9_-]*)
      echo "invalid topic name: $TOPIC (allowed: A-Za-z0-9_-)" >&2
      exit 2 ;;
  esac
  if [ "$TOPIC" = "null" ]; then
    echo "invalid topic name: null (reserved)" >&2
    exit 2
  fi

  if [ -z "$MAIN" ]; then MAIN="$(git rev-parse --show-toplevel)"; fi
  MAIN="$(cd "$MAIN" && pwd)"
  WT="$(dirname "$MAIN")/$(basename "$MAIN").worktrees/$TOPIC"

  # --- 단계 1: worktree 존재 ---
  if [ ! -d "$WT" ]; then
    echo "worktree not found: $WT" >&2
    exit 1
  fi

  UNDECIDABLE=""
  LIST_LOCAL="$(mktemp)"
  trap 'rm -f "$LIST_LOCAL"' EXIT

  # --- 단계 2·3: 토픽 판정 + 로컬 토픽 폴더 판정 ---
  judge_topic
  scan_local
  if [ -n "$UNDECIDABLE" ]; then
    {
      echo "cannot judge the topic state or the local topic folder; nothing was changed (exit 4):"
      printf '%s' "$UNDECIDABLE"
      echo "Fix the paths, permissions, or state file above and run teardown again. No flag bypasses this check."
    } >&2
    exit 4
  fi

  # --- 단계 4: 토픽 가드 (--discard-unfinished 만 넘는다) ---
  if [ "$TOPIC_STATE" = "remaining" ] && [ -z "$DISCARD" ]; then topic_guard; fi

  # --- 단계 5: 사용 중 판정 (어떤 플래그도 넘지 않는다) ---
  in_use_guard

  # --- 단계 6: 사용 중 재검사: 판정 뒤 들어온 프로세스를 제거 직전에 다시 본다 (통과가 아니면 exit 7) ---
  in_use_recheck

  # 토픽은 제거됐는데 로컬 파일이 남은 비정상 상태: 제거는 하되 무엇이 사라지는지 stderr 에 남긴다.
  if [ "$TOPIC_STATE" = "removed" ] && [ "$N_LOCAL" -gt 0 ]; then
    {
      echo "note: topic already removed but $N_LOCAL local files remain and will be deleted with the worktree:"
      print_list "$LIST_LOCAL"
    } >&2
  fi

  # --- 단계 7: worktree 제거 (--force 는 git 의 미커밋 거부만 넘는다) ---
  local rc=0
  if [ -n "$FORCE" ]; then
    git -C "$MAIN" worktree remove --force "$WT" || rc=$?
  else
    git -C "$MAIN" worktree remove "$WT" || rc=$?
  fi
  if [ "$rc" -ne 0 ]; then
    echo "git worktree remove failed (exit $rc): $WT" >&2
    exit 1
  fi
  echo "worktree removed: $WT"
  # 제거에 성공한 뒤에만 버린 파일 목록을 남긴다 (목록은 worktree 밖 임시 파일).
  local state="removed" discarded=0
  if [ "$TOPIC_STATE" = "remaining" ]; then
    state="discarded"
    discarded="$N_LOCAL"
    echo "[discard] unfinished topic '$TOPIC' removed; local topic files discarded ($N_LOCAL):"
    print_list "$LIST_LOCAL"
  fi
  echo "Branch feature/$TOPIC remains — delete it separately with git branch -D if needed."
  printf '[result] topic=%s discarded=%s\n' "$state" "$discarded"
}

# 테스트가 source 해 함수를 재정의할 수 있게, 직접 실행할 때만 main 을 부른다.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
