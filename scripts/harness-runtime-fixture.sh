#!/usr/bin/env bash
#
# harness-runtime-fixture.sh — 하네스 Python 환경 시험의 도우미. 다른 시험이 source 한다 (직접 실행하지 않는다).
#
# fx_init                 WORK(실제 경로의 임시 폴더)와 종료 때 지우는 trap 을 만든다
# fx_fake_uv <bin>        <bin>/uv 에 가짜 uv 를 만든다
# fx_runtime <project>    <project>/.harness/runtime 에 src/ 의 런타임 파일을 복사한다 (.venv 제외)
# fx_new_definition <rt>  <rt> 의 환경 정의를 완결된 다른 버전으로 바꾼다
# fx_calls <log>          가짜 uv 가 불린 횟수를 출력한다
# fx_tree <dir>           폴더 아래 모든 항목의 종류·내용 요약을 출력한다 (전후 비교용)
# fx_wait_for <path>      파일이 생길 때까지 최대 20초 기다린다
# fx_parallel <fn...>     독립인 시험 묶음을 동시에 실행한다
# check <name> <cmd...>   명령이 성공하면 PASS, 아니면 FAIL
#
# 가짜 uv 의 동작 (환경 변수)
#   FAKE_UV_LOG    (필수) 기록 폴더. 호출마다 call-<N>/ 에 args, env, cwd 와 작업 폴더의 정의 파일을 남긴다.
#                  불릴 때 .venv 가 이미 있으면 venv-present 도 남긴다
#   FAKE_UV_FAIL   앞의 N 번을 실패시킨다. 실패해도 .venv 에 파일 하나를 남긴다
#   FAKE_UV_WAIT   폴더. <폴더>/started 를 만들고 <폴더>/go 가 생길 때까지 기다린다
#   FAKE_UV_ABORT  1 이면 .venv 의 일부만 만들고(.gitignore 없음) 자신을 부른 setup.sh 를 강제 종료한다
#   FAKE_UV_PYTHON broken|foreign. 설치한 Python 에 아래 표식을 남긴다
# 가짜 Python 의 동작 (.venv 안의 표식 파일)
#   fake-broken    시작하지 못한다 (exit 1)
#   fake-foreign   다른 sys.prefix 를 답한다. pyvenv.cfg 가 없을 때도 같다
#   fake-probe-wait 폴더 경로가 든 파일. 시험 실행 때 <폴더>/probing 을 만들고 <폴더>/probe-go 를 기다린다
#   환경 변수 FAKE_PY_ARGS 를 주면 받은 인자를 그 파일에 남긴다

FX_REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
FX_SRC="$FX_REPO/src/.harness/runtime"
FX_DEFS="pyproject.toml uv.lock .python-version definition.sha256"
FAILS=0

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; FAILS=$((FAILS + 1)); }
check() {
  local name="$1"; shift
  if "$@"; then pass "$name"; else fail "$name"; fi
}

fx_init() {
  WORK="$(cd "$(mktemp -d)" && pwd -P)" || exit 2
  trap 'chmod -R u+rwX "$WORK" 2>/dev/null; rm -rf "$WORK"' EXIT
}

fx_finish() {
  if [ "$FAILS" -ne 0 ]; then printf '\n%s FAILED\n' "$FAILS"; exit 1; fi
  printf '\nall passed\n'
}

# fx_parallel <함수...> — 서로 독립인 시험 묶음을 동시에 실행하고, 출력은 순서대로 모아 보여 준다.
# 묶음마다 자기 TMPDIR 을 갖는다.
fx_parallel() {
  local fn n
  for fn in "$@"; do
    mkdir -p "$WORK/tmp-$fn"
    (trap - EXIT; TMPDIR="$WORK/tmp-$fn"; export TMPDIR; "$fn"; echo "DONE $fn") > "$WORK/$fn.section" 2>&1 &
  done
  wait
  for fn in "$@"; do
    grep -v '^DONE ' "$WORK/$fn.section"
    n="$(grep -c '^FAIL' "$WORK/$fn.section")"
    FAILS=$((FAILS + n))
    grep -qx "DONE $fn" "$WORK/$fn.section" || fail "$fn did not finish"
  done
}

fx_fake_uv() {
  mkdir -p "$1"
  cat > "$1/uv" <<'FAKE_UV'
#!/bin/bash
set -u
venv="${UV_PROJECT_ENVIRONMENT:-$PWD/.venv}"
mkdir -p "$FAKE_UV_LOG"
n=1
while ! mkdir "$FAKE_UV_LOG/call-$n" 2>/dev/null; do n=$((n + 1)); done
call="$FAKE_UV_LOG/call-$n"
printf '%s\n' "$@" > "$call/args"
env | LC_ALL=C sort > "$call/env"
pwd -P > "$call/cwd"
# 실제 uv 는 이미 있는 .venv 가 공용 Python 으로 돌면 그 Python 의 패키지를 지우므로, 불릴 때 .venv 가 없어야 한다
if [ -e "$venv" ]; then : > "$call/venv-present"; fi
for f in pyproject.toml uv.lock .python-version definition.sha256; do
  if [ -f "$f" ]; then cp "$f" "$call/$f"; fi
done

if [ -n "${FAKE_UV_WAIT:-}" ]; then
  : > "$FAKE_UV_WAIT/started"
  i=0
  while [ ! -e "$FAKE_UV_WAIT/go" ] && [ "$i" -lt 400 ]; do sleep 0.05; i=$((i + 1)); done
fi

mkdir -p "$venv/bin"
if [ "${FAKE_UV_ABORT:-}" = 1 ]; then
  echo partial > "$venv/partial-file"
  # 부모가 자식의 실패를 보고 다음 단계로 가지 않도록, 대상을 모두 찾은 뒤 한 번에 종료한다
  pid=$PPID; targets=''
  while [ "$pid" -gt 1 ]; do
    line="$(ps -o ppid=,command= -p "$pid")" || break
    case "$line" in *runtime/setup.sh*) ;; *) break ;; esac
    targets="$pid $targets"
    pid="$(printf '%s\n' "$line" | awk '{ print $1 }')"
  done
  [ -z "$targets" ] || kill -9 $targets
  exit 1
fi
if [ "$n" -le "${FAKE_UV_FAIL:-0}" ]; then
  echo leftover > "$venv/failed-call-$n"
  echo "fake uv: call $n failed" >&2
  exit 1
fi

cat > "$venv/bin/python" <<'FAKE_PY'
#!/bin/bash
# 이름이 겹치면 시험 스크립트가 받는 환경 변수가 바뀌므로 FX_ 를 붙인다
FX_VENV="$(cd "$(dirname "$0")/.." && pwd -P)"
if [ -e "$FX_VENV/fake-broken" ]; then echo 'fake python: cannot start' >&2; exit 1; fi
if [ -n "${FAKE_PY_ARGS:-}" ]; then printf '%s\n' "$@" > "$FAKE_PY_ARGS"; fi
while [ "$#" -gt 0 ]; do
  case "$1" in
    -c)
      if [ -f "$FX_VENV/fake-probe-wait" ]; then
        FX_W="$(cat "$FX_VENV/fake-probe-wait")"; : > "$FX_W/probing"; FX_I=0
        while [ ! -e "$FX_W/probe-go" ] && [ "$FX_I" -lt 400 ]; do sleep 0.05; FX_I=$((FX_I + 1)); done
      fi
      if [ -e "$FX_VENV/fake-foreign" ] || [ ! -e "$FX_VENV/pyvenv.cfg" ]; then printf /usr; else printf '%s' "$FX_VENV"; fi
      exit 0 ;;
    -X) shift 2 ;;
    -*) shift ;;
    *) break ;;
  esac
done
exec /bin/bash "$@"
FAKE_PY
chmod +x "$venv/bin/python"
printf 'home = /fake\nversion_info = 3.13.0\n' > "$venv/pyvenv.cfg"
printf '*\n' > "$venv/.gitignore"
case "${FAKE_UV_PYTHON:-}" in
  broken) : > "$venv/fake-broken" ;;
  foreign) : > "$venv/fake-foreign" ;;
esac
exit 0
FAKE_UV
  chmod +x "$1/uv"
}

fx_runtime() {
  local rt="$1/.harness/runtime" f
  mkdir -p "$rt"
  for f in $FX_DEFS .gitignore setup.sh run.sh; do
    if [ -e "$FX_SRC/$f" ]; then cp "$FX_SRC/$f" "$rt/$f"; fi
  done
}

fx_new_definition() {
  printf '\n# newer\n' >> "$1/pyproject.toml"
  printf '\n# newer\n' >> "$1/uv.lock"
  printf '3.13.1\n' > "$1/.python-version"
  (cd "$1" && shasum -a 256 pyproject.toml uv.lock .python-version > definition.sha256)
}

fx_calls() {
  local n=0 d
  for d in "$1"/call-*; do [ -d "$d" ] && n=$((n + 1)); done
  echo "$n"
}

fx_tree() {
  (
    cd "$1" 2>/dev/null || { echo "(absent)"; exit 0; }
    find . | LC_ALL=C sort | while IFS= read -r p; do
      if [ -L "$p" ]; then printf 'link %s -> %s\n' "$p" "$(readlink "$p")"
      elif [ -f "$p" ]; then printf 'file %s %s\n' "$p" "$(shasum -a 256 < "$p")"
      else printf 'dir %s\n' "$p"; fi
    done
  )
}

fx_wait_for() {
  local i=0
  while [ ! -e "$1" ]; do
    [ "$i" -lt 400 ] || return 1
    sleep 0.05; i=$((i + 1))
  done
}
