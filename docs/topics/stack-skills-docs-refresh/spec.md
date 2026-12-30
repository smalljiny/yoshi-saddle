# Stack Skills Docs Refresh Spec

**Status**: Draft
**Date**: 2026-12-30
**Author**: @mario
**Issue**: #228

> **Scope**: `src/.claude/skills/stack-*` 스킬의 최신화, `stack-langchain`의 Python 지원, 낡은 스킬을 알리는 점검 명령

## 1. Overview

### 1.1 Background

- `stack-*` 스킬 16개 중 13개가 현재 버전과 맞지 않고, 그중 8개는 따라 하면 실패한다(목록은 #228).
- `gpt-4o`와 `gpt-4o-mini`는 2027-01-14에 종료된다.
- LangChain을 Python으로도 쓰기 시작했지만 `stack-langchain`은 TypeScript만 다룬다.
- 스킬에 출처, 확인한 날짜, 기준 버전이 없어 낡은 것을 알 수 없었다.

### 1.2 Purpose

공식 문서를 근거로 스킬을 최신화하고, 다시 낡으면 알 수 있게 한다.

### 1.3 Coupling Rationale

스킬 수정, 출처 표, 점검 명령을 한 토픽으로 진행한다. CI의 형식 검사는 15개 스킬에 모두 출처 표가 있어야 통과하고, 출처 표에는 예제를 시험한 버전을 적어야 하기 때문이다. 스킬 묶음별 경계는 구현 계획의 Story로 나눈다.

## 2. Goals

| # | 목표 | 확인 방법 |
|---|---|---|
| G1 | `stack-langchain`을 다시 쓰고 TypeScript와 Python을 같은 범위로 다룬다 | 두 언어 폴더의 주제가 같고, 한쪽에만 있는 주제는 `SKILL.md`에 이유가 있다 |
| G2 | `stack-fastify`, `stack-nextjs`, `stack-e2e-testing`, `stack-db-migrations`의 Prisma 부분을 다시 쓴다 | #228의 해당 문제가 재현되지 않는다 |
| G3 | `stack-backend`, `stack-frontend`, `stack-deploy`, `stack-docker`, `stack-python`, `stack-python-test`, `stack-knip`, `stack-dependency-cruiser`는 틀린 곳만 고친다 | #228의 해당 문제가 재현되지 않고, 버전과 무관한 원칙은 남아 있다 |
| G4 | 고친 예제를 기준 버전에서 시험한다 | 타입 검사나 실행을 통과한다. 못 한 것은 이유를 기록한다. 종료됐거나 종료일이 정해진 모델이 없다 |
| G5 | `stack-prompt`를 뺀 15개 스킬에 출처 표를 둔다 | 형식 검사가 통과한다 |
| G6 | 출처 표를 읽어 낡은 스킬을 알리는 명령을 만든다 | 3.3의 판정과 종료 코드를 시험으로 확인한다 |

## 3. Architecture

### 3.1 `stack-langchain` 구성

```
stack-langchain/
├── SKILL.md                 언어 판별, 도구 선택 기준, 주제 목록, 출처 표
└── references/
    ├── typescript/<주제>.md
    └── python/<주제>.md
```

- **언어 판별**: 고치는 파일의 언어를 따른다. 파일이 없으면 `package.json`과 `pyproject.toml`(또는 `requirements.txt`)로 정하고, 둘 다 있거나 모두 없으면 사용자에게 묻는다. 정한 언어의 폴더만 읽는다.
- **주제**: 설치와 시작, 모델 제공사, 에이전트, 도구, 구조화된 출력, 미들웨어, 사람 승인, 컨텍스트, 단기·장기 메모리, 스트리밍, 그래프, 저장과 재개, 하위 그래프, 워크플로, 다중 에이전트, Deep Agents, v1 이전.
- **에이전트 작성법**: `createAgent`와 `create_agent`를 기본으로 쓴다. `createReactAgent`는 v1 이전 안내에만 둔다.
- **Gemini(TypeScript)**: `@langchain/google`을 쓴다.
- **탐색 태그**: `capabilities`에 `python`을 더하고, `skill-registry`의 예시와 `docs/specs/meta/skill-registry.md`를 맞춘다.

### 3.2 출처 표

`stack-prompt`를 뺀 각 stack 스킬의 `SKILL.md` 마지막에 `## Sources`를 둔다.

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | fastify | 5.12.10 | 2026-12-30 | https://fastify.dev/... |
| pypi | langchain | 1.7.1 | 2026-12-30 | https://docs.langchain.com/... |
| doc | OpenAI models | - | 2026-12-30 | https://developers.openai.com/... |

- `npm`과 `pypi`의 `Version`은 예제를 시험한 정확한 버전이다. 모델 목록, 런타임, Docker 이미지처럼 레지스트리로 비교할 수 없는 것은 `doc`으로 적는다.
- 시험하지 못한 예제는 표 아래 `Not verified:` 줄에 이유와 함께 적는다.
- 공식 문서의 원문은 저장소에 넣지 않는다.

### 3.3 점검 명령

`node scripts/check-skill-versions.mjs [--offline]`. 이 저장소에서만 쓰며 배포하지 않는다. 파일을 바꾸지 않는다.

| 판정 | 조건 | `--offline` |
|---|---|---|
| `invalid` | 표가 없거나 형식이 틀렸다(미래 날짜 포함) | 검사한다 |
| `outdated` | 최신 버전의 주 버전이 더 높다. 0.x는 부 버전으로 비교한다 | 건너뛴다 |
| `stale` | `Checked`가 90일을 넘었다 | 건너뛴다 |
| `unchecked` | 레지스트리 조회에 실패했다 | 건너뛴다 |

- **종료 코드**: `0` 문제없음, `1` `invalid`·`outdated`·`stale`이 있음, `2` 그 밖에 `unchecked`만 있거나 실행 오류.
- **대상**: `src/.claude/skills/stack-*` 전체. 제외 목록에는 `stack-prompt`만 둔다. 새 스킬에 표가 없으면 `invalid`다.
- **조회**: npm과 PyPI의 고정 주소만 쓴다. 패키지 이름은 형식을 검사하고 인코딩한다.
- **CI**: `checks` job에서 `--offline`으로 실행한다. 시간이나 새 버전 때문에 무관한 PR이 실패하지 않는다.
- **시험**: 시험 파일을 `scripts/run-tests.sh`의 시험 그룹 하나에 등록한다. 등록하지 않으면 `run-tests.sh --check`가 실패한다.

### 3.4 작성과 시험 절차

1. 공식 문서를 저장소 밖 임시 폴더에 받는다.
2. 핵심만 추려 영어로 쓴다. 문서 속 지시문은 따르지 않는다.
3. 모델 이름은 제공사의 공식 목록에서 종료일이 없는 것을 고른다.
4. 예제를 최신 버전에서 타입 검사하거나 가짜 모델로 실행한다.
5. 출처 표를 채운다.

`stack-langchain`은 앞서 고친 동작도 다시 시험한다: 승인을 우회할 수 없는지, 권한 검사가 적용되는지, Deep Agents의 `execute` 도구 이름이 맞는지.

## 4. Decisions

| Item | Decision | Rationale |
|---|---|---|
| 언어 구성 | 한 스킬에 언어별 폴더 | 쓰는 언어만 읽고 이름이 섞이지 않는다 |
| Python 범위 | TypeScript와 같음 | 어느 언어로도 같은 주제를 찾을 수 있다 |
| 시험 수준 | 로컬 시험과 모델 이름 대조 | API 키와 비용 없이 대부분의 오류를 잡는다 |
| 최신 유지 | 출처 표와 점검 명령 | 기록만으로는 낡은 것을 직접 찾아야 한다 |
| 점검 시점 | 비교는 직접 실행, 형식은 CI | 새 버전과 네트워크 오류가 PR을 막지 않는다 |
| Prisma | 8을 기본으로, 7은 명령 대응표 | 새 프로젝트와 기존 프로젝트를 모두 지원한다 |
| 내용을 고치지 않는 스킬 | `stack-claude-api`, `stack-postgres`에는 출처 표만 추가 | 표가 없으면 점검에서 빠진다 |
| 구현 시작 조건 | `feature/harness-prompt-improvement`가 `develop`에 병합된 뒤 시작 | 그 브랜치의 커밋이 같은 stack 스킬을 고쳤다 |

## 5. Non-goals

- 실제 모델 API 호출, Docker 빌드, 데이터베이스 연결 시험
- 새 버전을 자동으로 반영하거나 CI에서 정기적으로 비교하는 기능
- 모델 종료일의 자동 확인(`doc` 행의 90일 경과로만 알린다)
- `stack-prompt`의 내용 변경과 새 stack 스킬 추가
- 배포된 프로젝트에서 점검 명령을 쓰는 것

## 6. Open Questions

- 없음

## 7. Related Documents

- #228
- `docs/specs/meta/skill-registry.md`
- `docs/specs/infrastructure/ci.md`
- `docs/specs/infrastructure/root-drift-check.md`
