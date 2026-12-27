#!/usr/bin/env bash

set -euo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH

usage() {
  cat <<'EOF'
Usage:
  scripts/undeploy-harness.sh [options] <target-dir>

Options:
  --apply       실제로 파일을 삭제한다. 없으면 dry-run으로 실행된다.
  --no-backup   삭제 전 백업을 생성하지 않는다. .harness-backups가 링크이면 이 옵션 없이는
                dry-run도 중단된다.
  --skip-gitignore
                .gitignore의 harness ignore 블록을 제거하지 않는다.
                .harness-backups/.gitignore도 만들지 않는다.
  -h, --help    도움말 표시.

기본 동작은 dry-run이다. --apply 없이 실행하면 어떤 파일이 제거될지만 출력하고
실제로는 아무것도 삭제하지 않는다. --apply 플래그를 명시해야 실제 삭제가 수행된다.

설치 시 생성된 매니페스트(.harness/.deploy-manifest.json)를 읽어
하네스가 설치한 파일만 정확히 제거한다. 사용자가 추가한 파일은 건드리지 않는다.

제거 대상:
  .harness/runtime/.venv (하네스가 설치한 Python 환경. 백업하지 않으며, 링크이면 남긴다)
  매니페스트에 기록된 모든 파일
  .harness/.deploy-manifest.json (매니페스트 자체)
  하네스 파일 제거 후 비어 있는 하위 디렉토리

보호 대상 (제거하지 않음):
  사용자가 추가한 파일
  매니페스트에 없는 파일 (설치 시 skip된 CLAUDE.md/AGENTS.md 등)
  .harness-backups/ (사용자가 직접 삭제. 백업하는 실행은 .harness-backups/.gitignore를
                    만들어 git이 백업을 무시하게 한다)
EOF
}

die() {
  printf 'undeploy-harness: %s\n' "$*" >&2
  exit 1
}

info() {
  printf '[undeploy-harness] %s\n' "$*"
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

make_absolute_path() {
  local input="$1"

  case "$input" in
    /*) ;;
    *) input="$PWD/$input" ;;
  esac

  if [ -d "$input" ]; then
    cd "$input" && pwd -P
    return
  fi

  die "target 디렉토리가 존재하지 않습니다: $input"
}

backup_file() {
  local rel="$1"
  local source="$TARGET_DIR/$rel"

  [ "$BACKUP_ENABLED" -eq 1 ] || return 0
  exists "$source" || return 0

  local dest_parent
  dest_parent="$BACKUP_DIR/$(dirname "$rel")"
  mkdir -p "$dest_parent"
  # 링크를 따라가면 대상 밖 파일의 내용이 백업에 들어오고, 폴더나 장치를 가리키면 복사가 실패하거나
  # 끝나지 않는다. 그래서 언제나 링크 자체를 복사한다. 일반 파일에는 -P 가 영향을 주지 않는다.
  cp -pP "$source" "$dest_parent/"
}

LOCK_TIMEOUT=300
RUNTIME_REL=".harness/runtime"
VENV_REL="$RUNTIME_REL/.venv"
SETUP_REL="$RUNTIME_REL/setup.sh"

# 링크를 따라가 다른 프로젝트의 파일을 지우지 않는다. 판정하거나 지울 수 없는 상태도 먼저 거부한다.
refuse_unsafe_paths() {
  local rel
  for rel in .harness "$RUNTIME_REL"; do
    [ ! -L "$TARGET_DIR/$rel" ] || die "$rel 이 링크입니다. 아무것도 지우지 않았습니다. 링크를 치우고 다시 실행하세요: $TARGET_DIR/$rel"
  done
  # 폴더 안을 볼 수 없으면 .venv 와 setup.sh 를 없는 것으로 잘못 판단한다.
  [ ! -d "$TARGET_DIR/$RUNTIME_REL" ] || [ -x "$TARGET_DIR/$RUNTIME_REL" ] ||
    die "$RUNTIME_REL 폴더에 접근할 권한이 없습니다. 아무것도 지우지 않았습니다: $TARGET_DIR/$RUNTIME_REL"
  [ ! -d "$TARGET_DIR/$SETUP_REL" ] ||
    die "$SETUP_REL 이 파일이 아니라 폴더입니다. 아무것도 지우지 않았습니다. 폴더를 치우고 다시 실행하세요: $TARGET_DIR/$SETUP_REL"
}

require_manifest() {
  [ -f "$MANIFEST_PATH" ] || die "매니페스트를 찾을 수 없습니다: $MANIFEST_PATH
하네스가 설치되지 않았거나 이미 제거되었을 수 있습니다."
}

exists() { [ -e "$1" ] || [ -L "$1" ]; }

# 매니페스트를 읽어 지울 파일 목록(FILES_LIST)과 가상환경의 소유권(VENV_OWNED)을 정한다.
# .venv 는 배포된 setup.sh 만 만들므로 setup.sh 가 있거나 매니페스트에 기록돼 있으면 하네스의 것이다.
load_plan() {
  node "$HELPER" read-files "$MANIFEST_PATH" > "$FILES_LIST"
  # read-files 는 매니페스트를 읽지 못해도 빈 목록으로 성공한다. 그대로 진행하면 하네스 파일을 남긴 채
  # 매니페스트를 지워 다시 해제할 수 없게 된다.
  [ -s "$FILES_LIST" ] || die "매니페스트의 파일 목록이 비어 있습니다. 아무것도 지우지 않았습니다. 하네스를 다시 배포해 매니페스트를 새로 만든 뒤 실행하세요: $MANIFEST_PATH"
  VENV_OWNED=0
  if grep -Fxq "$SETUP_REL" "$FILES_LIST"; then
    VENV_OWNED=1
  elif exists "$TARGET_DIR/$SETUP_REL"; then
    VENV_OWNED=1
    # 배포가 파일 복사와 매니페스트 기록 사이에 끊긴 상태다. 남겨 두면 해제를 기다리던 설치가
    # .venv 를 다시 만들므로 함께 지운다.
    printf '%s\n' "$SETUP_REL" >> "$FILES_LIST"
  fi
}

# 하네스 파일의 상위 폴더가 링크이면 링크를 거쳐 대상 밖의 파일을 지우므로 모두 알리고 중단한다.
# 파일마다 대상 쪽부터 첫 링크까지만 본다. 파일 자체가 링크인 것은 링크만 지워지므로 막지 않는다.
# 같은 함수가 deploy-harness.sh 에도 있다 (메시지만 다르다). 고칠 때 함께 고친다.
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
  [ -z "$links" ] || die "다음 폴더가 링크입니다. 아무것도 바꾸지 않았습니다:
${links}링크를 치우고 다시 실행하세요."
}

# 아래 세 함수는 deploy-harness.sh 에도 있다. 고칠 때 함께 고친다. 저장한 백업의 판정만 다르다
# (배포는 폴더째 복사하므로 BACKUP_SAVED 를 쓴다).
# .harness-backups 가 링크이면 백업 전체가 링크가 가리키는 곳에 생긴다. mktemp -d 는 상위 폴더의 링크를
# 막지 않으므로 백업하는 실행은 dry-run 에서도 중단한다. 링크가 대상 안을 가리키거나 끊어져 있어도 같다.
refuse_linked_backup_root() {
  [ "$BACKUP_ENABLED" -eq 1 ] || return 0
  [ ! -L "$BACKUP_ROOT" ] ||
    die ".harness-backups 가 링크입니다. 아무것도 바꾸지 않았습니다. 링크를 치우거나 --no-backup 으로 다시 실행하세요: $BACKUP_ROOT"
}

# 이번 실행의 백업 폴더를 새로 만든다. 이름을 미리 알 수 없어, 같은 자리에 미리 놓인 링크를 따라가지 않는다.
# 대상을 처음 바꾸기 전에 부른다. 만들지 못하면 아무것도 지우지 않고 끝난다.
create_backup_dir() {
  if ! exists "$BACKUP_ROOT"; then
    mkdir "$BACKUP_ROOT" || die "백업 폴더를 만들지 못했습니다. 아무것도 지우지 않았습니다: $BACKUP_ROOT"
    BACKUP_ROOT_CREATED=1
  fi
  BACKUP_DIR="$(mktemp -d "$BACKUP_ROOT/harness-undeploy-$TIMESTAMP.XXXXXX")" ||
    die "백업 폴더를 만들지 못했습니다. 아무것도 지우지 않았습니다: $BACKUP_ROOT"
}

# 저장한 백업이 없으면 이번 백업 폴더를 지운다. 폴더가 아닌 항목이 하나라도 있으면 백업이므로 그대로 둔다.
# .harness-backups 는 이번 실행이 만들었고 비어 있을 때만 지운다. rmdir 만 쓰므로 내용이 있는 폴더는 남는다.
remove_empty_backup() {
  if [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ]; then
    if [ -z "$(find "$BACKUP_DIR" ! -type d 2>/dev/null | head -n 1)" ]; then
      find "$BACKUP_DIR" -depth -type d -exec rmdir {} \; 2>/dev/null
    fi
  fi
  [ "$BACKUP_ROOT_CREATED" -eq 0 ] || rmdir "$BACKUP_ROOT" 2>/dev/null
  return 0
}

# 하네스 블록을 지운 뒤에도 git 이 백업을 무시하게 한다. 블록을 지우기 전에 불러 그 사이에 끊겨도 무시된다.
# 매니페스트가 이미 지워져 다시 실행할 수 없으므로 실패해도 경고만 한다. noclobber 는 미리 놓인 링크를
# 따라 쓰지 않는다. 쓰다 실패했거나 다른 항목이 끼어든 경우도 찾도록 만든 뒤의 상태로 판정한다.
ensure_backup_ignored() {
  local path="$BACKUP_ROOT/.gitignore"
  [ "$BACKUP_ENABLED" -eq 1 ] || return 0
  if [ "$DRY_RUN" -eq 1 ]; then
    exists "$path" || info "would create: .harness-backups/.gitignore (git이 백업을 무시하게 합니다)"
    return 0
  fi
  exists "$path" || (set -o noclobber; printf '*\n' > "$path") 2>/dev/null || true
  if [ -f "$path" ] && [ ! -L "$path" ] && printf '*\n' | cmp -s - "$path"; then
    BACKUP_IGNORED=1
  else
    info "warning: .harness-backups/.gitignore 를 만들지 못했거나 다른 항목이 이미 있습니다. 백업이 git에서 무시되지 않을 수 있으니 커밋하기 전에 확인하세요: $path"
  fi
}

# 끝날 때(실패 포함) 임시 파일과 빈 백업 폴더를 정리한다. 정리가 실패해도 원래 종료 코드를 지킨다.
on_exit() {
  local code=$?
  [ -z "$FILES_LIST" ] || rm -f "$FILES_LIST" || true
  [ -z "$COMBINED_LIST" ] || rm -f "$COMBINED_LIST" || true
  remove_empty_backup || true
  exit "$code"
}

# setup.sh 와 같은 폴더 잠금을 얻는다. 이 셸이 끝날 때까지 유지한다.
acquire_lock() {
  local code=0 runtime="$TARGET_DIR/$RUNTIME_REL"
  if [ ! -x /usr/bin/lockf ]; then
    [ "$(uname -s)" != Darwin ] || die "/usr/bin/lockf 가 없어 잠글 수 없습니다. 아무것도 지우지 않았습니다."
    info "warning: lockf 가 없어 잠금 없이 진행합니다. 겹쳐 실행된 환경 설치는 보호하지 못합니다."
    return 0
  fi
  exec 9<"$runtime"
  /usr/bin/lockf -s -t "$LOCK_TIMEOUT" 9 || code=$?
  case "$code" in
    0) ;;
    75) die "환경 설치가 끝나기를 $LOCK_TIMEOUT 초 기다렸지만 잠금을 얻지 못했습니다. 아무것도 지우지 않았습니다: $runtime" ;;
    *) die "잠금에 실패했습니다 (lockf exit $code). 아무것도 지우지 않았습니다: $runtime" ;;
  esac
  # 기다리는 동안 폴더가 새로 만들어졌으면 이 잠금은 지금의 폴더를 보호하지 않는다.
  if [ -d "$runtime" ] && [ "$(/usr/bin/stat -f '%d:%i' <&9)" != "$(/usr/bin/stat -f '%d:%i' "$runtime")" ]; then
    die "잠금을 기다리는 동안 $RUNTIME_REL 폴더가 바뀌었습니다. 아무것도 지우지 않았습니다. 다시 실행하세요."
  fi
}

# .venv 를 가장 먼저 지운다. 실패하면 매니페스트가 남아 같은 명령으로 이어 갈 수 있다.
remove_venv() {
  local venv="$TARGET_DIR/$VENV_REL"
  exists "$venv" || return 0
  if [ "$VENV_OWNED" -eq 0 ]; then
    info "kept (하네스의 것이 아님): $VENV_REL"
  elif [ -L "$venv" ]; then
    info "kept (링크): $VENV_REL"
  elif [ "$DRY_RUN" -eq 1 ]; then
    info "would remove: $VENV_REL"
    printf '%s\n' "$VENV_REL" >> "$COMBINED_LIST"
  else
    rm -rf "${TARGET_DIR:?}/$VENV_REL" ||
      die "$VENV_REL 을 지우지 못했습니다. 다른 파일과 매니페스트는 지우지 않았습니다. 원인을 없앤 뒤 같은 명령을 다시 실행하세요."
    info "removed: $VENV_REL"
  fi
}

DRY_RUN=1
BACKUP_ENABLED=1
UPDATE_GITIGNORE=1
TARGET_INPUT=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --apply)          DRY_RUN=0 ;;
    --no-backup)      BACKUP_ENABLED=0 ;;
    --skip-gitignore) UPDATE_GITIGNORE=0 ;;
    -h|--help)        usage; exit 0 ;;
    -*)               die "알 수 없는 옵션: $1" ;;
    *)
      [ -z "$TARGET_INPUT" ] || die "target directory는 하나만 지정할 수 있습니다"
      TARGET_INPUT="$1"
      ;;
  esac
  shift
done

[ -n "$TARGET_INPUT" ] || die "target directory가 필요합니다. 사용법: scripts/undeploy-harness.sh [options] <target-dir>"

SCRIPT_DIR="$(resolve_script_dir)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd -P)"
SOURCE_DIR="$REPO_DIR/src"
HELPER="$SOURCE_DIR/.harness/scripts/deploy-manifest.js"

[ -f "$HELPER" ] || die "deploy-manifest.js 헬퍼를 찾을 수 없습니다: $HELPER"

TARGET_DIR="$(make_absolute_path "$TARGET_INPUT")"

# 안전 가드: deploy external-mode 가드와 대칭
case "$TARGET_DIR/" in
  "$SOURCE_DIR/"*)
    die "target이 src/ 또는 src/ 하위 디렉토리입니다: $TARGET_DIR" ;;
esac
case "$SOURCE_DIR/" in
  "$TARGET_DIR/"*)
    die "target이 src/ 디렉토리를 포함하는 경로입니다: $TARGET_DIR" ;;
esac
case "$TARGET_DIR/" in
  "$REPO_DIR/"*)
    die "target이 harness 저장소 내부입니다: $TARGET_DIR" ;;
esac

MANIFEST_PATH="$TARGET_DIR/.harness/.deploy-manifest.json"
BACKUP_ROOT="$TARGET_DIR/.harness-backups"
BACKUP_DIR=""
BACKUP_ROOT_CREATED=0
BACKUP_IGNORED=0
refuse_unsafe_paths
require_manifest

FILES_LIST=""
COMBINED_LIST=""
trap on_exit EXIT
FILES_LIST="$(mktemp)"
COMBINED_LIST="$(mktemp)"

load_plan
refuse_linked_parents "$FILES_LIST"
refuse_linked_backup_root

# 첫 설치가 진행 중일 수 있으므로 .venv 가 없어도 잠근다. 잠그기 전에 읽은 내용은 잠금이 필요한지만
# 정하고, 지울 대상은 잠근 뒤 다시 읽은 내용으로 정한다.
if [ "$DRY_RUN" -eq 0 ] && [ "$VENV_OWNED" -eq 1 ] && [ -d "$TARGET_DIR/$RUNTIME_REL" ]; then
  acquire_lock
  refuse_unsafe_paths
  require_manifest
  load_plan
  refuse_linked_parents "$FILES_LIST"
  refuse_linked_backup_root
fi

# dry-run 빈 디렉토리 예측용: FILES_LIST + 매니페스트 경로 합집합
{ cat "$FILES_LIST"; printf '%s\n' ".harness/.deploy-manifest.json"; } | sort -u > "$COMBINED_LIST"

TIMESTAMP="$(date +%Y%m%d%H%M%S)"

info "target: $TARGET_DIR"
if [ "$DRY_RUN" -eq 1 ]; then
  info "dry run: --apply 없이 실행됨. 실제로 아무것도 삭제되지 않습니다."
else
  if [ "$BACKUP_ENABLED" -eq 1 ]; then
    # .venv 를 지우기 전에 만든다. 첫 백업 때 만들면 .venv 를 지운 뒤에 실패할 수 있다.
    create_backup_dir
    info "backup: $BACKUP_DIR"
  else
    info "backup: disabled"
  fi
fi

removed_count=0
absent_count=0

remove_venv

# 1. 매니페스트에 기록된 파일 제거
while IFS= read -r rel; do
  [ -n "$rel" ] || continue
  target_path="$TARGET_DIR/$rel"

  if ! exists "$target_path"; then
    info "skip (already absent): $rel"
    absent_count=$((absent_count + 1))
    continue
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    info "would remove: $rel"
  else
    backup_file "$rel"
    rm -f "$target_path"
    info "removed: $rel"
  fi
  removed_count=$((removed_count + 1))
done < "$FILES_LIST"

# 2. 매니페스트 자체 제거 (빈 디렉토리 정리 전에 처리해야 .harness/ 가 비워짐)
if [ "$DRY_RUN" -eq 1 ]; then
  info "would remove manifest: .harness/.deploy-manifest.json"
else
  backup_file ".harness/.deploy-manifest.json"
  rm -f "$MANIFEST_PATH"
  info "removed manifest: .harness/.deploy-manifest.json"
fi

# 3. 빈 부모 디렉토리 정리 (깊은 순; 최상위 .claude/.agents/.codex/.harness 는 4단계에서 처리)
if [ -s "$COMBINED_LIST" ]; then
  awk -F/ '{
    for (i = NF - 1; i >= 1; i--) {
      path = $1
      for (j = 2; j <= i; j++) path = path "/" $j
      print path
    }
  }' "$COMBINED_LIST" | sort -u | awk '{ print length, $0 }' | sort -rn | cut -d" " -f2- |
  while IFS= read -r dir; do
    case "$dir" in
      .claude|.agents|.codex|.harness) continue ;;
    esac
    full="$TARGET_DIR/$dir"
    [ -d "$full" ] || continue

    if [ "$DRY_RUN" -eq 1 ]; then
      would_empty=true
      for entry in "$full"/* "$full"/.[!.]* "$full"/..?*; do
        exists "$entry" || continue
        entry_rel="${entry#"$TARGET_DIR/"}"
        grep -Fxq "$entry_rel" "$COMBINED_LIST" || { would_empty=false; break; }
      done
      $would_empty || continue
      info "would remove empty dir: $dir"
    else
      [ -z "$(ls -A "$full" 2>/dev/null)" ] || continue
      rmdir "$full" 2>/dev/null && info "removed empty dir: $dir"
    fi
  done
fi

# 4. 최상위 디렉토리 정리 (.claude/.agents/.codex/.harness, 빈 경우만)
for top_dir in .claude .agents .codex .harness; do
  full="$TARGET_DIR/$top_dir"
  [ -d "$full" ] || continue

  if [ "$DRY_RUN" -eq 1 ]; then
    # rmdir 는 링크를 지우지 않는다.
    [ ! -L "$full" ] || continue
    would_empty=true
    for entry in "$full"/* "$full"/.[!.]* "$full"/..?*; do
      exists "$entry" || continue
      entry_rel="${entry#"$TARGET_DIR/"}"
      grep -Fxq "$entry_rel" "$COMBINED_LIST" || { would_empty=false; break; }
    done
    $would_empty || continue
    info "would remove empty top-level dir: $top_dir"
  else
    if [ -z "$(ls -A "$full" 2>/dev/null)" ]; then
      rmdir "$full" 2>/dev/null && info "removed empty top-level dir: $top_dir"
    fi
  fi
done

# 5. .gitignore harness 블록 제거
if [ "$UPDATE_GITIGNORE" -eq 1 ]; then
  ensure_backup_ignored
  gitignore_path="$TARGET_DIR/.gitignore"
  if [ -f "$gitignore_path" ]; then
    # 블록이 있는지는 헬퍼만 판정한다. 매니페스트를 이미 지워 다시 실행할 수 없으므로 판정하지 못해도 멈추지 않는다.
    block_state="$(node "$HELPER" gitignore-block-state "$gitignore_path")" || block_state=""
    case "$block_state" in
      intact|damaged)
        # 블록을 지우려면 대상 밖 파일을 고치거나 그 내용을 대상 안에 써야 하므로 링크와 블록을 남긴다.
        [ ! -L "$gitignore_path" ] ||
          info "kept (링크): .gitignore. 하네스 블록이 남아 있습니다. 링크가 가리키는 파일에서 블록을 직접 지우세요: $gitignore_path"
        ;;
    esac
    case "$block_state" in
      none)
        info ".gitignore: harness block not found; skipping"
        ;;
      intact)
        if [ -L "$gitignore_path" ]; then
          :
        elif [ "$DRY_RUN" -eq 1 ]; then
          info "would remove harness ignore block from .gitignore"
        else
          backup_file ".gitignore"
          node "$HELPER" strip-gitignore-block "$gitignore_path"
          info "removed harness ignore block from .gitignore"
        fi
        ;;
      damaged)
        info "warning: .gitignore 의 하네스 블록에 END 줄이 맞지 않아 파일을 바꾸지 않습니다. 블록이 어디까지인지 먼저 확인하고, 직접 적은 규칙은 남기고 BEGIN 줄과 하네스 규칙을 직접 지우세요: $gitignore_path"
        ;;
      *)
        info "warning: .gitignore 에 있는 하네스 블록의 상태를 확인하지 못해 파일을 바꾸지 않습니다. 파일의 종류와 읽기 권한을 확인하고, 하네스 블록이 있으면 직접 지우세요: $gitignore_path"
        ;;
    esac
  fi
else
  info ".gitignore update: skipped"
fi

# 요약
if [ "$DRY_RUN" -eq 1 ]; then
  info "dry run 완료: 제거 예정 $removed_count 개, 이미 없음 $absent_count 개"
  info "실제 삭제: scripts/undeploy-harness.sh --apply $TARGET_INPUT"
else
  info "완료: 제거 $removed_count 개, 이미 없음 $absent_count 개"
  [ "$BACKUP_IGNORED" -eq 0 ] ||
    info "백업 폴더: $BACKUP_ROOT (git이 무시하므로 git status에 나타나지 않습니다. 필요 없으면 지우세요.)"
fi
