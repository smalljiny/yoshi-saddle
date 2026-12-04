#!/usr/bin/env bash
# wf-worktree-context — worktree teardown (아카이브 가드 → 사용 중 판정 → sync-back → 제거)
#
# docs/_local 은 per-worktree 실디렉토리라 /flow-done 이 아카이브한
# 아카이브(docs/_local/done/<topic>/ 와, 그 경로가 이미 있을 때 /flow-done 이 쓰는
# docs/_local/done/<topic>-<yyyyMMddHHmmss>/)가 worktree 에만 존재한다. docs/_local 은 gitignored 라
# git worktree remove 가 --force 없이도 함께 지우므로, 제거 전에 스크립트가 판정한다.
#
# 판정 순서 (단계 1·2 는 판정만 하고 아무것도 바꾸지 않는다):
#   1. worktree 토픽 경로 판정 — 아카이브 전체와 $WT/docs/_local/{backlog,active}/<topic> 의 일반 파일 수
#   2. main 경로 판정 (done 파일 1개 이상일 때) — main 원본 backlog/active, 아카이브별 sync-back 목적지,
#      목적지의 물리 경로가 worktree 안인지, main 기존 아카이브와의 충돌
#   3. 아카이브 가드 (--keep-worktree 없을 때) — done 파일 0개 또는 backlog·active 파일 1개 이상이면 거부
#   3b. 사용 중 판정 (--keep-worktree 없을 때) — lsof -n -P -d cwd -F pcn 으로 worktree 물리 경로와 같거나
#      그 아래(<경로>/)에 작업 디렉토리를 둔 프로세스를 찾는다 (형제 경로 <topic>2 는 제외).
#      lsof 는 LC_ALL=C 로 실행하고, 기준 경로의 ASCII 밖 바이트는 lsof 와 같이 \xNN 으로 바꿔 비교한다.
#      있으면 거부(6). lsof 없음·물리 경로를 얻지 못함·경로에 제어 문자나 백슬래시가 있음·
#      비-0 이면서 일치 없음·빈 출력이면 판정 불가(4)
#   4. sync-back (아카이브마다 병합 복사) → 원본 폐기 → (--keep-worktree 면 종료) →
#      사용 중 재검사 (3b 와 같은 판정을 git worktree remove 직전에 다시 한다. 사용 중이거나 판정 불가면
#      worktree 를 남기고 7) → worktree 제거
#
# Usage:
#   teardown.sh <topic> [--main <path>] [--force] [--discard-unarchived] [--keep-worktree] [--keep-original]
#
#   --force               worktree 에 미커밋 변경이 있어도 제거 (git worktree remove --force).
#                         아카이브 가드·사용 중 판정·제거 직전 재검사는 넘지 않는다
#   --discard-unarchived  아카이브 가드만 넘는다 — 아카이브되지 않은 backlog·active 파일을 버리고 제거.
#                         버린 파일 목록을 stdout 에 남긴다. 판정 불가(4)·사용 중(6)·재검사 실패(7)는 넘지 않는다
#   --keep-worktree       sync-back 만 하고 worktree 는 남긴다 (가드 미적용)
#   --keep-original       sync-back 후에도 main 의 원본 backlog/active 핸드오프본을 폐기하지 않는다
#
# 종료 코드 (exit code):
#   0  성공
#   1  worktree 없음, sync-back 복사·검증 실패(main 원본과 worktree 는 남는다), 또는 rm·git worktree remove 실패
#   2  사용법 오류 (토픽 이름이 A-Za-z0-9_- 밖이거나 - 로 시작하거나 null 이면 포함)
#   3  아카이브 가드 거부 — main 과 worktree 를 바꾸지 않았다
#   4  판정 불가 (토픽 경로 유형 오류·상위 경로 조회 불가·탐색 실패·목적지가 worktree 안·
#      사용 중 판정 불가) — main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다
#   5  sync-back 불가 — main 목적지에 같은 경로로 다른 항목이 있거나(내용·종류·링크 대상), 쓸 수 없는
#      목적지가 있거나, worktree 아카이브에 읽을 수 없거나 지원하지 않는(특수 파일) 항목이 있다.
#      main 과 worktree 를 바꾸지 않았다. 어떤 플래그도 넘지 않는다
#   6  사용 중 — worktree 안에 작업 디렉토리를 둔 프로세스가 있다. main 과 worktree 를 바꾸지 않았다.
#      어떤 플래그도 넘지 않는다. 프로세스마다 stderr 에 다음 한 줄을 쓴다.
#        [in-use] pid=<pid> cmd=<command>
#   7  제거 직전 재검사 실패 — sync-back·원본 처리 단계를 지난 뒤 worktree 를 남겼다 (무엇이 바뀌었는지는
#      [partial] 줄이 알린다. synced=no 면 바뀐 것이 없다). 어떤 플래그도 넘지 않는다.
#      사용 중이면 프로세스마다 stderr 에 [in-use] 줄을, 판정 불가면 stderr 에 다음 한 줄을 쓴다.
#        [undecidable] <reason>
#      같은 인자로 다시 실행해도 안전하다 (sync-back 은 같은 항목을 다시 쓰지 않고, 이어서 제거까지 진행한다).
#
# 결과 줄: 종료 코드 0 인 모든 실행은 stdout 마지막 줄에 다음 한 줄을 쓴다.
#   [result] synced=<yes|no> originals=<purged|kept|absent|untouched> discarded=<N>
# 종료 코드 7 인 실행은 stdout 마지막 줄에 다음 한 줄을 쓴다 (값은 [result] 와 같은 규칙).
#   [partial] synced=<yes|no> originals=<purged|kept|absent|untouched>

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
    SCAN_COUNT=$(( $(LC_ALL=C tr -cd '\0' < "$list" | wc -c) ))
  else
    : > "$list"
    note_undecidable "$p" "cannot traverse (find failed)"
  fi
}

# scan_archives — 아카이브(done/<topic>, done/<topic>-<14자리 숫자>)를 ARCHIVES 에 모으고
# 일반 파일을 LIST_DONE 에 이어 붙여 N_DONE 에 세고, 아카이브 루트를 포함한 모든 항목을
# LIST_ENTRIES 에 이어 붙인다 (충돌 판정·복사용 — 링크·빈 디렉토리 포함).
scan_archives() {
  local d="$WT/docs/_local/done" p name ts
  ARCHIVES=()
  N_DONE=0
  : > "$LIST_DONE"
  : > "$LIST_ENTRIES"
  # 상위는 한 번만 판정한다 — 상위가 판정 불가면 사유를 한 줄만 남긴다.
  judge_path "$d" "$WT/docs" "$WT/docs/_local"
  if [ "$JUDGE" != "dir" ]; then return 0; fi
  # 타임스탬프 아카이브는 열거로만 찾는다 — 읽을 수 없으면 놓친 채 진행하지 않는다.
  if [ ! -r "$d" ] || [ ! -x "$d" ]; then
    note_undecidable "$d" "cannot list (directory is not readable or not searchable)"; return 0
  fi
  for p in "$d/$TOPIC" "$d/$TOPIC"-*; do
    name="${p##*/}"
    if [ "$name" != "$TOPIC" ]; then
      ts="${name#"$TOPIC"-}"
      case "$ts" in
        [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]) ;;
        *) continue ;;
      esac
      if [ ! -e "$p" ] && [ ! -L "$p" ]; then continue; fi
    fi
    judge_path "$p"
    if [ "$JUDGE" != "dir" ]; then continue; fi
    if find "$p" -type f -print0 > "$LIST_TMP" 2>/dev/null \
      && find "$p" -print0 >> "$LIST_ENTRIES" 2>/dev/null; then
      cat "$LIST_TMP" >> "$LIST_DONE"
      N_DONE=$(( N_DONE + $(LC_ALL=C tr -cd '\0' < "$LIST_TMP" | wc -c) ))
      ARCHIVES+=("$name")
    else
      note_undecidable "$p" "cannot traverse (find failed)"
    fi
  done
}

# note_conflict <path> <reason>
note_conflict() {
  CONFLICTS="${CONFLICTS}$(printf '  %q: %s' "$1" "$2")"$'\n'
}

# link_target <link> — 링크 대상을 원문 그대로 LINK_TARGET 에 넣는다 (명령 치환이 끝의 개행을 지우지 않게).
link_target() {
  LINK_TARGET="$(readlink -n "$1"; printf x)"
  LINK_TARGET="${LINK_TARGET%x}"
}

# same_link <link> <dest> — <dest> 가 <link> 와 같은 대상(원문 그대로)을 가리키는 링크인지.
same_link() {
  local a
  [ -L "$2" ] || return 1
  link_target "$1"; a="$LINK_TARGET"; link_target "$2"
  [ "$a" = "$LINK_TARGET" ]
}

# need_writable <dest> — 새로 만들 <dest> 의 가장 가까운 기존 상위가 쓸 수 있는 실디렉토리인지 본다.
# 같은 상위는 한 번만 보고한다.
need_writable() {
  local a
  a="$(dirname "$1")"
  while [ ! -e "$a" ] && [ ! -L "$a" ]; do a="$(dirname "$a")"; done
  case "$REPORTED" in *"|$a|"*) return 0 ;; esac
  if [ -L "$a" ] || [ ! -d "$a" ]; then
    note_conflict "$a" "nearest existing ancestor is not a directory"; REPORTED="$REPORTED|$a|"
  elif [ ! -w "$a" ] || [ ! -x "$a" ]; then
    note_conflict "$a" "directory is not writable"; REPORTED="$REPORTED|$a|"
  fi
}

# check_conflicts — 아카이브의 모든 항목(루트·디렉토리·파일·링크)마다 복사할 수 있는지와
# main 목적지를 본다. find 는 상위를 하위보다 먼저 내므로, 충돌한 디렉토리 아래 항목은 다시 보고하지 않는다.
#   원본     특수 파일(링크·디렉토리·일반 파일 밖)은 지원하지 않는다. 일반 파일은 읽을 수 있어야 하고,
#            디렉토리는 읽고 탐색할 수 있어야 한다
#   디렉토리  목적지가 없거나 탐색 가능한 실디렉토리면 통과
#   일반 파일 목적지가 없거나 내용이 같은 일반 파일이면 통과
#   링크      목적지가 없거나 같은 대상을 가리키는 링크면 통과
# 목적지가 없어 새로 만들 항목은 가장 가까운 기존 상위에 쓸 수 있어야 한다.
check_conflicts() {
  local wroot="$WT/docs/_local/done" mroot="$MAIN/docs/_local/done" e rel dest skip="" rc
  CONFLICTS=""
  REPORTED=""
  while IFS= read -r -d '' e; do
    rel="${e#"$wroot"/}"
    if [ -n "$skip" ]; then
      case "$rel" in "$skip"/*) continue ;; esac
    fi
    dest="$mroot/$rel"
    if [ ! -L "$e" ] && [ ! -d "$e" ] && [ ! -f "$e" ]; then
      note_conflict "$e" "archive entry is a special file (not supported)"; continue
    fi
    if [ ! -L "$e" ] && [ -f "$e" ] && [ ! -r "$e" ]; then
      note_conflict "$e" "archive file is not readable"; continue
    fi
    if [ ! -L "$e" ] && [ -d "$e" ] && { [ ! -r "$e" ] || [ ! -x "$e" ]; }; then
      note_conflict "$e" "archive directory is not readable"; skip="$rel"; continue
    fi
    if [ ! -e "$dest" ] && [ ! -L "$dest" ]; then
      need_writable "$dest"
      continue
    fi
    if [ -L "$e" ]; then
      if ! same_link "$e" "$dest"; then
        note_conflict "$dest" "exists and is not the same symbolic link"
      fi
    elif [ -d "$e" ]; then
      if [ -L "$dest" ] || [ ! -d "$dest" ]; then
        note_conflict "$dest" "exists and is not a directory"; skip="$rel"
      elif [ ! -x "$dest" ]; then
        note_conflict "$dest" "directory is not searchable"; skip="$rel"
      fi
    else
      if [ -L "$dest" ] || [ ! -f "$dest" ]; then
        note_conflict "$dest" "exists and is not a regular file"
      else
        rc=0; cmp -s "$e" "$dest" || rc=$?
        if [ "$rc" -eq 1 ]; then note_conflict "$dest" "differs from the main archive"
        elif [ "$rc" -ne 0 ]; then note_conflict "$dest" "cannot compare with the main archive (read error)"
        fi
      fi
    fi
  done < "$LIST_ENTRIES"
}

# SYNC_PL — sync-back 의 복사(copy)와 검증(verify). 인자: <copy|verify> <worktree done 루트> <main 루트>,
# stdin: 아카이브 항목의 NUL 목록(find 전위 순서). 경로가 아니라 고정한 디렉토리를 기준으로 쓰고 읽는다:
# main 루트부터 docs/_local/done/<상위...> 의 각 구성요소를 lstat 으로 실디렉토리인지 보고 chdir 한 뒤
# 들어간 디렉토리의 dev·inode 가 lstat 결과와 같은지 확인한다. 그래서 판정 뒤 상위가 링크로 바뀌어도
# 따라가지 않는다. 마지막 이름은 이미 있으면 copy 가 건너뛰고(verify 가 판정), 새로 만들 때는
# O_CREAT|O_EXCL|O_NOFOLLOW·symlink·mkdir 로 기존 이름을 따라가지 않는다. 실패하면 exit 1.
SYNC_PL='
use strict; use warnings; use Fcntl;
my ($mode, $wroot, $main) = @ARGV;
my $copy = $mode eq "copy";
my $bad = 0;
sub esc { my $t = shift; $t =~ s/([^\x20-\x7e])/sprintf("\\x%02x", ord $1)/ge; return $t; }
sub report {
  my ($path, $why) = @_;
  if (!$bad) {
    print STDERR $copy
      ? "sync-back failed; main originals and the worktree were kept (exit 1):\n"
      : "sync-back verification failed: these main entries do not match the worktree archive; main originals and the worktree were kept (exit 1):\n";
  }
  print STDERR "  ", esc($path), ": $why\n";
  $bad = 1;
}
sub pin {
  my @comps = @_;
  chdir($main) or return 0;
  for my $c (@comps) {
    my @l = lstat($c);
    if (!@l) {
      return 0 unless $copy;
      mkdir($c) or return 0;
      @l = lstat($c) or return 0;
    }
    return 0 if -l _ || !-d _;
    chdir($c) or return 0;
    my @h = stat(".") or return 0;
    return 0 unless $h[0] == $l[0] && $h[1] == $l[1];
  }
  return 1;
}
our $err = "";
sub copy_file {
  my ($src, $name) = @_;
  open(my $in, "<:raw", $src) or do { $err = "cannot read the source: $!"; return 0; };
  my $perm = (stat($in))[2] & 07777;
  sysopen(my $out, $name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, $perm)
    or do { $err = "$!"; return 0; };
  binmode $out;
  my $ok = 1;
  my $buf;
  COPY: while (1) {
    my $n = sysread($in, $buf, 65536);
    if (!defined $n) { $err = "read failed: $!"; $ok = 0; last; }
    last if $n == 0;
    my $off = 0;
    while ($off < $n) {
      my $w = syswrite($out, $buf, $n - $off, $off);
      if (!defined $w) { $err = "write failed: $!"; $ok = 0; last COPY; }
      $off += $w;
    }
  }
  if ($ok && !chmod($perm, $out)) { $err = "chmod failed: $!"; $ok = 0; }
  if ($ok && !close($out)) { $err = "close failed: $!"; $ok = 0; }
  if (!$ok) { close($out); unlink($name); }
  return $ok;
}
sub same_file {
  my ($src, $name) = @_;
  open(my $a, "<:raw", $src) or return 0;
  sysopen(my $b, $name, O_RDONLY | O_NOFOLLOW) or return 0;
  binmode $b;
  my ($x, $y);
  while (1) {
    my $n = sysread($a, $x, 65536);
    my $m = sysread($b, $y, 65536);
    return 0 unless defined $n && defined $m;
    return 0 unless $n == $m && $x eq $y;
    return 1 if $n == 0;
  }
}
local $/ = "\0";
while (my $e = <STDIN>) {
  chomp $e;
  my $rel = substr($e, length($wroot) + 1);
  my @parts = split m{/}, $rel, -1;
  my $name = pop @parts;
  my $dest = "$main/docs/_local/done/$rel";
  my $type = -l $e ? "link" : -d _ ? "dir" : "file";
  if (!pin("docs", "_local", "done", @parts)) {
    report($dest, "a parent directory is not a real directory or changed during sync-back");
    last if $copy;
    next;
  }
  my $exists = (lstat($name)) ? 1 : 0;
  if ($copy) {
    next if $exists;
    my $ok;
    $err = "";
    if ($type eq "link") { my $t = readlink($e); $ok = defined $t && symlink($t, $name); $err = "$!" unless $ok; }
    elsif ($type eq "dir") { $ok = mkdir($name); $err = "$!" unless $ok; }
    else { $ok = copy_file($e, $name); }
    if (!$ok) { report($dest, "cannot create it: $err"); last; }
  } else {
    my $ok = 0;
    if ($exists) {
      if ($type eq "link") {
        my ($t, $u) = (readlink($e), readlink($name));
        $ok = -l $name && defined $t && defined $u && $t eq $u;
      } elsif ($type eq "dir") {
        $ok = !-l $name && -d _;
      } else {
        $ok = !-l $name && -f _ && same_file($e, $name);
      }
    }
    report($dest, "does not match the worktree archive") unless $ok;
  }
}
exit($bad ? 1 : 0);
'

# copy_archives — 판정한 항목 목록대로 main 에 복사한다 (SYNC_PL copy). 실패하면 exit 1.
# 새 디렉토리는 기본 모드(umask)로 만든다 — 원본 디렉토리 모드는 옮기지 않는다.
copy_archives() {
  perl -e "$SYNC_PL" -- copy "$WT/docs/_local/done" "$MAIN" < "$LIST_ENTRIES" || exit 1
}

# verify_archives — 원본 폐기·제거 전에 main 의 모든 복사 결과가 원본과 같은지 다시 본다 (SYNC_PL verify).
verify_archives() {
  perl -e "$SYNC_PL" -- verify "$WT/docs/_local/done" "$MAIN" < "$LIST_ENTRIES" || exit 1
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
  local name
  for name in ${ARCHIVES[@]+"${ARCHIVES[@]}"}; do
    judge_path "$base/done/$name" "$MAIN/docs" "$base" "$base/done"
  done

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
      echo "  (a) no done archive: docs/_local/done/$TOPIC and docs/_local/done/$TOPIC-<yyyyMMddHHmmss> have 0 regular files"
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

# in_use_guard — 단계 3b: 사용 중이면 exit 6, 판정 불가면 exit 4. 아무것도 바꾸지 않는다.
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

# in_use_recheck <synced> — git worktree remove 직전 재검사. 통과가 아니면 stderr 에 [in-use] 줄
# 또는 [undecidable] 줄을, stdout 마지막 줄에 [partial] 줄을 쓰고 exit 7.
in_use_recheck() {
  in_use_scan
  if [ "$IN_USE" = "pass" ]; then return 0; fi
  if [ "$IN_USE" = "busy" ]; then
    {
      printf '%s' "$IN_USE_LINES"
      echo "worktree is in use; the worktree was kept (exit 7). See the [partial] line for what changed."
    } >&2
  else
    {
      printf '[undecidable] %s\n' "${IN_USE_REASON//$'\n'/ }"
      echo "cannot judge whether the worktree is in use; the worktree was kept (exit 7). See the [partial] line for what changed."
    } >&2
  fi
  echo "Run the same teardown again after fixing the cause; it continues to the removal." >&2
  printf '[partial] synced=%s originals=%s\n' \
    "$([ -n "$1" ] && echo yes || echo no)" "$(originals_state "$1")"
  exit 7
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
  # provision.sh 와 같은 토픽 이름 규칙. 경로 조립(rm -rf 대상 포함)에 쓰이므로 ../ 같은 값을 막는다.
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

  if [ ! -d "$WT" ]; then
    echo "worktree not found: $WT" >&2
    exit 1
  fi

  UNDECIDABLE=""
  CONFLICTS=""
  LIST_DONE="$(mktemp)"
  LIST_BACKLOG="$(mktemp)"
  LIST_ACTIVE="$(mktemp)"
  LIST_TMP="$(mktemp)"
  LIST_ENTRIES="$(mktemp)"
  trap 'rm -f "$LIST_DONE" "$LIST_BACKLOG" "$LIST_ACTIVE" "$LIST_TMP" "$LIST_ENTRIES"' EXIT

  # --- 단계 1: worktree 토픽 경로 판정 + 일반 파일 계수 ---
  scan_archives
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

  # --- 단계 2b: main 기존 아카이브와의 충돌 (덮어쓰지 않는다) ---
  if [ "$N_DONE" -ge 1 ]; then check_conflicts; fi
  if [ -n "$CONFLICTS" ]; then
    {
      echo "cannot sync back the archive; nothing was changed (exit 5):"
      printf '%s' "$CONFLICTS"
      echo "Resolve each entry above (compare and move the main entry, or fix permissions) and run teardown again. No flag bypasses this check."
    } >&2
    exit 5
  fi

  # --- 단계 3: 아카이브 가드 ---
  if [ -z "$KEEP" ] && [ -z "$DISCARD" ]; then archive_guard; fi

  # --- 단계 3b: 사용 중 판정 (--keep-worktree 가 아닐 때. 어떤 플래그도 넘지 않는다) ---
  if [ -z "$KEEP" ]; then in_use_guard; fi

  # --- 1. sync-back: done 아래 일반 파일이 1개 이상일 때만 ---
  local synced="" name
  if [ "$N_DONE" -ge 1 ]; then
    # 아카이브마다 main 의 같은 이름 디렉토리로 병합 복사한다. 단계 2b 가 충돌을 막았으므로
    # 이미 있는 항목은 같은 항목이고 다시 쓰지 않는다 (재실행·읽기 전용 파일 안전).
    copy_archives
    verify_archives
    for name in "${ARCHIVES[@]}"; do
      echo "[1] synced back: docs/_local/done/$name → main"
    done
    synced="1"
    echo "[1] synced $N_DONE file(s) from ${#ARCHIVES[@]} archive(s)"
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

  # --- 1c. 사용 중 재검사: 판정 뒤 들어온 프로세스를 제거 직전에 다시 본다 (통과가 아니면 exit 7) ---
  in_use_recheck "$synced"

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
  # --- --discard-unarchived: 제거에 성공한 뒤에만 버린 파일 목록을 남긴다 (목록은 worktree 밖 임시 파일) ---
  if [ -n "$DISCARD" ] && [ $((N_BACKLOG + N_ACTIVE)) -ge 1 ]; then
    echo "[discard] unarchived files removed with the worktree ($((N_BACKLOG + N_ACTIVE))):"
    print_list "$LIST_BACKLOG"
    print_list "$LIST_ACTIVE"
  fi
  echo "Branch feature/$TOPIC remains — delete it separately with git branch -D if needed."
  if [ -n "$DISCARD" ]; then print_result "$synced" $((N_BACKLOG + N_ACTIVE))
  else print_result "$synced" 0
  fi
}

# 테스트가 source 해 함수를 재정의할 수 있게, 직접 실행할 때만 main 을 부른다.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
