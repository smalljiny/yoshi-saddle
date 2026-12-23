# harness

Claude Code를 이용한 소프트웨어 개발을 체계화하는 **개발 환경 템플릿**이다.

스펙 작성, 구현 계획, 코드 리뷰, PR 발행까지 이어지는 워크플로우를 슬래시 커맨드로 일관되게 수행할 수 있도록 에이전트, 스킬, 규칙, 자동화 훅이 사전 구성되어 있다. 하네스 원본은 `src/`에 있으며, `scripts/deploy-harness.sh`로 새 프로젝트에 배포해서 바로 사용할 수 있다.

---

## 무엇을 해결하나

- **일관성 없는 AI 작업 품질** — 매번 프롬프트를 다시 작성하거나 작업 순서를 기억할 필요 없이, 커맨드가 올바른 에이전트와 스킬을 자동으로 선택한다.
- **리뷰·검증 누락** — 코드 작성 직후 code-reviewer가 자동 호출되고, PR 전 security-reviewer가 병렬로 실행된다.
- **컨텍스트 단절** — 세션이 끊겨도 `dev-context.json`이 토픽 상태를 유지하고, 세션 시작 시 자동으로 복원된다.

---

## 시작하기

### 1. 이 저장소를 새 프로젝트에 적용

```bash
# CLAUDE.md, AGENTS.md, .claude/, .agents/, .harness/ 를 대상 프로젝트에 배포
# (--dry-run 으로 복사 대상을 미리 확인할 수 있다)
scripts/deploy-harness.sh /path/to/your-project

# 프로젝트에 맞게 commit scope 목록 교체
vi /path/to/your-project/.harness/commit-scopes.md
```

배포는 하네스 전용 Python 환경(`.harness/runtime/.venv`)도 설치한다. [uv](https://docs.astral.sh/uv/)가 필요하고, 처음에는 Python을 내려받을 수 있다. uv가 없으면 경고와 복구 명령만 알리고 배포는 끝난다.

이후 대상 프로젝트에서 Claude Code를 열고 다음을 실행한다.

```
/flow-init         →   프로젝트 정보·언어 설정을 묻고 CLAUDE.md·AGENTS.md 생성
/flow-setup git    →   git remote 설정 저장
```

`/flow-init`은 프로젝트명·설명·기술 스택과 문서·커밋·주석 언어(ko/en)를 묻고, `dev-context.json`의 `config.docs.sourceFilter`와 `config.graphify.targets`도 함께 설정한다. `dev-context.json`은 이때 처음 만들어지므로 별도 초기화 명령은 필요 없다.

### 2. 개발 워크플로우

```
/flow-spec <name>   →   스펙 작성
/flow-plan          →   구현 계획 수립
/flow-impl          →   Story 단위 구현 (반복)
/flow-review        →   최종 코드 리뷰
/flow-verify        →   빌드·테스트·보안 검증
/flow-docs          →   참조 문서 생성
/flow-pr            →   Pull Request 발행
/flow-done          →   토픽 완료 처리
```

어디서 멈췄는지 잊었다면 `/flow-topic`으로 현재 상태를 확인한다. 토픽을 격리된 worktree에서 진행하려면 `/flow-worktree <topic>`을 사용한다.

---

## 구조 한눈에 보기

```
src/            하네스 원본 — 아래 세 디렉토리와 CLAUDE.md·AGENTS.md 를 담는다
  .claude/      에이전트, 커맨드, 스킬, 규칙 — Claude Code 전용
  .harness/     공유 규칙, 계약, 스크립트 — Claude Code + Codex 공유
  .agents/      리뷰 엔진 스킬 (spec-review, plan-review, eval-harness)
scripts/        배포 스크립트 (deploy-harness.sh, undeploy-harness.sh)
docs/specs/     harness 구성 요소 동작 명세 (/flow-docs 가 생성·갱신)
```

루트의 `.claude/`, `.harness/`, `.agents/`는 `src/`를 자기 동기화한 사본이다 (`scripts/deploy-harness.sh`를 인자 없이 실행).

상세 구성은 [CLAUDE.md](CLAUDE.md)를 참조한다.

---

## 더 알아보기

| 문서 | 내용 |
|------|------|
| [CLAUDE.md](CLAUDE.md) | 전체 구성 상세, 에이전트·훅·규칙 목록 |
| [docs/specs/](docs/specs/) | 각 커맨드·스킬의 동작 명세 |
| [docs/specs/topic-lifecycle.md](docs/specs/topic-lifecycle.md) | 토픽 상태 기계 전체 흐름 |
