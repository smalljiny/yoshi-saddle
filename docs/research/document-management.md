# 토픽 문서, 산출물 형식, 관리 블록

*정리: 2026-12-22 | 원자료는 주제별 웹 조사 보고서이며, 각 절의 수치와 도구 동작은 조사일 기준이다.*

하네스가 만들고 고치는 문서를 어디에 두고, 형식을 어떻게 고정하고, 사용자 파일을 어떻게 안전하게 고칠지에 관한 근거다.

## A. 스펙·계획 문서의 git 관리와 수명

*조사: 2026-12-15*

**현재 상태**: #115에서 `docs/topics/` 추적과 완료 뒤 삭제로 반영했다(`docs/specs/topic-docs.md`). 병렬 레인의 계획 공유(#84·#89)에서 다시 쓴다.

### 스펙·계획 파일의 배치 관례

- Spec Kit은 기능마다 `specs/<feature>/spec.md`·`plan.md`·`tasks.md`를 만든다 ([Spec Kit cheat sheet](https://github.github.io/spec-kit/cheat-sheet.html)). 활성 기능은 git 브랜치가 아니라 `.specify/feature.json`에 기록된 디렉토리로 정하고, 번호 붙은 기능 브랜치는 선택 확장이다 ([Spec Kit quickstart](https://github.com/github/spec-kit/blob/main/docs/quickstart.md), [Practitioner's Guide to Spec Kit 1.0](https://felipefontoura.com/articles/github-spec-kit/)).
- Kiro는 스펙을 `.kiro/specs/<name>/`에 두고 "설계상 코드와 함께 커밋해야 한다"고 안내한다 ([Kiro: Using specs for complex work](https://kiro.dev/docs/guides/learn-by-playing/05-using-specs-for-complex-work/)).
- OpenSpec은 진행 중인 변경을 `openspec/changes/<change>/`(proposal·delta spec·design·tasks)에 두고, 기본 배치는 저장소 안이며 여러 저장소용 별도 계획 저장소(store)도 지원한다 ([OpenSpec spec-driven schema](https://openspec.dev/docs/schemas/spec-driven), [OpenSpec setup](https://openspec.dev/docs/setup)).
- 공통점: 진행 중 문서(변경 단위)와 지속 문서(능력·제품 단위)를 폴더로 구분한다.

### 납품 뒤 문서의 생애주기

- Spec Kit은 네 모델을 제시한다: flow-back(모든 산출물 계속 수정), flow-forward(완료 폴더는 불변 기록, 변경은 새 폴더), living spec(spec.md만 계약으로 유지하고 plan·tasks는 버릴 수 있는 파생물), constitution-only(기능 산출물은 납품 뒤 저장소 유지 대상에서 은퇴, 지속 지식은 미리 다른 유지 위치로 옮김) ([Spec Kit: persisting specs](https://github.github.io/spec-kit/how-to/persisting-specs.html)).
- constitution-only의 전제 조건으로 "은퇴 전에 지속 지식을 합의된 위치(유지 문서·설계 기록·이슈 트래커)에 보존하라"를 명시한다 (같은 출처).
- Abe Gong은 "PR 전에 스펙 삭제" 방식의 결함으로 두 가지를 들었다: 코드 리뷰 중 스펙이 필요한데 이미 없다, 장기적으로 가치 있는 일부 내용이 사라진다. 이후 `old-planning-docs/`로 옮겨 보관했더니 에이전트가 옛 스펙을 권위 있는 것으로 읽거나 고치려 들었고, 다른 사람이 읽는 일은 거의 없었다고 보고한다 ([What to do with your plans when the code is done](https://www.creative-surface-area.com/what-to-do-with-your-plans-when-the-code-is-done/)). 최종 방식은 완료 시 내용을 영구 문서로 "졸업"시키는 체크리스트다(이 팀은 원본을 `specs/`에 남김).
- Barwicki는 "스펙은 작업이고 납품 뒤에는 역사"라는 입장이다. 저장소에 남은 여러 스펙이 같은 질문에 서로 다른 답을 주고, 새 에이전트 세션이 어느 것을 믿을지 추측하게 된다고 지적한다. 결정 이유는 ADR로 남기라고 한다 ([Stop treating shipped specs as documentation](https://nbarwicki.com/blog/24-specs-as-documentation/)).
- Datadef 가이드는 설계 문서를 결정 시점에 고정된 기록으로 보고, 출시 때 "수확" 단계로 최종 상태를 현재 상태 문서로 옮기라고 한다 ([Keep design docs useful after shipping](https://datadef.io/guides/en/keep-design-docs-up-to-date)). 이 출처는 원본을 지우지 말고 배너를 달아 남기라고 해, 삭제 방식과는 다르다.
- 문서 유형별 수명: RFC는 결정까지, 설계 문서는 프로젝트 기간, ADR은 영구 ([crefft Specification Writing Guide](https://crefft.dev/guides/docs/specifications/)). ADR은 수정하지 않고 새 ADR로 대체한다 ([Senior Stack: ADRs](https://senior-stack.uz/Roadmap/Programming/code-craft/documentation/05-architecture-decision-records-adrs/middle/)).

### 문서를 기본 브랜치에 직접 커밋하는 정책

- OpenClaw는 변경의 위험 계층별로 자동화 권한을 나눈다. 문서 변경은 에이전트가 PR 없이 main에 직접 push하되, 허용 경로의 기존 파일만 고칠 수 있고 파일 추가·삭제나 다른 경로 수정이 있으면 실패한다 ([ROBOCO: Who Merges?](https://roboco.io/en/posts/software-factory-who-merges/)).
- 문서 전용 변경의 직접 push를 규칙으로 적어 둔 저장소가 있고 ([residuum commit](https://github.com/Grizzly-Endeavors/residuum/commit/9c00bdea50ea86878353eb06f77a910114f1d06d)), 같은 규칙이 브랜치 보호와 충돌해 PR로 돌아간 사례도 있다 ([omnisess #80](https://github.com/psacc/omnisess/issues/80)). 직접 push 정책은 브랜치 보호 설정을 전제로 확인해야 한다(단일 출처 사례, 일반화는 미검증).

### 병렬 작업 간 계획 공유

- 병렬 에이전트 조정 도구들은 실행 전에 파일 소유권을 배정하고(한 파일은 한 에이전트), 배정 내용을 공유 기록으로 공개하라고 한다 ([Polywave](https://github.com/blackwell-systems/polywave), [windags multi-agent-coordination](https://github.com/curiositech/windags-skills/blob/main/skills/multi-agent-coordination/SKILL.md), [Multi-Agent Orchestration & Worktrees](https://llm-tools.chenrui.dev/agents/multi-agent-orchestration/)).
- "공유 기록"의 위치로 기본 브랜치의 계획 문서를 쓰는 구체적 선례는 이번 검색에서 찾지 못했다. 다른 토픽의 계획을 기본 브랜치에서 읽어 충돌을 판단하는 방식은 이 하네스 고유의 설계다(insufficient data found).

### 조사 당시 결론

- 스펙·계획을 저장소 안에서 git으로 관리하는 것은 주요 SDD 도구의 공통 관례다.
- "납품 뒤 기능 문서 은퇴 + 지속 지식은 별도 유지 문서로"는 Spec Kit이 constitution-only로 명명한 정식 선택지다. 이 하네스의 `docs/specs/`가 그 "유지 문서"에 해당한다.
- 삭제 방식의 알려진 위험은 (1) 리뷰 도중 맥락 상실, (2) 지속 가치가 있는 결정 이유의 상실이다. 삭제 시점을 리뷰 뒤로 두고, 삭제 전에 남길 내용을 최종 스펙으로 옮기는 단계가 필요하다.
- 옛 스펙을 저장소에 남기면 에이전트가 권위 있는 문서로 오인한다는 관찰이 있다 — 삭제 결정의 근거가 된다.
- 문서 직접 push는 경로·동작(추가·수정·삭제)을 제한한 위험 계층으로 운영하는 사례가 있다.

## B. 산출물 형식의 단일 원본

*조사: 2026-11-18*

**현재 상태**: `.harness/contracts/`를 단일 원본으로 두어 반영했다(`docs/specs/doc-format-unification.md`). 필수 제목을 도구로 검사하는 방식은 도입하지 않았다. 본문의 `docs/_local/done/` 보존은 이제 쓰지 않는 방식이다.

### 형식 단일 원본과 참조 방식

- 스킬 본문은 개요·목차 역할을 하고 상세는 별도 파일로 나누되, **모든 참조 파일은 SKILL.md에서 직접 연결**한다. 참조 파일이 또 다른 파일을 참조하면 Claude가 `head -100` 같은 미리보기로 일부만 읽어 정보가 빠질 수 있다 ([Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)).
- 같은 가이드의 "Template pattern": 엄격한 요구(데이터 형식 등)에는 "ALWAYS use this exact template structure"처럼 엄격도를 명시하고, 유연한 경우에는 기본값임을 밝힌다 ([Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)).
- 참조 파일은 출력 템플릿·필드 정의 등 프로세스와 독립적으로 바뀌는 지식을 담고, 프로세스 단계가 **명시적으로 읽을 때** 로드되며, 다른 파일로 이어지지 않는 자기완결 형태여야 한다 ([Agent Engineer Master](https://agentengineermaster.com/skills/what-are-reference-files-in-a-claude-code-skill)). *(실무 블로그. 인용된 수치는 원 논문 확인 안 함)*
- Spec Kit은 `.specify/templates/`에 spec·plan·tasks 템플릿을 두고, 템플릿마다 생성 커맨드와 소비 커맨드를 표로 관리한다. plan 템플릿의 `Technical Context`는 스크립트가 읽는 키-값 필드로 고정한다 ([Spec Kit DeepWiki](https://deepwiki.com/github/spec-kit/12.1-document-templates)).

### 형식 드리프트와 검사

- 모델은 "이 형식을 써라"를 제안으로 받아들이고 다음 실행에서 필드 이름 변경·섹션 누락·래퍼 추가로 기본값 쪽으로 흐른다. 대책은 섹션·순서·필수/선택·누락 표현을 고정한 계약 형식과 예시 하나, 그리고 출력 검사다. 계약만으로 드리프트를 없앨 수는 없다고 명시한다 ([NewPrompt](https://newprompt.net/guides/keep-ai-output-format-consistent)).
- mdlint MD043은 필수 제목을 순서 있는 목록으로 선언하고 `*`·`+`·`?` 와일드카드로 임의 제목을 허용한다 ([mdlint](https://mdlint.dev/rules/md043)).
- mdschema는 YAML 스키마로 중첩 섹션·반복 제목·섹션별 내용 규칙(코드 블록·표·단어 수)과 frontmatter를 검사하고, 기존 문서에서 스키마를 역으로 만들 수도 있다 ([mdschema](https://github.com/jackchuka/mdschema)).

### 제목 변경·번역 시 호환

- openai-agents-python은 번역 과정에서 제목이 바뀌어 `#앵커` 링크 273개가 깨진 문제를, 번역된 제목마다 원래 영어 제목의 id를 `{#id}`로 명시해 해결했다. 같은 위치의 제목 하나당 하나를 대응시키는 "형태 계약"을 두고, 계약 밖의 페이지는 이름을 보고하고 건드리지 않는다 ([openai-agents-python#4580](https://github.com/openai/openai-agents-python/pull/4580)).
- 기존 산출물 처리 방식으로 Spec Kit 파생 프로젝트는 두 모델을 구분한다: 기능마다 새 디렉토리를 만들고 이전 산출물은 이력으로 보존하는 flow-forward, spec을 계약으로 두고 하위 산출물을 재생성하는 living spec ([agentic-sdlc-spec-kit](https://github.com/tikalk/agentic-sdlc-spec-kit/blob/main/docs/guides/evolving-specs.md)). 하네스의 `docs/_local/done/` 보존 방식은 flow-forward에 해당한다.

### 조사 당시 결론

- 형식 복제본을 지우고 contract 하나만 두되, 소비 스킬은 생성 직전 단계에서 contract를 **직접** 읽게 한다(다른 참조 파일을 거치지 않는 한 단계 깊이).
- contract에는 "이 구조를 정확히 따르라"는 엄격도와 필수 섹션·순서를 명시한다. 설명형 문장만으로는 형식이 흐른다.
- 구 제목 별칭은 "같은 위치의 제목 하나 ↔ 새 제목 하나" 대응표로 두면 검사 규칙이 단순해진다.
- 기존 산출물은 이전하지 않고 보존하는(flow-forward) 현재 하네스 방식과 별칭 허용 정책이 일치한다.
- 필수 제목 자동 검사(MD043·mdschema 방식)는 효과적이지만, 이번 토픽에 도구를 도입할지는 별도 판단이 필요하다.

## C. CLAUDE.md·AGENTS.md 관리 블록

*조사: 2026-11-18*

**현재 상태**: `/flow-init`의 언어 블록에 반영했다(`docs/specs/flow-init-language-block.md`).

### 관리 블록 init 도구의 계약

- **Syngraphe** ([Syngraphe](https://syngraphe.dev/guides/adopting-an-existing-repository)):
  - `init --dry-run`(에이전트용 `--json`)이 실제 실행과 **같은 플래너**로 계획을 출력한다. "계획이 계약이다."
  - 파일이 UTF-8이 아니면 충돌로 보고하고 아무것도 쓰지 않는다.
  - 기존 CLAUDE.md는 네 경우(없음·내용 있음+import 없음·이미 import·symlink)를 묻지 않고 처리하고, 알 수 없는 디렉토리는 분류 후 중단(exit 코드별)한다.
- **funplay-unity-mcp#33** ([PR](https://github.com/FunplayAI/funplay-unity-mcp/pull/33)): 파일 전체 재생성이 사용자 내용을 지운 사고 뒤 블록 방식으로 바꿨다.
  완전한 begin+end → 블록만 교체, begin만 있음 → **범위를 알 수 없으므로 경고 후 건너뜀**(추측해 덮어쓰지 않음), begin 없음 → 사용자 내용 아래에 추가.
- **rp1** ([rp1](https://rp1.run/reference/cli/fence-versioning)): 버전이 붙은 펜스 마커로 오래된 블록을 감지하고, 펜스 밖 내용은 절대 수정하지 않으며, 최신 파일은 건너뛰는 멱등 동작. 버전 없는 구 마커도 계속 인식한다.

### 안전한 쓰기

- 임시 파일 + rename으로 부분 쓰기를 막고 권한을 보존하며, 덮어쓰기 전 원본을 백업한다 ([cfgd](https://github.com/tj-smith47/cfgd/blob/v0.2.9/docs/safety.md)).
- 읽은 뒤 쓰기 전에 파일이 바뀌었으면 덮어쓰지 않고 중단하는 사전 조건 검사 ([cite-cli](https://github.com/galsapir/cite-cli)).

### 설정 이전의 의미 보존

- 저장된 값(stored), 실제 적용값(effective)을 구분하고, 이전은 의미를 최대한 보존한다. 이름만 바뀐 설정은 값을 그대로 옮기고, 안전한 대응이 없을 때만 사용자 확인을 받으며, 초기화(reset)는 보존이 불가능할 때만 쓰고 사용자 행위와 구분해 알린다 ([setting.page](https://setting.page/preference-migration-ux-changing-settings-without-surprises)).

### 스킬 지시문 대 스크립트

- 스킬은 절차적 판단(무엇을 볼지, 언제 멈출지, 무엇을 보고할지), 코드는 결정적 실행(파싱·검증·변환·테스트)에 맞는다. 강한 스킬은 `scripts/`를 포함한다 ([Skillfully](https://www.skillfully.sh/blog/agent-skill-vs-code)).
- 결정적 판정이 필요한 기능은 markdown 단위가 아니라 script 단위로 두라는 결정 규칙 ([Agentic Dev Team](https://devteam.bryanfinster.com/plugins/marketplace-dev/knowledge/agent-type-decision-rules)).

### 조사 당시 결론

- 초안 원본의 "최종 조립본 검사 + 충돌 시 쓰기 중단"은 선례(범위를 모르면 추측하지 않고 건너뜀)와 일치한다.
- 권장값 계산·레거시 텍스트 파싱·마커 판정처럼 결정적인 부분을 `/flow-init`(모델이 실행하는 스킬)이 아니라 `lang.js` 쪽 스크립트에 두면, 리뷰마다 나온 경계 사례를 코드와 테스트로 고정할 수 있다.
- 실제 실행과 같은 계산을 쓰는 dry-run 계획(JSON)을 먼저 보여 주면, Step 7의 "실제 적용값" 사후 확인을 사전 확인으로 앞당길 수 있다.
- 쓰기는 원자적으로 하고, 읽은 뒤 파일이 바뀌었으면 중단한다.

### 마크다운 관리 블록의 계약

- **마커 형식**: HTML 주석(렌더링되지 않음), 네임스페이스 접두사, 선택적 버전 속성(`<!-- syngraphe:start version="1" -->`). 지원하지 않는 버전은 건드리지 않고 보고한다 ([Syngraphe](https://syngraphe.dev/reference/managed-blocks)).
- **오류 분류**: `duplicate`(블록 둘 이상), `malformed`(시작만 있음·끝만 있음·중첩) → 보고하고 덮어쓰지 않음 ([Syngraphe](https://syngraphe.dev/reference/managed-blocks)).
- **마커 인식 규칙**: 줄 전체가 마커이고 열 0에서 시작할 때만 유효. 들여쓴 줄과 코드 펜스 안의 마커는 사용자 내용으로 취급 — 마커를 **설명하는 문서**가 실제 블록으로 오인되지 않게 한다. 앞쪽 YAML frontmatter는 사용자 내용이다 ([mdflow](https://cdn.jsdelivr.net/npm/mdflow@5.0.0/src/managed-block.ts)).
- **갱신 계약**: 멱등(`install(install(x)) == install(x)`), 블록 밖 바이트 보존 ([klasp](https://docs.rs/klasp-agents-codex/latest/klasp_agents_codex/agents_md/index.html)).
