#!/usr/bin/env bash

set -euo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH

usage() {
  cat <<'EOF'
Usage:
  scripts/deploy-harness.sh [options] [<target-dir>]

Options:
  --dry-run     Show what would be copied without writing files.
  --no-backup   Do not create a timestamped backup before copying. When .harness-backups
                is a symbolic link, a run without this option stops, also with --dry-run.
  --skip-gitignore
                Do not add harness local-file ignores to target .gitignore.
  -h, --help    Show this help.

Modes:
  No target-dir (self-sync):
    Syncs src/ → repo root. Overwrites all items including CLAUDE.md,
    AGENTS.md, and .harness/commit-scopes.md. No backup is created.

  With target-dir (external):
    Deploys harness to an external project directory. CLAUDE.md, AGENTS.md,
    and .harness/commit-scopes.md are skipped when the target already has them.

Deploys the harness files needed by Claude Code and Codex:
  AGENTS.md
  CLAUDE.md
  .claude/
  .agents/
  .harness/

After copying, it runs .harness/runtime/setup.sh in the target to install the harness
Python environment. A failed setup is reported as a warning and does not fail the deploy.

The script intentionally does not deploy local/session data such as:
  .claude/sessions/
  .claude/settings.local.json
  .harness/runtime/.venv
  docs/_local/
  node_modules/
  references/
EOF
}

die() {
  printf 'deploy-harness: %s\n' "$*" >&2
  exit 1
}

info() {
  printf '[deploy-harness] %s\n' "$*"
}

resolve_script_dir() {
  local script_path="$0"
  local link_dir

  while [ -L "$script_path" ]; do
    link_dir="$(cd "$(dirname "$script_path")" && pwd -P)"
    script_path="$(readlink "$script_path")"
    case "$script_path" in
      /*) ;;
      *) script_path="$link_dir/$script_path" ;;
    esac
  done

  cd "$(dirname "$script_path")" && pwd -P
}

# rsync 가 있으면 기존 rsync 경로를, 없으면(예: Windows Git Bash) cp 대체 경로를 쓴다.
detect_copy_tool() {
  if command -v rsync >/dev/null 2>&1; then
    COPY_TOOL=rsync
  else
    COPY_TOOL=cp
  fi
}

# cp 경로 전용: rsync 의 COMMON_RSYNC_OPTS 제외 규칙을 <transfer-root> 아래에서 재현한다.
# <transfer-root> 는 rsync 전송 루트(복사 대상 항목의 부모 디렉토리)에 해당한다.
# extra basename 은 rsync 의 앵커 없는 --exclude 처럼 깊이와 무관하게 지운다.
# 이 함수는 임시 stage 디렉토리 안에서만 호출한다 —
# 대상 디렉토리에 호출하면 사용자 데이터(sessions 등)가 지워진다.
apply_excludes() {
  local root="$1"
  shift
  local name

  # 대상의 .claude 가 symlink 이면 BSD cp -a 는 백업에 링크 그대로 복사한다. 그 링크를 거쳐
  # 지우면 원본 sessions 등이 삭제되므로, 링크인 경우 고정 제외 처리를 건너뛴다 (링크만 백업됨).
  if [ ! -L "$root/.claude" ]; then
    rm -rf "$root/.claude/sessions" "$root/.claude/settings.local.json" "$root/.claude/checkpoints.log"
  fi
  # 같은 이유로 .harness 나 .harness/runtime 이 링크이면 그 링크를 거쳐 지우지 않는다.
  if [ ! -L "$root/.harness" ] && [ ! -L "$root/.harness/runtime" ]; then
    rm -rf "${root:?}/.harness/runtime/.venv"
  fi
  find "$root" -name '.DS_Store' -prune -exec rm -rf {} +
  for name in "$@"; do
    find "$root" -name "$name" -prune -exec rm -rf {} +
  done
}

# <dir> 에서 이름이 <skip> 인 항목만 빼고 <dest-parent>/<dir 이름>/ 에 복사한다.
copy_dir_except() {
  local dir="$1" dest="$2/$(basename "$1")" skip="$3"
  local entry
  mkdir -p "$dest"
  for entry in "$dir"/* "$dir"/.[!.]* "$dir"/..?*; do
    [ -e "$entry" ] || [ -L "$entry" ] || continue
    [ "${entry##*/}" != "$skip" ] || continue
    cp -a "$entry" "$dest/"
  done
}

# <from> 폴더의 권한과 시각을 <to> 에 옮긴다. 안의 항목을 모두 복사한 뒤에 부른다.
copy_dir_metadata() {
  local mode
  mode="$(stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1")"
  chmod "$mode" "$2"
  touch -r "$1" "$2"
}

# cp 경로 전용: <source> 를 임시 stage 에 복사한다. 하네스 가상환경은 복사한 뒤 지우지 않고 처음부터
# 고르지 않는다 — 중간에 끊겨도 사본이 남지 않는다. .harness 나 .harness/runtime 이 링크이면 링크만 복사한다.
copy_to_stage() {
  local source="$1"
  local venv="$source/runtime/.venv"
  if [ "$(basename "$source")" = .harness ] && [ ! -L "$source" ] && [ ! -L "$source/runtime" ] \
    && { [ -e "$venv" ] || [ -L "$venv" ]; }; then
    copy_dir_except "$source" "$STAGE_DIR" runtime
    copy_dir_except "$source/runtime" "$STAGE_DIR/.harness" .venv
    copy_dir_metadata "$source/runtime" "$STAGE_DIR/.harness/runtime"
    copy_dir_metadata "$source" "$STAGE_DIR/.harness"
    return 0
  fi
  # source 끝에 '/' 를 붙이지 않는다 (BSD cp 는 끝 '/' 가 있으면 내용만 복사한다).
  cp -a "$source" "$STAGE_DIR/"
}

# cp 경로 copy_item: 원본을 임시 stage 에 복사해 그 안에서만 제외 대상을 지운 뒤
# 대상에 cp -a 로 덮어쓴다. 대상 쪽에서는 아무것도 지우지 않아 rsync 경로와 같은
# 보존 계약(sessions·settings.local.json·checkpoints.log·사용자 파일 유지)을 지킨다.
copy_item_cp() {
  local rel="$1"
  shift
  local source="$SOURCE_DIR/$rel"
  local name
  local opt
  local excludes=()
  local file

  name="$(basename "$rel")"
  for opt in "$@"; do
    case "$opt" in
      --exclude=*) excludes+=("${opt#--exclude=}") ;;
      *) die "cp fallback: unsupported copy option: $opt" ;;
    esac
  done

  STAGE_DIR="$(mktemp -d)"
  copy_to_stage "$source"
  apply_excludes "$STAGE_DIR" ${excludes[@]+"${excludes[@]}"}

  if [ "$DRY_RUN" -eq 1 ]; then
    while IFS= read -r file; do
      info "would copy: ${file#"$STAGE_DIR/"}"
    done < <(find "$STAGE_DIR/$name" -type f | LC_ALL=C sort)
  else
    cp -af "$STAGE_DIR/$name" "$TARGET_DIR/"
  fi

  rm -rf "$STAGE_DIR"
  STAGE_DIR=""
}

# 대상을 바꾸기 전에 하네스 Python 환경의 위치를 확인한다. 링크를 거쳐 다른 폴더에 쓰지 않고,
# 하네스의 것이 아닌 .venv 를 설치가 지우지 않게 한다.
# .venv 는 배포된 setup.sh 만 만들므로 setup.sh 가 있거나 매니페스트에 기록돼 있으면 하네스의 것이다.
check_runtime_ownership() {
  local rel runtime="$TARGET_DIR/.harness/runtime" manifest="$TARGET_DIR/.harness/.deploy-manifest.json"
  for rel in .harness .harness/runtime; do
    [ ! -L "$TARGET_DIR/$rel" ] ||
      die "$TARGET_DIR/$rel is a symbolic link; nothing was changed. Remove the link and deploy again."
    # 폴더 안을 볼 수 없으면 .venv 와 setup.sh 를 없는 것으로 잘못 판단한다.
    [ ! -d "$TARGET_DIR/$rel" ] || [ -x "$TARGET_DIR/$rel" ] ||
      die "$TARGET_DIR/$rel is not accessible; nothing was changed. Fix its permissions and deploy again."
  done
  # 폴더인 setup.sh 를 하네스의 것으로 보면, 복사가 빈 폴더를 파일로 바꾼 뒤 설치가 남의 .venv 를 지운다.
  [ ! -d "$runtime/setup.sh" ] ||
    die "$runtime/setup.sh is a directory; nothing was changed. Move it and deploy again."
  [ -e "$runtime/.venv" ] || [ -L "$runtime/.venv" ] || return 0
  [ ! -e "$runtime/setup.sh" ] || return 0
  if [ -f "$manifest" ]; then
    node "$HELPER" read-files "$manifest" > "$PREV_FILES_LIST" || true
    ! grep -Fxq '.harness/runtime/setup.sh' "$PREV_FILES_LIST" || return 0
  fi
  die "$runtime/.venv was not created by this harness; nothing was changed.
Move or delete it, then deploy again.
If an older harness version was deployed over a newer one, this folder is left over from the newer one.
It can be rebuilt, so delete it: rm -rf $(shell_quote "$runtime/.venv")"
}

# 하네스 파일의 상위 폴더가 링크이면 링크를 거쳐 대상 밖의 파일을 지우므로 모두 알리고 중단한다.
# 파일마다 대상 쪽부터 첫 링크까지만 본다. 파일 자체가 링크인 것은 링크만 지워지므로 막지 않는다.
# 같은 함수가 undeploy-harness.sh 에도 있다 (메시지만 다르다). 고칠 때 함께 고친다.
refuse_linked_parents() { # <목록 파일...>
  local nl=$'\n' list rel rest part prefix id links=''
  local seen="$nl" ids="$nl"
  for list in "$@"; do
    while IFS= read -r rel || [ -n "$rel" ]; do
      rest="$rel"; prefix=''
      while [ "$rest" != "${rest#*/}" ]; do
        part="${rest%%/*}"; rest="${rest#*/}"
        case "$part" in ''|.) continue ;; esac
        prefix="${prefix:+$prefix/}$part"
        [ -L "$TARGET_DIR/$prefix" ] || continue
        case "$seen" in *"$nl$prefix$nl"*) break ;; esac
        seen="$seen$prefix$nl"
        # 대소문자를 구분하지 않는 볼륨에서는 표기가 달라도 같은 링크일 수 있다.
        # 식별자를 읽지 못하면 다른 링크로 보고 그대로 알린다.
        id="$(stat -c %d:%i "$TARGET_DIR/$prefix" 2>/dev/null || stat -f %d:%i "$TARGET_DIR/$prefix" 2>/dev/null)" || id=''
        if [ -n "$id" ]; then
          case "$ids" in *"$nl$id$nl"*) break ;; esac
          ids="$ids$id$nl"
        fi
        links="$links  $TARGET_DIR/$prefix$nl"
        break
      done
    done < "$list"
  done
  [ -z "$links" ] || die "these folders are symbolic links; nothing was changed:
${links}Remove the links and deploy again."
}

# 아래 세 함수는 undeploy-harness.sh 에도 있다. 고칠 때 함께 고친다.
# .harness-backups 가 링크이면 백업 전체가 링크가 가리키는 곳에 생긴다. mktemp -d 는 상위 폴더의 링크를
# 막지 않으므로 백업하는 실행은 dry-run 에서도 중단한다. 링크가 대상 안을 가리키거나 끊어져 있어도 같다.
# 자기 동기화와 --no-backup 은 백업하지 않으므로 검사하지 않는다.
refuse_linked_backup_root() {
  [ "$BACKUP_ENABLED" -eq 1 ] || return 0
  [ ! -L "$BACKUP_ROOT" ] ||
    die "$BACKUP_ROOT is a symbolic link; nothing was changed. Remove the link or use --no-backup, then deploy again."
}

# 이번 실행의 백업 폴더를 새로 만든다. 이름을 미리 알 수 없어, 같은 자리에 미리 놓인 링크를 따라가지 않는다.
# 대상의 기존 파일을 처음 바꾸기 전에 부른다. 만들지 못하면 기존 파일을 바꾸지 않고 끝난다.
create_backup_dir() {
  if [ ! -e "$BACKUP_ROOT" ] && [ ! -L "$BACKUP_ROOT" ]; then
    mkdir "$BACKUP_ROOT" || die "could not create the backup folder; nothing was changed: $BACKUP_ROOT"
    BACKUP_ROOT_CREATED=1
  fi
  BACKUP_DIR="$(mktemp -d "$BACKUP_ROOT/harness-deploy-$TIMESTAMP.XXXXXX")" ||
    die "could not create the backup folder; nothing was changed: $BACKUP_ROOT"
}

# 저장한 백업이 없으면 이번 백업 폴더를 지운다. 백업은 빈 폴더만 담을 수도 있으므로, 복사가 한 번이라도
# 성공했으면(BACKUP_SAVED) 손대지 않는다. 그 밖에는 폴더가 아닌 항목이 하나도 없을 때만 빈 폴더를 지운다.
# .harness-backups 는 이번 실행이 만들었고 비어 있을 때만 지운다. rmdir 만 쓰므로 내용이 있는 폴더는 남는다.
remove_empty_backup() {
  if [ "$BACKUP_SAVED" -eq 0 ] && [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ]; then
    if [ -z "$(find "$BACKUP_DIR" ! -type d 2>/dev/null | head -n 1)" ]; then
      find "$BACKUP_DIR" -depth -type d -exec rmdir {} \; 2>/dev/null
    fi
  fi
  [ "$BACKUP_ROOT_CREATED" -eq 0 ] || rmdir "$BACKUP_ROOT" 2>/dev/null
  return 0
}

# 끝날 때(실패 포함) 임시 파일, stage, 빈 백업 폴더를 정리한다. 정리가 실패해도 원래 종료 코드를 지킨다.
on_exit() {
  local code=$?
  rm -f "$CURRENT_FILES_LIST" "$THIS_DEPLOY_SKIPPED_LIST" "$MANIFEST_FILES_LIST" "$PREV_FILES_LIST" "$OBSOLETE_LIST" "$SETUP_LOG" || true
  rm -rf "$TEMP_HELPER_DIR" || true
  [ -z "$STAGE_DIR" ] || rm -rf "$STAGE_DIR" || true
  remove_empty_backup || true
  exit "$code"
}

shell_quote() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

# 대상의 setup.sh 를 실행한다. 실패는 경고로만 알리고 배포의 종료 코드를 바꾸지 않는다.
# 경고의 접두는 worktree 시작 안내가 찾으므로 바꾸지 않는다.
run_runtime_setup() {
  local setup="$TARGET_DIR/.harness/runtime/setup.sh" command reason code=0
  command="bash $(shell_quote "$setup")"
  if [ "$DRY_RUN" -eq 1 ]; then
    info "dry run: would run: $command"
    return 0
  fi
  info "setting up the harness Python environment"
  # 터미널의 신호는 tee 에도 간다. tee 가 먼저 죽으면 setup.sh 가 원인을 쓰거나 정리하지 못한다.
  bash "$setup" 2>&1 | (trap '' HUP INT TERM; exec tee "$SETUP_LOG") || code=$?
  [ "$code" -ne 0 ] || return 0
  # LC_ALL=C: 출력에 깨진 글자가 있으면 sed 가 실패한다.
  reason="$(LC_ALL=C sed -n 's/^harness-runtime setup: error: //p' "$SETUP_LOG" | tail -n 1)" || reason=''
  info "warning: runtime setup failed: ${reason:-setup.sh ended with exit code $code}; to repair it, run: $command"
}

make_absolute_path() {
  local input="$1"
  local parent
  local base

  case "$input" in
    /*) ;;
    *) input="$PWD/$input" ;;
  esac

  if [ -d "$input" ]; then
    cd "$input" && pwd -P
    return
  fi

  parent="$(dirname "$input")"
  base="$(basename "$input")"
  if [ -d "$parent" ]; then
    printf '%s/%s\n' "$(cd "$parent" && pwd -P)" "$base"
  else
    die "target path cannot be resolved: parent directory does not exist: $parent"
  fi
}

backup_existing() {
  local rel="$1"
  local source="$TARGET_DIR/$rel"

  [ "$BACKUP_ENABLED" -eq 1 ] || return 0
  [ "$DRY_RUN" -eq 0 ] || return 0
  [ -e "$source" ] || return 0

  # nested rel (예: .claude/agents/foo.md) 의 디렉토리 구조를 백업 안에서도 보존한다.
  # 그렇지 않으면 같은 basename 의 OBSOLETE 두 개가 백업에서 서로 덮어쓴다.
  # 디렉토리 rel (예: .claude) 의 경우에도 dest_parent 가 BACKUP_DIR 자체가 되어 동일한 결과.
  local dest_parent="$BACKUP_DIR/$(dirname "$rel")"
  mkdir -p "$dest_parent"
  if [ "$COPY_TOOL" = "cp" ]; then
    # 제외 대상을 뺀 완성본만 백업에 들어가도록 stage 를 거친다.
    STAGE_DIR="$(mktemp -d)"
    copy_to_stage "$source"
    apply_excludes "$STAGE_DIR"
    cp -af "$STAGE_DIR/$(basename "$source")" "$dest_parent/"
    BACKUP_SAVED=1
    rm -rf "$STAGE_DIR"
    STAGE_DIR=""
    return 0
  fi
  rsync "${COMMON_RSYNC_OPTS[@]}" "$source" "$dest_parent/"
  BACKUP_SAVED=1
}

# 하네스가 .agents/skills 에 배포하는 리뷰 스킬 이름 (예약 이름).
REVIEW_SKILLS="spec-review plan-review eval-harness"

# 매니페스트가 없거나 읽지 못한 대상: 옛 .codex/skills 리뷰 스킬은 하네스 소유인지 알 수 없으므로
# 지우지 않고 경로별로 경고한다.
warn_legacy_review_skills() {
  local skill
  for skill in $REVIEW_SKILLS; do
    [ -d "$TARGET_DIR/.codex/skills/$skill" ] || continue
    info "warning: legacy review skill left in place: .codex/skills/$skill (moved to .agents/skills/$skill; delete it manually if it came from the harness)"
  done
}

# 이전 매니페스트에 없는 .agents/skills/<예약 이름>/ 은 사용자 소유로 보고, 덮어쓰기 전에 경고한다.
# 이전 매니페스트가 없으면 PREV_FILES_LIST 가 비어 있어 기존 디렉토리는 모두 사용자 소유로 본다.
warn_reserved_review_skills() {
  local skill rel note
  for skill in $REVIEW_SKILLS; do
    rel=".agents/skills/$skill"
    [ -d "$TARGET_DIR/$rel" ] || continue
    awk -v p="$rel/" 'index($0, p) == 1 { found = 1; exit } END { exit !found }' "$PREV_FILES_LIST" 2>/dev/null && continue
    if [ "$DRY_RUN" -eq 1 ]; then
      note="dry run"
    elif [ "$BACKUP_ENABLED" -eq 1 ]; then
      note="backup: $BACKUP_DIR/$rel"
    else
      note="overwritten without backup"
    fi
    info "warning: overwriting user-owned reserved review skill: $rel ($note)"
  done
}

# 외부 배포가 보존한 기존 AGENTS.md 에 옛 스킬 경로가 남아 있으면 경고한다 (파일은 고치지 않는다).
warn_agents_md_legacy_path() {
  grep -qF '.codex/skills/' "$TARGET_DIR/AGENTS.md" 2>/dev/null || return 0
  info "warning: $TARGET_DIR/AGENTS.md still mentions .codex/skills/; review skills moved to .agents/skills/ — update the file or run /flow-init"
}

copy_item() {
  local rel="$1"
  local source="$SOURCE_DIR/$rel"
  shift
  local extra_opts=("$@")

  [ -e "$source" ] || die "source item is missing: $rel"

  backup_existing "$rel"
  if [ "$COPY_TOOL" = "cp" ]; then
    copy_item_cp "$rel" ${extra_opts[@]+"${extra_opts[@]}"}
    return 0
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    rsync "${COMMON_RSYNC_OPTS[@]}" ${SYNC_RSYNC_OPTS[@]+"${SYNC_RSYNC_OPTS[@]}"} ${extra_opts[@]+"${extra_opts[@]}"} --dry-run --itemize-changes "$source" "$TARGET_DIR/"
  else
    rsync "${COMMON_RSYNC_OPTS[@]}" ${SYNC_RSYNC_OPTS[@]+"${SYNC_RSYNC_OPTS[@]}"} ${extra_opts[@]+"${extra_opts[@]}"} "$source" "$TARGET_DIR/"
  fi
}

update_gitignore() {
  local gitignore_path="$TARGET_DIR/.gitignore"

  # 기대하는 블록 내용 (BEGIN/END 마커 제외)
  local expected_inner
  expected_inner="$(cat <<'INNER'
.harness-backups/
.claude/sessions/
.claude/checkpoints.log
.claude/settings.local.json
.harness/.deploy-manifest.json
docs/_local/
INNER
)"

  # 블록이 있는지는 헬퍼만 판정한다. 판정하지 못하면 여기서 멈추지 않는다 — 파일은 이미 복사했고 매니페스트는
  # 아직 쓰지 않았다.
  local marker_state=none
  if [ -f "$gitignore_path" ]; then
    marker_state="$(node "$HELPER" gitignore-block-state "$gitignore_path")" || marker_state=""
  fi

  # 현재 블록 상태 판별: 0=없음, 1=있지만 내용 다름, 2=최신
  local block_state=0
  case "$marker_state" in
    none) ;;
    intact)
      local current_inner
      # 줄 끝의 스페이스와 CR 은 규칙의 차이로 보지 않는다. LC_ALL=C 는 UTF-8 이 아닌 바이트에서 멈추지 않게 한다.
      current_inner="$(LC_ALL=C awk '
        { sub(/[ \r]+$/, "") }
        /^# BEGIN harness local ignores$/ { f=1; next }
        /^# END harness local ignores$/   { f=0; next }
        f { print }
      ' "$gitignore_path")"
      if [ "$current_inner" = "$expected_inner" ]; then
        block_state=2
      else
        block_state=1
      fi
      ;;
    damaged)
      info "warning: the harness block in .gitignore has no matching END line; the file was left unchanged. Check where the block ends and keep the rules you wrote, then restore the END line or remove the block by hand, then deploy again. Until then the harness ignore rules may be out of date: $gitignore_path"
      return 0
      ;;
    *)
      info "warning: could not determine the state of the harness block in .gitignore; the file was left unchanged. Check that it is a regular file you can read, then deploy again: $gitignore_path"
      return 0
      ;;
  esac

  if [ "$block_state" -eq 2 ]; then
    info ".gitignore already has up-to-date harness block"
    return 0
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    if [ "$block_state" -eq 1 ]; then
      info "would update harness ignore block in .gitignore (content changed)"
    else
      info "would append harness ignore block to .gitignore"
    fi
    return 0
  fi

  if [ "$block_state" -eq 1 ]; then
    backup_existing ".gitignore"
    node "$HELPER" strip-gitignore-block "$gitignore_path"
    info "stripped outdated harness block from .gitignore"
  else
    backup_existing ".gitignore"
  fi

  touch "$gitignore_path"
  cat >>"$gitignore_path" <<'EOF'

# BEGIN harness local ignores
.harness-backups/
.claude/sessions/
.claude/checkpoints.log
.claude/settings.local.json
.harness/.deploy-manifest.json
docs/_local/
# END harness local ignores
EOF
  info "updated .gitignore"
}

DRY_RUN=0
BACKUP_ENABLED=1
UPDATE_GITIGNORE=1
TARGET_INPUT=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      ;;
    --no-backup)
      BACKUP_ENABLED=0
      ;;
    --skip-gitignore)
      UPDATE_GITIGNORE=0
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      die "unknown option: $1"
      ;;
    *)
      [ -z "$TARGET_INPUT" ] || die "only one target directory can be provided"
      TARGET_INPUT="$1"
      ;;
  esac
  shift
done

detect_copy_tool

SCRIPT_DIR="$(resolve_script_dir)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd -P)"
SOURCE_DIR="$REPO_DIR/src"
# manifest helper 는 원본(src/)에서 읽는다. 루트 .harness/ 는 self-sync 결과물이라
# clone 직후에는 없으므로, 루트 사본을 쓰면 첫 실행이 스스로 시작될 수 없다.
HELPER="$SOURCE_DIR/.harness/scripts/deploy-manifest.js"

[ -d "$SOURCE_DIR" ] || die "src/ layout not found at $SOURCE_DIR — run this from the harness root after Task 1"

# 매니페스트 작성용 임시 파일 3종.
# CURRENT_FILES_LIST       : src/ 에서 ITEMS 아래의 현재 파일 (deploy-manifest.js list-src 결과)
# THIS_DEPLOY_SKIPPED_LIST : 이번 deploy 에서 손대지 않은 특수 파일 (CLAUDE.md/AGENTS.md/commit-scopes.md skip 케이스)
# MANIFEST_FILES_LIST      : 매니페스트의 files 필드에 기록할 파일 (= CURRENT − THIS_DEPLOY_SKIPPED)
#
# THIS_DEPLOY_SKIPPED ≠ OBSOLETE: SKIPPED 는 manifest.files 에서만 제외한다.
# OBSOLETE(Task 3 도입 예정) = PREV_MANIFEST.files − CURRENT 이며, skip 된 특수 파일은
# src/ 에 여전히 존재해 CURRENT 에 포함되므로 자동으로 OBSOLETE 에서 제외된다.
CURRENT_FILES_LIST="$(mktemp)"
THIS_DEPLOY_SKIPPED_LIST="$(mktemp)"
MANIFEST_FILES_LIST="$(mktemp)"
# OBSOLETE 계산용 임시 파일 (Task 3):
# PREV_FILES_LIST = 이전 매니페스트의 files 배열 (없으면 빈 파일)
# OBSOLETE_LIST   = PREV − CURRENT (이번 deploy 가 더 이상 설치하지 않는 파일)
PREV_FILES_LIST="$(mktemp)"
OBSOLETE_LIST="$(mktemp)"
SETUP_LOG="$(mktemp)"
# self-sync 모드에서 helper 자체 (.harness/scripts/deploy-manifest.js) 가 src/ 에서
# 제거된 경우 cleanup 이 그것을 OBSOLETE 로 분류해 삭제할 수 있다. 그러면 cleanup 후의
# manifest write 호출이 missing helper 로 실패한다. 마지막 write 호출에 사용할
# helper 의 임시 복사본을 미리 확보해 mid-sync 실패를 차단한다 (A3).
# Node 가 ESM 으로 인식하도록 .js 확장자가 필요하므로 임시 디렉토리에 그 이름으로 복사한다.
TEMP_HELPER_DIR="$(mktemp -d)"
TEMP_WRITE_HELPER="$TEMP_HELPER_DIR/deploy-manifest.js"
# cp 경로의 stage 디렉토리 (copy_item_cp 가 사용 직후 지우며, 중간 실패 시 EXIT trap 이 정리).
STAGE_DIR=""
# 백업 폴더의 상태 (create_backup_dir 가 정하고 EXIT trap 이 읽는다).
# BACKUP_DIR 는 만든 뒤에만 값이 있다. BACKUP_SAVED 는 백업 복사가 한 번이라도 성공하면 1 이다.
BACKUP_ROOT=""
BACKUP_DIR=""
BACKUP_ROOT_CREATED=0
BACKUP_SAVED=0
trap on_exit EXIT

[ -f "$HELPER" ] \
  || die "deploy-manifest.js helper missing at $HELPER"
cp "$HELPER" "$TEMP_WRITE_HELPER"

node "$HELPER" list-src "$SOURCE_DIR" > "$CURRENT_FILES_LIST"

# git 메타데이터: 실패 시 빈 값 → 헬퍼가 null 로 기록.
SOURCE_COMMIT="$(git -C "$REPO_DIR" rev-parse HEAD 2>/dev/null || true)"
SOURCE_BRANCH="$(git -C "$REPO_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
# 복사 원본은 작업 트리다. src/ 에 커밋하지 않은 변경이 있으면 SOURCE_COMMIT 과 내용이 다르므로 기록한다.
# git 판정이 실패하면 빈 값 → 헬퍼가 null 로 기록.
if SOURCE_STATUS="$(git -C "$REPO_DIR" --no-optional-locks status --porcelain --untracked-files=normal -- "$SOURCE_DIR" 2>/dev/null)"; then
  if [ -n "$SOURCE_STATUS" ]; then SOURCE_DIRTY=true; else SOURCE_DIRTY=false; fi
else
  SOURCE_DIRTY=""
fi

if [ -z "$TARGET_INPUT" ]; then
  MODE=self-sync
  TARGET_DIR="$REPO_DIR"
  BACKUP_ENABLED=0
else
  MODE=external
  TARGET_DIR="$(make_absolute_path "$TARGET_INPUT")"

  # Block: target == src/ itself or a subdirectory of src/
  case "$TARGET_DIR/" in
    "$SOURCE_DIR/"*)
      die "external mode: target must not be src/ itself or a subdirectory: $TARGET_DIR"
      ;;
  esac
  # Block: src/ would be under target (i.e., target is repo root or an ancestor)
  case "$SOURCE_DIR/" in
    "$TARGET_DIR/"*)
      die "external mode: target must not contain the src/ directory: $TARGET_DIR"
      ;;
  esac
  # Block: target is inside the harness repository (sibling directories etc.)
  case "$TARGET_DIR/" in
    "$REPO_DIR/"*)
      die "external mode: target must not be inside the harness repository: $TARGET_DIR"
      ;;
  esac
fi

TIMESTAMP="$(date +%Y%m%d%H%M%S)"
BACKUP_ROOT="$TARGET_DIR/.harness-backups"

# 제외 패턴은 deploy-manifest.js 의 EXCLUDE_PATTERNS 와 같아야 한다 (매니페스트가 복사하지 않은 경로를
# 기록하지 않도록). deploy-harness.test.sh 가 두 목록의 일치를 검사한다.
COMMON_RSYNC_OPTS=(
  -a
  --exclude='.DS_Store'
  --exclude='.claude/sessions/'
  --exclude='.claude/settings.local.json'
  --exclude='.claude/checkpoints.log'
  --exclude='.harness/runtime/.venv'
)

# rsync options for src→target sync (copy_item only — not used by backup_existing).
# selective cleanup is performed by the manifest-based pre-step below — rsync no longer
# needs --delete and must not delete user-added files outside the harness contract.
SYNC_RSYNC_OPTS=()

ITEMS=(
  AGENTS.md
  CLAUDE.md
  .claude
  .agents
  .harness
)

info "mode: $MODE"
info "source: $SOURCE_DIR"
info "target: $TARGET_DIR"
info "copy tool: $COPY_TOOL"

check_runtime_ownership

# OBSOLETE 계산: 이전 매니페스트가 있으면 PREV − CURRENT.
# read-files 는 비존재/손상 매니페스트에서도 exit 0 + stderr 경고이므로,
# 첫 deploy 신호는 매니페스트 파일 자체의 존재 여부로 판정한다.
PREV_MANIFEST_PATH="$TARGET_DIR/.harness/.deploy-manifest.json"
if [ -f "$PREV_MANIFEST_PATH" ]; then
  # 헬퍼는 손상된 매니페스트에서도 stderr 경고 + exit 0 정책이라 stderr 를 살려둬야
  # cleanup 가 silent 비활성화되는 사고를 사용자가 인지할 수 있다.
  node "$HELPER" read-files "$PREV_MANIFEST_PATH" \
    > "$PREV_FILES_LIST" || true
  if [ ! -s "$PREV_FILES_LIST" ]; then
    info "previous manifest unreadable or empty; skipping cleanup"
    warn_legacy_review_skills
  fi
  # OBSOLETE = PREV − CURRENT. THIS_DEPLOY_SKIPPED 는 src/ 에 여전히 존재해 CURRENT 에 포함되므로
  # 여기에서 자동으로 OBSOLETE 에서 제외된다 (별도 처리 불필요).
  comm -23 <(sort -u "$PREV_FILES_LIST") <(sort -u "$CURRENT_FILES_LIST") > "$OBSOLETE_LIST"
else
  info "no previous manifest; skipping cleanup"
  warn_legacy_review_skills
fi

# 대상을 바꾸지 않는 검사를 모두 마친 뒤, 처음 쓰거나 지우기 전에 확인한다.
refuse_linked_parents "$PREV_FILES_LIST" "$CURRENT_FILES_LIST"
refuse_linked_backup_root

if [ "$DRY_RUN" -eq 1 ]; then
  info "dry run: no files will be written"
else
  mkdir -p "$TARGET_DIR"
  if [ "$BACKUP_ENABLED" -eq 1 ]; then
    # 옛 파일을 지우기 전에 만든다. 백업할 것이 없으면 EXIT trap 이 빈 폴더를 지운다.
    create_backup_dir
    info "backup: $BACKUP_DIR"
  else
    info "backup: disabled"
  fi
fi

if [ -s "$OBSOLETE_LIST" ]; then
  while IFS= read -r rel; do
    [ -n "$rel" ] || continue
    target_path="$TARGET_DIR/$rel"
    [ -e "$target_path" ] || continue
    if [ "$DRY_RUN" -eq 1 ]; then
      info "would delete obsolete: $rel"
    else
      backup_existing "$rel"
      rm -f "$target_path"
      info "deleted obsolete: $rel"
    fi
  done < "$OBSOLETE_LIST"
fi

# OBSOLETE 삭제로 비워진 부모 디렉토리도 깊은 순으로 정리한다 (stale 디렉토리 누적 방지).
# 하네스 최상위(.claude/.agents/.harness) 는 비어 있어도 보호 — 다음 deploy 안정성을 위함.
if [ -s "$OBSOLETE_LIST" ]; then
  awk -F/ '{
    for (i = NF - 1; i >= 1; i--) {
      path = $1
      for (j = 2; j <= i; j++) path = path "/" $j
      print path
    }
  }' "$OBSOLETE_LIST" | sort -u | awk '{ print length, $0 }' | sort -rn | cut -d" " -f2- |
  while IFS= read -r dir; do
    case "$dir" in
      .claude|.agents|.harness) continue ;;
    esac
    full="$TARGET_DIR/$dir"
    [ -d "$full" ] || continue

    if [ "$DRY_RUN" -eq 1 ]; then
      # dry-run: OBSOLETE 가 아직 삭제되지 않았으므로, 디렉토리의 모든 entry 가
      # OBSOLETE_LIST 에 있을 때만 "would empty" 로 예측한다.
      would_empty=true
      for entry in "$full"/* "$full"/.[!.]* "$full"/..?*; do
        # 삭제 단계는 목록에 있어도 끊어진 링크를 지우지 않으므로 언제나 남는 항목이다.
        [ -e "$entry" ] || [ ! -L "$entry" ] || { would_empty=false; break; }
        [ -e "$entry" ] || continue
        entry_rel="${entry#"$TARGET_DIR/"}"
        grep -Fxq "$entry_rel" "$OBSOLETE_LIST" || { would_empty=false; break; }
      done
      $would_empty || continue
      info "would remove empty dir: $dir"
    else
      [ -z "$(ls -A "$full" 2>/dev/null)" ] || continue
      rmdir "$full" 2>/dev/null && info "removed empty dir: $dir"
    fi
  done
fi

# self-sync 의 .agents/skills 는 정의상 하네스 소유라 외부 배포에서만 검사한다.
if [ "$MODE" = "external" ]; then
  warn_reserved_review_skills
fi

for item in "${ITEMS[@]}"; do
  info "copying $item"
  if [ "$MODE" = "external" ]; then
    case "$item" in
      CLAUDE.md|AGENTS.md)
        if [ -f "$TARGET_DIR/$item" ]; then
          info "  skip: target has $item (external preserve)"
          [ "$item" != AGENTS.md ] || warn_agents_md_legacy_path
          # 이번 deploy 가 손대지 않은 특수 파일 → manifest.files 에서 제외 (OBSOLETE 와 무관).
          printf '%s\n' "$item" >> "$THIS_DEPLOY_SKIPPED_LIST"
          continue
        fi
        ;;
      .harness)
        if [ -f "$TARGET_DIR/.harness/commit-scopes.md" ]; then
          info "  preserving target .harness/commit-scopes.md"
          copy_item "$item" --exclude='commit-scopes.md'
          # commit-scopes.md 만 복사에서 제외했으므로 manifest.files 에서도 제외.
          printf '%s\n' '.harness/commit-scopes.md' >> "$THIS_DEPLOY_SKIPPED_LIST"
          continue
        fi
        ;;
    esac
  fi
  copy_item "$item"
done

if [ "$UPDATE_GITIGNORE" -eq 1 ] && [ "$MODE" = "external" ]; then
  update_gitignore
else
  if [ "$UPDATE_GITIGNORE" -eq 0 ]; then
    info ".gitignore update: skipped"
  fi
fi

# 매니페스트 작성: manifest.files = CURRENT − THIS_DEPLOY_SKIPPED.
# (process substitution 으로 sort -u 결과를 직접 comm 에 전달 — bash 전용; shebang 이 bash 인지 확인됨.)
comm -23 <(sort -u "$CURRENT_FILES_LIST") <(sort -u "$THIS_DEPLOY_SKIPPED_LIST") > "$MANIFEST_FILES_LIST"

if [ "$DRY_RUN" -eq 1 ]; then
  manifest_count="$(wc -l < "$MANIFEST_FILES_LIST" | tr -d ' ')"
  info "dry run: would write manifest with $manifest_count files"
else
  # cleanup 이 helper 자체를 삭제했을 가능성이 있으므로 임시 복사본을 사용한다 (A3 fix).
  node "$TEMP_WRITE_HELPER" write \
    "$TARGET_DIR/.harness/.deploy-manifest.json" \
    "$MANIFEST_FILES_LIST" \
    --commit="$SOURCE_COMMIT" --branch="$SOURCE_BRANCH" --dirty="$SOURCE_DIRTY"
  info "wrote manifest: $TARGET_DIR/.harness/.deploy-manifest.json"
fi

run_runtime_setup

# 언어 블록 부재 업그레이드 안내: 대상 배포를 실제로 쓴 경우에만, 대상에 복사된 lang.js 로 판정한다.
# explain 실패·예상 밖 출력은 무출력으로 넘기고 배포 종료 코드를 바꾸지 않는다.
if [ "$MODE" = "external" ] && [ "$DRY_RUN" -eq 0 ]; then
  # LANG_JS_ROOT 는 lang.js 테스트 전용 루트 지정이라, 셸에 남아 있으면 대상이 아닌 경로로 판정하므로 지운다.
  lang_explain="$(env -u LANG_JS_ROOT node "$TARGET_DIR/.harness/scripts/lang.js" explain --kind=docs 2>/dev/null)" || lang_explain=""
  case $'\n'"$lang_explain"$'\n' in
    *$'\nreason=no-source\n'*)
      info "no harness language block in CLAUDE.md or AGENTS.md; run /flow-init to set docs/commit language (current: en)"
      ;;
  esac
fi

info "done"
