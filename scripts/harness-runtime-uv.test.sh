#!/usr/bin/env bash
#
# harness-runtime-uv.test.sh — 실제 uv 로 하는 하네스 Python 환경 시험
#
# Usage: bash scripts/harness-runtime-uv.test.sh
#
# 사용자의 uv Python, 캐시, 설정을 건드리지 않도록 셋 다 임시 폴더로 바꾼다. Python 은 한 번 내려받는다.
#   (1) 환경 정의: uv.lock 이 pyproject.toml 과 맞고 definition.sha256 이 세 파일과 맞는지
#   (2) 손상된 .venv 를 다시 설치할 때 공용 Python 의 패키지를 지우지 않는지
#   (3) Node·Python·혼합 프로젝트에서 하네스 환경으로 실행되고 프로젝트 파일이 바뀌지 않는지
#   (4) 하네스 값과 충돌하는 uv 설정이 있어도 설치 결과가 같은지
#   (5) uv 가 없으면 건너뛴 사실을 출력하고 성공하는지
# uv 가 없으면 uv 가 필요한 검사를 건너뛰고 SKIP 을 출력한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init
# 호출자의 uv 설정이 남아 있으면 이 파일이 직접 부르는 uv 가 다른 프로젝트를 볼 수 있다
for v in ${!UV_@}; do unset "$v"; done
export UV_PYTHON_INSTALL_DIR="$WORK/uv-python" UV_CACHE_DIR="$WORK/uv-cache" XDG_CONFIG_HOME="$WORK/xdg"
unset VIRTUAL_ENV PYTHONPATH PYTHONHOME

checksum_ok() { (cd "$FX_SRC" && shasum -a 256 -c definition.sha256 >/dev/null); }
lock_ok() { (cd "$WORK/definition" && uv lock --check); }

# ---------- (1) 환경 정의 ----------
check '(1) definition.sha256 matches' checksum_ok
if command -v uv >/dev/null 2>&1; then
  # 사본에서 확인해 원본 폴더에 아무것도 만들지 않는다
  mkdir "$WORK/definition"
  for f in $FX_DEFS; do cp "$FX_SRC/$f" "$WORK/definition/$f"; done
  check '(1) uv.lock matches pyproject.toml' lock_ok
else
  echo 'SKIP uv is not installed: uv.lock check'
fi

# ---------- (2) 공용 Python 보존 ----------
setup() { /bin/bash "$WORK/p2/.harness/runtime/setup.sh" > "$WORK/setup2.log" 2>&1 || { cat "$WORK/setup2.log"; return 1; }; }
t2() {
  local rt="$WORK/p2/.harness/runtime" shared state
  fx_runtime "$WORK/p2"
  check '(2) first install' setup
  shared="$("$rt/.venv/bin/python" -c 'import sys, sysconfig; print(sysconfig.get_path("purelib", vars={"base": sys.base_prefix}))')"
  case "$shared" in "$WORK/uv-python"/*) ;; *) fail "(2) shared Python is not isolated: $shared"; return ;; esac
  mkdir "$shared/fakepkg-1.0.dist-info"
  printf 'Metadata-Version: 2.1\nName: fakepkg\nVersion: 1.0\n' > "$shared/fakepkg-1.0.dist-info/METADATA"
  printf 'fakepkg-1.0.dist-info/METADATA,,\nfakepkg-1.0.dist-info/RECORD,,\n' > "$shared/fakepkg-1.0.dist-info/RECORD"
  for state in pyvenv-lost record-lost definition-changed; do
    case "$state" in
      pyvenv-lost) rm "${rt:?}/.venv/pyvenv.cfg" ;;
      record-lost) rm "${rt:?}/.venv/harness-definition" ;;
      definition-changed) printf '\n# newer\n' >> "$rt/pyproject.toml"
        (cd "$rt" && shasum -a 256 pyproject.toml uv.lock .python-version > definition.sha256) ;;
    esac
    check "(2) $state -> reinstalled" setup
    check "(2) $state -> packages of the shared Python kept" test -f "$shared/fakepkg-1.0.dist-info/METADATA"
  done
}

# 환경을 설명하는 하네스 스크립트. 한 줄에 하나씩 출력한다
write_report_script() {
  cat > "$1/.harness/runtime/report.py" <<'PY'
import importlib.metadata
import json
import os
import sys

print(os.path.realpath(sys.prefix))
print("%d.%d" % sys.version_info[:2])
print(os.path.realpath(json.__file__).startswith(os.path.realpath(sys.base_prefix) + os.sep))
print(sorted(d.metadata["Name"] for d in importlib.metadata.distributions()))
print(json.dumps(os.environ.get("PYTHONPATH")))
PY
}
project_files() { (cd "$1" && find . -path ./.harness -prune -o -type f -exec shasum -a 256 {} + | LC_ALL=C sort); }

# ---------- (3) 프로젝트 모양 ----------
t3() {
  local shape p before
  for shape in node python mixed; do
    p="$WORK/p3-$shape"
    fx_runtime "$p"; write_report_script "$p"
    if [ "$shape" != python ]; then
      printf '{ "name": "app", "version": "1.0.0", "type": "module" }\n' > "$p/package.json"
      printf '{ "name": "app", "lockfileVersion": 3, "packages": {} }\n' > "$p/package-lock.json"
    fi
    if [ "$shape" != node ]; then
      printf '[project]\nname = "app"\nversion = "1.0.0"\nrequires-python = ">=3.9"\ndependencies = ["six"]\n' > "$p/pyproject.toml"
      printf 'version = 1\nrequires-python = ">=3.9"\n' > "$p/uv.lock"
    fi
    # 활성화된 가상환경과, 표준 모듈을 가리는 프로젝트의 json.py
    mkdir -p "$p/.venv/bin"; printf 'home = /nonexistent\n' > "$p/.venv/pyvenv.cfg"
    printf '#!/bin/sh\nexit 99\n' > "$p/.venv/bin/python"; chmod +x "$p/.venv/bin/python"
    printf 'raise SystemExit("project json.py was loaded")\n' > "$p/json.py"
    before="$(project_files "$p")"
    (
      cd "$p" || exit 1
      export VIRTUAL_ENV="$p/.venv" PATH="$p/.venv/bin:$PATH" PYTHONPATH="$p" PYTHONHOME="$p"
      /bin/bash .harness/runtime/setup.sh && /bin/bash .harness/runtime/run.sh report.py
    ) > "$WORK/out3-$shape" 2> "$WORK/err3-$shape" || sed 's/^/    /' "$WORK/err3-$shape"
    check "(3) $shape: harness Python 3.13, standard json, no packages, PYTHONPATH kept for children" \
      test "$(cat "$WORK/out3-$shape")" = "$p/.harness/runtime/.venv
3.13
True
[]
\"$p\""
    check "(3) $shape: project files unchanged" test "$before" = "$(project_files "$p")"
    check "(3) $shape: no bytecode outside .venv" test -z "$(find "$p" -name __pycache__ -not -path '*/.venv/*')"
  done
}

# ---------- (4) 충돌하는 uv 설정 ----------
# install4 <name> [VAR=value...] — 새 프로젝트에 설치하고 결과를 프로젝트 경로를 뺀 형태로 출력한다
install4() {
  local p="$WORK/p4-$1"; shift
  mkdir -p "$p"; fx_runtime "$p"; write_report_script "$p"
  (cd "$p" && env "$@" /bin/bash .harness/runtime/setup.sh) > "$p.log" 2>&1 || { sed 's/^/    /' "$p.log" >&2; echo failed; return; }
  /bin/bash "$p/.harness/runtime/run.sh" report.py | sed "s#^$p/##"
}
t4() {
  local base name names='' setting elsewhere="$WORK/elsewhere4"
  base="$(install4 base A=1)"
  check '(4) baseline' test "$(printf '%s\n' "$base" | sed -n 1,2p | tr '\n' ' ')" = '.harness/runtime/.venv 3.13 '

  mkdir -p "$WORK/p4-project-config" "$WORK/xdg4-preference/uv" "$WORK/xdg4-newer/uv"
  # required-version 은 이 파일을 읽기만 해도 uv 가 실패하게 한다
  printf 'required-version = "==0.0.1"\npython-preference = "only-system"\n[[index]]\nurl = "https://index.invalid/simple"\ndefault = true\n' > "$WORK/p4-project-config/uv.toml"
  check '(4) project uv.toml' test "$base" = "$(install4 project-config A=1)"
  printf 'python-preference = "only-system"\n' > "$WORK/xdg4-preference/uv/uv.toml"
  check '(4) user config: python-preference' test "$base" = "$(install4 user-preference XDG_CONFIG_HOME="$WORK/xdg4-preference")"
  printf 'exclude-newer = "2020-01-01T00:00:00Z"\n' > "$WORK/xdg4-newer/uv/uv.toml"
  check '(4) user config: exclude-newer' test "$base" = "$(install4 user-newer XDG_CONFIG_HOME="$WORK/xdg4-newer")"

  # 의존성이 없고 --frozen 이라 exclude-newer·UV_NO_SYNC 등은 새어도 결과가 같다. 변수를 지우는지는
  # 가짜 uv 를 쓰는 harness-runtime-setup.test.sh (7) 이 확인한다.
  for setting in UV_PYTHON=3.9 UV_PYTHON_PREFERENCE=only-system UV_PYTHON_DOWNLOADS=never UV_SYSTEM_PYTHON=1 \
    UV_PROJECT_ENVIRONMENT="$elsewhere" UV_PROJECT="$elsewhere" UV_WORKING_DIRECTORY="$elsewhere" \
    UV_LOCKED=1 UV_NO_SYNC=1 UV_EXCLUDE_NEWER=2020-01-01T00:00:00Z UV_CONFIG_FILE=/nonexistent/uv.toml; do
    name="${setting%%=*}"; names="$names $name"
    install4 "$name" "$setting" > "$WORK/result4-$name" 2>&1 &
  done
  wait
  for name in $names; do
    check "(4) $name" test "$base" = "$(cat "$WORK/result4-$name")"
  done
  check '(4) nothing installed elsewhere' test ! -e "$elsewhere"
}

# ---------- (5) uv 없음 ----------
t5() {
  if (PATH=/usr/bin:/bin; command -v uv > /dev/null 2>&1); then fail '(5) uv is in /usr/bin or /bin, so it cannot be hidden'; return; fi
  (PATH=/usr/bin:/bin; /bin/bash "$FX_REPO/scripts/harness-runtime-uv.test.sh") > "$WORK/out5" 2>&1
  check '(5) without uv -> exit 0' test $? = 0
  check '(5) without uv -> SKIP is printed' grep -q '^SKIP ' "$WORK/out5"
}

# (1)이나 (2)가 Python 을 내려받은 뒤 나머지를 동시에 실행한다
if command -v uv >/dev/null 2>&1; then
  t2
  fx_parallel t3 t4 t5
else
  echo 'SKIP uv is not installed: shared Python, project isolation and uv settings checks'
fi

fx_finish
