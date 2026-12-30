# Implementation Plan: stack-skills-docs-refresh

## Overview

`stack-*` 스킬 15개를 공식 문서와 현재 버전에 맞추고, `stack-langchain`에 Python을 더하고, 출처 표를 읽어 낡은 스킬을 알리는 점검 명령을 만든다. 2027-01-14에 종료되는 모델이 있는 `stack-langchain`을 먼저 고치고(Story 1-6), 점검 명령을 만든 뒤(Story 7) 나머지 스킬을 고친다(Story 8-16). CI 검사는 15개 표가 모두 생긴 마지막에 켠다(Story 17).

스킬 Story의 Type은 모두 `config`다. `prompt`를 맡는 에이전트에는 Bash가 없어 예제를 시험할 수 없고 완료 보고서에도 시험 결과를 적을 수 없다. `config`는 메인 세션이 직접 처리하므로 예제를 시험하고 결과를 `testRuns`에 남길 수 있다. contract에서도 Eval Case가 없는 스킬 파일 변경은 `config`다.

## Spec Reference
> Based on: `docs/topics/stack-skills-docs-refresh/spec.md`

## Common Rules

모든 스킬 Story(1-6, 8-16)에 적용한다. 각 Story의 "공통 규칙"은 이 절을 가리킨다.

1. **범위 확인**: 시작할 때 `gh issue view 228`로 해당 스킬 행을 읽는다. 행에 있는 문제가 Task에 없으면 함께 고치고 완료 보고서에 적는다.
2. **원본**: `src/`만 고친다. 고친 `SKILL.md`마다 `version`을 Story당 1 올린다. 본문은 영어로 쓰고 `.claude/rules/common/prompt-authoring.md`를 따른다.
3. **예제 시험**: 저장소 밖 새 임시 폴더(`<work>`)에 최신 버전을 설치하고, 문서의 코드 블록을 그대로 옮겨 시험한다. 생략된 선언만 보탠다. 모델은 가짜 모델을 쓴다.
4. **시험 기록**: `testRuns`에는 셸 메타문자가 없는 단일 명령을 적는다(예: `npm --prefix <work> run check`, `<work>/.venv/bin/python <work>/check.py`). 아래 기준의 "예제 시험 통과"는 이 기록의 `exitCode`가 0이라는 뜻이다.
5. **출처 표**: 스펙 3.2의 형식으로 `SKILL.md` 마지막에 둔다. `Version`은 3에서 설치한 버전이다. 시험하지 못한 예제는 표 아래 `Not verified:` 줄에 이유와 함께 적는다.
6. **모델 이름**: 제공사의 공식 목록에서 종료일이 없는 것만 쓴다. 공식 예제의 모델 이름을 그대로 옮기지 않는다.
7. **마무리**: `bash scripts/deploy-harness.sh`로 self-sync한다. 루트 사본은 git이 무시하므로 `changedFiles`에 넣지 않는다.
8. **형식 검사의 종료 코드**: Story 8-15에서 `node scripts/check-skill-versions.mjs --offline`은 아직 표가 없는 다른 스킬 때문에 1로 끝나는 것이 정상이다. 출력에 해당 스킬이 없는지만 본다.

## Story List

### [x] Story 1: stack-langchain 뼈대, 시작하기, 모델 제공사
- **Type**: config
- **Goal**: 종료되는 모델 이름을 없애고 언어별 구조의 진입점을 만든다.
- **Tasks**:
  - [x] T1.1 — Rewrite stack-langchain SKILL.md as the language and topic router
    - 스펙 3.1의 언어 판별, 도구 선택 기준, 주제 목록, 출처 표만 둔다. 지금의 코드 예제(Quick Reference)는 뺀다
    - 주제 표의 열은 Topic, TypeScript, Python이다. 옮기지 않은 주제는 기존 파일을 가리키고 Python 칸은 `not available yet`으로 둔다
    - 표가 같은 역할을 하므로 `references/_index.md`를 지운다
  - [x] T1.2 — Write getting-started.md and models.md for TypeScript and Python
    - `models.md`: Anthropic, OpenAI, Google, Azure, Bedrock. TypeScript의 Gemini는 `@langchain/google`
    - OpenAI 기본 모델 후보는 `gpt-6-luna`이며 공식 목록에서 확인한다
  - [x] T1.3 — Delete the old getting-started and integrations references
  - [x] T1.4 — Replace retired model names in the remaining old references
    - `migration/langchain-v1.md`, `streaming/modes.md`
  - [x] T1.5 — Test the examples, add the Sources table, and self-sync
- **Completion Criteria**:
  - [x] `grep -rn -e 'gpt-4' -e 'o1-preview' -e 'o1-mini' -e 'gemini-1' -e '@langchain/google-genai' src/.claude/skills/stack-langchain --include='*.md' --exclude-dir='python'`가 출력 없이 1로 끝난다
  - [x] `grep -rn -e 'gpt-4' -e 'o1-preview' -e 'o1-mini' -e 'gemini-1' src/.claude/skills/stack-langchain/references/python`이 출력 없이 1로 끝난다
  - [x] `SKILL.md`가 가리키는 모든 `references/` 파일이 있고, `references/_index.md`, `references/getting-started/`, `references/integrations/`가 없다
  - [x] 두 언어의 새 예제가 예제 시험을 통과한다
  - [x] `## Sources`에 설치한 패키지 행과 OpenAI, Google, Anthropic 모델 목록의 `doc` 행이 있고, `Not verified:`에 실제 모델 API 호출이 있다
  - [x] `grep -n '^version: 5' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: ec6b0edc63bd7444bb46afd48f9f1d0cd9918310
- **Commit**: `fix(skill): stack-langchain의 종료 모델을 바꾸고 언어별 구조를 만든다`

### [x] Story 2: stack-langchain 에이전트, 도구, 구조화된 출력
- **Type**: config
- **Goal**: 에이전트 작성의 기본 주제를 `createAgent`와 `create_agent` 기준으로 두 언어에 쓴다.
- **Tasks**:
  - [x] T2.1 — Write agents.md, tools.md, and structured-output.md in both languages
  - [x] T2.2 — Delete agents/react-agent.md and the old tools references
  - [x] T2.3 — Update the topic table, test the examples, and self-sync
- **Completion Criteria**:
  - [x] `references/typescript/`와 `references/python/`에 세 파일이 있고, `references/agents/react-agent.md`와 `references/tools/`가 없다
  - [x] `grep -rn -e 'createReactAgent' -e 'create_react_agent' src/.claude/skills/stack-langchain/references/typescript src/.claude/skills/stack-langchain/references/python`이 출력 없이 1로 끝난다
  - [x] 두 언어에서 가짜 모델로 도구 호출과 구조화된 출력을 실행한 예제 시험이 통과한다
  - [x] `SKILL.md`가 가리키는 모든 `references/` 파일이 있다
  - [x] `grep -n '^version: 6' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: f97539d7cc71cdf04f807f02a07c51da073b67cc
- **Commit**: `feat(skill): LangChain 에이전트·도구·구조화된 출력을 두 언어로 쓴다`

### [x] Story 3: stack-langchain 미들웨어, 사람 승인, 컨텍스트
- **Type**: config
- **Goal**: 권한 검사와 승인이 실제로 적용되는 예제를 두 언어로 쓴다.
- **Tasks**:
  - [x] T3.1 — Write middleware.md, human-in-the-loop.md, and context.md in both languages
    - 기존 문서의 `createReactAgent` 관련 경고는 Story 6의 v1 이전 문서로 옮긴다
  - [x] T3.2 — Delete the old middleware, HITL, and context-engineering references
  - [x] T3.3 — Run the approval and permission regression tests in both languages
    - 승인 전과 거절 뒤에 도구가 실행되지 않고, 승인 뒤에만 실행된다
    - 권한 검사가 거부한 도구 호출은 실행되지 않는다
  - [x] T3.4 — Update the topic table, test the other examples, and self-sync
- **Completion Criteria**:
  - [x] 두 언어 폴더에 세 파일이 있고, `references/middleware/`, `references/patterns/human-in-the-loop.md`, `references/advanced/context-engineering.md`가 없다
  - [x] TypeScript와 Python의 승인 시험과 권한 시험이 `testRuns`에서 `exitCode` 0이다
  - [x] 나머지 예제가 예제 시험을 통과하고, `SKILL.md`가 가리키는 모든 `references/` 파일이 있다
  - [x] `grep -n '^version: 7' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 4462fdf63e84a1d23f3fd9f3249a01978c73e954
- **Commit**: `feat(skill): LangChain 미들웨어·사람 승인·컨텍스트를 두 언어로 쓴다`

### [x] Story 4: stack-langchain 그래프, 저장과 재개, 하위 그래프, 워크플로
- **Type**: config
- **Goal**: LangGraph 주제를 두 언어로 쓴다.
- **Tasks**:
  - [x] T4.1 — Write graph.md, persistence.md, subgraphs.md, and workflows.md in both languages
    - 공식 durable-execution 문서가 persistence로 합쳐졌으므로 재개 내용은 `persistence.md`에 둔다
  - [x] T4.2 — Delete the old graph, persistence, durable, subgraph, and workflow files
    - `agents/graph-basics.md`, `agents/graph-advanced.md`, `advanced/`, `patterns/`
  - [x] T4.3 — Update the topic table, test the examples, and self-sync
- **Completion Criteria**:
  - [x] 두 언어 폴더에 네 파일이 있고, `references/agents/graph-basics.md`, `references/agents/graph-advanced.md`, `references/advanced/`, `references/patterns/`가 없다
  - [x] 두 언어에서 중단한 그래프를 같은 스레드로 재개하는 시험을 포함해 예제 시험이 통과한다
  - [x] `SKILL.md`가 가리키는 모든 `references/` 파일이 있다
  - [x] `grep -n '^version: 8' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 94e04ae548ea9a2f244106c2fda83222931e300f
- **Commit**: `feat(skill): LangGraph 그래프·저장·하위 그래프·워크플로를 두 언어로 쓴다`

### [x] Story 5: stack-langchain 메모리, 스트리밍, 다중 에이전트
- **Type**: config
- **Goal**: 메모리, 스트리밍, 다중 에이전트를 두 언어로 쓴다.
- **Tasks**:
  - [x] T5.1 — Write memory.md, streaming.md, and multi-agent.md in both languages
    - `memory.md` 하나에 단기와 장기 메모리를 함께 둔다
  - [x] T5.2 — Delete the old memory, streaming, and supervisor references
  - [x] T5.3 — Update the topic table, test the examples, and self-sync
- **Completion Criteria**:
  - [x] 두 언어 폴더에 세 파일이 있고, `references/memory/`, `references/streaming/`, `references/agents/`가 없다
  - [x] 두 언어의 예제가 예제 시험을 통과하고, `SKILL.md`가 가리키는 모든 `references/` 파일이 있다
  - [x] `grep -n '^version: 9' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 1b389bd6b4670f290fa58da4d5eb48164bb69e85
- **Commit**: `feat(skill): LangChain 메모리·스트리밍·다중 에이전트를 두 언어로 쓴다`

### [x] Story 6: stack-langchain Deep Agents, v1 이전, 옛 문서 제거 완료
- **Type**: config
- **Goal**: 마지막 옛 문서를 없애고 Python 지원을 탐색 태그와 문서에 반영한다.
- **Tasks**:
  - [x] T6.1 — Write deep-agents.md and migration-v1.md in both languages
    - `migration-v1.md`에 `createReactAgent`가 `middleware`와 `interruptOn`을 오류 없이 무시한다는 경고를 둔다. Python은 `create_react_agent`의 동작을 확인해 쓴다
  - [x] T6.2 — Delete the last old references (deepagents/ and migration/)
  - [x] T6.3 — Add the python capability and Python to the description
  - [x] T6.4 — Align skill-registry SKILL.md and docs/specs/meta/skill-registry.md
    - `[language-patterns, python]` 다중 매치 설명, `stack-langchain` 태그, 문서의 `version` 값
  - [x] T6.5 — Retest all examples in both languages on one version set
    - 스펙 3.4의 세 회귀 시험을 포함한다. Deep Agents는 셸 실행 도구 이름이 `execute`이고 승인 전에 실행되지 않는지 본다
  - [x] T6.6 — Finalize the Sources table with the retested versions and self-sync
- **Completion Criteria**:
  - [x] `ls src/.claude/skills/stack-langchain/references`가 `python`과 `typescript`만 출력한다
  - [x] `ls src/.claude/skills/stack-langchain/references/typescript`와 `ls src/.claude/skills/stack-langchain/references/python`의 파일 이름이 같다. 한쪽에만 있는 주제는 `SKILL.md`에 이유가 있다
  - [x] `grep -rl -e 'createReactAgent' -e 'create_react_agent' src/.claude/skills/stack-langchain`이 두 언어의 `migration-v1.md`만 출력한다
  - [x] 승인, 권한, `execute` 회귀 시험이 두 언어 모두 `testRuns`에서 `exitCode` 0이고, 나머지 예제 시험도 통과한다
  - [x] `grep -n 'not available yet' src/.claude/skills/stack-langchain/SKILL.md`가 출력 없이 1로 끝난다
  - [x] `grep -n '^capabilities:.*python.*langchain' src/.claude/skills/stack-langchain/SKILL.md`가 1줄을 출력하고, `docs/specs/meta/skill-registry.md`의 태그와 같다
  - [x] 모든 `npm`과 `pypi` 행의 `Version`이 T6.5에서 설치한 버전과 같다
  - [x] `stack-langchain`은 `version: 10`, `skill-registry`는 `version: 8`이고 `docs/specs/meta/skill-registry.md`에 적힌 값도 `8`이다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 42929c0dae2b009ec5980faeaf99f578cf2f795d
- **Commit**: `feat(skill): stack-langchain의 Python 지원을 마치고 옛 문서를 없앤다`

### [x] Story 7: 스킬 버전 점검 명령
- **Type**: infra
- **Goal**: 출처 표를 읽어 `invalid`, `outdated`, `stale`, `unchecked`를 판정하는 명령을 만든다.
- **Tasks**:
  - [x] T7.1 — Write failing tests in scripts/check-skill-versions.test.mjs
    - 구현하기 전에 실행해 실패하는 것을 확인하고 완료 보고서에 적는다
    - `check-root-drift.test.mjs`처럼 임시 저장소에 스크립트를 복사해 실행한다. 네트워크는 `node --import`로 `fetch`를 바꿔 막고, 스크립트에 주소를 바꾸는 옵션을 두지 않는다
  - [x] T7.2 — Implement scripts/check-skill-versions.mjs per spec 3.3
    - 조회에 시간 제한을 둔다. 출력에 스킬 이름, 판정, 이유를 한 줄씩 적는다
    - 미래 날짜는 UTC+14의 오늘보다 뒤인 날짜로 본다. 한국에서 적은 오늘 날짜가 UTC인 CI에서 실패하지 않게 한다
    - `doc` 행의 `Version`은 `-`만 허용한다
  - [x] T7.3 — Register the test file in the hooks group of scripts/run-tests.sh
- **Completion Criteria**:
  - [x] `node --test scripts/check-skill-versions.test.mjs`가 통과한다
  - [x] 시험이 `invalid`를 확인한다: 표 없음, 열이나 `Kind`나 버전이나 날짜 형식 오류, 미래 날짜, 표 없는 새 스킬. `stack-prompt`는 제외된다
  - [x] 시험이 버전 비교를 확인한다: 주 버전 차이는 `outdated`, 1.x의 부 버전 차이는 문제없음, 0.x의 부 버전 차이는 `outdated`
  - [x] 시험이 경계를 확인한다: 90일은 문제없음, 91일은 `stale`
  - [x] 시험이 종료 코드를 확인한다: 문제없음 0, `outdated`와 `unchecked`가 함께 있으면 1, `unchecked`만 있으면 2, 잘못된 인자는 2
  - [x] 시험이 조회를 확인한다: `--offline`은 `fetch`를 부르지 않고, 범위가 있는 npm 이름은 인코딩되며, 형식이 틀린 이름은 조회하지 않는다
  - [x] `node scripts/check-skill-versions.mjs --offline`이 `stack-langchain`과 `stack-prompt`를 알리지 않는다(다른 스킬에 표가 없어 1로 끝난다)
  - [x] `bash scripts/run-tests.sh --check`가 0으로 끝나고, `grep -c 'check-skill-versions.test.mjs' scripts/run-tests.sh`가 `1`을 출력한다
- **Done**: 41708c8a3c70dd7d866069c0ad63c55180693cb9
- **Commit**: `feat(script): 출처 표로 낡은 스킬을 알리는 점검 명령을 추가한다`

### [x] Story 8: stack-fastify 다시 쓰기
- **Type**: config
- **Goal**: Fastify 예제가 현재 버전에서 타입 검사와 실행을 통과하게 한다.
- **Tasks**:
  - [x] T8.1 — Rewrite the examples in SKILL.md and both reference files
    - `setErrorHandler`의 `error`는 `unknown`으로 다루고, `decorate` 예제에 타입 선언을 넣고, `typebox`를 쓴다
    - `quick-reference.md`의 서버 옵션은 `logController`와 `routerOptions`로 바꾼다
  - [x] T8.2 — Type-check and run the examples, add the Sources table, and self-sync
- **Completion Criteria**:
  - [x] `grep -rn -e 'requestIdLogLabel' -e 'disableRequestLogging' -e '@sinclair/typebox' src/.claude/skills/stack-fastify`가 출력 없이 1로 끝난다
  - [x] 세 파일의 TypeScript 예제가 타입 검사를 통과하고, 검증과 오류 처리 예제가 `inject()` 실행을 폐기 경고 없이 통과한다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-fastify`가 없다
  - [x] `grep -n '^version: 3' src/.claude/skills/stack-fastify/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 62eec0bcab67c14c1a4432710b5ae306982d214e
- **Commit**: `fix(skill): stack-fastify를 현재 Fastify와 TypeBox에 맞춘다`

### [x] Story 9: stack-backend 고치기
- **Type**: config
- **Goal**: Zod 4 오류 처리와 Fastify 스키마 연결을 바로잡는다.
- **Tasks**:
  - [x] T9.1 — Fix the Zod error handler and the Fastify schema integration
    - `error.errors`를 `error.issues`로 바꾼다. Zod 스키마를 `body`에 바로 넣지 않고 Fastify가 받는 형태로 연결한다
  - [x] T9.2 — Test the examples, add the Sources table, and self-sync
- **Completion Criteria**:
  - [x] `grep -n 'error\.errors' src/.claude/skills/stack-backend/SKILL.md`가 출력 없이 1로 끝난다
  - [x] 스키마 연결 예제로 만든 서버가 시작되고 잘못된 본문에 400을 돌려주는 시험을 통과한다
  - [x] `git diff HEAD -- src/.claude/skills/stack-backend/SKILL.md`에 삭제된 `##`·`###` 제목이 없다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-backend`가 없다
  - [x] `grep -n '^version: 3' src/.claude/skills/stack-backend/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 65f3d5c1dcc266678ef8b55b6fcfe35b20955345
- **Commit**: `fix(skill): stack-backend의 Zod 4 오류 처리와 스키마 연결을 고친다`

### [x] Story 10: stack-nextjs 다시 쓰기와 stack-frontend 고치기
- **Type**: config
- **Goal**: Next.js 빌드와 `proxy`, Motion 패키지 이름을 현재 문서에 맞춘다.
- **Tasks**:
  - [x] T10.1 — Rewrite stack-nextjs in English for current Next.js
    - Turbopack은 `next build`에서도 기본이고 `--webpack`으로 끈다. `middleware`는 `proxy`로 바뀌었다
  - [x] T10.2 — Replace framer-motion with motion/react in stack-frontend
  - [x] T10.3 — Test the examples, add both Sources tables, and self-sync
- **Completion Criteria**:
  - [x] `grep -rn -e '--no-turbopack' -e 'framer-motion' src/.claude/skills/stack-nextjs src/.claude/skills/stack-frontend`가 출력 없이 1로 끝난다
  - [x] 임시 Next.js 프로젝트에서 문서의 빌드 명령과 `proxy` 예제가 통과하고, 애니메이션 예제가 타입 검사를 통과한다
  - [x] `git diff HEAD -- src/.claude/skills/stack-frontend/SKILL.md`에서 삭제된 `##`·`###` 제목은 `### Framer Motion Animations`뿐이다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-nextjs`와 `stack-frontend`가 없다
  - [x] 두 `SKILL.md`가 `version: 3`이다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: ea8964387cdc037e0d7f50eef0a3dd84635bad4b
- **Commit**: `fix(skill): stack-nextjs와 stack-frontend를 현재 버전에 맞춘다`

### [x] Story 11: stack-e2e-testing 다시 쓰기
- **Type**: config
- **Goal**: 없는 옵션과 권장하지 않는 대기 방식을 없애고 예제가 타입 검사를 통과하게 한다.
- **Tasks**:
  - [x] T11.1 — Rewrite waits, trace, video, skip, and wallet examples
    - `networkidle` 대신 화면 상태를 기다리는 단언을 쓴다. `test.skip`의 조건은 boolean으로 만든다
  - [x] T11.2 — Update the CI workflow example to a supported Node and action majors
  - [x] T11.3 — Type-check the examples, add the Sources table, and self-sync
- **Completion Criteria**:
  - [x] `grep -n -e 'videosPath' -e 'networkidle' -e 'node-version: 20' src/.claude/skills/stack-e2e-testing/SKILL.md`가 출력 없이 1로 끝난다
  - [x] 모든 TypeScript 예제가 현재 `@playwright/test`에서 타입 검사를 통과한다
  - [x] `Not verified:`에 GitHub Actions 실행이 있다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-e2e-testing`이 없다
  - [x] `grep -n '^version: 3' src/.claude/skills/stack-e2e-testing/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: a80b4b5c6bb695e971cde5ef8519447c9f687fb6
- **Commit**: `fix(skill): stack-e2e-testing의 없는 옵션과 대기 방식을 바로잡는다`

### [x] Story 12: stack-db-migrations의 Prisma와 Kysely
- **Type**: config
- **Goal**: Prisma 8을 기본으로 쓰고 Prisma 7 명령 대응표와 Kysely의 새 import 경로를 넣는다.
- **Tasks**:
  - [x] T12.1 — Rewrite the Prisma section for Prisma 8 with a Prisma 7 command table
    - `prisma db migrate`, `prisma migration plan`, `prisma migration new`. Prisma 7은 `@prisma/prisma7@7`로 실행한다
  - [x] T12.2 — Import Migrator and FileMigrationProvider from kysely/migration
  - [x] T12.3 — Test the examples, add the Sources table, and self-sync
    - Prisma 명령은 CLI 도움말과 데이터베이스가 필요 없는 명령으로 확인한다
- **Completion Criteria**:
  - [x] `grep -n 'npx prisma migrate' src/.claude/skills/stack-db-migrations/SKILL.md`가 출력 없이 1로 끝난다
  - [x] 문서의 Prisma 8 명령과 대응표의 Prisma 7 명령이 각 버전의 CLI에 있다는 시험이 통과한다
  - [x] `grep -n 'kysely/migration' src/.claude/skills/stack-db-migrations/SKILL.md`가 1줄 이상을 출력하고, Kysely 예제가 타입 검사를 통과한다
  - [x] `Not verified:`에 실제 데이터베이스에 적용하는 명령이 있다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-db-migrations`가 없다
  - [x] `grep -n '^version: 3' src/.claude/skills/stack-db-migrations/SKILL.md`가 1줄을 출력한다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 84d07ddab06a7401d75417c41d6828141b9d3179
- **Commit**: `fix(skill): stack-db-migrations를 Prisma 8과 새 Kysely 경로에 맞춘다`

### [x] Story 13: stack-deploy와 stack-docker 고치기
- **Type**: config
- **Goal**: 지원이 끝났거나 오래된 이미지와 액션 버전, Postgres 볼륨 경로를 바로잡는다.
- **Tasks**:
  - [x] T13.1 — Update Go, Alpine, and Actions versions in stack-deploy
    - `prisma migrate resolve` 예제는 Story 12에서 확인한 Prisma 8 명령과 맞춘다
  - [x] T13.2 — Update Alpine and the Postgres image and volume path in stack-docker
    - 18 이상은 `/var/lib/postgresql`, 17 이하는 `/var/lib/postgresql/data`라고 적는다
  - [x] T13.3 — Check image tags, action majors, and YAML, add Sources, and self-sync
    - 이미지와 액션 버전은 공식 목록과 대조하고 `doc` 행으로 적는다
- **Completion Criteria**:
  - [x] `grep -rn -e 'golang:1.22' -e 'alpine:3.19' -e 'alpine3.20' -e 'actions/checkout@v4' -e 'pgdata:/var/lib/postgresql/data' src/.claude/skills/stack-deploy src/.claude/skills/stack-docker`가 출력 없이 1로 끝난다
  - [x] 두 스킬의 Compose와 워크플로 YAML이 구문 검사를 통과한다
  - [x] `git diff HEAD -- src/.claude/skills/stack-deploy src/.claude/skills/stack-docker`에 삭제된 `##`·`###` 제목이 없다
  - [x] 두 스킬의 `Not verified:`에 Docker 빌드가 있고, `stack-deploy`에는 GitHub Actions 실행도 있다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-deploy`와 `stack-docker`가 없다
  - [x] 두 `SKILL.md`가 `version: 3`이다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: c4bde44a82dbc9c61e69e64783145ee46ecd4abe
- **Commit**: `fix(skill): stack-deploy와 stack-docker의 이미지·액션 버전을 고친다`

### [x] Story 14: stack-python과 stack-python-test 고치기
- **Type**: config
- **Goal**: 도구 설정과 비동기 fixture가 현재 버전에서 동작하게 한다.
- **Tasks**:
  - [x] T14.1 — Fix the pyproject.toml example in stack-python
    - 지원되는 Python 버전으로 올리고 ruff의 `select`를 `[tool.ruff.lint]`로 옮긴다
  - [x] T14.2 — Use pytest_asyncio.fixture for async fixtures in stack-python-test
  - [x] T14.3 — Run mypy, ruff, and pytest on the examples, add Sources, and self-sync
- **Completion Criteria**:
  - [x] `grep -n -e 'python_version = "3.9"' -e 'requires-python = ">=3.9"' -e 'py39' src/.claude/skills/stack-python/SKILL.md`가 출력 없이 1로 끝난다
  - [x] 문서의 `pyproject.toml`로 실행한 mypy와 ruff가 설정 오류나 폐기 경고 없이 통과한다
  - [x] `grep -n '@pytest_asyncio.fixture' src/.claude/skills/stack-python-test/SKILL.md`가 1줄 이상을 출력하고, 비동기 fixture 예제가 pytest 실행을 통과한다
  - [x] `git diff HEAD -- src/.claude/skills/stack-python src/.claude/skills/stack-python-test`에 삭제된 `##`·`###` 제목이 없다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-python`과 `stack-python-test`가 없다
  - [x] 두 `SKILL.md`가 `version: 3`이다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: 61c404e852b3cc83ff0fe3dc803ebff9fdf97a50
- **Commit**: `fix(skill): Python 도구 설정과 비동기 fixture 예제를 바로잡는다`

### [x] Story 15: stack-knip과 stack-dependency-cruiser 고치기
- **Type**: config
- **Goal**: 효과가 없는 예외 표시와 같은 앱을 막는 규칙을 바로잡는다.
- **Tasks**:
  - [x] T15.1 — Replace the knip-ignore advice with the @public tag
  - [x] T15.2 — Fix the no-app-to-app rule with a captured app name
    - `from: '^apps/([^/]+)/'`, `pathNot: '^apps/$1/'`
  - [x] T15.3 — Run both tools on a small fixture, add Sources, and self-sync
- **Completion Criteria**:
  - [x] `grep -rn -F -e 'knip-ignore' -e '^$FROM' src/.claude/skills/stack-knip src/.claude/skills/stack-dependency-cruiser`가 출력 없이 1로 끝난다
  - [x] 시험에서 `@public`이 붙은 export는 보고되지 않고, 붙지 않은 미사용 export는 보고된다
  - [x] 시험에서 같은 앱 안의 import는 통과하고 다른 앱의 import는 `no-app-to-app` 오류가 된다
  - [x] `git diff HEAD -- src/.claude/skills/stack-knip src/.claude/skills/stack-dependency-cruiser`에 삭제된 `##`·`###` 제목이 없다
  - [x] `node scripts/check-skill-versions.mjs --offline`의 출력에 `stack-knip`과 `stack-dependency-cruiser`가 없다
  - [x] 두 `SKILL.md`가 `version: 6`이다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: e25e74459b629c2431ec8835459940d9fe4f054c
- **Commit**: `fix(skill): knip 예외 표시와 앱 간 의존 규칙을 바로잡는다`

### [x] Story 16: stack-claude-api와 stack-postgres의 출처 표
- **Type**: config
- **Goal**: 내용을 고치지 않는 두 스킬에 출처 표만 더한다.
- **Tasks**:
  - [x] T16.1 — Test the stack-claude-api examples and check its model names
    - SDK 예제를 타입 검사한다. 실패하거나 종료 예정 모델이 있으면 고치지 않고 사용자에게 알린다
  - [x] T16.2 — Add the Sources tables to both skills and self-sync
    - `stack-postgres`는 `doc` 행만 두고 SQL은 `Not verified:`에 적는다
- **Completion Criteria**:
  - [x] `git diff HEAD -- src/.claude/skills/stack-claude-api src/.claude/skills/stack-postgres`에서 바뀐 것은 `version`과 끝에 더한 `## Sources`뿐이다
  - [x] `stack-claude-api`의 예제 시험이 통과하고 모델 목록의 `doc` 행이 있다
  - [x] 두 스킬에 `Not verified:` 줄이 있다(실제 API 호출, 데이터베이스 실행)
  - [x] `stack-claude-api`는 `version: 5`, `stack-postgres`는 `version: 4`다
  - [x] `node scripts/check-skill-versions.mjs --offline`이 0으로 끝난다
  - [x] `node scripts/check-root-drift.mjs`가 0으로 끝난다
- **Done**: c47d4dbc1a4bc627e8bba83c19a37e1cff2cc3e5
- **Commit**: `docs(skill): stack-claude-api와 stack-postgres에 출처 표를 더한다`

### [ ] Story 17: CI의 출처 표 형식 검사
- **Type**: infra
- **Goal**: 출처 표가 없거나 형식이 틀린 스킬을 PR에서 막는다.
- **Tasks**:
  - [ ] T17.1 — Add the offline skill version check to the checks job in ci.yml
    - 앞 단계가 실패해도 결과를 보이도록 옆 단계처럼 `if: ${{ !cancelled() }}`를 둔다
  - [ ] T17.2 — Run the online check once and report its findings
    - 이 토픽 중에 새 주 버전이 나왔으면 고치지 않고 사용자에게 알린다
- **Completion Criteria**:
  - [ ] `grep -n 'node scripts/check-skill-versions.mjs --offline' .github/workflows/ci.yml`이 `checks` job 안의 1줄을 출력한다
  - [ ] `node scripts/check-skill-versions.mjs --offline`이 0으로 끝난다
  - [ ] `bash scripts/run-tests.sh --check`가 0으로 끝난다
  - [ ] `node scripts/check-skill-versions.mjs`의 결과와 종료 코드가 완료 보고서의 T17.2 `evidence`에 있다
- **Commit**: `ci(harness): 스킬 출처 표의 형식을 검사한다`
