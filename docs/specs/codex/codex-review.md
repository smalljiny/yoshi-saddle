# Codex 리뷰 엔진

> 리뷰 엔진 시스템에서 `config.review.engine=codex`(기본값)일 때의 호출 방식, 가용성 게이트, 쓰기 경계를 정의한다.

## Overview

Codex는 `config.review.engine`의 기본 엔진이다. 별도 어댑터 스킬은 없고 `adapter-review-cli`가 엔진 표에서 codex 열을 선택해 실행한다. 엔진 선택, 경로 확인, snapshot, 검증, 발행, 실패 분류 같은 공유 흐름은 `docs/specs/review-engine.md`를 따른다. 이 문서는 codex에만 해당하는 부분을 다룬다.

## Structure / Schema

```
.agents/skills/spec-review/, plan-review/       # Codex가 자동 탐색하는 리뷰 스킬
.claude/skills/adapter-review-cli/SKILL.md      # 엔진 표의 codex 열
.claude/scripts/review-engine/detect-and-cache.js   # --engine=codex (기본)
.claude/commands/codex/setup.md                 # detect-and-cache.js --engine=codex --force
```

| 항목 | 값 |
|---|---|
| 게이트 캐시 | `config.codex.available`, `config.codex.authenticated` |
| verify·publish `--engine` | `codex` |
| 보고서 `- Engine:` 줄 | `- Engine: codex` (publish 1단계가 삽입) |

## Behavior

### 자동 호출

가용성 게이트를 통과하면 어댑터는 snapshot 후 한 번의 Bash 호출(제한 360초)로 다음을 실행한다.

```bash
DEV_CONTEXT_PATH="<workContextPath>" "$TIMEOUT_BIN" 300 codex exec -s workspace-write "$PROMPT" < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
```

- `TIMEOUT_BIN`은 `gtimeout`, 없으면 `timeout`이다. 둘 다 없으면 시간 제한 없이 같은 명령을 실행한다.
- `DEV_CONTEXT_PATH`는 snapshot이 만든 작업용 사본이다. 리뷰 스킬은 이 사본으로만 상태를 읽는다.
- `PROMPT`는 `<<'AUTO_PROMPT'` 인용 heredoc으로 만든 자동 프롬프트(스킬 지시 한 줄, 호출자 기록 모드 문장, 셸 명령 규칙)다.
- 시간 초과는 종료 코드 124(timeout 바이너리 사용 시) 또는 Bash 호출이 `exit=` 줄 없이 끝난 경우이며, verify에 `--timed-out`으로 전달된다.
- verify는 stdout·stderr에서 `usage limit`을 찾으면 할당량 초과 사유로 보고한다.

### 수동 명령

```bash
codex "spec-review 스킬로 <등록된 spec 경로>를 리뷰해줘"
codex "plan-review 스킬로 <등록된 plan 경로>를 리뷰해줘"
```

수동 실행에서는 리뷰 스킬이 보고서 이름 계산과 상태 전이를 직접 한다. 경로 없이 `codex "spec-review 스킬을 실행해줘"`로 부르면 스킬이 `dev-context.json`에서 경로를 해결하며, 명시 경로가 있으면 그 경로를 쓴다. `plan-review`는 명시 경로의 폴더 이름을 대상 토픽으로 삼고, 그 토픽에 등록된 경로와 다르면 아무것도 쓰지 않고 멈춘다. 대상 토픽이 `plan:reviewing`이 아닐 때도 경로를 주었는지와 관계없이 멈춘다(`docs/specs/review-engine.md`의 "리뷰 스킬의 호출자 기록 모드").

### 가용성 게이트

R3 단계에서 `node .claude/scripts/review-engine/detect-and-cache.js --engine=codex`를 실행한 뒤 `config.codex.available`과 `config.codex.authenticated`를 읽는다. 종료 코드가 아니라 캐시 값이 게이트를 결정하며, 두 값이 모두 `true`가 아니면 snapshot 없이 `switchable` 실패로 끝나고 Claude 전환 질문이 이어진다. 감지 방식과 캐시 스키마는 `codex/session-detection.md`를 따른다.

### 쓰기 경계 (실측)

2026-11-30–12-01, codex-cli 0.172.0 기준이다.

| 경로 | 셸 | `apply_patch` |
|---|---|---|
| `$HOME/.cache/harness-review-guard/` (실행 기록 포함) | 거부 | 거부 |
| `/tmp`, `$TMPDIR` | 허용 | 허용 |

실행 기록은 쓰기 경계에 의존하지 않고 기록 해시로 보호한다. 실제 `dev-context.json`을 직접 쓰는 경우의 잔여 위험은 `review-engine.md`의 보장 범위를 따른다.

## Constraints

- `codex exec`만 비인터랙티브 실행에 쓴다(`codex -p`는 프로필 플래그다).
- `-a always`는 샌드박스를 무력화하므로 쓰지 않는다.
- `Bash(timeout:*)`·`Bash(gtimeout:*)` 권한이 설정에 있어야 시간 제한 래퍼를 쓸 수 있다.
- 호출 한 번은 한 회차이며 루프는 호출 명령이 소유한다.
