# 리뷰 엔진 세션 감지 시스템

> codex·antigravity CLI의 가용성과 인증 상태를 감지해 `dev-context.json`의 `config.<engine>.*`에 캐시하고, 세션 시작 훅과 `/codex:setup`이 같은 스크립트를 쓰는 시스템.

## Overview

`.claude/scripts/review-engine/detect-and-cache.js`가 리뷰 엔진 CLI의 상태를 감지해 캐시하는 단일 진실 원천이다. `--engine=<codex|antigravity>`로 대상을 고르고, 생략하면 `codex`다. 리뷰 어댑터의 가용성 게이트(`config.<engine>.available`·`authenticated`)와 `/flow-review`의 adversarial-review 활성화 조건이 이 캐시를 읽는다.

TTL 기반 캐시(1시간)로 매 세션의 동기 블로킹을 막고, 감지 실패는 무음으로 처리해 훅 오류가 세션 시작을 방해하지 않는다.

## Structure / Schema

### 파일 구조

```
.claude/
├── scripts/
│   ├── review-engine/
│   │   └── detect-and-cache.js    # 공유 감지 스크립트 (codex·antigravity)
│   └── hooks/
│       └── session-start.js       # SessionStart 훅 (감지 스크립트에 위임)
└── commands/
    └── codex/
        └── setup.md               # /codex:setup wrapper
```

### dev-context.json 캐시 스키마

```json
{
  "config": {
    "codex":        { "available": true, "authenticated": true, "version": "codex-cli 0.121.0; advanced runtime available", "checked_at": "2026-04-17T10:05:00.000Z" },
    "antigravity":  { "available": true, "authenticated": true, "version": "1.5.20", "checked_at": "2026-11-30T14:35:42.321Z" }
  }
}
```

두 네임스페이스 모두 같은 4개 필드를 갖는다.

| 필드 | 타입 | 설명 |
|---|---|---|
| `available` | boolean | CLI 설치·실행 가능 여부 |
| `authenticated` | boolean | 인증 완료 여부 |
| `version` | string | CLI 버전 문자열 |
| `checked_at` | ISO 8601 | 마지막 감지 시각. TTL 계산 기준 |

필드 출처:

| 엔진 | `available` | `authenticated` | `version` |
|---|---|---|---|
| codex | companion `setup --json`의 `ready && codex.available` | `auth.loggedIn && auth.verified` | `codex.detail` (문자열일 때) |
| antigravity | `agy --version` 종료 코드 0이고 버전 1.5.18 이상 | `available`이고 `agy models`가 종료 코드 0에 비어 있지 않은 stdout | `agy --version`에서 뽑은 semver |

## Behavior

### 감지 흐름

공통: `--engine` 값이 허용 범위 밖이면 stderr에 안내를 내고 종료 코드 2로 끝난다. `config.<engine>.checked_at`이 TTL(1시간) 이내이면 스킵하며, `--force`가 있으면 무시하고 갱신한다. 결과는 4개 필드를 `dev-context.js set-field`로 저장한다. 모든 감지 실패는 4개 필드 전체를 초기화(`available=false`, 나머지 기본값)한다.

**codex**
1. `~/.claude/plugins/cache/openai-codex/codex/*/scripts/codex-companion.mjs`를 탐지한다. 버전 디렉터리는 끝 앵커 정규식 `/^\d+\.\d+\.\d+$/`로 거르고 semver 내림차순으로 정렬하며, `resolve()` containment 검증으로 baseDir 밖 경로를 막는다. companion이 없으면 초기화한다.
2. `node <companion> setup --json`을 실행한다(`spawnSync`, timeout 8초, `SIGKILL`).
3. 결과를 파싱해 저장한다. 비정상 종료·파싱 실패는 초기화한다.

**antigravity**
1. `agy --version`을 실행해 semver(pre-release 포함)를 뽑는다. 숫자 부분이 최소 버전과 같고 pre-release가 있으면 최소 버전보다 낮다고 본다.
2. 최소 버전 이상이면 `agy models`로 인증을 확인한다. 실행 실패(미설치·timeout)는 `available=false`다.

### SessionStart 훅 (`session-start.js`)

세션 시작마다 실행한다.

1. `dev-context.json`을 읽어 이전 컨텍스트를 표준 출력으로 낸다. 출력은 영어이며 `[Context restore]` 태그로 시작한다(`Topic: <topic> | phase: <phase>`, `Next Story: <story>`와 `  → Continue with /flow-impl.`, `Plan file: <path>`). 하네스 원본 저장소에서는 이보다 먼저 루트 사본이 `src/`와 다른지 검사하고, 알릴 것이 있으면 알림과 이전 컨텍스트를 JSON 객체 하나로 낸다([`../infrastructure/root-drift-check.md`](../infrastructure/root-drift-check.md)).
2. 감지 스크립트를 `spawnSync`로 호출한다(호출당 상한 30초).
   - codex 감지는 항상 실행한다(`/flow-review`의 adversarial-review가 사용).
   - antigravity 감지(`--engine=antigravity`)는 `config.review.engine`이 `antigravity`일 때만 실행한다. 이 값은 `hasOwn` 가드로 읽고, 없으면 빈 문자열로 본다.

TTL 이내이면 스크립트가 스스로 스킵한다. 훅 전체를 `try/catch`로 감싸 세션 시작을 방해하지 않는다.

### `/codex:setup` wrapper (`setup.md`)

plugin `/codex:setup`을 shadow하는 harness-local 커맨드다.

1. companion을 직접 실행해 설치 상태·인증·review gate 출력을 보여 준다.
2. `node .claude/scripts/review-engine/detect-and-cache.js --engine=codex --force`로 캐시를 강제 갱신한다.

### 소비자

- 리뷰 어댑터 R3 게이트: 엔진 선택 시 `--engine=<engine>`을 호출한 뒤 `config.<engine>.available`·`authenticated`를 읽는다. 훅의 TTL 캐시가 아니라 이 호출이 게이트의 직접 근거이며, 같은 세션에서 엔진을 바꿔도 바뀐 엔진의 캐시가 채워진다(실측). 상세는 `review-engine.md`를 따른다.
- `/flow-review`: adversarial-review 활성화 조건으로 `config.codex.*`를 읽는다.

## Constraints

- 세션 중 주기적 갱신은 없다. 갱신은 세션 재시작, `/codex:setup`(codex), 또는 어댑터 게이트의 감지 호출로만 일어난다.
- 인증 만료는 감지하지 않는다. `checked_at`을 기준으로 사용자가 판단한다.
- CLI 설치는 자동화하지 않는다.
- `config.codex.*`와 `config.antigravity.*`는 이 스크립트가 소유하는 캐시 네임스페이스이며 직접 `set-field`를 호출하지 않는다.
- antigravity 최소 지원 버전은 1.5.18이다.
- 감지 대상은 codex와 antigravity뿐이다.
