# Hook Command Paths

> Claude Code hook 설정의 command 경로는 `${CLAUDE_PROJECT_DIR}`을 prefix로 사용한다. 사용자가 어느 작업 디렉토리에서 Claude Code를 실행해도 hook 스크립트가 프로젝트 루트 기준으로 해석되어 정상 동작한다.

## 개요

`.claude/settings.json`은 SessionStart, PreToolUse, PostToolUse, Stop 훅에서 실행할 Node.js 스크립트의 절대 경로를 명시하는 유일한 훅 설정이다. 하네스가 제공하는 hook 스크립트 7종(`session-start.js`, `type-check.js`, `prettier-format.js`, `session-logger.js`, `git-push-review.js`, `pr-merge-guard.js`, `console-log-audit.js`)과 공통 입출력 모듈 `lib/hook-io.js`, Bash 명령 분리 모듈 `lib/shell-split.js`(`pr-merge-guard.js`가 사용)는 모두 `<repo-root>/.claude/scripts/hooks/` 아래에 위치한다.

이 경로 prefix가 `${PWD}`이면 hook 명령은 *Claude Code 프로세스의 현재 작업 디렉토리*를 기준으로 해석된다 — 사용자가 저장소 하위 디렉토리(예: `cd src/`)에서 Claude Code를 실행하면 `${PWD}/.claude/scripts/hooks/...`가 잘못된 경로로 평가돼 hook이 실패한다. `${CLAUDE_PROJECT_DIR}`은 Claude Code가 세션 시작 시 자동 설정하는 환경 변수로, 항상 *프로젝트 루트*를 가리킨다. 따라서 이 파일 안의 hook command 경로 prefix는 `${CLAUDE_PROJECT_DIR}`로 작성한다.

## 구조 / 스키마

### 적용 대상 파일

| 파일 | 위치 | 매치 수 |
|------|------|--------|
| `settings.json` | `src/.claude/`, 루트 `.claude/` (self-sync) | 7 |

`src/`가 단일 진실 원천이고 루트 사본은 `scripts/deploy-harness.sh` self-sync로 일치한다 (`harness-src-layout.md` 참조).

### Hook command 형식

```jsonc
{
  "type": "command",
  "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/scripts/hooks/<script>.js\""
}
```

- prefix: `${CLAUDE_PROJECT_DIR}` (반드시 따옴표로 감싸 공백 포함 경로 안전 처리)
- 본문: `.claude/scripts/hooks/<script-name>.js`
- 추가 인자: 없다. SessionStart를 뺀 훅은 이벤트 정보(`session_id`, `cwd`, `tool_name`, `tool_input` 등)를 stdin JSON으로 받는다 (`lib/hook-io.js`의 `readHookInput`). `session-start.js`는 stdin을 읽지 않는다

## 동작

### `${CLAUDE_PROJECT_DIR}` 해석

`${CLAUDE_PROJECT_DIR}`은 Claude Code가 세션 시작 시 프로젝트 루트로 export하는 환경 변수다. shell이 hook command를 실행할 때 이 변수를 치환하므로 명령은 항상 다음과 동등하다:

```bash
node "/Users/<user>/Workspace/<repo>/.claude/scripts/hooks/<script>.js"
```

사용자가 `cd src/` 또는 `cd docs/_local/active/<topic>/` 같은 하위 디렉토리에서 Claude Code를 실행해도 hook 명령은 동일한 절대 경로를 평가하므로 스크립트 import·`require` 경로가 깨지지 않는다.

### 스크립트 안의 프로젝트 루트 결정

command 경로와 별개로, 스크립트가 프로젝트 루트를 알아야 할 때(세션 로그 위치, dev-context.json 위치, 파일 단위 훅의 탐색 상한)는 `lib/hook-io.js`의 `resolveProjectRoot`가 다음 순서로 정한다. stdin을 읽지 않는 `session-start.js`는 2단계 없이 `CLAUDE_PROJECT_DIR` → `process.cwd()` 순서가 된다.

1. 환경 변수 `CLAUDE_PROJECT_DIR`
2. stdin JSON의 `cwd`
3. `process.cwd()`

`PWD` 환경 변수는 쓰지 않는다. 파일 단위 훅(type-check, prettier-format)은 `resolveSearchScope`로 설정 파일 탐색 범위를 정한다. 편집 파일이 이 루트 아래면 루트까지, 루트 밖(다른 worktree 등)이면 그 파일이 속한 git 저장소의 최상위까지만 위로 찾는다. 루트 밖 파일이 git 저장소에 없으면 검사·포맷을 하지 않는다. 공유 디렉토리(`/tmp` 등)의 상위에 심어 둔 `tsconfig.json`·`node_modules/.bin/tsc`·`prettier.config.js`를 쓰지 않게 하기 위해서다. `console-log-audit.js`는 이 함수를 쓰지 않고 stdin `cwd`에서 `git rev-parse --show-toplevel`로 저장소를 정한다.

### deploy-harness.sh와의 관계

`scripts/deploy-harness.sh`가 `src/` → 루트 self-sync 또는 외부 프로젝트 배포를 수행할 때 `settings.json`을 그대로 복사한다. `${CLAUDE_PROJECT_DIR}`은 *Claude Code 런타임에 설정되는 환경 변수*이므로 self-sync 시점에는 치환되지 않고 리터럴 문자열로 보존된다 — 외부 프로젝트에 배포된 후 그 프로젝트의 Claude Code 세션이 자체 `CLAUDE_PROJECT_DIR`을 사용해 hook 경로를 해석한다.

## 제약사항

- `${PWD}` 같은 *shell 시점 작업 디렉토리* 변수는 사용하지 않는다. hook 실행 시점의 cwd가 프로젝트 루트라는 보장이 없다.
- 절대 경로 하드코딩(`/Users/<user>/...`)도 금지 — 외부 프로젝트 배포 시 깨진다.
- hook command에 도구 입력을 담은 환경 변수 인자를 넘기지 않는다. 스크립트 경로는 따옴표로 감싸 공백·메타문자를 안전하게 처리한다.
- 훅은 저장소 안의 로컬 실행 파일과 설정을 사용자 권한으로 승인 없이 실행한다: type-check는 `node_modules/.bin/tsc`(실제 경로가 그 디렉토리의 `node_modules` 아래일 때만. Windows에서는 `node_modules/typescript`의 bin JS 파일을 node로 실행), prettier-format은 Prettier 설정 파일(`prettier.config.js` 등은 실행되는 코드)과 탐색 범위 안의 `node_modules/prettier`(bin 파일의 실제 경로가 그 `node_modules` 안일 때만, node로 직접 실행)를 쓴다. `npx`는 쓰지 않는다(탐색 범위 위의 `node_modules/.bin`까지 올라가 실행 파일을 고르고, 로컬에 없으면 내려받을 수 있다). 하네스 원본 저장소의 session-start는 체크아웃한 브랜치의 `scripts/check-root-drift.mjs`를 실행한다([`infrastructure/root-drift-check.md`](infrastructure/root-drift-check.md)). 신뢰하지 않는 저장소에서는 Claude Code의 프로젝트 신뢰 확인에 의존한다.
- 루트 밖 파일의 탐색 상한으로 쓰는 git 저장소 최상위는 git의 소유자 검사(`safe.directory`, git 2.35.2 이상)에 기댄다. 공유 디렉토리에 다른 사용자가 만든 `.git`은 git이 거부하므로 상한이 그 디렉토리로 넓어지지 않는다.
- type-check의 최신 토큰과 console-log-audit의 알림 상태는 `os.tmpdir()/harness-hooks-<uid>/`(권한 0700, symlink이거나 다른 사용자 소유면 쓰지 않음)에 둔다. 상태 파일은 새 임시 파일(0600)에 쓴 뒤 rename하고, 읽을 때는 일반 파일만 읽는다.
- console-log-audit는 매 턴 동기로 돌므로 대상 파일 200개, 파일 크기 1MB를 상한으로 둔다. symlink·FIFO 같은 일반 파일이 아닌 대상은 읽지 않는다.
- `src/`와 루트 사본 두 곳의 `settings.json`을 *동일한 prefix*로 유지한다 (`diff -q src/.claude/settings.json .claude/settings.json` 빈 출력 + `${PWD}` grep 0건).
