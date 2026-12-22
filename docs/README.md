# docs/

harness 관련 문서 루트. 각 서브디렉토리는 수명(lifecycle)과 접근 목적이 다르다.

---

## 디렉토리 구조

```
docs/
├── specs/      harness 구성 요소의 설계 계약과 동작 명세 (git-tracked, 영구)
├── notes/      구현 중 발견한 이슈·아이디어 임시 메모 (git-tracked, 소멸형)
├── research/   외부 레퍼런스 분석 및 도입 검토 자료 (git-tracked, 소멸형)
└── _local/     토픽별 로컬 작업 산출물 (git-ignored, 임시)
    ├── backlog/    스펙 작성 단계 토픽
    ├── active/     구현 진행 중 토픽
    └── done/       완료 후 아카이브된 토픽
```

---

## specs/

**용도**: harness 구성 요소(커맨드, 스킬, 에이전트, 설정)의 **설계 계약과 동작 명세**.

- `/flow-docs`가 구현 완료 후 자동 생성 또는 업데이트
- 현재 동작을 기준으로 작성 — 구현 이력, 회고, 탐색 내용은 포함하지 않음
- 파일 하나 = 단일 관심사 (커맨드 1개, 스킬 1개, 설계 원칙 1개 등)

**여기에 두면 안 되는 것**: 아직 구현되지 않은 아이디어, 구현 이력, 외부 레퍼런스 분석

---

## notes/

**용도**: 구현 중 발견한 이슈·개선 아이디어를 **나중에 처리하기 위해** 임시로 기록.

- 형식 자유 — 간단한 메모부터 구조화된 분석까지
- 처리 후에는 삭제하거나 `/flow-spec`의 스펙 초안으로 발전시킴
- 파일명 규칙: `<topic>-<summary>.md` (예: `batch-mode-reliability.md`)

**여기에 두면 안 되는 것**: 완료된 구현 명세, 공식 설계 계약

---

## research/

**용도**: 외부 레퍼런스(ECC, SCE 등) 분석 및 harness 도입 검토 자료.

- 특정 도입 결정 이전에 작성하는 탐색·비교 문서
- 도입이 완료되면 해당 `specs/` 파일로 결과가 흡수되므로 research 파일은 소멸형
- 유효 기간이 지난 파일은 삭제해도 무방

**원본과 정리본**: `/flow-spec`의 리서치 단계가 만드는 `research-<topic>-<timestamp>.md`는 git이 무시하는 로컬 원본이다. 남길 가치가 있으면 민감 정보가 없는지 확인하고 아래 주제별 문서에 병합한 뒤 원본을 지운다. 맞는 문서가 없으면 `research-` 접두사 없이 새로 만든다.

| 문서 | 내용 | 관련 이슈 |
|------|------|-----------|
| [coding-agent-harness-trends-20261222.md](research/coding-agent-harness-trends-20261222.md) | 개발용 하네스의 최근 동향과 시사점 | #71, #72 |
| [review-loop-and-engines.md](research/review-loop-and-engines.md) | 리뷰 루프 수렴, 중단된 단계의 재개, Codex·Antigravity CLI | #64, #72, #124, #127, #128 |
| [review-loop-history-20261201.md](research/review-loop-history-20261201.md) | 리뷰 보고서 147건의 분석. 처방 실험의 비교 기준 | #72 |
| [cli-and-hook-contracts.md](research/cli-and-hook-contracts.md) | 훅 입출력 계약, 상태 파일 CLI의 입력 검증 | #61, #77, #125 |
| [edit-gate-design.md](research/edit-gate-design.md) | 편집 관문의 경로 분류, 판정표, 오탐 17건 | #77, #125 |
| [worktree-lifecycle.md](research/worktree-lifecycle.md) | 의존성 설치, 제거 전 가드, 세션 종료 순서와 cmux 실측 | #84, #114 |
| [language-and-messages.md](research/language-and-messages.md) | 언어 설정, 메시지 카탈로그, 진단 출력 | #79 |
| [document-management.md](research/document-management.md) | 토픽 문서의 수명, 산출물 형식, 관리 블록 | #84, #89 |
| [harness-improvement-consolidated-20261201.md](research/harness-improvement-consolidated-20261201.md) | 하네스 진단과 권고, 이슈 대응표, 도입·제거하지 않은 이유 | #61~#79 |
| [harness-decision-lessons-20261201.md](research/harness-decision-lessons-20261201.md) | 다른 하네스의 결정 기록 164건에서 뒤집힌 결정과 이유 | #61, #69, #73 |
| [harness-research-lessons-20261201.md](research/harness-research-lessons-20261201.md) | 하네스 설계 조사 20건의 근거 강도와 교훈 | #71, #75 |

**여기에 두면 안 되는 것**: 구현 명세, 현재 동작 계약

---

## _local/

**용도**: `/flow-spec` ~ `/flow-done` 워크플로우의 **토픽별 작업 산출물** 임시 저장소.

git-ignored — 로컬에만 존재하며 커밋되지 않는다.

| 서브디렉토리 | 상태 | 포함 파일 |
|---|---|---|
| `backlog/<topic>/` | `spec:*` | `spec.md`, `spec-review-*.md` |
| `active/<topic>/` | `plan:*` ~ `review:*` | `implementation-plan.md`, `plan-review-*.md`, `review-report-*.md` |
| `done/<topic>/` | 아카이브 | 위 파일 전체 (보존용) |

**여기에 두면 안 되는 것**: git-tracked 문서, 영구 보존이 필요한 파일
