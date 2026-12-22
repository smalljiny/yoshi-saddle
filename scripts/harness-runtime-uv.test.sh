#!/usr/bin/env bash
#
# harness-runtime-uv.test.sh — 실제 uv 로 하는 하네스 Python 환경 시험
#
# Usage: bash scripts/harness-runtime-uv.test.sh
#
# 사용자의 uv Python, 캐시, 설정을 건드리지 않도록 셋 다 임시 폴더로 바꾼다. Python 은 한 번 내려받는다.
#   (1) 환경 정의: uv.lock 이 pyproject.toml 과 맞고 definition.sha256 이 세 파일과 맞는지
#   (2) 손상된 .venv 를 다시 설치할 때 공용 Python 의 패키지를 지우지 않는지
# uv 가 없으면 uv 가 필요한 검사를 건너뛰고 SKIP 을 출력한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init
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
if command -v uv >/dev/null 2>&1; then t2; else echo 'SKIP uv is not installed: shared Python check'; fi

fx_finish
