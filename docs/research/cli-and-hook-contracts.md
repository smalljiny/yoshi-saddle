# CLI 입력 검증과 훅 입출력 계약

*정리: 2026-12-22 | 원자료는 주제별 웹 조사 보고서이며, 각 절의 수치와 도구 동작은 조사일 기준이다.*

하네스의 Node 스크립트와 Claude Code 훅을 고칠 때 참고할 외부 근거다.

## A. 훅 입출력 계약

*조사: 2026-12-09*

**현재 상태**: #58에서 반영했다. 훅은 `lib/hook-io.js`로 stdin JSON을 읽는다. 훅 관문을 검토하는 #77·#125에서 계속 쓴다. Claude Code는 자주 바뀌므로 구현 전에 공식 Hooks reference를 다시 확인한다. `onFailure: "block"`(2.1.295 이상)은 이 절에 자세히 나오지 않으며 [동향 보고서](coding-agent-harness-trends-20261222.md) §5에 있다.

### 입력: stdin JSON

- command 훅은 이벤트 JSON을 stdin으로 받는다. 공통 필드는 `session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name` 등이다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- `PostToolUse` 입력에는 `tool_name`, `tool_input`(Write 예시: `file_path`, `content`), `tool_response`, `tool_use_id`, `duration_ms`가 있다 ([Hooks reference](https://code.claude.com/docs/en/hooks)). 커뮤니티 예시들도 `.tool_input.file_path`를 읽는다 ([hooks-guide](https://code.claude.com/docs/en/hooks-guide), [hidekazu-konishi](https://hidekazu-konishi.com/entry/claude_code_hooks_complete_guide.html)).
- Bash 도구의 `PreToolUse` 입력은 `tool_input.command`를 담는다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- `Stop` 입력은 `stop_hook_active`, `last_assistant_message`, `background_tasks`, `session_crons`를 더한다. 연속 continuation은 8회로 제한된다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- 경로 변수: 공식 문서에 있는 것은 `CLAUDE_PROJECT_DIR`(세션을 시작한 프로젝트 루트), `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`뿐이다. Claude가 세션 중에 worktree로 들어가도 `CLAUDE_PROJECT_DIR`은 원래 루트를 그대로 가리키고, worktree 경로는 다른 방법으로 전달된다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- 공식 예시는 `Edit|Write`로 매칭한다 ([hooks-guide](https://code.claude.com/docs/en/hooks-guide)).

### 출력 채널

| 이벤트 | 모델에게 비차단으로 전달 | 사용자에게 표시 | exit 2 |
|---|---|---|---|
| `PreToolUse` | `hookSpecificOutput.additionalContext`(도구 결과와 함께 전달) | `systemMessage` | 도구 호출 차단, stderr가 거부 사유로 Claude에 전달 |
| `PostToolUse` | `hookSpecificOutput.additionalContext`, 또는 `decision:"block"`+`reason`(결과 옆에 사유를 붙이며 이미 실행된 도구를 되돌리지는 않음) | `systemMessage` | stderr를 Claude에 보여 줌(도구는 이미 실행됨) |
| `Stop` | `hookSpecificOutput.additionalContext`: **Claude가 계속 작업**하고 텍스트를 받음 | `systemMessage` | 멈추지 못하게 하고 대화를 이어 감 |
| `SessionStart` | 평문 stdout | stderr(exit 2일 때) | 차단 불가 |

출처: [Hooks reference](https://code.claude.com/docs/en/hooks) 이벤트별 exit 2 표와 결정 제어 절.

- exit 0의 stderr는 Claude가 보지 못한다. 공식 문서에 "Claude never sees stderr from a hook that exits 0"라고 적혀 있다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- exit 1처럼 0과 2가 아닌 종료 코드는 비차단 오류로 처리되고 `hook failed` 알림이 뜬다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- stdout을 JSON으로 인정받으려면 JSON 객체 하나만, 주변에 공백 외의 텍스트 없이 출력해야 한다. 다른 텍스트가 섞이면 평문으로 처리되거나 파싱 실패가 된다. `additionalContext`·`systemMessage`는 각각 10,000자가 상한이다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- 실측 기록 두 건(Claude Code 2.1.142 기준): `PostToolUse` 평문 stdout은 모델에 닿지 않았고, `additionalContext`는 닿았다. `PreToolUse`·`PostToolUse`의 `systemMessage`는 모델 입력에 들어가지 않았다 ([evoleinik](https://evoleinik.com/posts/claude-code-posttooluse-hook-output-not-showing/), [lien hook channels](https://github.com/getlien/lien/blob/main/docs/architecture/claude-code-hook-channels.md)). 두 기록 모두 공식 문서와 일치한다.
- **추론**: 같은 문서에 따르면 `Stop` 훅이 `additionalContext`를 돌려주면 Claude가 작업을 이어 간다. 따라서 Stop 훅이 매 턴 무언가를 알리면 턴이 끝나지 않고 연장될 수 있다. 출력이 없는 경우에는 아무것도 내보내지 않아야 한다.

### 실행 제어: timeout·async

- `timeout`은 초 단위다. 기본값은 command·http·mcp_tool이 600초, prompt가 30초, agent가 60초다. 시간이 초과되면 출력은 버려지고, `PreToolUse`의 도구 호출은 차단되지 않는다(`onFailure: "block"`을 설정한 경우는 예외) ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- `async: true` 훅은 Claude를 막지 않고 timeout도 적용받지 않는다. `decision`·`continue` 같은 제어 필드는 효과가 없다. 프로세스가 끝나면 `additionalContext`·`systemMessage`가 **다음 턴**에 Claude에게만 전달되고 사용자에게는 보이지 않는다. 입력은 동기 훅과 같은 stdin JSON이다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- `-p` 비대화 모드에서는 실행 중이던 async 훅이 종료 시점에 강제로 끝난다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).
- 한 이벤트에 매칭된 훅들은 병렬로 실행된다 ([Hooks reference](https://code.claude.com/docs/en/hooks)).

### 조사 당시 결론

- 모든 command 훅은 stdin JSON을 읽어야 한다. `${CLAUDE_TOOL_*}` 인자 전달은 동작하지 않는다.
- 비차단 알림은 exit 0과 `hookSpecificOutput.additionalContext` JSON으로 보낸다. 사용자 전용 표시는 `systemMessage`로 한다. exit 2는 차단 의도가 있을 때만 쓴다.
- `Stop`의 `additionalContext`는 턴을 이어 가게 하므로 알릴 것이 있을 때만 출력한다.
- 프로젝트 루트는 `CLAUDE_PROJECT_DIR`을 우선 쓰고, 없으면 stdin `cwd`를 쓴다. worktree에서는 `CLAUDE_PROJECT_DIR`이 원래 루트를 가리킨다.
- 무거운 검사(전체 `tsc`)는 `async: true`로 돌리면 편집을 막지 않고, 결과는 다음 턴에 전달된다.

### 성공한 훅은 조용해야 한다

- 통과한 검사의 긴 출력은 실패가 없어도 매번 컨텍스트를 차지하므로, 성공 시에는 출력을 거의 내지 않는 것이 원칙이다 ([claudelab](https://claudelab.net/en/articles/claude-code/claude-code-hook-output-budget-quiet-on-success)).
- `UserPromptSubmit`에서 exit 2를 쓰면 사용자 프롬프트가 지워진다는 경고가 있다 ([phxagents](https://phxagents.dev/hooks/contributing)). 실무 문서이므로 쓰기 전에 공식 문서로 확인한다.

## B. JSON 상태 파일 CLI의 입력 검증

*조사: 2026-12-04*

**현재 상태**: #60에서 `dev-context.js`의 `hasOwn` 가드, 경로 포함 검사, 종료 코드 구분으로 반영했다. 쓰기 잠금과 스키마 버전은 #61에 남아 있다.

### 동적 키 접근과 prototype pollution 방어

- OWASP는 허용 집합에 `Set`/`Map`을 쓰고, 객체가 필요하면 `Object.create(null)`이나 `{__proto__: null}`로 프로토타입 없는 객체를 만들라고 권한다 ([OWASP Prototype Pollution Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html)).
- `__proto__`를 제거해도 `constructor.prototype` 경로로 오염이 가능하므로, 예약 키 차단은 한 겹의 방어일 뿐이다 (같은 출처). Node.js의 `--disable-proto=delete`도 심층 방어 수단으로만 소개된다.
- 상속 속성은 일반 속성 접근(`obj[key]`)에서 그대로 보인다. 읽기 경로에서 `constructor` 같은 키가 함수 값을 돌려주는 현상이 이것이며, `Object.hasOwn` 가드가 이를 막는다 ([MDN: Prototype pollution](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Prototype_pollution), [PortSwigger: Preventing prototype pollution](https://portswigger.net/web-security/prototype-pollution/preventing)).
- Node.js 위협 모델은 사용자 입력으로 인한 prototype pollution을 코어 취약점으로 보지 않는다. 즉 방어 책임은 애플리케이션(이 경우 CLI) 쪽에 있다 ([Node.js Security Best Practices](https://nodejs.org/learn/getting-started/security-best-practices)).
- 설정 CLI 사례(`conf`, OpenClaw config CLI 등)는 스키마 또는 알려진 필드 목록으로 쓰기 대상을 제한한다 ([sindresorhus/conf](https://github.com/sindresorhus/conf/blob/main/readme.md), [OpenClaw config](https://docs.openclaw.ai/cli/config)). OWASP 입력 검증 지침도 denylist보다 allowlist를 우선한다 ([OWASP Input Validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)).

### 경로 값 검증 (path traversal)

- OWASP 권고 순서: 입력을 완전히 디코딩 → 고정 기준 디렉토리에 join 후 절대·정규화 경로로 resolve(가능하면 심볼릭 링크까지) → 결과가 기준 디렉토리 안인지 경로 구성 요소 단위로 비교(문자열 비교 시 기준 경로 끝에 구분자를 붙여 `/srv/uploads-old` 오판 방지) → 검증한 경로를 그대로 사용 ([OWASP Path Traversal Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Path_Traversal_Prevention_Cheat_Sheet.html)).
- `../`를 문자열에서 제거하는 필터는 `\` 구분자, 한 번만 제거, 사후 디코딩, 절대 경로를 놓친다. Node의 `path.resolve`는 마지막 절대 경로 세그먼트에서 다시 시작하므로 resolve 뒤 포함 검사가 이를 잡아야 한다 (같은 출처).
- CodeQL `js/path-injection` 권고도 `path.resolve`/`fs.realpathSync`로 정규화한 뒤 루트 접두사를 확인하거나, 단순 파일 이름만 허용할 때는 allowlist 패턴을 쓰라고 한다 ([CodeQL js/path-injection](https://codeql.github.com/codeql-query-help/javascript/js-path-injection/)).
- 관용구: `const rel = path.relative(base, target); ok = rel && !rel.startsWith('..') && !path.isAbsolute(rel)` ([Stack Overflow](https://stackoverflow.com/questions/37521893/determine-if-a-path-is-subdirectory-of-another-in-node-js/45242825), [OpenReplay](https://blog.openreplay.com/prevent-path-traversal-nodejs/)). 단, `rel`이 `..foo`처럼 `..`로 시작하는 정상 이름일 수 있어 `rel === '..' || rel.startsWith('..' + path.sep)`로 비교하는 편이 정확하다(추론).

### 식별자 검증

- 이름을 받아 경로에 쓰는 경우, 문자·숫자·`-`·`_`만 허용하고 경로 구분자를 금지하는 짧은 allowlist가 권장된다. OWASP는 이를 포함 검사의 대체가 아닌 추가 계층으로 본다 ([OWASP Path Traversal Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Path_Traversal_Prevention_Cheat_Sheet.html)).
- "나쁜 것을 찾지 말고 허용 집합을 받아라"는 같은 원칙이 사용자 이름·slug·파일 이름 검증 일반에 적용된다 ([RegexBench: Allowlists for usernames, slugs, and filenames](https://maczing.com/blog/allowlists-usernames-files/)).

### 종료 코드 관례

- 사용법 오류는 2, 일반 오류는 1, 구분이 필요한 범주는 3–125 범위에서 일관되게 쓰라는 관례가 있다. `sysexits.h`를 참고할 수 있다 ([dmyersturnbull CLI conventions](https://dmyersturnbull.github.io/convention/cli/), [Python CLI Toolcraft](https://python-cli-toolcraft.com/advanced-input-parsing-user-experience/error-handling-and-exit-codes/choosing-exit-codes-for-cli-tools/)).
- `sysexits.h` 값: `EX_USAGE`(64) 잘못된 사용, `EX_DATAERR`(65) 입력 데이터 오류, `EX_SOFTWARE`(70) 내부 오류, `EX_IOERR`(74) I/O 오류, `EX_CONFIG`(78) 잘못 구성된 상태. 다만 OpenBSD 매뉴얼은 이 값들을 "비이식적이니 쓰지 말라"고 적고, 값 선택이 자주 모호하다고 인정한다 ([OpenBSD sysexits(3)](https://man.openbsd.org/sysexits), [man7 sysexits.h](https://man7.org/linux/man-pages/man3/sysexits.h.3head.html)). 출처 간 권고가 갈리는 지점이다.
- Square의 `exit` 라이브러리는 sysexits와 별도의 의미 기반 코드 체계를 두고 대응표를 제공한다 ([square/exit](https://github.com/square/exit/blob/main/docs/sysexits.md)). 이것으로 보아 "어떤 값을 쓰느냐"보다 "문서화된 일관된 체계"가 핵심이다(추론).

### 손상된 파일과 원자적 쓰기

- 손상된 `config.json`에서 조용히 초기화하거나 스택 트레이스로 죽는 대신, 오류를 알리고 복구 경로를 주는 방향으로 고친 사례가 여럿 있다 ([Electorrent #101](https://github.com/tympanix/Electorrent/issues/101), [ness-dev #151](https://github.com/frenchie4111/harness/pull/151)). Claude Code에도 설정 파일 손상 보고가 있다 ([anthropics/claude-code #2810](https://github.com/anthropics/claude-code/issues/2810)).
- 쓰기 도중 중단돼 반쪽 JSON이 남지 않도록 임시 파일에 쓰고 `rename`으로 교체하는 패턴이 표준이다 ([John Kavanagh](https://johnkavanagh.co.uk/articles/nodejs-atomic-generated-files/), [DEV: CLI config write survive Ctrl-C](https://dev.to/rivera123/make-your-cli-config-write-survive-ctrl-c-without-leaving-truncated-json-22m9)). 임시 파일 이름이 고정이면 동시 쓰기끼리 충돌하므로 고유한 이름(pid·난수)을 쓴다(추론, 단일 출처 수준).

### 조사 당시 결론

- 토픽 필드 읽기에 `Object.hasOwn` 가드를 넣는 것만으로는 부족하다. 쓰기·읽기 모두 알려진 필드 allowlist로 제한하는 것이 출처들의 공통 권고다.
- 경로 필드 값은 프로젝트 루트에 대해 resolve한 뒤 `path.relative`로 포함 여부를 확인한다. 절대 경로와 `..` 세그먼트는 거부한다.
- 토픽 이름은 `^[A-Za-z0-9_-]+$` 류 allowlist로 검증한다(하네스 스킬들이 이미 쓰는 형식과 맞춘다).
- 종료 코드는 성공 0, 오류 1, 사용법 오류 2, 규칙 거부는 별도 코드(예: 3)처럼 작은 체계를 정해 문서화하는 편이 sysexits 전면 도입보다 출처 간 이견이 적다.
- 손상된 상태 파일은 파일 경로와 파싱 원인을 한 줄로 stderr에 쓰고 비 0으로 끝낸다. 쓰기는 고유 임시 파일 + rename.
