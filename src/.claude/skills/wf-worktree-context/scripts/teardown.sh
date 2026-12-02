#!/usr/bin/env bash
# wf-worktree-context — worktree teardown (아카이브 가드 → sync-back → 제거)
#
# docs/_local 은 per-worktree 실디렉토리라 /flow-done 이 아카이브한
# docs/_local/done/<topic>/ 가 worktree 에만 존재한다. docs/_local 은 gitignored 라
# git worktree remove 가 --force 없이도 함께 지우므로, 제거 전에 스크립트가 판정한다.
#
# 판정 순서 (단계 1·2 는 판정만 하고 아무것도 바꾸지 않는다):
#   1. worktree 토픽 경로 판정 — $WT/docs/_local/{done,backlog,active}/<topic> 의 일반 파일 수
#   2. main 경로 판정 (done 파일 1개 이상일 때) — main 원본 backlog/active, sync-back 목적지,
#      목적지의 물리 경로가 worktree 안인지
#   3. 아카이브 가드 (--keep-worktree 없을 때) — done 파일 0개 또는 backlog·active 파일 1개 이상이면 거부
#   4. sync-back (done 파일 1개 이상) → 원본 폐기 → (--keep-worktree 면 종료) → worktree 제거
#
# Usage:
#   teardown.sh <topic> [--main <path>] [--force] [--discard-unarchived] [--keep-worktree] [--keep-original]
#
#   --force               worktree 에 미커밋 변경이 있어도 제거 (git worktree remove --force).
#                         아카이브 가드는 넘지 않는다
#   --discard-unarchived  아카이브 가드만 넘는다 — 아카이브되지 않은 backlog·active 파일을 버리고 제거.
#                         버린 파일 목록을 stdout 에 남긴다. 판정 불가(종료 코드 4)는 넘지 않는다
#   --keep-worktree       sync-back 만 하고 worktree 는 남긴다 (가드 미적용)
#   --keep-original       sync-back 후에도 main 의 원본 backlog/active 핸드오프본을 폐기하지 않는다
#
# 종료 코드 (exit code):
#   0  성공
#   1  worktree 없음, 또는 cp·rm·git worktree remove 실패
#   2  사용법 오류
#   3  아카이브 가드 거부 — main 과 worktree 를 바꾸지 않았다
#   4  판정 불가 (토픽 경로 유형 오류·상위 경로 조회 불가·탐색 실패·목적지가 worktree 안) —
#      main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다
#
# 결과 줄: 종료 코드 0 인 모든 실행은 stdout 마지막 줄에 다음 한 줄을 쓴다.
#   [result] synced=<yes|no> originals=<purged|kept|absent|untouched> discarded=<N>

USAGE="usage: teardown.sh <topic> [--main <path>] [--force] [--discard-unarchived] [--keep-worktree] [--keep-original]"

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

# scan_stage <stage> <list-file> — worktree 토픽 경로의 일반 파일을 NUL 목록으로 <list-file> 에 받고
# 파일 수를 SCAN_COUNT 에 넣는다. stage 마다 다른 목록 파일을 받는다.
scan_stage() {
  local stage="$1" list="$2" p="$WT/docs/_local/$1/$TOPIC"
  SCAN_COUNT=0
  judge_path "$p" "$WT/docs" "$WT/docs/_local" "$WT/docs/_local/$stage"
  if [ "$JUDGE" != "dir" ]; then return 0; fi
  if find "$p" -type f -print0 > "$list" 2>/dev/null; then
    SCAN_COUNT=$(( $(tr -cd '\0' < "$list" | wc -c) ))
  else
    : > "$list"
    note_undecidable "$p" "cannot traverse (find failed)"
  fi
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

# judge_main_paths — 단계 2: main 원본과 sync-back 목적지 판정 + 목적지 물리 경로 비교.
judge_main_paths() {
  local base="$MAIN/docs/_local" target wt_phys target_phys
  judge_path "$base/backlog/$TOPIC" "$MAIN/docs" "$base" "$base/backlog"
  ORIG_BACKLOG="$JUDGE"
  judge_path "$base/active/$TOPIC" "$MAIN/docs" "$base" "$base/active"
  ORIG_ACTIVE="$JUDGE"
  judge_path "$base/done/$TOPIC" "$MAIN/docs" "$base" "$base/done"

  # 비교 대상: $MAIN/docs/_local, 없으면 존재하는 가장 깊은 상위.
  if [ -e "$base" ] || [ -L "$base" ]; then target="$base"
  elif [ -e "$MAIN/docs" ] || [ -L "$MAIN/docs" ]; then target="$MAIN/docs"
  else target="$MAIN"
  fi
  if ! wt_phys=$(phys_dir "$WT"); then
    note_undecidable "$WT" "cannot resolve physical path"; return 0
  fi
  if ! target_phys=$(phys_dir "$target"); then
    note_undecidable "$target" "cannot resolve physical path"; return 0
  fi
  case "$target_phys" in
    "$wt_phys"|"$wt_phys"/*) note_undecidable "$target" "destination inside worktree ($target_phys)" ;;
  esac
}

# archive_guard — 단계 3: 거부 조건이 있으면 stderr 에 조건·목록을 쓰고 exit 3.
archive_guard() {
  local residual=$((N_BACKLOG + N_ACTIVE))
  if [ "$N_DONE" -ge 1 ] && [ "$residual" -eq 0 ]; then return 0; fi
  {
    echo "archive guard: refusing to remove the worktree; unarchived topic artifacts would be lost (exit 3)"
    if [ "$N_DONE" -eq 0 ]; then
      echo "  (a) no done archive: docs/_local/done/$TOPIC has 0 regular files"
    fi
    if [ "$residual" -ge 1 ]; then
      echo "  (b) unarchived artifacts remain: $residual regular file(s) under docs/_local/{backlog,active}/$TOPIC"
      echo "files that would be lost:"
      print_list "$LIST_BACKLOG"
      print_list "$LIST_ACTIVE"
    fi
    echo "Finish the archive (/flow-done) in the worktree, or pass --discard-unarchived to discard them."
  } >&2
  exit 3
}

# originals_state <synced> — [result] 의 originals 값. 1b 의 폐기 대상과 같은 단계 2 결과를 쓴다.
originals_state() {
  if [ -z "$1" ]; then echo "untouched"
  elif [ "$ORIG_BACKLOG" = "absent" ] && [ "$ORIG_ACTIVE" = "absent" ]; then echo "absent"
  elif [ -n "$KEEP_ORIGINAL" ]; then echo "kept"
  else echo "purged"
  fi
}

# print_result <synced> <discarded> — 종료 코드 0 경로의 stdout 마지막 줄.
print_result() {
  printf '[result] synced=%s originals=%s discarded=%s\n' \
    "$([ -n "$1" ] && echo yes || echo no)" "$(originals_state "$1")" "$2"
}

main() {
  set -euo pipefail

  TOPIC=""
  MAIN=""
  FORCE=""
  DISCARD=""
  KEEP=""
  KEEP_ORIGINAL=""

  while [ $# -gt 0 ]; do
    case "$1" in
      --main)
        if [ $# -lt 2 ]; then echo "$USAGE" >&2; exit 2; fi
        MAIN="$2"; shift 2 ;;
      --force) FORCE="1"; shift ;;
      --discard-unarchived) DISCARD="1"; shift ;;
      --keep-worktree) KEEP="1"; shift ;;
      --keep-original) KEEP_ORIGINAL="1"; shift ;;
      --*) echo "unknown flag: $1" >&2; echo "$USAGE" >&2; exit 2 ;;
      *) if [ -z "$TOPIC" ]; then TOPIC="$1"; shift; else echo "unexpected arg: $1" >&2; exit 2; fi ;;
    esac
  done

  if [ -z "$TOPIC" ]; then
    echo "$USAGE" >&2
    exit 2
  fi

  if [ -z "$MAIN" ]; then MAIN="$(git rev-parse --show-toplevel)"; fi
  MAIN="$(cd "$MAIN" && pwd)"
  WT="$(dirname "$MAIN")/$(basename "$MAIN").worktrees/$TOPIC"

  if [ ! -d "$WT" ]; then
    echo "worktree not found: $WT" >&2
    exit 1
  fi

  UNDECIDABLE=""
  LIST_DONE="$(mktemp)"
  LIST_BACKLOG="$(mktemp)"
  LIST_ACTIVE="$(mktemp)"
  trap 'rm -f "$LIST_DONE" "$LIST_BACKLOG" "$LIST_ACTIVE"' EXIT

  # --- 단계 1: worktree 토픽 경로 판정 + 일반 파일 계수 ---
  scan_stage done "$LIST_DONE"; N_DONE="$SCAN_COUNT"
  scan_stage backlog "$LIST_BACKLOG"; N_BACKLOG="$SCAN_COUNT"
  scan_stage active "$LIST_ACTIVE"; N_ACTIVE="$SCAN_COUNT"

  # --- 단계 2: main 경로 판정 (done 파일 1개 이상일 때만) ---
  ORIG_BACKLOG="absent"
  ORIG_ACTIVE="absent"
  if [ "$N_DONE" -ge 1 ]; then judge_main_paths; fi

  if [ -n "$UNDECIDABLE" ]; then
    {
      echo "cannot judge topic paths; nothing was changed (exit 4):"
      printf '%s' "$UNDECIDABLE"
      echo "Fix the paths or permissions above and run teardown again. No flag bypasses this check."
    } >&2
    exit 4
  fi

  # --- 단계 3: 아카이브 가드 ---
  if [ -z "$KEEP" ] && [ -z "$DISCARD" ]; then archive_guard; fi

  # --- 1. sync-back: done 아래 일반 파일이 1개 이상일 때만 ---
  local src="$WT/docs/_local/done/$TOPIC" synced=""
  if [ "$N_DONE" -ge 1 ]; then
    # 내용물을 병합 복사한다 — 목적지가 이미 있어도(재실행) done/<topic>/<topic> 으로 중첩되지 않는다.
    mkdir -p "$MAIN/docs/_local/done/$TOPIC"
    cp -R "$src/." "$MAIN/docs/_local/done/$TOPIC"
    synced="1"
    echo "[1] synced back: docs/_local/done/$TOPIC → main ($N_DONE file(s))"
  else
    echo "[1] done archive has no regular files — skip sync-back"
  fi

  # --- 1b. 원본 폐기: sync-back 을 했고 --keep-original 이 없을 때, 단계 2 에서 디렉토리로 판정한 원본만 ---
  if [ -n "$synced" ] && [ -z "$KEEP_ORIGINAL" ]; then
    if [ "$ORIG_BACKLOG" = "dir" ]; then
      rm -rf "$MAIN/docs/_local/backlog/$TOPIC"
      echo "[1b] purged stale original: docs/_local/backlog/$TOPIC"
    fi
    if [ "$ORIG_ACTIVE" = "dir" ]; then
      rm -rf "$MAIN/docs/_local/active/$TOPIC"
      echo "[1b] purged stale original: docs/_local/active/$TOPIC"
    fi
  elif [ -n "$synced" ]; then
    echo "[1b] --keep-original: keeping main original handoff copies"
  fi

  if [ -n "$KEEP" ]; then
    echo "[keep] keeping worktree: $WT"
    print_result "$synced" 0
    exit 0
  fi

  # --- --discard-unarchived: 버릴 파일 목록을 제거 전에 stdout 에 남긴다 ---
  if [ -n "$DISCARD" ] && [ $((N_BACKLOG + N_ACTIVE)) -ge 1 ]; then
    echo "[discard] unarchived files removed with the worktree ($((N_BACKLOG + N_ACTIVE))):"
    print_list "$LIST_BACKLOG"
    print_list "$LIST_ACTIVE"
  fi

  # --- 2. worktree 제거 (--force 는 git 의 미커밋 거부만 넘는다) ---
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
  echo "[2] worktree removed: $WT"
  echo "Branch feature/$TOPIC remains — delete it separately with git branch -D if needed."
  if [ -n "$DISCARD" ]; then print_result "$synced" $((N_BACKLOG + N_ACTIVE))
  else print_result "$synced" 0
  fi
}

# 테스트가 source 해 함수를 재정의할 수 있게, 직접 실행할 때만 main 을 부른다.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
