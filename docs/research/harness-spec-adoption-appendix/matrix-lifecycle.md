# 생애주기 영역 요구사항 대조표 (state · spec · plan · impl)

*작성: 2026-12-01 | SOURCE: `/Users/mario/Workspace/mario/harness/docs/specs/{state,spec,plan,impl}.md` | TARGET: `/Users/mario/Workspace/mario/yoshi-saddle/src/`*

## 0. 읽는 법

- **요구사항 수**: state 54, spec 32, plan **43**, impl 54 — 합계 183. 의뢰서의 plan 44는 `plan.md:303`의 예시 제목 `### REQ-FLT-006`(REQ-PLAN-017 안의 코드 블록)을 함께 센 값이다. 실제 `REQ-PLAN-*`는 001~043이다.
- **TARGET 상태**: 있음 / 부분 / 없음 / 해당없음(TARGET에 대응 개념 자체가 없음: 경로(route), delta, 기준선 등).
- **도입 판단**: 도입 / 부분 / 보류 / 불필요.
- **근거**: 직접 읽은 파일의 `파일:줄`. 실행으로 확인한 것은 "(실행)"으로, 읽지 않고 미룬 판단은 "추정"으로 적었다.
- **1차 분석 ID**(R1, S1, V2 …)는 `docs/research/harness-spec-adoption-20261201.md`의 후보 번호다. **N번호**는 이 문서 §5의 새 발견, **C번호**는 §6의 정정이다.

경로 약어(모두 `src/` 아래):

| 약어 | 파일 |
|---|---|
| DC | `.harness/scripts/dev-context.js` |
| MDC | `.claude/skills/meta-dev-context/SKILL.md` |
| FS | `.claude/skills/flow-spec/SKILL.md` |
| RR | `.claude/skills/flow-spec/references/review-reflection.md` |
| FP | `.claude/skills/flow-plan/SKILL.md` |
| FI | `.claude/skills/flow-impl/SKILL.md` |
| FR | `.claude/skills/flow-review/SKILL.md` |
| FD | `.claude/skills/flow-docs/SKILL.md` |
| FDN | `.claude/skills/flow-done/SKILL.md` |
| FT | `.claude/skills/flow-topic/SKILL.md` |
| FW | `.claude/skills/flow-worktree/SKILL.md` |
| PROV | `.claude/skills/wf-worktree-context/scripts/provision.sh` |
| ACR | `.claude/skills/adapter-codex-review/SKILL.md` |
| WB | `.claude/skills/wf-brainstorming/SKILL.md` |
| CS / CSR / CSD | `.harness/contracts/spec.md` / `spec-review.md` / `spec-decisions.md` |
| CIP / CPR | `.harness/contracts/implementation-plan.md` / `plan-review.md` |
| XSR / XSC | `.codex/skills/spec-review/SKILL.md` / `references/checklist-template.md` |
| XPR / XPC | `.codex/skills/plan-review/SKILL.md` / `references/checklist-template.md` |
| PL | `.claude/agents/planner.md` |
| SS | `.claude/scripts/hooks/session-start.js` |

## 0.1 집계

| 명세 | 있음 | 부분 | 없음 | 해당없음 | 합계 |
|---|---|---|---|---|---|
| state | 0 | 14 | 32 | 8 | 54 |
| spec | 0 | 11 | 15 | 6 | 32 |
| plan | 0 | 13 | 24 | 6 | 43 |
| impl | 8 | 14 | 29 | 3 | 54 |
| 합계 | 8 | 52 | 100 | 23 | 183 |

| 명세 | 도입 | 부분 | 보류 | 불필요 | 합계 |
|---|---|---|---|---|---|
| state | 14 | 19 | 3 | 18 | 54 |
| spec | 14 | 8 | 2 | 8 | 32 |
| plan | 12 | 16 | 2 | 13 | 43 |
| impl | 6 | 17 | 6 | 25 | 54 |
| 합계 | 46 | 60 | 13 | 64 | 183 |

"도입"이 많아 보이지만 대부분은 소수의 묶음으로 접힌다: 해시·실행 번호 결합(R4/S1), 상태 CLI 견고화(S2/S5), 리뷰 전 결정적 검사(V2), 미결 항목 구조화(N4), 흐름 스킬의 재진입 표 수정(N1~N3).

## 1. state.md (54)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| STATE-001 | 상태는 토픽 worktree의 `.harness/state/`에만 쓴다 | 부분 | 스크립트 위치 기준 `docs/_local/dev-context.json`(DC:10-11). worktree마다 사본(PROV:132-135) | 부분 | 위치는 그대로 두되, hub에 남는 stale 사본 문제만 해결(N19) |
| STATE-002 | 상태 폴더가 git 무시 대상이 아니면 쓰기를 거부 | 부분 | CLI에는 검사 없음(DC 전체에 `check-ignore` 없음). 배포 스크립트가 무시 규칙을 넣음(`scripts/deploy-harness.sh:200-218`, `--skip-gitignore`로 생략 가능) | 부분 | 매 쓰기 검사는 과함. `/flow-setup`이나 `harness:audit`에서 `git check-ignore docs/_local` 1회 점검 |
| STATE-003 | 상태를 topic/bak/claim/inputs/reviews/checks/batch/notices로 분리 | 없음 | 파일 하나에 모든 토픽·config·배치 플래그(DC:67-70, FI:53-54) | 부분 | 리뷰 보고서는 이미 별도 파일. 배치 실행 상태만 config에서 분리(N16) |
| STATE-004 | 정수 `schema`, 미지원 값이면 쓰지 않음, 직전 형식 자동 이전 | 없음 | `schema` 필드 없음(DC:69). 임시 이전 코드만 있음: `currentTask→currentStory`(DC:81-92), 레거시 필드 삭제(DC:141-143) | 도입 | 해시 필드(R4/S1)를 넣기 **전에** 필요. worktree가 `.harness`를 복사(PROV:93)하므로 CLI 버전이 worktree마다 갈린다(N20) |
| STATE-005 | 최상위 14개 필드, 전부 snake_case | 부분 | 토픽 필드 9개, camelCase와 snake 혼용(DC:145-156) | 불필요 | 이름 통일은 비용만 든다. `base`(토픽별 기준 브랜치)는 1차 P5 |
| STATE-006 | `.bak` → 임시 파일 → rename, OS 잠금으로 읽기·판정·쓰기 직렬화 | 부분 | 임시 파일+rename만(DC:96-104). 임시 파일 이름이 고정 `.tmp`(DC:101). 잠금·사본 없음 | 도입 | 1차 S2. 실제 동시 writer가 있다(C4) |
| STATE-007 | 읽을 때마다 형식·모순 검사, 실패하면 `.bak`, 둘 다 실패면 오류+재진입 안내 | 없음 | `JSON.parse` 예외 미처리(DC:71) — 잘린 파일·빈 파일 모두 스택 트레이스로 종료(실행). 타입 보정만 있음(DC:72-80). SS는 조용히 무시(SS:37-39) | 도입 | 1차 S2. `phase:status`가 `VALID_TRANSITIONS`의 키인지도 읽을 때 검사 |
| STATE-008 | 상태를 잃었을 때 재진입 명령(문서 상태 초기화, 커밋 보존) | 없음 | 파일이 없으면 빈 컨텍스트 반환(DC:68-70) — 토픽이 조용히 사라진다. 복구는 `register-topic`+`force-state --allow-unsafe-force` 수동 조합 | 부분 | 복구 절차를 `dev-context.js recover-topic --topic --spec --plan --state --reason` 하나로 묶고 이력 남김(1차 S4와 묶음) |
| STATE-009 | 단계는 닫힌 목록 | 부분 | `update-state`·`force-state`는 표의 키만 허용(DC:14-25, 179-182, 321-325). 읽을 때는 검사 안 함 | 불필요 | 쓰기 쪽은 이미 동등. 읽기 검사는 STATE-007에 포함 |
| STATE-010 | 경로 값 full/plan/light/baseline | 해당없음 | 경로 개념 없음 — `route` 검색 0건 | 불필요 | 1차 §5 |
| STATE-011 | 경로별 단계 | 해당없음 | 위와 같음 | 불필요 | |
| STATE-012 | 앞으로 가는 전이는 기록의 결과로 자동. 직접 옮기는 명령 없음 | 없음 | 스킬·Codex가 `update-state`를 직접 호출(MDC:114-165). 순방향 강제 플래그(DC:344-350) | 부분 | 전체 전환은 과함. `confirmed`만 "리뷰 결과 기록"의 결과로 바꾼다(설계 관찰 D2) |
| STATE-013 | 이슈 연결+경로 승인으로 첫 단계 | 없음 | `register-topic`은 `--topic`·`--spec`만(DC:129-132) | 보류 | 이슈 연결은 1차 P4 |
| STATE-014 | spec `confirmed`면 다음 단계. `reviewed` 동안은 머묾 | 부분 | `spec:confirmed → plan:ready`(DC:17, FP:136-137). `reviewed` 상태 없음 | 부분 | 1차 S6 |
| STATE-015 | plan `confirmed`면 impl. spec 미승인이면 머묾 | 부분 | `plan:confirmed → impl:in-progress`(DC:20, FI:92). spec 상태는 다시 보지 않음 | 부분 | 1차 S1 |
| STATE-016 | impl→verify: 문서 confirmed + 모든 작업 완료 + 기준 브랜치 반영 | 부분 | `/flow-review` 게이트가 미완 Story·Task만 검사(FR:45-55). 기준 브랜치 반영·문서 상태 검사 없음 | 부분 | `git merge-base --is-ancestor <pullRemote>/<baseBranch> HEAD` 경고를 FR Step 2에 추가(비용 하) |
| STATE-017 | verify→다음: verify·문서 모두 confirmed, 기준 브랜치 앞서지 않음 | 부분 | `review:in-progress → docs:generated`(DC:22). 검증 통과는 "세션 맥락"에서 찾음(FD:67) | 부분 | 1차 V1. 단 C2 참조 |
| STATE-018 | canonicalize→pr: 병합 기록의 merge-base·delta 해시 일치 | 해당없음 | delta 병합 없음. `docs:generated`는 어느 HEAD에서 생성했는지 기록하지 않음(FD:244) | 보류 | 1차 P7(장기) |
| STATE-019 | PR 병합이 기록되면 done | 없음 | `/flow-done` 게이트는 `pr:created`뿐, 병합 확인 없음(FDN:40-49). 병합 확인은 worktree teardown에만 있음(FW:137-151) | 부분 | FDN에 `gh pr view --json state` 경고 추가(N18) |
| STATE-020 | verify 이후 단계에서 사유와 함께 impl로 되돌아감 | 없음 | 전이표는 `review:in-progress → impl:in-progress`를 허용(DC:22)하지만 이를 호출하는 스킬이 없다(`--phase=impl` 호출은 FI:92 하나). 사유 기록 없음 | 도입 | **N1** |
| STATE-021 | 기준 브랜치 반영이 기록되면 verify 강등 | 없음 | 반영 명령·기록 없음 | 보류 | V1이 트리 해시에 묶이면 자동으로 얻는다 |
| STATE-022 | 사유+사용자 확인으로 spec으로 되돌아감 | 없음 | 정상 전이표에 plan/impl → spec 경로 없음(DC:14-25). `force-state` 역방향만 가능(DC:310-360), 사유 없음. FS 재개 표는 `phase≠spec`인 등록 토픽을 다루지 않음(FS:59-65) | 부분 | **N9** |
| STATE-023 | 경로 전환 | 해당없음 | | 불필요 | |
| STATE-024 | 경로에 없는 단계로 옮기지 않음 | 해당없음 | | 불필요 | |
| STATE-025 | 문서별 상태 4값 + 대상 해시 | 부분 | 토픽당 `phase:status` 한 쌍(DC:145-147). `reviewed` 없음, 해시 없음 | 도입 | 1차 R4/S1. 스칼라 상태의 한계는 설계 관찰 D1 |
| STATE-026 | 리뷰 시작: 실행 번호+대상 해시 기록 | 없음 | `update-state reviewing`뿐(FS:180-187, FP:153-158) | 도입 | 1차 R4 |
| STATE-027 | 실행 번호·해시가 맞을 때만 결과 적용 | 없음 | Claude가 "가장 늦은 파일"의 Decision으로 전이(FS:62, 211-222, 230-255). plan은 Codex가 직접 전이(XPR:125-132) | 도입 | 1차 R3/R4 |
| STATE-028 | `reviewed`에서 사용자 승인 → `confirmed`, 해시·시각·입력 참조 기록 | 부분 | spec: READY면 곧바로 confirmed(FS:246-255). plan: 사용자 승인이 **리뷰보다 먼저**(FP:126-129), 확정은 Codex(XPR:129) | 부분 | 1차 S6 + C6 |
| STATE-029 | reviewed/confirmed 문서를 사유와 함께 반려 → drafting | 없음 | 확정 문서를 되돌리는 정상 명령 없음 | 부분 | N9의 `reopen`에 포함 |
| STATE-030 | 읽을 때 해시가 다르면 drafting으로 강등 | 없음 | 해시 필드 없음 | 도입 | 1차 S1. 전제 조건 3개가 빠져 있다(C3) |
| STATE-031 | verify 대상은 문서 폴더를 뺀 트리 해시 | 없음 | | 부분 | V1을 HEAD에 묶으면 `/flow-docs` 커밋 때문에 항상 불일치한다(C2). 제외 경로가 필요 |
| STATE-032 | 문서 해시 = LF 정규화 SHA-256 | 없음 | | 도입 | R4의 일부. Node `crypto`로 20줄 |
| STATE-033 | 트리 해시 = 임시 인덱스 + `git write-tree` | 없음 | | 부분 | C2 해결에 필요. `GIT_INDEX_FILE` 임시 인덱스로 구현 가능 |
| STATE-034 | 보류 | 없음 | `pause` 검색 0건 | 불필요 | `current_topic` 전환(FT:42-50)으로 충분 |
| STATE-035 | 보류 중 쓰기 거부 | 없음 | | 불필요 | |
| STATE-036 | 해제 | 없음 | | 불필요 | |
| STATE-037 | 취소: `cancelled`, 사유·단계 기록, `cancel.md` | 없음 | `cancel` 검색 0건. `remove-topic`(DC:241-258)은 `/flow-done`과 teardown만 호출 | 부분 | **N18** — 폐기 토픽의 backlog/active 폴더와 상태가 남는다 |
| STATE-038 | 세션 점유 잡기 | 없음 | `session_id`는 `suggest-compact.js`에만 | 불필요 | 1차 §5. 단 hub의 spec 단계는 격리되지 않는다(C5) |
| STATE-039 | 다른 세션 점유 시 쓰기 거부 | 없음 | | 불필요 | C5 |
| STATE-040 | 세션 종료 시 자기 점유만 해제 | 없음 | | 불필요 | |
| STATE-041 | 사용자 확인으로만 넘겨받기 | 없음 | | 불필요 | |
| STATE-042 | 서브에이전트는 같은 세션으로 봄 | 없음 | | 불필요 | |
| STATE-043 | `status`: 토픽·단계·문서 상태·미충족 조건·끊긴 배치·미커밋 파일 | 부분 | `status` 없음. `read`는 필드 하나씩(DC:260-308). 게이트마다 `phase`·`status`를 두 번의 프로세스로 읽음(MDC:103-108). FT는 파일을 직접 읽음(FT:34) | 도입 | **N12** |
| STATE-044 | 결과가 묶인 해시가 지금과 같으면 유효로 보고 | 없음 | | 부분 | V1 |
| STATE-045 | 끊긴 리뷰: 새 실행 번호로 다시, 옛 결과는 적용 안 함 | 없음 | `spec:reviewing`에서 "새 리뷰 대기"와 "반영 안 한 NOT READY"를 파일 유무로만 구분(FS:62-63) | 도입 | 1차 R4 |
| STATE-046 | 진입점 `uv run --script` | 해당없음 | Node(DC:1) | 불필요 | |
| STATE-047 | 상태 명령 14개 | 부분 | 6개: register-topic, update-state, set-field, remove-topic, read, force-state(DC:363) | 부분 | 추가할 것: `status`, `record-review`, `reopen`, `drop` 정도 |
| STATE-048 | 이미 목표 상태면 변경 없이 성공 | 부분 | `update-state`·`force-state`는 같은 상태면 no-op(DC:174-177, 332). `register-topic`은 기존 토픽에 실패(DC:136-138). `set-field`는 같은 값이어도 다시 씀 | 부분 | `register-topic`을 같은 `--spec`이면 성공으로(FS Step 3 재실행 안전) |
| STATE-049 | 종료 코드 0/1/2/3 구분 | 없음 | `die()`는 항상 1(DC:120-123) — 사용법 오류·거부·미지 명령 모두 1(실행) | 도입 | 1차 S5 |
| STATE-050 | `--json` 단일 객체, `result`·`reason` | 없음 | | 도입 | 1차 S5. `status --json`과 함께 |
| STATE-051 | 쓰는 명령은 점유 확인 | 없음 | | 불필요 | |
| STATE-052 | 첫 스펙 승인 전 경로 재승인 | 해당없음 | | 불필요 | |
| STATE-053 | 긴 실행: 시작 때 번호·해시 기록, 적용 때 재확인 | 없음 | `codex exec`(ACR:126) 뒤 결과를 조건 없이 적용 | 도입 | 1차 R4. 리뷰 중 스펙을 고쳐도 감지 못 한다 |
| STATE-054 | 파일 인자 대신 `-`로 stdin | 해당없음 | CLI에 파일 인자 없음. 커밋 메시지는 HEREDOC(FI:298-306) | 불필요 | |

## 2. spec.md (32)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| SPEC-001 | 스펙 문서는 파일 하나, 해시·리뷰·승인 대상이 모두 그 파일 | 부분 | `spec.md` 하나, 경로를 상태에 기록(FS:145, 162-168; FP:82-89). 해시 없음 | 부분 | 해시는 R4. delta 형식은 1차 P7 |
| SPEC-002 | 단계 진입 때 CLI가 뼈대 생성 | 없음 | brainstorming이 계약을 받아 전체 초안 작성(FS:127, 144-145; CS:18-45) | 불필요 | |
| SPEC-003 | 이미 있는 스펙은 바꾸지 않음 | 해당없음 | spec 단계 재진입 개념이 없음 | 불필요 | N9를 도입하면 필요해진다 |
| SPEC-004 | 필수 절이 순서대로 한 번씩(결정적 검사) | 부분 | 절 구조는 계약에 있음(CS:18-45). 중복·누락 판정은 LLM 체크리스트(XSC:54-79) | 도입 | 1차 V2 |
| SPEC-005 | 개요의 키가 비어 있지 않음 | 부분 | Goals·Non-goals의 빈 절 판정도 LLM(XSC:83-91) | 도입 | V2. 빈 절·빈 Rationale 셀은 스크립트로 판정 가능 |
| SPEC-006 | 병합 절이 없으면 경로 재결정 | 해당없음 | | 불필요 | |
| SPEC-007 | 미결 항목은 `### Q-<n> <제목>` 블록 | 없음 | `## 6. Open Questions`는 자유 서식(CS:42) | 도입 | **N4**. R1(질문 채널)의 전제 |
| SPEC-008 | 미결 항목에 `상태:`(open/resolved/deferred)·`종류:` 키 줄 | 없음 | 위와 같음 | 도입 | N4. 경량판: 상태와 `결정:` 줄만 |
| SPEC-009 | `open` 항목이 있으면 리뷰를 시작하지 않음 | 없음 | 반대 방향 — 미결 결정을 Open Questions에 **적기만 하면 통과**(XSC:106-110, 118-122; CSR:59) | 도입 | N4의 핵심 |
| SPEC-010 | 승인 때는 따로 검사하지 않음(강등이 처리) | 해당없음 | STATE-030 전제 | 불필요 | |
| SPEC-011 | 답한 미결 항목은 지우지 않고 `resolved`+`결정:`(정한 사람) | 부분 | `## 4. Decisions` 표(CS:35-38)에 결정·근거는 남지만 누가 정했는지는 없음. `spec-decisions.md`는 리뷰 지적 처분 기록(CSD:22-29) | 부분 | R1 도입 시 답의 저장 위치를 spec의 Decisions 행으로(사용자 결정 표시 포함) |
| SPEC-012 | 스펙 검사(결정적, 줄 번호와 사유) | 없음 | | 도입 | V2 |
| SPEC-013 | `spec check` 명령 | 없음 | | 도입 | V2. 구현 위치는 N14의 스크립트 모듈 |
| SPEC-014 | 리뷰 시작 전에 검사, 실패면 시작하지 않음 | 없음 | FS Step 4는 전이만 한다(FS:180-187) | 도입 | V2를 FS Step 4의 `update-state reviewing` 앞에 연결 |
| SPEC-015 | 리뷰어 출력은 JSON 공통 필드 | 없음 | Markdown 보고서(CSR:19-40) | 부분 | 1차 R2 |
| SPEC-016 | 리뷰어 입력을 CLI가 조립(같은 입력이면 같은 지시문) | 없음 | Codex가 경로를 스스로 해결하고 규칙을 "관련 있으면" 읽음(XSR:52-70, 79-88) | 보류 | review-engine-select와 함께 판단 |
| SPEC-017 | 읽을 범위 규칙 | 부분 | XSR:81-88 | 불필요 | |
| SPEC-018 | 검토 항목 7개 | 부분 | 8개 항목(CSR:26-33). 빠진 것: 기존 확정 문서와의 충돌(1번), 이슈 대비 범위(7번). 6번(구현 방법 금지)은 TARGET과 반대 — Check 3이 아키텍처를 요구(XSC:93-99) | 부분 | 1번만 도입: **N22** |
| SPEC-019 | 재승인 리뷰에서 직전 승인본의 미결 항목 삭제는 fail | 없음 | 재승인 개념 없음 | 보류 | 1차 R5가 이 요구사항을 "diff 리뷰" 근거로 인용한 것은 잘못이다(C1) |
| SPEC-020 | 분할은 리뷰어의 질문으로, 해결된 결정이면 다시 묻지 않음 | 부분 | 분할 권고는 확정 **뒤** Step 7(FS:259-279). 결정을 기록하지 않아 `spec:confirmed` 재진입마다 다시 묻는다(FS:61) | 부분 | **N3** |
| SPEC-021 | 기준선 대조 | 해당없음 | | 불필요 | |
| SPEC-022 | 질문에 대한 답을 resolved 항목으로 남김 | 없음 | 질문 채널 없음(CSR:35-39) | 도입 | 1차 R1 |
| SPEC-023 | 스킬 진입: 상태별 시작 지점 | 부분 | 재개 표(FS:57-65)가 망라적이지 않다 | 도입 | **N3** |
| SPEC-024 | 작성 전 읽기: 이슈, 기존 스펙, 관련 확정 문서 | 부분 | "현재 프로젝트 상태 확인"(WB:19)뿐. `docs/specs/` 관련 문서 읽기 지시 없음 | 부분 | N22와 함께: FS Step 3에 "관련 `docs/specs/*.md` 읽기" 한 줄 |
| SPEC-025 | 미결 결정은 에이전트가 정하지 않고 open으로 적고 묻는다 | 부분 | 초안 단계는 있음(WB:72). 리뷰 반영 단계는 반대 — B2 지적은 기본 accept(RR:101-103) | 도입 | 1차 R1 |
| SPEC-026 | 새 ID는 `canon next-id` | 해당없음 | | 불필요 | 1차 V3 |
| SPEC-027 | 리뷰 요청 전 `spec check` 통과까지 고침 | 없음 | | 도입 | V2 |
| SPEC-028 | 리뷰는 CLI 명령으로 백그라운드 실행, 스킬에 `codex` 없음 | 부분 | 어댑터로 분리했으나 스킬 본문에 `codex exec` 노출(FS:207). 기본은 수동(FS:195). 120초 전경 실행(ACR:126) | 부분 | review-engine-select 범위 |
| SPEC-029 | READY WITH NOTE: 그대로 승인할지 반영 후 가벼운 재리뷰할지 사용자가 정함 | 없음 | 에이전트가 NOTE를 골라 반영하고 재리뷰 없이 확정(FS:242-255) | 도입 | 1차 S6. 확정본 ≠ 리뷰본이 된다(C3) |
| SPEC-030 | 기준선 delta 작성 | 해당없음 | | 불필요 | |
| SPEC-031 | plan·impl 단계에서 스펙을 고치는 절차(단계 유지, 재승인 후 복귀) | 없음 | "확정 스펙은 고치지 않는다"(FP:124)만 있고 절차 없음 | 부분 | **N9** |
| SPEC-032 | 스펙에 없는 동작은 스스로 정하지 않고 멈춘다 | 없음 | FI·PL·tdd-specialist에 해당 규칙 없음. PL은 "필요하면 질문"·"가정 나열"(PL:79-81) | 도입 | N9의 프롬프트 부분(비용 하) |

## 3. plan.md (43)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| PLAN-001 | 계획 문서 하나. 진행 기록은 별도 파일이라 해시에 영향 없음 | 부분 | `implementation-plan.md` 하나(CIP:8-10). 진행 기록이 같은 파일의 체크박스(CIP:136-141) | 부분 | 1차 S3 |
| PLAN-002 | 단계 진입 때 CLI가 뼈대 생성 | 없음 | planner가 전체 작성(PL:180) | 불필요 | |
| PLAN-003 | 이미 있는 계획은 바꾸지 않음 | 없음 | 수정 요청 시 planner 재호출(FP:129, 221). planner 도구는 `Write`뿐(PL:5) — 매번 전체 재작성 | 부분 | impl 중 재계획 시 완료 표시가 사라질 수 있다. S3 해법에 포함 |
| PLAN-004 | `progress.md` 뼈대(지금 작업·다음·발견·Follow-ups·재시작) | 없음 | `progress.md` 검색 0건 | 부분 | S3의 구현 형태 후보: 완료·발견을 `active/<topic>/progress.md`로 옮기면 계획 해시가 안정된다 |
| PLAN-005 | 계획의 절이 고정(결정적 검사) | 부분 | 형식은 계약(CIP:14-43), 판정은 LLM | 도입 | V2(plan lint) |
| PLAN-006 | 개요 키 줄 | 해당없음 | Overview는 자유 문단(CIP:17-18) | 불필요 | |
| PLAN-007 | 계획에도 미결 사항 절, open이면 리뷰 거부 | 없음 | 계획 계약에 미결 절 없음(CIP 전체) | 도입 | N4와 함께. planner가 정할 수 없는 결정을 둘 자리가 없다 |
| PLAN-008 | 작업 블록 ID 형식·중복 금지 | 부분 | `### [ ] Story N: <title>`, `T<n>.<m>`(CIP:25, 49). 결정적 검사 없음 | 도입 | V2 |
| PLAN-009 | 번호는 다시 매기지 않고, 실행 순서는 문서 순서 | 부분 | 첫 미완 `[ ]` Story(FI:107). 그러나 `currentStory` 포인터가 우선(FI:106)이고 stale해질 수 있다(실행: 역방향 `force-state` 뒤에도 값이 남음) | 부분 | `currentStory`를 없애고 계획에서 유도하거나, N6의 완료 기록으로 대체 |
| PLAN-010 | 작업 블록의 요구사항·변경 범위·완료 조건 | 부분 | Type·Goal·Tasks·Completion Criteria·Commit(CIP:26-35). 변경 범위·목표 매핑 없음 | 부분 | **N21** `**Files**:` 필드. 매핑은 1차 V3 |
| PLAN-011 | 깨짐 선언 | 없음 | | 불필요 | Check 3이 빌드를 깨는 중간 단계를 금지(XPC:26-30) |
| PLAN-012 | 완료는 계획 밖에 기록, 계획 파일은 바꾸지 않음 | 없음 | 반대 — Story·Task·Criterion 체크박스 3종을 계획에 기록(FI:231-262, 334-337, 339-368) | 부분 | 1차 S3. 정규화 대상이 3종이다(C3) |
| PLAN-013 | 완료된 작업 블록은 직전 승인본과 같아야 함 | 없음 | | 부분 | "직전 승인본"이 TARGET에는 없다(설계 관찰 D5) |
| PLAN-014 | 요구사항별 기대 방향(추가·유지·교체) 계산 | 없음 | 대응물은 Story Type(CIP:55-67) | 불필요 | 1차 §5 |
| PLAN-015 | 작업에 적는 기대 방향 | 없음 | | 불필요 | |
| PLAN-016 | 자동 검증 대상(ID 표기 테스트) | 없음 | 완료 조건은 자유 서술+명령 | 불필요 | |
| PLAN-017 | 수동 검증 절 | 없음 | 자동 판정이 안 되는 조건은 `evidence-not-available`로 FAIL(FI:258) | 보류 | 수동 확인 조건을 선언할 방법이 없어 "grep 가능한 조건"으로 쏠린다(추정) |
| PLAN-018 | 계획 검사(결정적) | 없음 | | 도입 | V2 |
| PLAN-019 | 매핑 누락 검사 | 부분 | LLM Check 1(XPC:14-18) | 부분 | 1차 V3 |
| PLAN-020 | 없는 ID 검사 | 없음 | | 부분 | V3 |
| PLAN-021 | 바뀐 ID는 미완료 작업에 매핑 | 없음 | | 보류 | 스펙 재승인(N9)이 생긴 뒤 |
| PLAN-022 | `plan check` 명령 | 없음 | | 도입 | V2 |
| PLAN-023 | 리뷰 시작 전: 스펙 confirmed + 계획 검사 | 없음 | FP Step 7은 전이만(FP:153-158) | 도입 | V2+S1 |
| PLAN-024 | 계획 상태 기록에 스펙 승인 해시를 남김 | 없음 | | 도입 | 1차 S1 |
| PLAN-025 | 스펙 승인 해시가 달라지면 계획 강등 | 없음 | | 도입 | S1. 의미가 생기려면 N9가 먼저 |
| PLAN-026 | 리뷰어 출력 JSON | 없음 | CPR:34-56 | 부분 | 1차 R2 |
| PLAN-027 | 리뷰어 입력 조립(계획·승인된 스펙·완료 작업) | 부분 | 계획·스펙·규칙을 읽음(XPR:79-85). 스펙 경로는 **항상 `current_topic`**에서(XPR:62-69) | 도입 | **N10** 다른 토픽의 스펙으로 리뷰할 수 있다 |
| PLAN-028 | 재승인 리뷰 입력에 직전 승인본과의 diff, "diff와 영향만" | 없음 | | 부분 | 1차 R5. 적용 범위가 다르다(C1) |
| PLAN-029 | 읽을 범위 | 부분 | XPR:79-85 | 불필요 | |
| PLAN-030 | 검토 항목 9개 | 부분 | 8개(CPR:42-49). 빠진 것: 6 deferred 가정의 선행 검증 작업, 7 검증 타당성, 8 변경 범위, 9 얇은 끝-끝 경로 | 부분 | 6번은 N4와 함께, 9번은 NOTE 수준으로. 닫힌 차단 기준은 1차 R6 |
| PLAN-031 | 암묵 작업 | 해당없음 | | 불필요 | |
| PLAN-032 | `route light` 옵션 | 해당없음 | | 불필요 | |
| PLAN-033 | 암묵 작업은 커밋 하나 | 해당없음 | | 불필요 | |
| PLAN-034 | 계획 없는 경로의 커밋 단위 리뷰 거부 | 해당없음 | | 불필요 | |
| PLAN-035 | light→plan 전환 | 해당없음 | | 불필요 | |
| PLAN-036 | 스킬 진입: 상태별 시작 지점 | 부분 | 재진입 표가 있으나(FP:201-223) Step 1·2를 통과할 수 없어 도달 불가(FP:42, 45-46, 59) | 도입 | **N2** |
| PLAN-037 | 작성 전 읽기 | 부분 | 스펙·코드베이스(PL:69-88) | 불필요 | |
| PLAN-038 | 작업을 쓰는 규칙(1작업=1커밋, 번호 유지, 완료 블록 불변) | 부분 | 1 Story=1 커밋(CIP:171). 나머지 없음 | 부분 | S3 해법에 "완료 Story 불변" 한 줄 |
| PLAN-039 | 미결 결정은 사용자에게 | 없음 | PL:79 "Ask clarifying questions when needed" — hedge 문구이고, 계획에 적을 자리도 없음 | 도입 | N4 |
| PLAN-040 | 리뷰 요청 전 `plan check` | 없음 | | 도입 | V2 |
| PLAN-041 | 리뷰 → `reviewed` → 사용자 승인, NOTE는 사용자가 결정 | 부분 | 순서가 반대(FP:126-129 승인 → 리뷰 → Codex 확정). auto 모드에서 NOTE는 Codex 확정 **뒤** 에이전트가 반영(FP:187) | 부분 | C6 |
| PLAN-042 | 계획 중 스펙을 고쳐야 하면 스펙 절차로 | 없음 | FP:124 | 부분 | N9 |
| PLAN-043 | impl 중 계획 수정: 멈추고 재승인 후 복귀 | 없음 | impl → plan 전이 없음(DC:21). 배치 중 계획이 바뀌면 "계획 파일을 따르고 경고"(FI:403) | 부분 | N9 |

## 4. impl.md (54)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| IMPL-001 | `task start/check/commit`, `fix`, `batch` 명령 | 없음 | 전부 FI 본문의 지시. CLI 호출은 `update-state`·`set-field`뿐(FI:53-54, 92, 378-386) | 불필요 | 1차 §5(커밋을 CLI가 만드는 구조) |
| IMPL-002 | `impl` 필드: 완료 기록, 진행 중 작업, 수정 커밋, 모은 NOTE | 부분 | `currentStory` 하나(DC:152) | 부분 | N6: Story→커밋 SHA 기록 |
| IMPL-003 | 작업 기록 파일 `checks/task-N.json` | 없음 | | 보류 | V1 이후 |
| IMPL-004 | `status`에 작업 목록·다음 작업·배치 | 없음 | | 부분 | N12 `status`에 `next_story`, `batch` 포함 |
| IMPL-005 | 시작 조건: 문서 confirmed, 다음 작업, 진행 중 없음, 작업 트리 깨끗 | 부분 | `phase:status`만(FI:88-96). 명시 인자는 순서·완료 여부 무시(FI:105). 작업 트리 검사 없음 | 도입 | **N7** |
| IMPL-006 | 시작 재실행 규칙 | 없음 | | 불필요 | |
| IMPL-007 | 시작 실행(기준 테스트 결과) 기록 | 없음 | RED 확인은 tdd-specialist 내부 절차 | 불필요 | 1차 §5 |
| IMPL-008 | 환경 확인용 전체 테스트 | 없음 | | 불필요 | |
| IMPL-009 | 확인 조건: 스테이징됨, 작업 트리=인덱스 | 없음 | | 부분 | N5 |
| IMPL-010 | 확인 결과를 스테이징 트리 해시에 묶음 | 없음 | 테스트 뒤에 코드가 바뀌는데(FI:211-221) 재실행을 금지하고 Step 5 결과를 인용(FI:256) | 도입 | **N5** |
| IMPL-011 | 끝 실행 대상 | 없음 | | 불필요 | |
| IMPL-012 | 변경 전 실행(파일 바꿔 끼우기) | 없음 | | 불필요 | 1차 §5 |
| IMPL-013 | 환경 확인 | 없음 | | 불필요 | |
| IMPL-014 | 중단된 변경 전 실행 복원 | 해당없음 | | 불필요 | |
| IMPL-015 | 기대 방향별 대조 | 없음 | 대응물: "구현 전 테스트 실패 확인" 체크 항목(`agents/tdd-specialist.md:111`) | 불필요 | 설계 관찰 D6 |
| IMPL-016 | 요구사항 없는 작업·baseline | 해당없음 | | 불필요 | |
| IMPL-017 | 깨짐 구간 대조 | 없음 | | 불필요 | |
| IMPL-018 | 커밋 메시지 초안 | 있음 | 방식은 다름 — 계획의 `**Commit**` 필드(CIP:143-159, FI:280-283) | 불필요 | |
| IMPL-019 | 커밋 조건: 같은 트리의 확인+리뷰 | 없음 | 판정과 커밋 사이에 트리 결합 없음(FI:229-306) | 부분 | N5 |
| IMPL-020 | 커밋 메시지 형식, `Task:`·`Refs:` 트레일러 | 부분 | 제목·본문은 계획에서(FI:298-306). 트레일러 없음 | 부분 | `Refs:`만 1차 P4와 함께. `Task:` 트레일러는 메시지 정책(워크플로우 노출 금지)과 충돌 소지 |
| IMPL-021 | 커밋과 완료 기록을 한 명령에서, 중단 시 복구 | 없음 | 커밋(FI:298-306) → Story 체크(FI:334-337) → `currentStory`(FI:375-386)가 별개 단계, SHA 미기록 | 도입 | **N6** |
| IMPL-022 | 완료 기록은 지우지 않음 | 없음 | 체크박스는 누구나 수정, planner는 전체 재작성(PL:5) | 부분 | N6 |
| IMPL-023 | 진행 중 작업과 계획 수정의 관계 | 없음 | | 보류 | N9 이후 |
| IMPL-024 | 진행 중 작업이 있으면 기준 브랜치 반영 거부 | 없음 | | 불필요 | |
| IMPL-025 | 계획 없는 경로의 작업 1 | 해당없음 | | 불필요 | |
| IMPL-026 | 커밋 단위 리뷰는 통과한 확인 뒤에만 | 부분 | 순서가 반대: 리뷰(FI:211) → 완료 조건 확인(FI:229) | 보류 | N5를 넣으면 실질 문제는 줄어든다 |
| IMPL-027 | 리뷰어 입력: 작업 블록, diff, 매핑 요구사항, 범위 밖 파일, 메시지 초안 | 부분 | "Story 코드를 리뷰"(FI:213-215)뿐. code-reviewer는 `git diff`로 "최근 변경"을 봄(`agents/code-reviewer.md:28`) | 도입 | **N8** |
| IMPL-028 | 읽을 범위 | 부분 | 위와 같음 | 불필요 | |
| IMPL-029 | 검토 항목 7개 | 부분 | 7번(커밋 메시지 노출)은 있음(`agents/code-reviewer.md:82-105`). 1 완료 조건, 3 테스트 실효, 4 범위 밖 파일, 5 스펙에 없는 동작, 6 작업 경계는 없음(검색 0건) | 부분 | N8 |
| IMPL-030 | 리뷰어 출력 JSON | 없음 | | 불필요 | Story 단위에는 과함 |
| IMPL-031 | 되돌아감에 번호, 수정 커밋 전에는 verify로 못 감 | 없음 | STATE-020과 같음 | 부분 | N1 |
| IMPL-032 | `fix check` | 없음 | 리뷰 수정 뒤 검사는 `/flow-verify`가 담당(FR:235-237) | 불필요 | |
| IMPL-033 | 수정 커밋은 별도 커밋 | 있음 | FR:116-127, `rules/git-workflow.md` Review-fix Commit | 불필요 | |
| IMPL-034 | 수정 커밋에는 커밋 단위 리뷰 없음(verify 리뷰가 전체를 봄) | 부분 | "수정 후 재리뷰"(FR:116)가 범위·횟수 미정 | 부분 | 1차 R9 |
| IMPL-035 | 배치 시작 조건·설정 | 있음 | `--all` 또는 `config.dev_impl.batch_mode`(FI:41-47) | 불필요 | |
| IMPL-036 | 배치 기록: 상태·세션·시작·사유·이력 | 부분 | config 네임스페이스의 플래그 2개(FI:53-54) | 부분 | **N16** |
| IMPL-037 | `batch stop --reason` | 부분 | 멈춤 사유는 세션 메모리의 `batch_failed`(FI:208, 226, 269)이고, 브리핑 **전에** 플래그를 초기화(FI:415-422) | 부분 | N16: 사유를 남긴다 |
| IMPL-038 | 사용자가 멈춘 뒤에는 설정만으로 배치 시작 안 함 | 없음 | | 불필요 | |
| IMPL-039 | CLI가 기록하는 멈춤(문서 강등, 리뷰 질문 등) | 없음 | | 보류 | S1 이후 |
| IMPL-040 | 에이전트가 멈추는 경우를 닫힌 목록으로 | 부분 | 실패 조건 6개(FI:326-332). "스펙·계획을 고쳐야 함", "스펙에 없는 동작"은 없음 | 부분 | N9. Key Principles의 "5 failure conditions"(FI:454)는 6개와 불일치(N13) |
| IMPL-041 | 배치 중 NOT READY는 고쳐서 다시 | 있음 | "자동으로 풀 수 없는 차단 이슈만 실패"(FI:225-227) | 불필요 | |
| IMPL-042 | 배치 끝에 기준 브랜치 반영 | 없음 | | 보류 | |
| IMPL-043 | 배치 보고 | 있음 | FI:432-442 | 불필요 | 모은 NOTE는 N17 |
| IMPL-044 | 끊긴 배치 감지 후 사용자에게 묻기 | 있음 | FI:56-75 | 불필요 | 명시 Story 인자면 감지를 건너뜀(FI:57). Stop 훅 연동은 1차 G5 |
| IMPL-045 | 배치 설정 값 검증 | 있음 | 문자열 `true` 정확 일치(FI:47, 62, 75) | 불필요 | |
| IMPL-046 | 재진입 뒤 `Task:` 트레일러로 완료 복원 | 없음 | | 부분 | N6: 계획의 Commit 제목과 `git log` 대조로 복원 |
| IMPL-047 | 스킬 진입 순서(끊긴 배치 → 문서 미확정 → 되돌아감 → 진행 중 → 반영 → 다음) | 부분 | 끊긴 배치 → 게이트 → Story 선택(FI:41-107) | 부분 | N1·N9가 생기면 표에 행 추가 |
| IMPL-048 | 작업 전 읽기: 작업 블록·요구사항·진행 기록·관련 코드 | 부분 | 본체는 Story를 읽음(FI:109-115). 에이전트에 무엇을 넘길지는 `prompt` 타입만 명시(FI:193), tdd·refactor는 없음(FI:184-199) | 도입 | N8 |
| IMPL-049 | 구현 규칙: 블록이 끝내는 것만, 스펙에 없는 동작 금지, 커밋은 CLI로 | 부분 | 커밋 메시지는 계획에서(FI:464). 나머지 없음 | 도입 | N9의 프롬프트 부분 |
| IMPL-050 | 확인 → 리뷰 순서, 리뷰 중 스테이징 내용 고정 | 없음 | | 부분 | N5 |
| IMPL-051 | READY WITH NOTE는 고치지 않고 커밋, NOTE를 모아 verify에서 사용자가 결정 | 없음 | Story 리뷰의 비차단 지적은 어디에도 남지 않음(FI:211-227) | 부분 | **N17** |
| IMPL-052 | 배치가 아니면 커밋 하나 뒤 멈춤 | 있음 | FI:444. 단 커밋 전 y/n(FI:309-322), 착수 전 승인(FI:154)은 TARGET의 추가 정책 | 불필요 | |
| IMPL-053 | 되돌아간 뒤 수정 절차 | 없음 | | 부분 | N1 |
| IMPL-054 | plan 경로의 ADR 고르기 | 없음 | | 보류 | 1차 P3 |

## 5. 1차 분석에 없던 발견

각 항목은 직접 읽거나 실행해 확인했다. 추정은 따로 표시했다.

### N1. `/flow-review`는 한 번 시작하면 다시 들어갈 수 없고, 중단된 리뷰가 그대로 통과한다

- 근거: 게이트는 `impl:in-progress`만 허용하고 "경고 후 계속하지 말고 멈춘다"(FR:32-34). 전이 `review:in-progress`는 리뷰어를 부르기 **전** Step 3에서 한다(FR:57-62). 전이표는 `review:in-progress → impl:in-progress`를 허용(DC:22)하지만 호출하는 스킬이 없다. `/flow-docs`는 `review:in-progress`면 진입하고(FD:55-59) `review-report-*.md`의 존재를 보지 않는다(FD에 `review-report` 검색 0건).
- 결과: Step 3 직후 세션이 끊기면 리뷰 없이 `/flow-docs`로 갈 수 있다. 리뷰 수정이 커서 Story를 더 해야 해도 `/flow-impl` 게이트(FI:90-94)에 막힌다. 탈출구는 `force-state`뿐이다.
- 제안:
  1. FR Step 1을 상태 표로 바꾼다: `impl:in-progress` → 첫 실행, `review:in-progress` → 재진입(보고서가 있으면 그 뒤 커밋만 재리뷰, 없으면 처음부터).
  2. FD Step 1에 "가장 늦은 `review-report-*.md`가 없으면 정지" 조건을 넣는다.
  3. FI 게이트 표에 `review:in-progress` 행을 추가한다: AskUserQuestion으로 "구현으로 되돌아가기"를 확인한 뒤 `update-state --phase=impl --status=in-progress`. 사유는 N9의 `--reason`으로 남긴다.

### N2. `/flow-plan`의 재진입 경로(Step 8)에 도달할 수 없다

- 근거: 인자가 있으면 `docs/_local/backlog/<topic>/`이 있어야 하고(FP:42), 없으면 backlog만 훑는다(FP:45-46). Step 2는 `spec:confirmed`가 아니면 멈춘다(FP:59). 그런데 Step 3은 "active에 이미 있으면 이동 생략(재진입)"(FP:81), Step 8은 `plan:ready`·`plan:reviewing`·`plan:confirmed` 재진입 표(FP:218-223)를 둔다. 첫 실행 뒤에는 폴더가 active로 옮겨지고 상태가 `plan:*`이므로 Step 1·2에서 반드시 멈춘다.
- 결과: 수동 모드에서 plan-review가 NOT READY를 내면(Codex가 `plan:ready`로 되돌림, XPR:130) 계획을 고치는 정식 경로가 없다. 지금은 모델이 지시를 느슨하게 해석해서 동작한다(추정).
- 제안: FP Step 1~2를 하나의 망라 상태 표로 합친다(`component-boundaries.md`의 Flow Gate Pattern). 행: 미등록/`spec:*` 미확정 → 정지, `spec:confirmed`+backlog → 첫 실행, `plan:ready|reviewing|confirmed`+active → Step 8, 그 외 → 정지. backlog 존재 검사는 첫 실행 행에만 둔다.

### N3. `/flow-spec` 재개 표가 망라적이지 않고, 분할 결정을 기록하지 않는다

- 근거: 재개 표(FS:59-65)에 없는 상태 — `spec:reviewing`인데 최신 리뷰가 READY/READY WITH NOTE(수동 모드에서 가장 흔한 재진입), `phase`가 `spec`이 아닌 등록 토픽에 인자로 진입, `spec:drafting`인데 파일 없음. `spec:confirmed`는 매번 Step 7로 가서 분할을 다시 묻는다(FS:61, 259-279). 분할 검사는 리뷰 루프가 끝난 **뒤**에 한다.
- 결과: 여러 회차 리뷰를 통과한 스펙을 그 뒤에 쪼개면 리뷰 비용이 버려진다. 재진입마다 같은 질문이 반복된다.
- 제안:
  1. 표에 세 행을 추가한다(READY → Step 5, `phase≠spec` → 안내 후 정지, 파일 없음 → Step 3).
  2. 분할 결정을 스펙 `## 4. Decisions`에 한 행으로 남기고(SOURCE REQ-SPEC-020의 "해결된 결정이면 다시 묻지 않음"), Step 7은 그 행이 있으면 건너뛴다.
  3. 분할 검사를 Step 3 직후(리뷰 요청 전)로 옮긴다. 계약의 Mergeable Unit Check는 이미 "스펙을 쓰는 동안" 확인하라고 한다(CS:60).

### N4. Open Questions가 "정하지 않은 결정"의 합법적 통로다

- 근거: 계약의 `## 6. Open Questions`는 자유 서식(CS:42). 체크리스트는 미결 결정이 그 절에 **적혀 있으면 통과**시킨다(XSC:106-110, 118-122, B2 정의 CSR:59). 미결 항목이 남은 채 확정·계획으로 가는 것을 막는 게이트가 없다. planner는 "필요하면 질문", "가정을 나열"(PL:79-81)이고 계획 계약에는 미결 절이 없다(CIP).
- 결과: 스펙 단계에서 미룬 결정을 planner나 구현 에이전트가 조용히 정한다. 1차 분석의 R1(질문 채널)은 리뷰어가 낸 질문만 다루므로, 작성자가 스스로 적어 둔 미결 항목은 그대로 샌다. SOURCE는 `open`이면 리뷰를 시작하지 않고(REQ-SPEC-009), `deferred`는 사유·결정 단계·검증 방법·실패 시 처리를 요구하며(REQ-SPEC-025), 계획 리뷰가 "deferred 가정마다 선행 검증 작업"을 본다(REQ-PLAN-030 6번).
- 제안:
  1. `contracts/spec.md`의 Open Questions 항목 형식을 `- Q<n> [open|resolved|deferred]: <질문>` + 들여쓴 `결정:`/`사유:`/`검증:` 줄로 정한다. 기존 스펙은 "상태 표시 없음 = open으로 보지 않음"으로 하위 호환한다(XSC의 Legacy Heading Aliases 방식).
  2. V2의 `spec-check`가 `open` 항목이 있으면 리뷰 시작을 거부하고, FS가 AskUserQuestion으로 답(resolved)이나 미루기(deferred)를 받는다.
  3. `contracts/implementation-plan.md`에 선택 절 `## Open Questions`(같은 형식)를 두고, PL:79를 "스펙에 없는 결정은 정하지 않는다. 계획의 Open Questions에 `open`으로 적고 호출자에게 보고한다"로 바꾼다. FP Step 5가 그 목록을 사용자에게 묻는다.
  4. `plan-review` 체크리스트에 "스펙의 deferred 항목마다 그것을 검증하는 Story가 그 항목에 기대는 Story보다 앞에 있다"를 추가한다.

### N5. Story의 테스트 증거가 커밋되는 트리와 다르다

- 근거: Step 5에서 테스트를 돌린다(FI:184-190). Step 6에서 code-reviewer 피드백을 "즉시 수정"하고(FI:213-215) `tdd` 타입은 `simplify`가 코드를 다시 고친다(FI:217-220). Step 7은 빌드·테스트를 **재실행하지 않고** Step 5 보고의 마지막 결과 줄을 인용한다(FI:256). Step 8이 그 상태를 커밋한다(FI:298-306).
- 결과: 리뷰 수정과 simplify 뒤의 코드는 테스트되지 않은 채 커밋될 수 있다. `/flow-verify`가 나중에 잡지만 이 저장소처럼 `package.json`이 없으면 관문이 비어 있다(1차 V1).
- 제안: FI에 Step 6.5를 넣는다. "Step 5의 마지막 테스트 실행 뒤 파일이 하나라도 바뀌었으면(`git status --porcelain`이 그 시점과 다르면) Step 5가 쓴 테스트 명령을 한 번 다시 실행하고, Step 7은 그 결과를 인용한다." FI:256의 "재실행하지 않는다"는 "Step 6.5 뒤에는 재실행하지 않는다"로 고친다. SOURCE의 트리 해시 결합(REQ-IMPL-010·019)을 프롬프트 수준으로 줄인 것이다.

### N6. Story 완료 기록이 커밋과 원자적이지 않고 커밋 SHA가 없다

- 근거: 커밋(FI:298-306), Story 체크박스(FI:334-337), Task 체크박스 동기화와 질문(FI:339-373), `currentStory` 갱신(FI:375-386)이 차례로 일어난다. 커밋 뒤 Step 9 전에 끊기면 다음 호출은 `currentStory`(여전히 그 Story, FI:106)나 첫 `[ ]` Story(FI:107)를 골라 **이미 커밋한 Story를 다시 실행**한다. 어느 Story가 어느 커밋인지 기록이 없다. `currentStory`는 역방향 `force-state` 뒤에도 남는다(실행).
- 제안:
  1. FI Step 2 앞에 복구 검사를 둔다: 선택한 Story의 `**Commit**` 제목이 `git log --format=%s <base>..HEAD`에 정확히 있으면 "커밋됨"으로 보고 Step 9로 건너뛴다(SOURCE REQ-IMPL-021의 복구, REQ-IMPL-046의 복원에 해당).
  2. `dev-context.js`에 `record-story --topic --story=<N> --commit=<sha>`를 추가해 `storyCommits`에 남긴다. `/flow-pr`의 PR 본문과 `/flow-review`의 범위 계산이 이를 쓸 수 있다.
  3. `currentStory`는 "다음 Story"의 캐시일 뿐이므로 `force-state`와 N9의 `reopen`이 `null`로 지운다.

### N7. Story 시작 때 작업 트리를 보지 않고, 명시 인자가 순서와 완료 여부를 무시한다

- 근거: 게이트는 `phase:status`뿐(FI:88-96). `/flow-impl S2`는 그 Story를 그대로 실행한다(FI:105) — 앞 Story가 미완이어도, S2가 이미 `[x]`여도. 스테이징 대상은 "Step 5/6 에이전트가 보고한 파일 목록"(FI:291-292)이고, 커밋을 `skip`하면 변경이 남은 채 다음 Story로 간다(FI:322).
- 제안: FI Step 1에 두 검사를 추가한다. (a) `git status --porcelain`에 `docs/_local/` 밖의 변경이 있으면 목록을 보이고 AskUserQuestion(계속/정지). (b) 명시 Story가 `[x]`이면 정지, 앞에 `[ ]` Story가 있으면 경고 후 확인. SOURCE REQ-IMPL-005의 경량판이다.

### N8. 구현·리뷰 에이전트에 넘기는 입력이 정해져 있지 않다

- 근거: `prompt` 타입만 넘길 항목을 적는다(FI:193). `tdd`·`refactor`는 사이클 이름만 있고(FI:184-199), code-reviewer는 "Story 코드를 리뷰"(FI:213-215)뿐이다. code-reviewer는 `git diff`의 "최근 변경"을 본다(`agents/code-reviewer.md:28`) — 이전 Story에서 `skip`한 변경이 섞일 수 있다(N7). 검토 항목에 완료 조건 충족, 테스트의 실효, 범위 밖 파일, 스펙에 없는 동작이 없다.
- 제안: FI Step 5·6의 위임 프롬프트에 고정 입력 블록을 둔다 — `Language:` 줄 다음에 Story 블록 전문, 계획 경로, 스펙 경로, 이 Story의 변경 파일 목록. code-reviewer 위임에는 Story 한정 점검 4개를 덧붙인다: (1) 완료 조건이 이 변경으로 충족되는가, (2) 새 테스트가 요구 동작을 실제로 확인하는가(항상 통과하는 단언이 아닌가), (3) Story와 무관한 파일 변경이 있는가, (4) 스펙에 없는 동작을 정해 넣었는가 — 4번은 수정하지 말고 질문으로 보고. SOURCE REQ-IMPL-027·029의 프롬프트판이다.

### N9. 확정 뒤 스펙·계획을 고치는 정식 경로가 없다

- 근거: "확정 스펙은 고치지 않는다"(FP:124). 정상 전이표에 `plan:*`/`impl:*` → `spec:*`, `impl:*` → `plan:*`가 없다(DC:14-25). 배치 중 계획이 바뀌면 "계획 파일을 따르고 경고를 남긴다"(FI:403)뿐이다. 구현 중 스펙에 없는 동작을 만났을 때의 규칙이 FI·PL·tdd-specialist에 없다.
- 결과: 실제로는 (a) 에이전트가 스스로 정하거나 (b) 사람이 `docs/_local/active/<topic>/spec.md`를 직접 고친다. 둘 다 리뷰를 거치지 않는다. 1차 S1(해시 강등)을 넣으면 (b)는 감지되지만, 감지 뒤 **돌아갈 길**이 없어서 `/flow-impl`이 막히기만 한다.
- 제안:
  1. `dev-context.js reopen --topic --to=spec|plan --reason=<text>`: `plan:*`·`impl:in-progress`에서 `spec:drafting`으로, `impl:in-progress`에서 `plan:ready`로. 사유와 시각을 토픽의 `history`에 덧붙인다(1차 S4의 이력과 같은 저장소). `currentStory`는 유지한다(완료 기록은 지우지 않는다 — REQ-IMPL-022).
  2. FS·FP의 상태 표가 active 폴더의 스펙/계획으로 재진입하는 행을 갖는다(N2·N3과 같은 수정).
  3. FI·PL·tdd-specialist에 한 문장씩: "스펙에 없는 동작을 정해야 하면 구현하지 않고 멈춘다. 무엇이 정해지지 않았는지 보고한다." FI의 배치 실패 조건에 7번째로 추가한다.
  4. S1은 이 경로가 생긴 **뒤에** 켠다(설계 관찰 D3).

### N10. plan-review가 다른 토픽의 스펙으로 리뷰할 수 있다

- 근거: 계획 경로는 명시 인자를 우선하고 `current_topic`의 값과 다르면 사용자에게 확인한다(XPR:40-60). 그런데 스펙 경로는 "항상" `--topic=<current_topic>`에서 읽고 "계획 경로에서 추론하지 말라"고 한다(XPR:62-69, CPR:26-30). 사용자가 다른 토픽의 계획을 확인해 주면 계획 B를 스펙 A에 대조한다. 이어지는 `update-state --topic=<name>`의 `<name>`도 정해져 있지 않다(XPR:129-130).
- 제안: 토픽을 계획 경로에서 정한다(`docs/_local/active/<topic>/implementation-plan.md`의 `<topic>`이 `^[a-zA-Z0-9_-]+$`이고 등록된 토픽일 때). 스펙·상태 갱신은 그 토픽으로 한다. 어댑터가 `--topic`을 프롬프트에 명시한다(ACR:141). `current_topic` 의존을 없애면 C5의 hub 병렬 문제도 줄어든다.

### N11. 상태 CLI의 방어 결함(실행으로 확인)

| # | 현상 | 근거 | 제안 |
|---|---|---|---|
| a | `read --topic=t1 --field=constructor`가 `function Object() { [native code] }`를 출력하고 0으로 끝남 | DC:305 — 토픽 필드 읽기에 `hasOwn` 가드 없음. 저장소 규칙(`rules/security.md` CLI Dynamic Key Access)이 요구하는 읽기 방어가 config 경로(DC:286-289)에만 있다 | `Object.hasOwn(t, field)` 가드 |
| b | `read --topic=__proto__ --field=phase`가 빈 출력+0 | DC:302-303 — `ctx.topics['__proto__']`가 truthy | `Object.hasOwn(ctx.topics, topic)`으로 존재 판정(모든 서브커맨드) |
| c | `register-topic --topic='bad name/../x'` 성공 | DC:129-138 — 이름 검증 없음. 스킬 쪽에만 정규식(FP:41, FDN:38) | CLI에서 `^[a-zA-Z0-9_-]+$` 강제 |
| d | `set-field --topic --field=createdAt`·`spec=../../etc/passwd` 성공 | DC:230-237 — 토픽 필드 화이트리스트 없음 | 허용 필드 목록(`spec`, `specReview`, `plan`, `planReview`, `currentStory`)과 경로 값 검증(`validate-path.js` 재사용) |
| e | 역방향 `force-state` 뒤 `currentStory`·`plan`이 그대로 | DC:355-358 | 되돌아간 단계 이후의 필드를 비우거나 경고 출력 |
| f | 잘린 JSON·빈 파일에서 스택 트레이스 | DC:71 | STATE-007 |

a~d는 한 커밋으로 고칠 수 있고 `dev-context.test.js`에 케이스를 더하면 된다.

### N12. 게이트의 "쌍 읽기"가 원자적이지 않고 프로세스를 여러 번 띄운다

- 근거: 게이트 패턴은 `phase`와 `status`를 두 번의 `node` 실행으로 읽는다(MDC:103-108). FI Step 1은 config·current_topic·phase·status·plan·currentStory로 최대 8번 실행한다(FI:45-103). 그 사이 Codex(XPR:129-130)나 다른 세션이 전이하면 섞인 쌍을 읽는다. FT는 CLI를 거치지 않고 파일을 직접 읽는다(FT:34) — "파일을 직접 읽지 말라"(MDC:21)와 어긋난다.
- 제안: `dev-context.js status [--topic] [--json]`을 추가한다. 한 번의 읽기로 `topic`, `state`(`phase:status`), 경로들, `next_story`, 배치 플래그, 미커밋 파일 수를 낸다. 스킬의 게이트는 `status` 한 번으로 바꾸고 FT도 이를 쓴다. SOURCE REQ-STATE-043·050과 1차 S5를 한 명령으로 묶는다.

### N13. 상태 문서가 구현에서 표류했다

| 위치 | 내용 | 실제 |
|---|---|---|
| MDC:160-165 | `/flow-done` 게이트가 `review:in-progress` | `pr:created`(FDN:40-47) |
| MDC:169-180 | 전이표가 `review:in-progress`에서 끝남 | `docs:generated`, `pr:created`와 역방향 3개가 더 있음(DC:22-24) |
| MDC:114-165 | `/flow-docs`, `/flow-pr` 호출 표 없음 | 두 스킬 모두 `update-state` 호출(FD:244, `flow-pr/SKILL.md:155, 209, 232`) |
| FI:454 | "5 failure conditions" | 6개(FI:326-332) |
| PL:32, 59, 65, 110, 180 외 에이전트 6개 | `/dev:plan`, `/dev:impl` | 현재 이름은 `/flow-*` |
| FS:289 | "`specReview`는 Codex 소유, `/flow-spec`은 쓰지 않는다" | `/flow-plan`이 쓴다(FP:91-93) |

제안: MDC의 전이표를 `VALID_TRANSITIONS`에서 생성하거나, `dev-context.test.js`에 "MDC 표의 행 집합 = `VALID_TRANSITIONS`" 테스트를 둔다. `/dev:` 잔존은 `i18n-check.js`와 같은 정적 검사 한 줄(`grep -rnE '/dev:(plan|impl|review|spec)' src/.claude`)로 CI(1차 P2)에 넣는다.

### N14. 핵심 판정 로직이 Markdown 안의 한 줄짜리 `node -e`에 들어 있다

- 근거: 리뷰 반영의 상태 명령은 3,967자 한 줄 스크립트다(RR:22). 줄 수 세기 스니펫(FS:150)과 Anchor 검사(`.codex/skills/spec-review/references/rules-and-inputs.md`의 `node -e` 1개)도 같은 방식이다. `.harness/scripts/`에 대응 파일과 테스트가 없다(`ls` 확인).
- 결과: 조기 경보·Round 완결성·재제기 판정이라는 수렴 장치의 핵심이 단위 테스트 없이 프롬프트 파일에 들어 있다. 세 곳이 같은 파싱 규칙(CSD:74-100)을 따로 구현한다.
- 제안: `.harness/scripts/spec-decisions.js`(`state`, `anchor-check`, `count-lines` 서브커맨드)와 `spec-decisions.test.js`로 옮긴다. RR·FS·rules-and-inputs는 호출 한 줄만 남긴다. 같은 모듈에 V2의 `check`(필수 절, 빈 절, Open Questions 상태)를 넣으면 SPEC-012~014가 함께 해결된다.

### N15. 어댑터의 `codex exec` 호출 예시가 둘이고 서로 다르다

- 근거: Invocation Pattern은 `-s workspace-write`와 120초 타임아웃을 쓴다(ACR:124-129, 139-144). Parsing the Decision의 예시는 샌드박스 플래그도 타임아웃도 없이 다시 `codex exec`를 부른다(ACR:203). FP는 프롬프트를 "plan-review 스킬을 실행해줘"라고 적지만(FP:181) 어댑터는 경로를 넣는다(ACR:141).
- 결과: 문자 그대로 따르면 리뷰를 두 번 실행하거나 플래그 없는 쪽을 실행한다.
- 제안: 실행 블록을 하나로 합친다(before 목록 → 타임아웃 포함 실행 → after 비교 → Decision). FP:181의 문구를 어댑터와 맞춘다. review-engine-select가 이 파일을 고칠 때 함께 처리한다.

### N16. 배치 실행 상태가 config에 있고 멈춘 사유가 남지 않는다

- 근거: `config.dev_impl.currentBatchRunning`·`currentBatchTopic`(FI:53-54)은 설정이 아니라 실행 상태다. 초기화 값 `currentBatchTopic=false`는 불리언으로 저장된다(DC:49-50, FI:69-70). 멈춘 사유(`batch_failed`)는 세션 메모리에만 있고, 터미널 브리핑 **직전에** 플래그를 지운다(FI:415-422).
- 결과: 브리핑 출력 전에 끊기면 "왜 멈췄는지"가 사라진다. Stop 훅(1차 G5)이나 SessionStart(1차 G3)가 읽을 사유가 없다.
- 제안: 토픽 필드 `batch`(`running`, `startedAt`, `stopReason`)로 옮긴다. `batch_failed`를 설정하는 다섯 지점에서 `set-field`로 사유를 먼저 쓰고, Step 11은 `running=false`만 바꾼다. N11-d의 화이트리스트에 `batch`를 넣는다.

### N17. Story 단위 리뷰의 비차단 지적이 사라진다

- 근거: Step 6의 결과는 "즉시 수정" 아니면 배치 실패 둘뿐이다(FI:211-227). 고치지 않은 지적을 적어 두는 곳이 없다. 최종 `review-report`는 `/flow-review`의 리뷰어 출력만 담는다(FR:224-229).
- 제안: Step 6이 고치지 않은 지적을 `docs/_local/active/<topic>/story-notes.md`에 `## Story N` 아래로 덧붙이고, FR Step 5가 그 파일을 code-reviewer에 넘긴다. SOURCE의 "모은 NOTE"(REQ-IMPL-051)에 해당한다. `/flow-done`의 아카이브 목록(FDN:61-67)에 한 줄 추가한다.

### N18. 토픽을 버리는 절차가 없고, `/flow-done`은 병합을 확인하지 않는다

- 근거: `remove-topic`은 `/flow-done`(FDN:74)과 worktree teardown(FW:178-179)만 호출한다. 중간에 접은 토픽은 상태와 `backlog/`·`active/` 폴더가 남는다. `/flow-done`은 `pr:created`만 보고(FDN:47) 아카이브하므로, PR 리뷰에서 수정이 필요해지면 토픽 맥락이 이미 없다.
- 제안: (a) `/flow-topic drop <name>`: AskUserQuestion으로 사유를 받고 폴더를 `docs/_local/done/<topic>-dropped-<ts>/`로 옮긴 뒤 `drop-reason.md`를 쓰고 `remove-topic`. (b) FDN Step 2에 `gh pr view --json state`를 추가해 `MERGED`가 아니면 경고와 확인을 거친다. 1차 P4(병합 확인 뒤 이슈 닫기)와 같은 지점이다.

### N19. hub와 worktree에 상태 사본이 둘 생긴다

- 근거: 프로비저닝이 `dev-context.json` **전체**(모든 토픽+config)를 worktree로 복사한다(PROV:132-135). hub 사본은 프로비저닝 시점 상태로 남고 teardown에서야 지운다(FW:173-180). "plan 이후는 worktree에서만"은 문서 규칙뿐이다(FW:198).
- 결과: hub의 `/flow-topic`은 stale한 단계를 보이고, hub에서 `/flow-impl`을 실수로 돌리면 옛 상태로 진행한다. worktree 사본에는 다른 토픽들도 들어 있어 `remove-topic` 뒤 `current_topic`이 무관한 토픽으로 넘어간다(DC:251-254).
- 제안: 프로비저닝 때 (a) worktree 사본에서 다른 토픽을 지우고, (b) hub의 그 토픽에 `location=<worktree 경로>`를 `set-field`한다. 모든 `flow-*` 게이트(N12의 `status`)가 `location`이 현재 디렉토리와 다르면 정지한다. 1차 G1(훅으로 hub 편집 거부)보다 훨씬 싸고 훅 결함(D1)에 기대지 않는다.

### N20. `schema` 버전이 해시 도입의 선행 조건이다

- 근거: worktree는 `.harness/`를 복사해 쓴다(PROV:93). hub에서 CLI를 올려도 기존 worktree의 CLI와 상태 파일은 옛 형식이다. 지금의 이전 코드는 필드 이름 하나를 읽을 때마다 고친다(DC:81-92).
- 제안: R4/S1로 필드를 더하기 전에 `schema: 2`를 넣는다. `readContext()`가 미지원 값이면 쓰지 않고 종료하며(REQ-STATE-004), `schema`가 없으면 1로 보고 첫 쓰기에서 올린다.

### N21. 계획에 Story의 변경 범위가 없다

- 근거: Story 필드는 Type·Goal·Tasks·Completion Criteria·Commit(CIP:26-35). 스테이징 대상은 에이전트 보고에 의존한다(FI:291-292).
- 제안: 선택 필드 `- **Files**: <경로 패턴, …>`를 계약에 추가한다. FI Step 8은 스테이징 목록 가운데 패턴 밖의 파일을 확인 블록에 따로 표시하고, N8의 3번 점검이 이를 쓴다. `plan-review`는 경고 수준으로만 본다(Commit 필드와 같은 방식, CIP:161-167).

### N22. 스펙 리뷰가 기존 참조 문서와의 충돌을 보지 않는다

- 근거: 리뷰어가 읽는 것은 스펙, 결정 기록, 직전 보고서, 규칙이다(XSR:79-88). `docs/specs/`는 입력에 없다. 충돌은 `/flow-docs`의 "reconcile" 단계에서야 드러난다.
- 제안: Check 6(Internal Consistency)에 "스펙이 바꾸는 대상의 `docs/specs/*.md`를 읽고, 스펙에 언급 없이 어긋나는 서술이 있으면 NOTE(같은 상황에 다른 동작을 지시하면 B1)"를 추가한다. 스펙 계약의 `## 7. Related Documents`가 읽을 파일 목록이 된다.

## 6. 1차 분석 정정

| # | 1차 분석의 서술 | 문제 | 근거 |
|---|---|---|---|
| C1 | R5 "1회차는 전체, 2회차부터는 변경분과 영향만" — 근거 REQ-PLAN-028, REQ-SPEC-019, REQ-VERIFY-022. 핵심 결론 2의 ③도 같은 내용 | **근거가 주장을 받치지 않는다.** REQ-PLAN-028은 "직전 **승인본**이 있으면"만 적용되고 "처음 승인 전의 리뷰에는 위 항목이 없다"고 명시한다 — NOT READY 반복 구간이 아니라 승인 뒤 재승인 리뷰다. REQ-SPEC-019는 diff가 아니라 "직전 승인본의 미결 항목을 지우면 fail"이다. REQ-VERIFY-022는 증분 diff를 **전체 diff에 더한다**("전체 diff도 함께 있다"). diff만 보는 것은 NOTE 전용 가벼운 재리뷰뿐이다(REQ-REVIEW-033·034 — review.md는 내 범위 밖이라 해당 절만 확인) | `plan.md` REQ-PLAN-028 인수 조건, `spec.md` REQ-SPEC-019, `verify.md:301-307`, `review.md:442-459` |
| | | 따라서 SOURCE에서 스펙 NOT READY 루프의 수렴은 "diff 리뷰"가 아니라 질문 채널, 리뷰 전 결정적 검사(형식 지적을 리뷰어에게서 빼냄), 상한에서 오는 것이다. R5를 스펙 루프에 넣는 것은 SOURCE에 없는 TARGET 고유 설계이며, "리뷰어가 안 본 부분의 회귀를 놓친다"는 위험을 따로 평가해야 한다. 또 diff의 기준이 될 "직전 리뷰 시점의 스펙"이 TARGET에는 저장되지 않는다(D5) | |
| C2 | V1 "flow-docs와 flow-pr은 HEAD와 일치하는 통과 기록을 대조한다" | TARGET의 순서는 verify → `/flow-docs`(커밋 생성, FD:244 직전) → `/flow-pr`이다. `/flow-pr` 시점의 HEAD는 **항상** verify 때와 다르다. SOURCE는 이 문제를 문서 폴더를 뺀 트리 해시로 푼다(REQ-STATE-031·033). V1은 "HEAD 일치"가 아니라 "`docs/specs/`를 뺀 트리 해시 일치"로 정의해야 한다 | `state.md` REQ-STATE-031, FD:53-67, `flow-verify/SKILL.md:11` |
| C3 | S1 "가치 상 / 비용 하(R4가 있으면)" | 빠진 전제가 셋이다. (a) NOTE 반영이 리뷰 뒤에 일어난다 — 스펙은 확정 직전(FS:243), 계획은 Codex가 확정한 **뒤**(FP:187). 해시를 언제 찍든 "리뷰한 문서 ≠ 확정 문서"이거나 확정 직후 자기 강등이 난다. (b) 계획의 진행 표시는 Story 제목·Task 줄·Criterion 줄 3종(FI:231-262, 334-337, 339-368)이고 planner는 전체를 다시 쓴다(PL:5). 1차 S3의 "체크박스 정규화"는 세 줄 형태를 모두 다뤄야 한다. (c) 강등된 뒤 돌아갈 전이가 없다(N9). 비용은 "하"가 아니라 "중"이다 | 인용한 줄 |
| C4 | S2 "rename 원자성만 있다" | 임시 파일 이름이 고정(`dev-context.json.tmp`, DC:101)이다. 두 프로세스가 동시에 쓰면 같은 임시 파일을 공유하므로 rename의 원자성도 보장되지 않는다(추정 — 재현하지 않음). 동시 writer는 실제로 있다: Codex plan-review의 `update-state`·`set-field`(XPR:125-132), Codex spec-review의 `set-field`(XSR:136-142), SessionStart의 `detect-and-cache.js:36`(config.codex.* 쓰기), hub의 병렬 세션. 잠금과 함께 임시 파일 이름에 PID를 넣어야 한다 | DC:96-104 |
| C5 | §5 "세션 점유 불필요 — worktree와 cmux 세션으로 이미 격리된다" | plan 이후에만 맞다. spec 단계는 hub에서 실행하고(FW:198), 토픽 해석이 전역 `current_topic` 하나에 기댄다: FS auto 모드가 덮어쓰고(FS:197-201), Codex spec-review가 그것으로 소유 토픽을 정한다(XSR:125-135), plan-review는 스펙 경로까지 그것으로 읽는다(N10). hub에서 두 토픽의 스펙을 병렬로 리뷰하면 서로 밟는다. 점유 체계는 불필요하더라도 "리뷰 호출에 `--topic`을 명시해 `current_topic` 의존을 없앤다"는 필요하다 | 인용한 줄 |
| C6 | S6 "READY면 곧바로 confirmed … 부분 도입(AskUserQuestion 승인 단계부터)" | 계획 쪽은 승인 단계가 **없는** 것이 아니라 **순서가 반대**다: 사용자 승인(FP:126-129) → 리뷰 → Codex가 확정(XPR:129). 사용자는 리뷰 전 초안을 승인하고, NOT READY 수정(FP:190, 분류 없이 전부 반영)과 NOTE 반영을 거친 최종본은 보지 못한다. 처방은 "승인 추가"가 아니라 "FP Step 5를 Step 8의 READY 분기 뒤로 옮김"이다 | 인용한 줄 |
| C7 | R3 "plan-review가 `update-state`를 직접 실행한다" | 맞지만 범위가 좁다. spec-review도 상태 파일을 쓴다(`set-field specReview`, XSR:136-142; 계약 CSR:73-79). "리뷰어는 상태를 쓰지 않는다"를 적용하려면 두 스킬 모두 대상이고, `specReview`·`planReview` 필드를 누가 쓰는지부터 정해야 한다(지금은 FP도 쓴다, N13) | 인용한 줄 |
| C8 | (의뢰 범위) plan 44개 | 실제 43개. `plan.md:303`은 REQ-PLAN-017의 예시 | `grep -n '^### REQ-' plan.md` |
| C9 | 핵심 결론 3 "리뷰 결과가 대상 문서 버전에 묶여 있지 않다" | 대체로 맞다. 예외 하나: PR #55의 Anchor는 **rejected 결정**을 스펙의 정확한 한 줄에 묶는다(CSD:47-50, XSR:101-109). 줄 단위 내용 결합이 이미 있으므로, R4의 문서 해시는 이것과 겹치지 않게 "보고서 ↔ 스펙 전체 버전"만 맡으면 된다 | 인용한 줄 |
| C10 | S4 "force-state에 사유 필수 + 이력" | 추가 사실: `force-state`를 호출하는 스킬·에이전트가 없다(`src/` 검색 — CLI와 테스트뿐, 문서는 `docs/specs/topic-lifecycle.md`). 즉 지금의 복구는 전부 사람이 손으로 하는 문서 밖 절차다. 사유·이력만 붙이면 "쓰는 곳이 없는 기능의 감사 로그"가 된다. N1·N9의 정식 되돌아감을 먼저 만들고 `force-state`는 최후 수단으로 남기는 순서가 맞다 | DC:310-360 |

## 7. 설계 관찰

### D1. 스칼라 상태와 문서별 상태 벡터

TARGET의 상태는 토픽당 `phase:status` 한 쌍이다(DC:145-147). SOURCE는 `phase`와 별도로 `spec.status`, `plan.status`, `verify.status`를 각각 갖고(REQ-STATE-025), 단계는 이 벡터에서 계산된다(REQ-STATE-012). 그래서 SOURCE는 "impl 단계인데 계획이 drafting"(REQ-PLAN-043: 단계는 유지, 코드 편집만 막힘)을 표현할 수 있고, TARGET은 못 한다.

해시 강등(S1)을 스칼라 상태에 얹으면 "impl 중 스펙이 바뀜"을 나타낼 값이 없다. 선택지는 둘이다. (a) 상태를 되돌린다(`impl:in-progress → spec:drafting`) — 구현 진행 위치를 잃고 되돌아올 전이가 필요하다. (b) 직교 플래그 `specStale`/`planStale`을 두고 게이트가 플래그를 함께 본다 — SOURCE에 가깝고 진행 위치를 지킨다. N9의 `reopen`과 S1은 이 선택을 먼저 해야 설계할 수 있다. 권고는 (b)다.

### D2. 전이의 권한: "기록의 결과"와 "누구나 부르는 명령"

SOURCE에서 `confirmed`는 승인 **기록**의 부산물이다. 기록 명령이 해시·실행 번호·사용자 입력을 확인한 뒤에야 상태가 바뀐다(REQ-STATE-027·028). TARGET의 `update-state`는 전이표의 모양만 검사하므로(DC:179-182), Claude 스킬·Codex·사람 누구든 `spec:reviewing → spec:confirmed`를 증거 없이 부를 수 있다.

전면 전환(REQ-STATE-012)은 과하다. 가장 값이 큰 한 곳만 바꾸면 된다: `update-state --status=confirmed`를 막고 `record-review --topic --kind=spec|plan --report=<path> --run=<n>`으로 대체한다. 이 명령이 보고서의 Decision을 읽고, 시작 때 찍은 해시와 지금 해시를 비교하고, 그 결과로 전이한다. R2(판정 재계산)·R3(리뷰어는 상태를 쓰지 않음)·R4(번호·해시 결합)가 이 한 명령에 모인다.

### D3. 후보 사이의 순서 의존

```
N11(CLI 방어) ─┐
N20(schema) ───┼→ R4(해시·실행 번호) → D2(record-review) → S1(강등) → IMPL-039류
N12(status) ───┘                                   ↑
N4(미결 항목 형식) → V2(spec/plan check) → R1(질문 채널: 답의 저장 위치)
N2·N3(재진입 표) → N9(reopen) ──────────────────────┘  (S1은 N9 뒤에 켠다)
C3-(a) NOTE 반영 시점 정리 → S1
S3(완료 기록 분리: N6 + PLAN-004) → S1의 계획 해시
C2(트리 해시 제외 경로) → V1
```

1차 분석 §6의 순서는 review-convergence-2(R1·R2·R5·R6·R7)를 review-binding(R4·S1·S2·S5)보다 앞에 둔다. 그런데 R1의 "답을 기록한다"는 N4의 형식이, R2의 "판정 재계산"은 D2의 `record-review`가 받쳐야 한다. 재진입 표 수정(N1~N3)과 CLI 방어(N11)는 어느 것에도 의존하지 않고 다른 모든 것이 그 위에 서므로 "0단계 결함 정리"에 넣는 것이 맞다.

### D4. 숨은 비용

- **메시지 카탈로그**: 새 AskUserQuestion 하나는 `_Q`·`_HEADER`와 옵션마다 `_LABEL`·`_DESC`, 곱하기 ko·en이다. answer-required 검사 문단도 스킬 본문에 붙는다(FS:31-37이 그 예). N1·N3·N7·N9·N18의 질문 5개만으로 60개 안팎의 카탈로그 항목이 생긴다(추정: 질문당 옵션 2개 기준 6개 ID × 2개 언어).
- **Codex 계약**: 해시·실행 번호를 CLI가 관리하면 Codex 스킬은 "보고서만 쓰고 끝"으로 단순해지지만, 지금 Codex가 하던 `planReview`·상태 갱신(XPR:125-132)을 Claude 쪽이 받아야 한다. 수동 모드(사용자가 터미널에서 `codex` 실행)에서는 누가 `record-review`를 부르는지가 비어 있다 — 다음 `/flow-spec`·`/flow-plan` 진입 때 부르게 하면 N2·N3의 재진입 표가 다시 전제가 된다.
- **worktree의 `.harness` 사본**(PROV:93): CLI 수정이 진행 중인 worktree에 닿지 않는다. N20 없이 필드를 바꾸면 hub와 worktree가 서로 다른 형식을 쓴다.
- **테스트 표면**: `dev-context.test.js`는 이미 799줄이다. `status`·`record-review`·`reopen`·잠금을 더하면 파일 분할이 먼저 필요하다(저장소 규칙: 파일 800줄 이하).

### D5. SOURCE는 git을 문서 버전 저장소로 쓴다. TARGET의 문서는 git 밖에 있다

SOURCE의 스펙·계획은 승인 때마다 커밋된다("문서 승인 커밋", REQ-GIT-016). 그래서 "직전 승인본"(REQ-PLAN-013·021·028, REQ-SPEC-019)을 git에서 꺼내 diff하고, 완료된 작업 블록이 승인본과 같은지 비교하고, 재진입 때 커밋 트레일러로 완료를 복원한다(REQ-IMPL-046).

TARGET의 `spec.md`·`implementation-plan.md`·리뷰 보고서는 git-ignored인 `docs/_local/`에 있다. 이전 버전이 어디에도 없다. 따라서 다음은 그대로 옮길 수 없다.

- R5(diff 재리뷰): 기준 버전이 없다. 리뷰 시작 때 `active/<topic>/.snapshots/spec-<run>.md`로 사본을 남겨야 한다.
- PLAN-013(완료 블록 불변): 승인 시점 사본이 있어야 비교한다.
- 해시만 기록하는 S1은 "바뀌었다"는 알려 주지만 "무엇이"는 못 알려 준다. 스냅숏이 있으면 강등 메시지에 diff를 붙일 수 있고, 사용자가 "오타 수정이니 그대로 진행"을 판단할 수 있다.

스냅숏 저장은 R4와 같은 지점(리뷰 시작)에서 한 줄(`cp`)로 얻을 수 있으므로 R4 설계에 포함하는 것이 좋다.

### D6. TDD 증거: 기계적 증명과 자기 보고 사이

SOURCE는 RED를 파일 바꿔 끼우기로 증명한다(REQ-IMPL-012·015). 1차 분석이 이를 도입하지 않기로 한 것은 타당하다. 다만 TARGET은 반대쪽 끝에 있다 — "실패를 확인했다"는 체크 항목(`agents/tdd-specialist.md:111`)과 Step 5 보고의 마지막 줄 인용(FI:256)이 전부다.

중간 지점은 프롬프트 수준에서 얻을 수 있다: tdd-specialist가 (1) RED 실행의 명령과 실패한 테스트 이름, (2) GREEN 실행의 명령과 마지막 결과 줄을 정해진 두 줄 형식으로 보고하고, FI Step 7이 "RED 줄이 없으면 `tdd` Story의 판정을 FAIL(`evidence-not-available`)"로 처리한다. N5(최종 트리에서 재실행)와 합치면 SOURCE가 지키는 불변식 — "커밋되는 트리가 검사를 통과했고, 새 테스트는 구현 전에 실패했다" — 의 대부분을 파일 조작 없이 얻는다.

### D7. 스펙이라는 문서의 성격이 다르다

SOURCE의 스펙은 요구사항 블록(ID+인수 조건)의 delta이고 구현 방법을 적으면 fail이다(REQ-SPEC-018 6번). TARGET의 스펙은 설계 문서다 — Architecture/Role Definition 절이 필수이고(CS:47-54), "작업으로 쪼갤 수 있을 만큼의 구조"가 없으면 B2다(XSC:93-99).

이 차이 때문에 SPEC·PLAN의 매핑 계열(기대 방향, ID 매핑, 테스트 선택 — PLAN-014~016·019~021, IMPL-007~017)은 통째로 "불필요"가 된다. 동시에 TARGET의 리뷰 비수렴 일부는 여기서 나온다(추정): 스펙이 구현 구조까지 담으므로 리뷰어가 "구현자가 정해야 할 것이 남았다"(B2)를 찾을 표면이 SOURCE보다 훨씬 넓다. 1차 분석의 V3(Goal ID)가 두 모델을 잇는 유일한 다리이고, B2의 범위를 "Goal의 완료 판정에 필요한 결정"으로 좁히는 것이 R1보다 먼저 검토할 만한 수렴 처방이다.

### D8. 반복 상한이 둘이고 하나는 기억되지 않는다

auto 루프의 `attempt`/`max_attempts=3`은 세션 메모리에만 있다(FS:203, 221) — `/flow-spec`을 다시 부르면 1로 돌아간다. 조기 경보의 `count`는 보고서 파일에서 계산하므로 지속된다(RR:30, 42). 계획 쪽에는 지속되는 계수가 아예 없다(FP:177, 196). 두 상한을 "보고서 파일에서 세는 계수" 하나로 합치고 계획에도 같은 상태 명령을 쓰면(N14의 스크립트), 1차 R6·R7의 구현이 스크립트 한 곳으로 모인다.
