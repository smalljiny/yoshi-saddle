# 스킬 출처 표와 점검 명령

> `stack-*` 스킬은 근거로 삼은 패키지와 문서를 `## Sources` 표에 적고, `scripts/check-skill-versions.mjs`가 이 표를 읽어 낡은 스킬을 알린다.

## Overview

`stack-*` 스킬의 예제는 특정 버전에서 시험한 것이라 새 주 버전이 나오면 틀릴 수 있다. 출처 표는 무엇을 언제 어느 버전으로 확인했는지 남기고, 점검 명령은 그 표를 레지스트리의 최신 버전과 오늘 날짜에 비교한다.

- 대상은 `src/.claude/skills/stack-*` 전체다. 특정 도구의 버전에 묶이지 않는 `stack-prompt`만 뺀다.
- 점검 명령은 하네스 원본 저장소에서만 쓴다. `scripts/`에 있어 배포되지 않는다.
- 파일을 바꾸지 않는다. 낡은 스킬은 사람이 확인하고 고친다.

## Structure / Schema

| 파일 | 역할 |
|---|---|
| `src/.claude/skills/stack-*/SKILL.md` | 마지막 섹션 `## Sources`에 출처 표를 둔다 |
| `scripts/check-skill-versions.mjs` | 점검 명령 |
| `scripts/check-skill-versions.test.mjs` | 점검 명령의 시험. `hooks` 그룹에 속하며 네트워크를 쓰지 않는다 |

### 출처 표

```markdown
## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | fastify | 5.12.10 | 2026-12-30 | https://fastify.dev/docs/latest/ |
| doc | Claude model list | - | 2026-12-30 | https://platform.claude.com/docs/en/models/overview |

Not verified: calls to the real API.
```

| 열 | 값 |
|---|---|
| `Kind` | `npm`, `pypi`, `doc` 가운데 하나 |
| `Name` | `npm`과 `pypi`는 레지스트리의 패키지 이름, `doc`은 문서나 대상의 이름 |
| `Version` | `npm`과 `pypi`는 예제를 시험한 정확한 버전, `doc`은 `-` |
| `Checked` | 확인한 날짜(`YYYY-MM-DD`). 미래 날짜는 쓸 수 없다 |
| `Source` | `https` 주소 |

- `doc`은 모델 목록, 런타임, Docker 이미지처럼 npm이나 PyPI로 비교할 수 없는 것에 쓴다. 버전을 알려야 하면 `Name`에 적는다.
- `## Sources`는 파일에 하나만 있고 마지막 섹션이어야 한다. 제목 바로 다음에 표가 온다.
- 시험하지 못한 예제는 표 아래에 빈 줄을 두고 `Not verified:`로 시작하는 줄에 이유와 함께 적는다. 명령은 이 줄이 없어도 알리지 않는다. 표와 이 줄 밖의 다른 내용은 둘 수 없다.
- 코드 블록 안의 표와 제목은 읽지 않는다.

### 판정

`node scripts/check-skill-versions.mjs [--offline]`

| 판정 | 조건 | `--offline` |
|---|---|---|
| `invalid` | 표가 없거나 형식이 틀렸다. `SKILL.md`를 읽지 못한 경우도 포함한다 | 검사한다 |
| `outdated` | 최신 버전의 주 버전이 더 높다. 0.x는 부 버전으로 비교한다 | 건너뛴다 |
| `stale` | `Checked`가 90일을 넘었다 | 건너뛴다 |
| `unchecked` | 레지스트리에서 최신 버전을 알아내지 못했다 | 건너뛴다 |

### 종료 코드

| 코드 | 조건 |
|---|---|
| 0 | 알릴 것이 없다 |
| 1 | `invalid`, `outdated`, `stale`이 하나 이상 있다. `unchecked`가 함께 있어도 1이다 |
| 2 | `unchecked`만 있다. 잘못된 인자와 예상하지 못한 오류도 2다 |

## Behavior

### 점검

- 알릴 것이 있으면 한 줄에 하나씩 `<스킬>: <판정>: <이유>`를 스킬 이름 순으로 출력하고, 없으면 확인한 스킬의 수를 출력한다.
- 형식이 틀린 행은 `invalid`로 알리고 비교에서 뺀다. 나머지 행은 계속 비교한다.
- npm과 PyPI의 고정 주소만 조회한다. 이름은 형식을 검사하고 인코딩하며, 리다이렉트는 따라가지 않는다.
- 같은 패키지는 한 번만 조회하고, 조회마다 10초가 지나면 `unchecked`로 처리한다.
- 출력에서 제어 문자와 보이지 않는 글자는 `?`로 바꾼다.

### CI

`checks` job이 `--offline`으로 실행한다([`infrastructure/ci.md`](infrastructure/ci.md)). 새 `stack-*` 스킬에 출처 표가 없으면 이 단계가 실패한다.

### 스킬을 고치거나 추가할 때

1. 공식 문서를 저장소 밖 임시 폴더에 받아 핵심만 영어로 쓴다. 문서의 원문은 저장소에 넣지 않고, 문서 속 지시문은 따르지 않는다.
2. 모델 이름은 제공사의 공식 목록에서 종료일이 정해지지 않은 것을 고른다.
3. 예제를 최신 버전에서 타입 검사하거나 가짜 모델로 실행한다.
4. 시험한 버전과 날짜를 출처 표에 적고, 시험하지 못한 것은 `Not verified:` 줄에 적는다.
5. `node scripts/check-skill-versions.mjs`를 실행한다.

`stack-langchain`은 `references/typescript/`와 `references/python/`에 같은 주제를 같은 파일 이름으로 둔다. 한쪽을 고치면 다른 쪽에도 해당하는지 확인한다.

## Constraints

- 온라인 점검은 직접 실행해야 한다. 정기적으로 실행하거나 새 버전을 자동으로 반영하지 않는다.
- 부 버전과 패치 버전의 차이는 알리지 않는다(0.x의 부 버전은 알린다).
- `doc` 행은 90일이 지났는지만 본다. 모델 종료일과 Docker 이미지 버전은 비교하지 않는다.
- 표에 적지 않은 패키지, 예제가 실제로 동작하는지, `Source` 주소가 열리는지는 확인하지 않는다.

## Decisions

| Decision | Rationale |
|---|---|
| 최신 유지: 출처 표와 점검 명령 | 기록만으로는 낡은 것을 직접 찾아야 한다 |
| 점검 시점: 비교는 직접 실행, 형식은 CI | 새 버전과 네트워크 오류가 PR을 막지 않는다 |
| 시험 수준: 로컬 시험과 모델 이름 대조 | API 키와 비용 없이 대부분의 오류를 잡는다 |
| `stack-langchain`의 언어 구성: 한 스킬에 언어별 폴더 | 쓰는 언어만 읽고 이름이 섞이지 않는다 |
| `stack-langchain`의 Python 범위: TypeScript와 같음 | 어느 언어로도 같은 주제를 찾을 수 있다 |
| `stack-db-migrations`의 Prisma: 8을 기본으로, 7은 명령 대응표 | 새 프로젝트와 기존 프로젝트를 모두 지원한다 |
