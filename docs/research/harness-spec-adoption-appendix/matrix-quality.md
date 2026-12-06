# harness 명세 → yoshi-saddle 요구사항 단위 대조: 품질 영역 (review · verify · checks · approval · trace)

*작성: 2026-12-01 | SOURCE: `/Users/mario/Workspace/mario/harness/docs/specs/{review,verify,checks,approval,trace}.md` (169개 REQ) | TARGET: `/Users/mario/Workspace/mario/yoshi-saddle/src/` | 1차 분석: `docs/research/harness-spec-adoption-20261201.md`*

## 0. 읽는 법

- **TARGET 상태**: 있음 / 부분 / 없음 / 해당없음. 스킬 본문의 지시로만 존재하는 것도 "있음·부분"으로 셌다(결정적 집행 여부는 비고에 적음).
- **도입 판단**: 도입 / 부분 / 보류 / 불필요. 괄호 안 `R1`·`V1` 등은 1차 분석의 후보 ID, `N1` 등은 이 문서 §6의 신규 발견 ID다.
- TARGET 사실은 파일을 읽어 확인한 것만 적었다. 확인하지 못한 것은 **추정**으로 표시했다.
- 경로 약어(모두 `src/` 기준):

| 약어 | 파일 |
|---|---|
| FS | `.claude/skills/flow-spec/SKILL.md` |
| RR | `.claude/skills/flow-spec/references/review-reflection.md` |
| AD | `.claude/skills/adapter-codex-review/SKILL.md` |
| SR | `.codex/skills/spec-review/SKILL.md` |
| SRC | `.codex/skills/spec-review/references/checklist-template.md` |
| SRR | `.codex/skills/spec-review/references/rules-and-inputs.md` |
| PR | `.codex/skills/plan-review/SKILL.md` |
| PRC | `.codex/skills/plan-review/references/checklist-template.md` |
| CSR / CPR / CSD / CRR | `.harness/contracts/{spec-review,plan-review,spec-decisions,review-report}.md` |
| FP / FI / FR / FV / FD / FPR | `.claude/skills/flow-{plan,impl,review,verify,docs,pr}/SKILL.md` |
| WV | `.claude/skills/wf-verification/SKILL.md` |
| DC | `.harness/scripts/dev-context.js` |
| ST | `.claude/settings.json` |
| CR | `.claude/agents/code-reviewer.md` |

## 1. review.md (REQ-REVIEW-001~046)

| REQ ID | 요지(한 줄) | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-REVIEW-001 | `review run` 대상은 spec/plan/verify/task, 경로에 없는 단계면 거부 | 부분 | AD:44-50 (`spec:reviewing`·`plan:reviewing`만 실행, 그 외 STATE_NOT_SUPPORTED) | 불필요 | 대상 구분은 phase:status 표로 이미 있다. verify·task 대상은 별도 체계(FR, FI:211)이고 경로(light/plan/baseline) 개념이 없다 |
| REQ-REVIEW-002 | 시작→실행→형식 확인→판정 계산→기록을 한 명령으로 | 부분 | FS:180-187(시작), AD:126(실행), AD:217(판정 grep), SR:136-142(specReview 기록), FS:216-219(전이) | 부분 (R2·R3) | 다섯 단계가 Claude 스킬·어댑터·Codex 스킬 세 주체에 흩어져 있고 형식 확인 단계가 없다. 한 스크립트로 묶는 것이 R2·R3·R4의 공통 전제 |
| REQ-REVIEW-003 | 시작 조건 미충족이면 리뷰어를 실행하지 않고 거부(상태·open 미결·사전 검사·검증 기록 등) | 부분 | AD:44-50, FP:59(`spec:confirmed` 요구), DC:14-25(전이표) | 부분 (V2·N6) | phase:status 조건만 있다. open 미결 항목 확인, 리뷰 전 결정적 검사, 검증 기록 요구는 없다 |
| REQ-REVIEW-004 | task 리뷰는 작업별 실행 번호 + 스테이징 트리 해시에 묶음 | 없음 | 없음 — FI:211-227(code-reviewer 위임, 기록 없음) | 불필요 | 상태 CLI가 커밋을 만드는 구조가 전제(1차 §5) |
| REQ-REVIEW-005 | 결과 기록은 현재 실행 번호의 결과 파일만 읽고 판정은 재계산 | 부분 | AD:199-214(실행 전후 파일 목록 차집합으로 "이번 실행의 파일" 식별), FS:62·230·RR:5(수동 경로는 파일명 정렬 최신) | 도입 (R2·R4) | 자동 경로는 차집합으로 실행에 묶이지만 수동 경로는 묶이지 않는다. 판정 재계산은 양쪽 다 없다 |
| REQ-REVIEW-006 | 리뷰 명령은 세션 점유 규칙을 따름 | 없음 | 없음 — DC 전체에 claim/lock 없음 | 불필요 | 1차 §5(worktree 격리로 대체) |
| REQ-REVIEW-007 | 리뷰어 선택(면제·task_reviewer), 결과에 리뷰어 기록 | 부분 | AD:24(spec/plan=Codex 고정), FR:83-106·FI:211(verify/task=Claude 에이전트), FR:129-144(adversarial=Codex opt-in) | 부분 (R8) | 리뷰어 종류는 고정. 결과 파일에 리뷰어 기록 없음(CSR:19-24, CPR:34-39) |
| REQ-REVIEW-008 | Codex는 `--sandbox read-only --ephemeral --output-schema -o`, 지시문은 stdin | 없음 | AD:126 (`codex exec -s workspace-write "<한 줄 프롬프트>" < /dev/null`) | 부분 (R3 이후) | 정반대 구성: 쓰기 가능 샌드박스, 프롬프트는 인자, 리뷰어가 보고서·상태를 직접 씀. 로컬 `codex exec --help`에 네 플래그가 모두 있음을 확인(N17) |
| REQ-REVIEW-009 | Claude 리뷰어는 `claude -p` 격리 실행, 편집·셸 불가 | 없음 | FR:83-106(서브에이전트), CR:5(`tools: Read, Grep, Glob, Bash`) | 보류 | review-engine-select 범위. 리뷰어 에이전트에 Bash가 있어 "셸 불가" 조건과 다르다 |
| REQ-REVIEW-010 | 시간 상한 기본 20분, 넘으면 실행 실패 | 부분 | AD:124-129(120초), AD:68-70·235(timeout 바이너리 없으면 무제한), AD:203(이 블록의 `codex exec`에는 timeout 없음) | 도입 (R10·N12) | 20분은 Bash 포그라운드 한도(최대 10분)를 넘으므로 REQ-REVIEW-012와 함께여야 한다 |
| REQ-REVIEW-011 | 실행 중 표시 파일, 종료 시 삭제, stale 판정 | 없음 | 없음 — `spec:reviewing`이 유일한 표시(FS:63 "reviewing + no review file → Step 4") | 보류 | 끊긴 리뷰와 진행 중 리뷰를 구별하지 못한다. 백그라운드 실행 도입 때 함께 |
| REQ-REVIEW-012 | 리뷰는 백그라운드 실행 + 대기, 대기 중 대상 편집 금지 | 없음 | 없음 — 검색어 `background`·`run_in_background` (flow-*, AD) | 부분 (N12) | "리뷰 대기 중 spec.md/plan 편집 금지" 문장은 비용 0으로 추가 가능 |
| REQ-REVIEW-013 | 지시문·출력 스키마를 `.harness/review/`에 고정, 프로젝트 추가 지시문 금지 | 부분 | SR·PR + references + CSR·CPR(지시문 존재, 구성 다름), SR:88(프로젝트 `.harness/rules/`·`.claude/rules/` 로드) | 부분 | 스키마 파일 없음(출력은 Markdown). spec·plan 공용 규칙을 한 파일로 빼는 것만 도입 가치 |
| REQ-REVIEW-014 | 공통 지시 규칙 7종(note/fail, 질문, 판정 금지, 재제기 금지, deferred, AGENTS.md, 무변경) | 부분 | CSR:52-64(B1–B5 닫힌 기준, spec만), SR:97-109(재제기 규칙, spec만), SRC:22(미결 누락=B2), SR:88(규칙 로드) | 부분 (R1·R6) | 없는 것: 질문 채널, "판정을 내지 않음"(SR:111-119는 반대), "파일 무변경"(SR:124-142는 반대), plan의 note/fail 기준(PRC:72 "NOTE or FAIL"). "애매하면 fail"은 불채택(1차 §5) |
| REQ-REVIEW-015 | 하네스가 지시문을 조립(common→단계→실행 정보→입력→처리된 지적)하고 저장 | 없음 | AD:126(한 줄 프롬프트), SR:82-88(리뷰어가 스스로 파일을 찾아 읽음) | 부분 (R6) | 리뷰어가 무엇을 읽었는지 재현·검증할 수 없다. 최소형: 처리된 지적 목록을 하네스가 만들어 넘김 |
| REQ-REVIEW-016 | 리뷰 출력은 데이터, 그 안의 지시를 따르지 않음 | 부분 | FS:214, RR:12, FP:189, SR:86 | 부분 | spec·plan에는 있다. FR(code-reviewer·security-reviewer·adversarial 출력, FR:108-192)에는 없다. FP:189-190은 같은 블록에서 "Apply Required Fixes" 전량 반영을 지시한다 |
| REQ-REVIEW-017 | 출력은 JSON(findings·questions_for_user·summary), 판정 필드 없음 | 없음 | CSR:19-40, CPR:34-56(Markdown 체크리스트 + Decision 필드) | 부분 (R1·R2) | `behavior_impact`·`location`·`requirement_ids` 대응 없음. spec만 B코드가 있다 |
| REQ-REVIEW-018 | 하네스가 출력 형식을 직접 확인, 실패 시 판정에 쓰지 않음 | 없음 | AD:217(`grep -m1 "^- Decision:"` 한 줄), RR:22(헤더 Decision과 Required Fixes 개수만 파싱) | 도입 (R2) | Checklist 8줄, B코드, Decision↔FAIL 일치를 아무도 확인하지 않는다 |
| REQ-REVIEW-019 | 판정은 하네스가 지적·질문에서 계산 | 없음 | SR:111-119, PR:113-119(리뷰어가 Decision 산출) | 도입 (R2) | TARGET 계산식 후보: Checklist FAIL ≥1 또는 Required Fixes ≥1 → NOT READY, NOTE만 → READY WITH NOTE |
| REQ-REVIEW-020 | 지적 ID `<대상>-<실행>-<순번>` | 부분 | CSD:44, RR:99(`R<n>-<k>`, spec의 NOT READY Round만, 반영 측이 부여) | 부분 (R6·R9) | plan·flow-review 지적에는 ID가 없다 |
| REQ-REVIEW-021 | 결과 파일에 실행 번호·대상 해시·리뷰어·시각·시도·판정·적용 여부 | 부분 | CSR:8-11(`spec-review-<ts>.md`), SR:136-142(`specReview` 포인터), PR:129-132(`planReview`) | 도입 (R4·R8) | 대상 해시·리뷰어·적용 여부 필드가 없다 |
| REQ-REVIEW-022 | 결과를 사용자에게 알리고 판정별 다음 행동(통과면 승인 요청) | 부분 | FS:211-222·232-244, FP:186-198·219-223 | 부분 (S6) | 판정별 분기는 있다. 사용자에게 지적·NOTE를 보여 주라는 지시와 승인 요청은 없다(자동 루프는 조용히 반영) |
| REQ-REVIEW-023 | 질문은 사용자에게, 에이전트가 답을 정하지 않음 | 없음 | RR:101("Every item is accepted by default"), CSR:59(B2는 Required Fix) | 도입 (R1) | `wf-brainstorming/SKILL.md:72`는 초안 단계에서 "never invent answers"를 요구하지만 반영 단계에는 같은 규칙이 없다 |
| REQ-REVIEW-024 | 질문이 있었으면 다음 리뷰 전 사람 입력 확인 | 없음 | 없음 — 검색어 `questions_for_user`·`Questions for User` | 부분 | AskUserQuestion 응답으로 충족. 훅 기반 확인은 불필요 |
| REQ-REVIEW-025 | 앞선 결과의 모든 지적을 처리 방식(rebutted/addressed/accepted/pending)과 함께 지시문에 넣음 | 부분 | CSD:22-35, SR:97-109(리뷰어가 `spec-decisions.md`를 직접 읽음) | 부분 (R6) | spec의 Required Fixes만 기록(accepted=SOURCE의 addressed, rejected=rebutted). NOTE의 처리 방식, plan은 없다. 이전 Round 보고서 원문은 직전 것만 읽는다(N13) |
| REQ-REVIEW-026 | 반박은 마지막 결과의 fail 지적에만, 사용자 확인 없이 기록 | 부분 | RR:102-109(반박 후보는 대상 줄 1개를 인용할 수 있을 때만, 건마다 AskUserQuestion) | 부분 | TARGET이 더 엄격하다(사용자 승인 필수). plan 확장만 필요 |
| REQ-REVIEW-027 | 반박을 승인 요청 자료와 통과 보고서에 표시 | 부분 | CSD:26-35(기록), `flow-done/SKILL.md:64`(보관) | 부분 (S6) | 기록은 남지만 승인 단계가 없어 사용자에게 다시 제시되는 시점이 없다 |
| REQ-REVIEW-028 | 상한 계수: 질문만·미적용·실패·가벼운 재리뷰 제외, 승인·확인 뒤 0 | 부분 | RR:30, CSD:96-100(`count`=헤더가 NOT READY인 보고서 수, Reset 이후만) | 부분 (R1) | CONTINUE로는 줄지 않는다(REWORK의 Reset만). 자동 루프의 `attempt`는 세션 변수(FS:203) |
| REQ-REVIEW-029 | 상한 값 설정(spec 5, plan 5, task 3, verify 3) | 부분 | RR:22(`co=count>3`), RR:42, FS:203·FP:177(`max_attempts=3`) | 부분 | 값이 하드코딩. plan·flow-review·flow-impl 리뷰에는 영속 상한이 없다 |
| REQ-REVIEW-030 | 상한에 닿으면 사람 입력 확인 후 계수 0 | 부분 | RR:83-95(조기 경보: REWORK/CONTINUE/STOP) | 부분 (R6) | spec만. count>3 이후 매 회차 다시 묻는다 |
| REQ-REVIEW-031 | 상한 도달 시 반복 지적·반박을 보여 주고 계속/되돌아감 질문 | 부분 | RR:88(횟수·줄 수만 표시) | 부분 (R7) | 같은 절을 반복해서 가리키는 지적 묶음이 없다 |
| REQ-REVIEW-032 | 리뷰한 버전의 사본 보존 | 없음 | 없음 — `spec.md`는 git-ignored(`.gitignore:7 docs/_local/`), 사본·해시 없음 | 부분 (R4) | 리뷰 시작 시 sha256 기록 또는 사본 1개. NOTE 반영 diff 확인의 전제 |
| REQ-REVIEW-033 | 가벼운 재리뷰(`--notes`)는 READY WITH NOTE 뒤에만 | 없음 | FS:242-255, FP:187(NOTE 반영 후 재리뷰 없이 confirmed) | 부분 (N5) | NOTE 반영으로 바뀐 문서는 누구도 다시 보지 않는다 |
| REQ-REVIEW-034 | 가벼운 재리뷰는 diff + NOTE 목록만, NOTE 범위를 넘으면 fail | 없음 | 없음 | 부분 (N5) | 최소형: NOTE 반영 diff를 사용자에게 보여 주고 승인받기 |
| REQ-REVIEW-035 | 실행 실패는 30초 뒤 재시도(최대 2회), 실행 파일 없으면 재시도 안 함 | 없음 | FS:209, AD:229-238(실패 즉시 Manual Fallback 후 정지) | 도입 (R10) | |
| REQ-REVIEW-036 | 재시도 뒤에도 실패면 "쓸 수 없음" 기록, 상태는 reviewing | 부분 | AD:74-86(`config.codex.available/authenticated` 게이트), AD:236("Record exit code" — 저장 위치 미정의), FS:209(정지, 상태 유지) | 부분 | 실패 내용이 어디에도 남지 않는다 |
| REQ-REVIEW-037 | 면제 명령(쓸 수 없음 기록 + 사람 입력 필요) | 없음 | 없음 — 검색어 `waive` | 보류 | review-engine-select의 엔진 선택이 대체 |
| REQ-REVIEW-038 | 면제는 승인 주기 동안만 유효 | 없음 | 없음 | 보류 | 위와 같음 |
| REQ-REVIEW-039 | 면제 기록(사유·대체 리뷰어·시각) | 없음 | 없음 | 보류 | R8의 엔진 기록이 최소 대체 |
| REQ-REVIEW-040 | 쓸 수 없을 때 스킬은 스스로 건너뛰거나 면제하지 않음 | 부분 | FS:224, AD:240(Manual Fallback 후 정지) | 부분 | "건너뛰지 않음"은 충족. 대체 리뷰어를 쓸지 묻는 단계가 없다 |
| REQ-REVIEW-041 | 내부 리뷰어 설정은 면제로 기록하지 않음 | 해당없음 | 면제 개념 없음 | 불필요 | |
| REQ-REVIEW-042 | 승인 때 통과 보고서를 추적 경로에 생성(커밋) | 없음 | 없음 — 리뷰 산출물 전부 `docs/_local`(git-ignored), `flow-done/SKILL.md:63-66` 보관 | 부분 (P9 연계) | PR 본문에 "리뷰 회차·최종 판정·엔진" 한 줄 요약이 최소형 |
| REQ-REVIEW-043 | 통과 보고서 내용·영어 고정 머리 키(Target hash, Verdict 등) | 없음 | CRR:16-47이 가장 가까운 형식(flow-review 보고서, 해시·판정 키 없음) | 부분 | 위와 묶음 |
| REQ-REVIEW-044 | 보고서는 상태 CLI만 씀 | 없음 | SR:124·PR:124(리뷰어가 씀), FR:214-229(메인 에이전트가 Resolution 요약을 작성) | 부분 (R2) | 실측: 실제 보고서의 Resolution이 계약 알고리즘과 다르다(N9) |
| REQ-REVIEW-045 | 리뷰 설정 키·값 검증, 모르는 키면 실행 거부 | 부분 | FS:189-193·FP:160-164(`config.{spec,plan}.auto_review`), FR:136(`config.review.adversarial_enabled`), DC:205-216(임의 키·값 허용) | 부분 (S5) | 값 검증이 없어 오타가 조용히 기본값이 된다 |
| REQ-REVIEW-046 | 리뷰어의 모델·추론 수준을 인자로 지정하지 않음 | 부분 | AD:126(`-m` 없음), CR:6(`model: opus` — Claude 리뷰어는 지정) | 불필요 | Codex 쪽은 충족 |

## 2. verify.md (REQ-VERIFY-001~040)

| REQ ID | 요지(한 줄) | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-VERIFY-001 | `verify run`·`verify confirm` 명령, 단계가 verify일 때만 | 부분 | FV:15(WV 로드만), WV:25-78 | 부분 (V1) | 스크립트가 아니고 단계 게이트가 없다(FV에 phase 확인 없음) |
| REQ-VERIFY-002 | 상태에 검증 번호·트리 해시·판정·시각 기록 | 없음 | DC:145-155(토픽 필드에 없음) | 부분 (V1) | |
| REQ-VERIFY-003 | 검증 기록 파일(커밋하지 않음, 편집 금지) | 없음 | 없음 — 검색어 `evidence`(FD:67 "session context"만) | 도입 (V1) | `docs/_local/active/<topic>/verify-<n>.json` |
| REQ-VERIFY-004 | status에 마지막 검증·유효 여부·수동 대기 표시 | 없음 | 없음 | 부분 | flow-topic에 한 줄 |
| REQ-VERIFY-005 | 작업 트리가 HEAD와 같을 때만 검증 | 없음 | WV 전체에 조건 없음. FPR:66-70만 clean 요구 | 도입 (V1) | 커밋되지 않은 변경으로 통과한 검증이 PR 내용과 다를 수 있다 |
| REQ-VERIFY-006 | 검사→전체 테스트→요구사항 결과→참조 검사, 앞이 실패해도 끝까지 | 없음 | WV:27("If any gate fails, do not proceed to the next") | 도입 (V1) | 정반대(fail-fast) |
| REQ-VERIFY-007 | 경로별 대상 요구사항 ID 집합 | 없음 | `contracts/spec.md:31`(Goals 자유 문장) | 부분 (V3) | |
| REQ-VERIFY-008 | 요구사항별 결과 = ID를 표기한 테스트의 결과, 없으면 미검증=실패 | 없음 | 없음 — 검색어 `REQ-[A-Z]+-[0-9]` | 보류 | 1차 §5(테스트 스캔 제외) |
| REQ-VERIFY-009 | REMOVED ID를 표기한 테스트가 남아 있으면 실패 | 없음 | 없음 | 불필요 | delta 체계 전제 |
| REQ-VERIFY-010 | 수동 검증 ID는 자동 판정하지 않고 pending | 없음 | FI:229-262(모든 Completion Criterion을 LLM이 점검, 수동 항목 개념 없음) | 부분 (N19) | 판정 증거가 없으면 FAIL `evidence-not-available`(FI:258)로만 처리 |
| REQ-VERIFY-011 | 통과 조건(결손=실패, 끊어진 참조 없음) | 부분 | WV:69-70(테스트 통과 + 커버리지 80%), WV:92("No bypassing") | 부분 (V1) | 결손 개념이 없다. 도구가 없으면 실패로 처리되어 build-error-resolver로 간다(WV:39) |
| REQ-VERIFY-012 | 검증 기록은 트리·선언 해시가 같을 때만 유효 | 없음 | FD:67("recent passing run in the session context") | 도입 (V1) | HEAD sha 비교만으로 충분 |
| REQ-VERIFY-013 | 검증은 문서 상태를 바꾸지 않음 | 있음 | FV·WV에 `dev-context.js` 쓰기 없음 | 불필요 | 다만 그 결과 통과 사실이 어디에도 남지 않는다 |
| REQ-VERIFY-014 | 수동 확인은 리뷰 통과 뒤, 수동 검증 ID에만 | 없음 | 없음 — 검색어 `manual`·`수동 검증` | 부분 (N19) | |
| REQ-VERIFY-015 | 수동 확인 기록(ID·절차·트리 해시·결과·시각) | 없음 | 없음 | 부분 (N19) | 검증 기록 파일의 한 절로 |
| REQ-VERIFY-016 | 수동 확인은 트리가 같을 때만 유효, 이력 보존 | 없음 | 없음 | 보류 | |
| REQ-VERIFY-017 | 수동 확인 실패 기록 | 없음 | 없음 | 부분 (N19) | AskUserQuestion의 "실패" 선택지 |
| REQ-VERIFY-018 | 응답이 분명할 때만 수동 확인 기록 | 없음 | 없음 | 부분 (N19) | 선택지형 질문이면 자연 충족 |
| REQ-VERIFY-019 | 통과한 검증 기록이 없으면 verify 리뷰 거부 | 없음 | FR:32(게이트 `impl:in-progress`만), FR:237("After passing review: /flow-verify") | 부분 (N10) | 순서가 반대(리뷰→검증). 검증에 실패한 코드를 먼저 리뷰한다 |
| REQ-VERIFY-020 | 변경 범위는 지금의 merge-base 대비, 변경 문서 제외 | 있음 | FR:79(`git diff <pullRemote>/<baseBranch>...HEAD`, 3점 표기) | 불필요 | fetch가 없어 원격 추적 ref가 낡을 수 있다. `docs/_local`은 ignore라 자연 제외 |
| REQ-VERIFY-021 | 리뷰어 입력: diff·검증 기록·기준 문서·수동 ID·모은 NOTE·되돌아감 | 부분 | FR:70-81(범위는 메인이 계산), FR:85-106(에이전트에 넘길 입력 미명시), CR:28("Check recent changes with `git diff`") | 도입 (N7) | spec·plan 경로와 diff 범위를 위임 프롬프트에 넣으라는 지시가 없다 |
| REQ-VERIFY-022 | 재리뷰 때 직전 결과 이후의 수정 diff를 전체 diff에 더함 | 없음 | FR:116("then re-review" — 범위·입력 미정의) | 도입 (R9) | `SAVED_SHA..HEAD`가 이미 있다(FR:64-68) |
| REQ-VERIFY-023 | 검토 항목 7개(요구사항 구현 여부, 범위 밖 변경, 보안 등) | 부분 | FR:95-106, CR:32-78(품질·보안·성능만) | 도입 (N7) | "스펙의 Goals가 실제로 구현됐는가", "스펙에 없는 변경이 있는가"가 없다 |
| REQ-VERIFY-024 | verify 출력 형식은 공통 필드만 | 없음 | CR:113-130(자유 형식 + CRITICAL/HIGH/MEDIUM/LOW) | 부분 (R9) | |
| REQ-VERIFY-025 | verify의 가벼운 재리뷰 | 없음 | 없음 | 보류 | |
| REQ-VERIFY-026 | verify 승인 요청 자료(증거·NOTE·되돌아감·수동 상태) | 없음 | FR:231-233(REVIEW_COMPLETE 메시지: 남은 건수만) | 부분 (S6) | |
| REQ-VERIFY-027 | 유효한 통과 검증 + 수동 확인 완료일 때만 승인 | 없음 | FD:55-58(게이트 `review:in-progress`), FD:65-70(검증 미통과도 `y`로 계속), FPR에 검증 확인 없음 | 도입 (V1·N10) | `/flow-verify`를 한 번도 실행하지 않고 PR까지 갈 수 있다 |
| REQ-VERIFY-028 | 승인 시 남은 NOTE를 받아들인 것으로 기록 | 부분 | CRR:44-46·75(Resolution `deferred`) | 부분 | 사용자에게 묻지 않고 자동 deferred |
| REQ-VERIFY-029 | 승인 시 증거 파일 생성(재현 가능) | 없음 | 없음 | 부분 (V1) | PR 본문 `## Testing` 절을 검증 기록에서 채우는 것이 최소형(`.harness/templates/pr-body.md:40`) |
| REQ-VERIFY-030 | 증거 내용·영어 고정 표 | 없음 | 없음 | 부분 (V1) | 위와 묶음 |
| REQ-VERIFY-031 | 통과 보고서 + 증거만 담은 승인 커밋 | 없음 | 없음 | 불필요 | 상태 CLI 커밋 구조 전제 |
| REQ-VERIFY-032 | 통과 보고서에 작업 단위 리뷰의 NOTE를 모아 넣음 | 없음 | FI:211-227(Story 리뷰 지적이 기록되지 않음) | 부분 (N15) | |
| REQ-VERIFY-033 | verify 스킬 진입 시 상태로 재개 지점 결정 | 없음 | FV:1-19(상태를 읽지 않음), FR:32(재진입 불가) | 부분 (N8) | |
| REQ-VERIFY-034 | 검증 실패는 자동으로 구현 단계로 되돌려 수정, 고칠 수 없으면 멈춤 | 부분 | WV:39·47·80(build-error-resolver·security-reviewer 위임) | 부분 (V1) | "고칠 수 없는 실패"(도구 없음 등) 구분이 없다 |
| REQ-VERIFY-035 | NOT READY면 지적마다 고칠지 반박할지 정하고 기록 | 부분 | FR:116(CRITICAL·HIGH 수정 후 재리뷰) | 부분 (R9) | 반박 경로와 상태 되돌림이 없다 |
| REQ-VERIFY-036 | 멈추는 경우의 닫힌 목록 | 없음 | FR 전체에 정지 조건 없음 | 도입 (R9) | 재리뷰 상한 3 + 정지 목록 |
| REQ-VERIFY-037 | 통과 뒤 반영할 NOTE가 있는지 사용자에게 물음 | 없음 | FR:203(MEDIUM·LOW 자동 `deferred`) | 부분 | AskUserQuestion 1회 |
| REQ-VERIFY-038 | 수동 확인 실패 뒤 구현 단계로 되돌아감 | 없음 | 없음 | 보류 | |
| REQ-VERIFY-039 | 수동 확인 뒤 승인 요청 자료를 보여 주고 대기 | 없음 | 없음 — 사용자 승인 지점은 `/flow-pr` 실행 자체 | 부분 (S6) | |
| REQ-VERIFY-040 | 승인 뒤 기준 브랜치가 앞서가면 반영 후 검증부터 다시 | 없음 | 없음 — 검색어 `fetch`·`behind`·`merge-base`(FR·FV·WV·FD); FPR:166은 push 실패 시 안내뿐 | 보류 | git 영역 대조 결과에 따름 |

## 3. checks.md (REQ-CHECKS-001~045)

| REQ ID | 요지(한 줄) | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-CHECKS-001 | 검사·테스트 묶음을 설정 파일에 이름 붙여 선언 | 없음 | WV:36·44·54·65·77(`pnpm …` 하드코딩) | 부분 (V1) | `config.verify.checks` |
| REQ-CHECKS-002 | 검사 키 run/fix/when/paths/none/timeout | 없음 | 없음 | 부분 (V1) | `run`·`none`·`timeout`만 |
| REQ-CHECKS-003 | 테스트 묶음 키(reader·unit·run·paths) | 없음 | 없음 | 불필요 | 해석기 체계 전제 |
| REQ-CHECKS-004 | 명령은 인자 배열, 자리표시 제한 | 없음 | WV의 명령은 셸 문자열 | 도입 (V1) | DC:52-62가 문자열 배열 값을 이미 지원 |
| REQ-CHECKS-005 | 테스트 묶음 경로가 겹치면 선언 오류 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-006 | 묶음 paths로 테스트 파일 분류 | 없음 | PRC:50-56(Story Type 판정용 경로 표가 유일한 분류) | 불필요 | |
| REQ-CHECKS-007 | 깨짐 선언의 검사 이름 | 없음 | PRC:29("build-breaking intermediate steps → FAIL") | 불필요 | |
| REQ-CHECKS-008 | 선언 오류면 검사 실행 명령만 거부 | 없음 | 없음 | 부분 (V1) | 설정 형식 검증 |
| REQ-CHECKS-009 | `check config`: 선언 검사 + 실행 파일 존재 확인 | 없음 | 없음 | 부분 (V1) | `verify-run.js --check` |
| REQ-CHECKS-010 | 테스트 선언이 없으면 결손(실패) | 없음 | WV:65(`pnpm test` 가정), 저장소에 `package.json` 없음(루트·`src/` 모두 확인) | 도입 (V1) | 설정이 없으면 "검증 불가"를 실패로 보고 |
| REQ-CHECKS-011 | 셸을 거치지 않고 인자 배열로 실행 | 부분 | `hooks/prettier-format.js:80`(spawnSync 인자 배열), `hooks/type-check.js:35`(`execSync('npx tsc --noEmit 2>&1')` 셸) | 부분 | |
| REQ-CHECKS-012 | 실행 파일을 PATH에서 찾고 없으면 결손 | 없음 | 없음 | 부분 (V1) | `missing: executable-not-found` |
| REQ-CHECKS-013 | Windows `.cmd` 위험 문자 차단 | 해당없음 | `hooks/prettier-format.js:29-47`(win32 분기만 존재) | 불필요 | macOS 전제 |
| REQ-CHECKS-014 | 순차 실행, 앞이 실패해도 나머지 실행 | 없음 | WV:27(fail-fast) | 도입 (V1) | |
| REQ-CHECKS-015 | 검사별 시간 상한, 자식 프로세스까지 종료 | 부분 | `hooks/type-check.js:38`(30초), `hooks/prettier-format.js:82`(10초). WV에는 없음 | 부분 (V1) | |
| REQ-CHECKS-016 | 출력 끝부분 64KB 보관 | 없음 | `hooks/type-check.js:50`(앞 500자만 출력, 보관 없음) | 부분 (V1) | 끝부분 N KB |
| REQ-CHECKS-017 | 결과 상태 코드 pass/fail/none/missing/not-applicable + 결손 사유 | 없음 | WV:84(GATE_PASSED/GATE_FAILED 메시지) | 도입 (V1) | 최소 4종 |
| REQ-CHECKS-018 | 커밋 시점 검사는 스테이징 변경 중 paths에 맞는 파일만 | 없음 | FI:256(Step 5 결과 재사용) | 불필요 | |
| REQ-CHECKS-019 | verify 검사는 paths에 맞는 전체 파일, 대상 없으면 결손 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-020 | 비테스트 검사는 종료 코드로 판정, 대상 수 기록 | 부분 | WV 게이트(암묵적으로 종료 코드) | 부분 (V1) | |
| REQ-CHECKS-021 | `none = "<이유>"` 설계상 부재는 통과로 기록 | 없음 | WV:92("No bypassing") — 해당 없는 게이트를 건너뛸 수단이 없다 | 도입 (V1) | 이 저장소의 build·type-check에 바로 필요 |
| REQ-CHECKS-022 | 대상 테스트 파일을 테스트 단위로 묶음 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-023 | 단위를 골라 실행 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-024 | 전체 테스트 실행 | 부분 | WV:65-66(`pnpm test`, `pnpm test:coverage`) | 불필요 | 선언형으로 바뀌면 V1에 흡수 |
| REQ-CHECKS-025 | 실행마다 새 보고서 경로, 보고서 없으면 결손 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-026 | 하네스 결과 형식(JSON) | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-027 | 단위 판정: 실행된 테스트 0개는 결손 | 없음 | 없음 | 부분 | "테스트 0개 실행은 통과가 아니다" 한 규칙만 차용 |
| REQ-CHECKS-028 | vitest 해석기 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-029 | jest 해석기 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-030 | pytest 해석기 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-031 | go 해석기 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-032 | nextest 해석기 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-033 | command 해석기(변환 명령) | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-034 | 보고서 해석 실패는 결손 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-035 | 종료 코드는 실행 중단 판별에만 사용 | 없음 | 없음 | 불필요 | |
| REQ-CHECKS-036 | 작업 확인에 테스트 결과를 포함 | 부분 | FI:256(Step 5의 마지막 결과 줄을 인용해 판정), `agents/tdd-specialist.md:58-64`(RED 확인) | 불필요 | 에이전트 보고를 믿는 구조 |
| REQ-CHECKS-037 | 실행 기록(인자·시각·종료 코드·출력) | 없음 | 없음 | 부분 (V1) | |
| REQ-CHECKS-038 | 통과 기록을 트리 해시·선언 해시에 묶음 | 없음 | 없음 | 부분 (V1) | HEAD sha + 설정 해시 |
| REQ-CHECKS-039 | 기록 유효성과 무효 사유 표시 | 없음 | 없음 | 도입 (V1) | "코드가 바뀌었다" / "검사 설정이 바뀌었다" |
| REQ-CHECKS-040 | 편집 후 훅이 paths에 맞는 fix를 그 파일에 실행 | 부분 | ST:37-52(matcher `Edit`만), `hooks/prettier-format.js:11-27`(확장자·설정 파일 하드코딩) | 부분 (D1·N11) | Write·MultiEdit로 만든 파일은 대상이 아니다. D1 때문에 인자가 빈 값 |
| REQ-CHECKS-041 | fix가 파일을 바꾸면 additionalContext로 알림 | 없음 | `hooks/prettier-format.js:80-86`(stdio ignore, 출력 없음) | 도입 (N11) | 모델이 포맷된 파일을 낡은 내용으로 기억한다 |
| REQ-CHECKS-042 | fix 실패는 편집을 되돌리지 않고 한 줄 알림 | 없음 | `hooks/prettier-format.js:62-86`(모든 경로가 조용히 exit 0) | 부분 (N11) | |
| REQ-CHECKS-043 | 교정 결과는 통과 기록에 쓰지 않음 | 있음 | 훅 결과를 기록하는 곳이 없다 | 불필요 | |
| REQ-CHECKS-044 | 검사 실행은 외부 제공자에 연결하지 않는 내장 능력 | 있음 | WV(직접 실행), skill-registry 연결 없음 | 불필요 | |
| REQ-CHECKS-045 | 설정 파일을 읽지 못하면 오류 위치와 함께 종료, 모르는 절은 무시 | 부분 | DC:71(`JSON.parse` 예외 미처리 → 스택 추적), DC:72-80(모르는 키 무시) | 부분 (S2) | |

## 4. approval.md (REQ-APPROVAL-001~024)

| REQ ID | 요지(한 줄) | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-APPROVAL-001 | UserPromptSubmit 훅이 입력을 `inputs.jsonl`에 기록 | 없음 | ST:24-110(UserPromptSubmit 훅 없음) | 불필요 | 1차 §5 |
| REQ-APPROVAL-002 | 기록 위치는 cwd의 worktree | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-003 | 입력 기록 형식 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-004 | prompt_id 중복 방지 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-005 | 점유·단계와 무관하게 기록 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-006 | 깨진 줄 무시 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-007 | 트랜스크립트로 출처(사람/사람 아님/미확인) 판정 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-008 | 출처는 확인 시점에 판정 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-009 | 현재 세션 식별 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-010 | 후보 입력 선택 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-011 | 후보 입력이 기준 시각보다 뒤여야 통과 | 없음 | 없음 | 불필요 | 원칙("결정 대상이 생긴 뒤의 입력만 승인")은 S6 설계에 참고 |
| REQ-APPROVAL-012 | 문서 상태가 바뀔 때마다 시각 기록 | 부분 | DC:97·186(토픽 `updatedAt` 하나) | 부분 (S4) | 상태 이력 배열과 함께 |
| REQ-APPROVAL-013 | 배치 기록을 못 읽으면 확인을 통과시키지 않음 | 부분 | FI:56-75(`currentBatchRunning` stale 처리), DC:71(JSON 손상 시 전체 실패) | 불필요 | |
| REQ-APPROVAL-014 | 입력 하나로 여러 확인 허용 | 해당없음 | 입력 기록 체계 없음 | 불필요 | |
| REQ-APPROVAL-015 | 입력 내용을 해석해 판정하지 않음 | 해당없음 | TARGET은 모델이 응답을 해석(FI:154 "user's free reply") | 불필요 | |
| REQ-APPROVAL-016 | 확인 실패 시 상태를 바꾸지 않고 사유 안내 | 없음 | 없음 | 불필요 | |
| REQ-APPROVAL-017 | 확인 기록(prompt_id·시각·발췌) | 부분 | CSD:24-29(Early warning 선택, rejected 행 = 사용자 결정의 기록) | 부분 | 시각·응답 원문은 없다. 승인 기록을 `spec-decisions.md`에 한 줄 추가하는 것이 최소형 |
| REQ-APPROVAL-018 | 승인 요약(관문별 승인 시각·면제) | 없음 | `.harness/templates/pr-body.md:15-40`(승인·리뷰 요약 절 없음) | 부분 | REQ-REVIEW-042와 묶어 PR 본문 한 줄 |
| REQ-APPROVAL-019 | 사용자 결정을 기록하는 모든 명령은 확인 명령 | 부분 | RR:105-109(기각 승인), RR:83-95(조기 경보), FP:126-129(plan 승인), FI:117-154(Story 시작 승인), FI:309-322(commit y/n). DC:310-360(`force-state`는 확인 없음) | 부분 (S6) | spec 승인과 리뷰 통과 승인이 없다 |
| REQ-APPROVAL-020 | 다른 영역의 확인 명령과 기준 시각 | 부분 | 위와 같음. 배치 시작은 `--all`·설정(FI:41-47) | 불필요 | |
| REQ-APPROVAL-021 | 승인 요청 자료(직전 승인본과의 차이·지적·NOTE·반박·deferred) | 없음 | 없음 — 검색어 `approval`·`brief` | 부분 (S6) | spec 확정 전 요약: 회차 수, rejected 목록, NOTE, Open Questions |
| REQ-APPROVAL-022 | 리뷰 통과(reviewed) 뒤 승인 요청 후 대기 | 없음 | FS:242-255(READY → 곧바로 confirmed), PR:129(Codex가 `plan:confirmed`), FP:126-130(plan 승인은 리뷰 **전**) | 도입 (S6·N4) | |
| REQ-APPROVAL-023 | 다음 단계 작업 요청만으로는 승인으로 보지 않음 | 부분 | FP:59, FI:88-96, FR:32(phase:status 게이트가 차단) | 불필요 | 게이트가 같은 역할 |
| REQ-APPROVAL-024 | 응답이 모호하면 확인 명령을 실행하지 않고 다시 물음 | 부분 | `harness-guide.md`의 AskUserQuestion 규칙. 평문 y/n 질문(FP:99, FD:65-70, FI:309-322)에는 모호 응답 규칙 없음 | 부분 | "y/n이 아니면 같은 질문을 다시 한다" 한 줄 |

## 5. trace.md (REQ-TRACE-001~014)

| REQ ID | 요지(한 줄) | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-TRACE-001 | `trace check`·`trace list` 읽기 전용 명령 | 없음 | 없음 — 검색어 `trace`·`Covers` | 부분 (V3) | Goal ID ↔ Story 매핑 lint 스크립트 하나 |
| REQ-TRACE-002 | 선언 오류면 trace 명령 거부 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-003 | 표기 탐색 대상은 테스트 파일만 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-004 | `[trace] exclude` 제외 경로 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-005 | `[trace]` 설정 형식 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-006 | 표기 패턴 정규식(경계 조건 포함) | 없음 | TARGET의 ID 체계: `R<n>-<k>`(CSD:44), `T<n>.<m>`(`contracts/implementation-plan.md:49`) | 부분 (V3) | `G<n>` 패턴을 경계 조건과 함께 고정 |
| REQ-TRACE-007 | 바이너리 파일 제외 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-008 | ID → 표기한 테스트 파일 목록 | 없음 | 없음 | 보류 | |
| REQ-TRACE-009 | "있는 ID" = 확정본 + 진행 중 delta의 ADDED | 없음 | 없음 | 부분 (V3) | spec `## 2. Goals`의 `G<n>` 목록이 "있는 ID" |
| REQ-TRACE-010 | 끊어진 참조를 폐기 ID / 없는 ID로 구분 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-011 | `trace check`: 끊어진 참조가 있으면 실패 | 없음 | PRC:14-18·83-87(Goal↔Story 대응을 LLM이 판정) | 부분 (V3) | plan의 `Covers`가 없는 G를 가리키거나 어떤 G도 덮이지 않으면 실패. plan-review Check 1·8의 결정적 부분을 대체 |
| REQ-TRACE-012 | `trace list` | 없음 | 없음 | 불필요 | |
| REQ-TRACE-013 | 미검증 ID의 힌트 탐색 | 없음 | 없음 | 불필요 | |
| REQ-TRACE-014 | 힌트는 미검증·결손일 때만 | 없음 | 없음 | 불필요 | |

## 5.1 집계

| 명세 | REQ 수 | 있음 | 부분 | 없음 | 해당없음 | 도입 | 부분 도입 | 보류 | 불필요 |
|---|---|---|---|---|---|---|---|---|---|
| review.md | 46 | 0 | 23 | 22 | 1 | 7 | 29 | 5 | 5 |
| verify.md | 40 | 2 | 7 | 31 | 0 | 9 | 22 | 5 | 4 |
| checks.md | 45 | 2 | 7 | 35 | 1 | 7 | 15 | 0 | 23 |
| approval.md | 24 | 0 | 7 | 15 | 2 | 1 | 6 | 0 | 17 |
| trace.md | 14 | 0 | 0 | 14 | 0 | 0 | 4 | 1 | 9 |
| 합계 | 169 | 4 | 44 | 117 | 4 | 24 | 76 | 11 | 58 |

"있음" 4건(VERIFY-013·020, CHECKS-043·044) 가운데 3건은 "하지 않는다"는 요구가 기능이 없어서 충족된 것이다. 실질적으로 구현된 것은 VERIFY-020(merge-base 대비 diff) 하나다.

## 6. 1차 분석에 없던 발견

### N1. PR #55의 수렴 장치는 루트 실행본에 전혀 없다 (1차의 "추정"을 확정)

- 근거: 루트에는 `.claude/skills/flow-spec/references/review-reflection.md`와 `.harness/contracts/spec-decisions.md`가 없다. `flow-spec/SKILL.md`, `spec-review/SKILL.md`, `checklist-template.md`, `contracts/spec-review.md`, `flow-done/SKILL.md`는 `src/`와 내용이 다르다(`cmp`로 확인).
- 실측: `docs/_local/backlog/review-engine-select/`의 보고서 10건(NOT READY 9, READY WITH NOTE 1)에는 `[B<n>]` 항목이 0건이고 `spec-decisions.md`도 없다. B1–B5 기준, 결정 기록, 조기 경보 가운데 어느 것도 적용되지 않았다.
- 제안: PR #55가 수렴에 미친 효과는 아직 한 번도 측정되지 않았다. review-convergence-2를 설계하기 전에 self-sync(D3)를 먼저 하고 PR #55가 적용된 상태로 토픽 하나를 돌려 기준선을 잡는다.

### N2. 어댑터의 "Parsing the Decision" 블록이 `codex exec`를 한 번 더 포함한다

- 근거: FS:208과 FP:182는 "Invocation Pattern → Parsing the Decision" 순으로 따르라고 한다. Invocation Pattern(AD:116-130)이 `codex exec -s workspace-write`를 실행하고, Parsing the Decision(AD:194-218)은 `BEFORE_FILES` 기록 → `codex exec "spec-review …"`(AD:203) → 차집합 순서의 블록이다. AD:203에는 `-s workspace-write`와 timeout이 없고, `PATTERN`은 `spec-review-*.md`로 고정이다(AD:196, plan은 주석으로만 안내).
- 영향(추정): 두 절을 글자 그대로 따르면 리뷰가 두 번 실행되거나, 두 번째 블록만 실행해 샌드박스 플래그·timeout 없이 돈다. 두 번 실행되면 NOT READY 보고서가 2개 생겨 `count`(RR:30)가 2씩 늘고 첫 보고서는 반영되지 않는다.
- 제안: 두 절을 한 스크립트(`review-run.js <spec|plan>`)로 합친다. 스크립트가 전후 목록 기록, 실행, 새 파일 식별, 형식 확인, 판정 계산을 한다. R2의 구현 위치이기도 하다.

### N3. plan 리뷰는 수렴 기억이 전혀 없고, 수동 경로는 리뷰 결과를 플래너에게 넘기지 않는다

- 근거: 수동 재진입 표 FP:221은 `plan:ready` + NOT READY일 때 "플래너 재호출 (Step 4로 돌아가기)"다. Step 4가 플래너에게 넘기는 입력(FP:113-117)은 토픽 이름, spec 경로, 의존성 분석, 형식 지시뿐이다. 리뷰 보고서 경로나 Required Fixes는 없다. `agents/planner.md`에도 리뷰 보고서를 읽으라는 지시가 없다(검색어 `review`·`planReview`).
- 자동 경로 FP:189-190은 "Required Fixes를 plan에 반영"만 하고 기록·분류·기각 절차가 없다.
- 실측(`docs/_local/done/*/plan-review-*.md`의 Decision 집계): plan NOT READY는 message-catalogs 20, spec-review-convergence 7, flow-init-language-block 6, language-resolution 4, doc-format-unification 4, script-messages-en 3, cross-platform-support 1로 합계 45다. 1차 분석은 spec 쪽 횟수만 인용했다.
- 제안: R6(plan에 B코드·결정 기록)에 더해, 수동 경로에서 플래너를 재호출할 때 최신 `planReview` 경로와 "지적된 Story만 고친다"는 지시를 넘긴다. 이 두 줄 수정은 R6과 따로 먼저 할 수 있다.

### N4. 사용자 승인과 리뷰의 순서가 뒤집혀 있다

- 근거: plan은 리뷰 전에 사용자 승인을 받는다(FP:126-130). 그 뒤 리뷰 반영 수정(FP:190)과 NOTE 반영(FP:187)은 사용자에게 보이지 않고, 확정은 Codex가 한다(PR:129). spec은 승인 단계 자체가 없다(FS:242-255).
- 결과: 사용자가 승인한 plan과 `plan:confirmed`가 된 plan이 다른 문서일 수 있다. SOURCE는 리뷰 통과 → 승인 요청 자료 → 승인 순서다(REQ-APPROVAL-021·022).
- 제안: S6을 "승인 단계 추가"가 아니라 "plan 승인 시점을 리뷰 뒤로 옮김"으로 정의한다. 리뷰 전 단계는 초안 확인으로 남기고 confirmed 직전에 AskUserQuestion으로 승인받는다.

### N5. READY WITH NOTE 뒤의 문서 수정은 아무도 다시 보지 않는다

- 근거: FS:243은 NOTE 가운데 "factual inaccuracies, missing context, missing Open Questions"를 반영한 뒤 Step 6에서 confirmed로 넘긴다. FP:187도 같다. plan은 Codex가 이미 `plan:confirmed`로 바꾼 뒤(PR:129)에 에이전트가 수정한다.
- SOURCE는 이 경우를 가벼운 재리뷰(REQ-REVIEW-033·034)로 닫고, 애초에 "반영하면 동작·범위가 바뀌는 지적은 note가 아니다"(REQ-REVIEW-014)로 NOTE의 범위를 좁힌다.
- 제안(작은 것부터): ① READY WITH NOTE면 NOTE를 반영하지 않고 confirmed로 가는 것을 기본으로 한다. ② 반영하려면 사용자에게 diff를 보여 주고 승인받는다. ③ 반영이 Goals·Decisions·Architecture 절을 건드리면 다시 리뷰한다.

### N6. Open Questions가 B2의 탈출구다

- 근거: B2는 "결정이 스펙에 없고 Open Questions에도 없음"(CSR:59), 매핑은 SRC:22·26이다. 가장 싼 accept는 그 결정을 Open Questions에 옮겨 적는 것이고 FS:243도 "add missing Open Questions"를 NOTE 반영으로 허용한다. Open Questions 항목에는 상태(open/deferred/resolved)가 없고(`contracts/spec.md:42`), `/flow-plan` 게이트는 phase:status만 본다(FP:59).
- 결과: 구현 범위에 영향을 주는 미결 결정이 남은 채 `spec:confirmed`가 될 수 있다. SOURCE는 open 미결 항목이 있으면 리뷰 시작을 거부한다(REQ-REVIEW-003). deferred에는 사유·결정 단계·검증 방법을 요구한다(REQ-REVIEW-014).
- 제안: Open Questions 항목에 `Status: open | deferred(<사유>) | resolved(<결정>)`를 둔다. open이 남으면 리뷰를 요청하기 전에 AskUserQuestion으로 묻는다. 이것이 R1(질문 채널)의 입구가 된다. 리뷰어가 낸 질문도 같은 형식으로 스펙에 남는다.

### N7. 최종 리뷰가 스펙 적합성을 보지 않고, 리뷰어에게 범위가 전달되지 않는다

- 근거: FR:95-106의 검토 항목은 품질·아키텍처·커버리지·성능·보안이다. "스펙의 Goals가 구현됐는가", "스펙에 없는 변경이 있는가"(REQ-VERIFY-023의 1·3번)가 없다. FR:85-93의 위임 지시에는 Language 줄만 있고 diff 범위나 spec·plan 경로를 넘기라는 지시가 없다. CR:28과 `agents/security-reviewer.md:24`는 `git diff`(작업 트리)로 시작하는데, Story별 커밋 뒤에는 작업 트리가 비어 있다.
- 실측: `docs/_local/done/spec-review-convergence/review-report-261130010430.md`에서 리뷰어는 `git diff origin/experiment/harness-v2...HEAD`를 썼다. 메인 에이전트가 알아서 범위를 넘긴 것이고 스킬이 보장한 것은 아니다.
- 스펙 대비 구현 대조는 지금 `/flow-docs`가 문서를 쓰면서 처음 한다(FD의 goal-change 감지, FD:119). 리뷰가 끝난 뒤다.
- 제안: FR Step 5의 위임 프롬프트에 `<pullRemote>/<baseBranch>...HEAD` 범위, spec 경로, plan 경로를 넣는다. code-reviewer 검토 항목에 "Goals 미구현"과 "스펙 밖 변경"을 추가한다.

### N8. `/flow-review`는 재진입할 수 없고 되돌아가는 전이를 실행하는 스킬이 없다

- 근거: 게이트는 `impl:in-progress`만 통과시킨다(FR:32, 메시지 "impl:in-progress 상태여야 합니다"). Step 3에서 `review:in-progress`로 바뀐 뒤 세션이 끊기면 다시 실행할 수 없다. 전이표에는 `review:in-progress → impl:in-progress`와 `docs:generated → review:in-progress`가 있지만(DC:22-23) `--phase=impl`을 호출하는 곳은 FI:92(plan:confirmed에서 진입)뿐이다(`src/.claude`, `src/.codex` 검색).
- `SAVED_SHA`는 셸 변수다(FR:67). Bash 호출 사이에 유지되지 않아 모델의 기억에 의존한다.
- 제안: FR 게이트를 상태 표로 바꾼다(`impl:in-progress` → 시작, `review:in-progress` → 재개: 최신 `review-report-*.md`가 없으면 Step 4부터). `SAVED_SHA`는 `set-field --field=reviewBaseSha`로 저장한다.

### N9. Resolution 알고리즘은 실제 보고서에서 지켜지지 않는다

- 근거: 계약은 "새 커밋이 있으면 CRITICAL·HIGH는 `fixed`, MEDIUM·LOW는 `deferred`"다(CRR:71-76, FR:194-204). 실제 `review-report-261130010430.md:172-182`에는 MEDIUM 3건과 LOW 1건이 `fixed`로 적혀 있다. 모델이 실제로 고친 것을 사실대로 적었고 규칙이 현실과 맞지 않았다.
- 1차 R9는 "새 커밋만 있으면 fixed로 표시한다"는 과대 표시만 지적했다. 실제로는 규칙이 무시되고 있고, 무시한 쪽이 옳다.
- 제안: 지적마다 ID를 붙이고 `fixed <commit sha>` / `deferred <사유>`를 건별로 적는다. `fixed`는 그 sha가 `SAVED_SHA..HEAD`에 있는지 스크립트로 확인한다.

### N10. 검증이 리뷰 뒤에 있고, `/flow-verify`는 게이트·상태·기록이 없다

- 근거: 순서는 review → verify다(FR:237, `development-workflow.md`). FV는 19줄이고 phase를 읽지도 쓰지도 않는다. `/flow-docs`의 게이트는 `review:in-progress`다(FD:55-58). 검증을 통과한 흔적을 찾지 못하면 `y` 한 번으로 넘어간다(FD:65-70, 메시지 `VERIFY_NOT_PASSED`). `/flow-pr`에는 검증 확인이 없다. `git-workflow.md`의 체크리스트만 "/flow-verify 통과"를 요구한다.
- 이 저장소에서는 Gate 1 `pnpm build`(WV:36)가 `package.json`이 없어 실패하고, WV:39는 그때 build-error-resolver를 부르라고 한다. WV:92는 건너뛰기를 금지한다. 글자대로 따르면 통과할 수 없다(실행 결과는 추정).
- SOURCE는 "검증을 통과한 코드만 리뷰한다"(REQ-VERIFY-019).
- 제안: V1을 도입할 때 순서를 verify → review로 바꾸거나 FR Step 1이 HEAD와 일치하는 통과 기록을 요구하게 한다. `none`(REQ-CHECKS-021)을 함께 넣어야 이 저장소에서 통과할 수 있다.

### N11. 훅이 고쳐져도(D1) 결과가 모델에 닿지 않는다

- 근거: `hooks/type-check.js:47-53`은 `console.warn` 후 exit 0, `hooks/console-log-audit.js:52-63`도 같다. `hooks/git-push-review.js:19-27`은 `console.log` 후 exit 0이다. `hooks/prettier-format.js:80-86`은 출력이 없다.
- Claude Code 훅 규약상 PostToolUse·PreToolUse·Stop 훅의 exit 0 출력은 모델 컨텍스트에 들어가지 않는다. 모델에 전달하려면 exit 2의 stderr나 JSON 출력(`additionalContext`, `decision`)이 필요하다. 이 저장소에서 실측하지는 않았다(**추정**, 공식 훅 문서로 확인 필요).
- 추가로 PostToolUse 훅의 matcher가 `Edit`뿐이다(ST:37·46). Write로 새로 만든 `.ts` 파일은 type-check·prettier 대상이 아니다.
- 제안: D1을 고칠 때 출력 채널(REQ-CHECKS-041·042의 `hookSpecificOutput.additionalContext`)과 matcher(`Edit|Write|MultiEdit`)를 같이 고친다. 인자만 고치면 훅은 돌지만 효과가 없다.

### N12. 리뷰어 시간 상한을 올리려면 백그라운드 실행이 필요하다

- 근거: 1차 R10은 "120초 → 상향, 비용 하"로 적었다. Bash 도구의 포그라운드 한도는 최대 10분이다. SOURCE의 20분 상한(REQ-REVIEW-010)은 백그라운드 실행과 완료 대기(REQ-REVIEW-012)가 전제다.
- 제안: 상한을 10분 미만(예: 540초)으로 올리고 Bash `timeout`을 명시하는 안이 비용 하다. 그 이상은 `run_in_background` + "대기 중 대상 문서 편집 금지" 규칙과 묶는다(비용 중).

### N13. 리뷰어는 직전 보고서만 읽으므로 오래된 Round의 accepted 행은 요약만으로 판정한다

- 근거: SR:38-42와 SR:87은 "previous report"(파일명 정렬 첫 파일) 하나만 읽게 한다. 2a.3(SR:103)은 모든 Round의 `accepted` 행이 해결됐는지 확인하라고 한다. 3회차 이후에는 Round 1의 원문 보고서를 읽으라는 지시가 없어 `Fix` 요약 셀만 남는다.
- 이미 알려진 문제다. `review-report-261130010430.md:179`에 "Codex가 이전 Round 보고서 원문을 읽을 수단이 없어 지시가 모호함"이 LOW·deferred로 남아 있다.
- 제안: REQ-REVIEW-015·025처럼 하네스가 "처리된 지적 목록"(ID, 원문 첫 줄, 처리 방식, 기각 사유)을 한 파일로 조립해 넘긴다. 리뷰어가 옛 보고서를 찾아 읽을 필요가 없어진다.

### N14. Required Fixes가 0건으로 파싱되는 NOT READY는 문서를 바꾸지 않고 다시 리뷰한다

- 근거: `latest_fix_count`는 `## Required Fixes` 아래의 `^- ` 줄만 센다(RR:22, CSD:100). 번호 목록, 들여쓴 항목, 다른 제목이면 0이 된다. 그러면 표 머리만 있는 Round가 "완료"로 판정되고(RR:68의 e행, `missing_rows=none`), W3은 할 일이 없으며, 호출 Step은 `spec:drafting` → 재리뷰로 간다(FS:216-222, FS:233-241).
- 이미 알려진 문제다. 같은 보고서 177행에 LOW·deferred로 남아 있다.
- 제안: 형식 확인(R2)에 "Decision이 NOT READY면 Required Fixes ≥ 1, 모든 항목이 `- [B<n>]`으로 시작" 규칙을 넣고, 어긋나면 반영하지 않고 실행 실패로 처리한다(REQ-REVIEW-018).

### N15. Story 단위 리뷰의 지적은 어디에도 남지 않는다

- 근거: FI:211-227은 code-reviewer를 부르고 "Immediate feedback + fixes"만 한다. 고치지 않은 MEDIUM·LOW를 기록하는 곳이 없어 최종 리뷰(FR)가 받지 못한다. SOURCE는 이를 "모은 NOTE"로 verify 리뷰 입력과 통과 보고서에 넣는다(REQ-VERIFY-021·032).
- 제안: `docs/_local/active/<topic>/story-notes.md`에 Story별 미해결 지적을 한 줄씩 누적하고 FR Step 5의 입력에 넣는다.

### N16. Codex 스킬의 평문 질문은 `codex exec`에서 답할 수 없다

- 근거: SR:134(`SPEC_REVIEW_TARGET`)와 PR:58-60(`REVIEW_TARGET_CONFIRM`)은 평문 질문 후 응답을 기다린다. 어댑터는 `codex exec … < /dev/null`로 부른다(AD:126). 경로 불일치가 생기면 응답할 사람이 없다(동작은 **추정**).
- 자동 경로는 FS:200에서 `current_topic`을 맞추므로 드문 경우다. 리뷰어가 상태를 쓰지 않게 되면(R3) 이 질문 자체가 사라진다.

### N17. 로컬 Codex CLI는 SOURCE가 요구하는 플래그를 지원한다

- 근거: 이 머신의 `codex exec --help`에 `-s, --sandbox`, `--ephemeral`, `--output-schema <FILE>`, `-o, --output-last-message <FILE>`, `--json`이 있다.
- 의미: R2·R3을 "보고서 Markdown을 파싱해 재계산"이 아니라 "스키마로 받은 JSON에서 계산 + 하네스가 Markdown 보고서를 렌더링"으로 구현할 수 있다. Markdown 파서를 키워 온 RR:22의 한 줄 스크립트(약 4,000자)를 대체할 수 있다. review-engine-select의 다른 엔진(agy, Claude)이 같은 스키마를 낼 수 있는지는 확인하지 못했다.

### N18. plan 리뷰가 보고서를 쓴 뒤 상태를 못 바꾸면 재진입 표에 맞는 행이 없다

- 근거: Codex plan-review는 보고서 → `update-state` → `set-field` 순으로 쓴다(PR:121-132). 120초 timeout(AD:141)이 그 사이에 끊으면 상태는 `plan:reviewing`인데 새 보고서는 있다. FP:219-223의 표에는 `plan:reviewing` + "Decision 있음" 행이 없다. 표가 exhaustive하지 않아 `component-boundaries.md`의 Flow Gate Pattern과도 어긋난다.
- 제안: R3으로 해결된다. 그 전에는 표에 "(그 외) → 상태와 보고서가 어긋남을 알리고 정지" 행을 추가한다.

### N19. 수동 검증 항목이라는 개념이 없어 LLM이 모든 완료 기준을 판정한다

- 근거: FI:229-262는 모든 Completion Criterion을 LLM이 점검하고 `[x]`로 바꾼다. 사람이 봐야 하는 기준(화면, 실제 세션 동작 등)은 FI:258의 `evidence-not-available` FAIL로만 표현된다.
- 제안: Completion Criteria에 `(manual)` 표기를 허용한다. `/flow-impl`은 그 항목을 건드리지 않고, `/flow-verify`(또는 `/flow-review` 끝)에서 AskUserQuestion으로 "확인함 / 실패(사유)"를 받아 검증 기록에 남긴다(REQ-VERIFY-010·014·015·017의 최소형).

## 7. 1차 분석 정정

### C1. "재리뷰는 diff만 본다"는 SOURCE에 없다 (§2-2의 ③, R5)

1차 분석은 수렴의 세 번째 축을 "재리뷰는 바뀐 부분(diff)과 그 영향만 본다. 1회차는 전체, 2회차부터는 변경분만"으로 적고 REQ-PLAN-028·SPEC-019·VERIFY-022를 근거로 들었다. 세 요구사항은 그렇게 말하지 않는다.

| 인용된 REQ | 실제 내용 |
|---|---|
| REQ-PLAN-028 | "**직전 승인본**이 있으면" diff를 더한다. "처음 승인 전의 리뷰에는 위 항목이 없다." 승인된 plan을 고쳐 다시 승인받을 때의 규칙이다 |
| REQ-SPEC-019 | 재승인 리뷰에 직전 승인본의 미결 항목 ID 목록을 넣는다. diff 한정 규칙이 아니다 |
| REQ-VERIFY-022 | 수정 diff를 **더한다**. "전체 diff도 함께 있다." REQ-VERIFY-023은 "재리뷰의 판단은 전체 diff로 한다"고 명시한다 |

SOURCE에서 diff만 보는 리뷰는 가벼운 재리뷰(`--notes`, REQ-REVIEW-033·034)뿐이고 READY WITH NOTE 뒤에만 쓴다. yoshi-saddle에서 문제가 된 "첫 승인 전 NOT READY 반복" 구간에서는 SOURCE도 매 회차 문서 전체를 다시 본다.

SOURCE의 실제 수렴 장치는 다음 여섯 가지다.

1. 처리된 지적 목록을 지시문에 넣고 다시 내지 말라고 한다(REQ-REVIEW-025·014).
2. 결정이 필요한 지적은 질문으로 보낸다(REQ-REVIEW-014·023).
3. 판정을 하네스가 계산한다(REQ-REVIEW-019).
4. 상한에 닿으면 사람이 확인한다(REQ-REVIEW-028~031).
5. open 미결 항목이나 형식 검사 실패가 있으면 리뷰를 시작하지 않는다(REQ-REVIEW-003).
6. 반영하면 동작이 바뀌는 지적은 note가 아니다(REQ-REVIEW-014·019의 `behavior_impact`).

따라서 R5는 SOURCE 근거가 없는 yoshi-saddle 고유 제안으로 다시 분류해야 한다. 도입한다면 "앞 회차에서 통과한 체크는 변경된 절에 한해 다시 판정한다" 같은 규칙을 직접 설계해야 하고, 리뷰어가 변경되지 않은 절의 문제를 놓치는 위험을 따로 평가해야 한다. 권장 순서 2번(review-convergence-2)에서 R5의 우선순위는 5번(N6)과 1번(N13)보다 낮다.

### C2. "PR #55 장치가 적용되지 않았을 가능성(추정)"은 확정이다 (§3 말미)

N1의 근거대로 루트에는 해당 파일이 없고 review-engine-select의 보고서·폴더에 흔적이 없다.

### C3. "yoshi-saddle에는 ③의 일부만 있다"는 부정확하다 (§2-2)

`src/` 기준으로 장치별로 보면 다음과 같다.

| SOURCE 장치 | `src/`의 PR #55 | 차이 |
|---|---|---|
| 질문 채널(①) | 일부 있음: 기각(RR:105-109)과 조기 경보(RR:83-95)에서만 사용자에게 묻는다 | 결정형 지적(B2)은 기본 accept(RR:101)라 에이전트가 답을 쓴다 |
| 판정 계산(②) | 없음 | 헤더 Decision을 읽는 위치만 고정했다(CSD:98). 일치 검증은 없다 |
| 상한(③의 뒷부분) | 있음: count>3 또는 줄 수 1.5배(RR:42) | spec만. 값 고정. 자동 루프의 `max_attempts=3`은 호출마다 초기화된다(FS:203) |
| 처리된 지적 | 일부 있음: `spec-decisions.md` | Required Fixes만, spec만, 오래된 Round는 요약만(N13) |
| 시작 전 검사 | 없음 | N6 |
| note/fail 경계 | 있음: B1–B5(CSR:52-64) | SOURCE보다 좁고 닫힌 기준이다. 대신 NOTE 반영이 재리뷰 없이 들어간다(N5) |

루트 실행본에는 위 가운데 아무것도 없다(C2).

### C4. "이미 반영된 것: 재제기 금지, addressed 확인, 조기 경보, TRUST BOUNDARY"에는 단서가 필요하다 (§5)

| 1차의 표현 | `src/`에서 확인한 것 | 빠진 단서 |
|---|---|---|
| 재제기 금지(Anchor) | SR:104-109. rejected 행의 Anchor 줄이 스펙에 그대로 있으면 같은 지적을 내지 않는다 | ① "같은 지적"은 Anchor 줄이나 그와 충돌하는 줄을 근거로 삼을 때만이다(SR:104). 다른 문단을 근거로 하면 새 지적이 된다. ② 재제기 조건은 Anchor 줄의 존재뿐이고 기각 사유는 판단에 쓰지 않는다(SR:109). SOURCE는 "반박은 사유를 보고 다시 판단"(REQ-REVIEW-014). ③ 대상 줄 1개를 인용할 수 없는 지적은 기각할 수 없다(RR:102-103). ④ 다른 accepted 수정이 그 줄을 고치면 `reopens`로 되살아난다. ⑤ plan에는 없다 |
| addressed 확인 | SR:103. accepted 행이 해결됐는지 매 회차 확인 | 오래된 Round는 원문이 없다(N13). 행 수가 회차마다 늘어난다 |
| 조기 경보 | RR:83-95 | spec만. CONTINUE는 계수를 되돌리지 않는다. 반복 지적 묶음이 없다(1차 R7과 같음) |
| TRUST BOUNDARY | FS:214, RR:12, SR:86, FP:189 | FP:190은 바로 다음 줄에서 Required Fixes 전량 반영을 지시한다. FR에는 없다(REQ-REVIEW-016 행) |

네 장치 모두 spec 리뷰 전용이다. 루트에는 배포되지 않았다.

용어도 어긋난다. TARGET의 `accepted`는 "수정 요구를 받아들여 반영함"이고 SOURCE의 `accepted`는 "NOTE를 반영하지 않고 승인함"이다. TARGET의 `accepted`에 대응하는 SOURCE 용어는 `addressed`다. R6을 설계할 때 SOURCE 표를 그대로 옮기면 뜻이 뒤바뀐다.

### C5. R1의 "답을 spec-decisions에 기록"만으로는 리뷰어가 다시 묻는다

SOURCE는 사용자의 답을 스펙 문서 안의 해결된 미결 항목으로 남긴다(REQ-SPEC-022). 리뷰어 지시문은 "같은 결정이 해결한 항목으로 있으면 다시 묻지 않는다"(REQ-SPEC-020). 답은 스펙의 `## 4. Decisions`(또는 상태가 붙은 Open Questions, N6)에 써야 한다. `spec-decisions.md`에는 질문 ID와 처리 방식만 남긴다.

### C6. R4의 "파일명 정렬로 최신 리뷰를 고른다"는 spec 수동 경로에만 해당한다

- 자동 경로는 실행 전후 파일 목록의 차집합으로 "이번 실행이 만든 파일"을 고른다(AD:199-214).
- plan 재진입은 `planReview` 포인터 필드를 읽는다(FP:213-216). 파일명 정렬이 아니다.
- "해시 필드가 없다"(DC:145-155)는 맞다.

### C7. R9의 "새 커밋이 있기만 하면 fixed로 표시한다"는 규칙의 서술이고 실제 동작이 아니다

N9대로 실제 보고서는 그 규칙을 따르지 않았다. 결함은 "과대 표시"가 아니라 "계약과 실제의 불일치 + 건별 근거 부재"다.

### C8. R10의 "120초, 재시도 없음"에 빠진 사실

- timeout 바이너리(`gtimeout`·`timeout`)가 없으면 시간 상한이 아예 없다(AD:68-70, AD:124-129).
- AD:203 블록의 호출에는 timeout이 없다(N2).
- 상한 상향의 비용은 "하"가 아니다(N12).

### C9. S6의 "READY면 곧바로 confirmed"는 spec만 설명한다

plan은 Codex가 직접 `plan:confirmed`로 바꾸고(PR:129) 사용자 승인은 리뷰 전에 있다(N4). S6의 범위에 "plan 승인 시점 이동"을 넣어야 한다.

### C10. V1의 "관문이 공허하다"는 약한 표현이다

이 저장소에서는 공허하게 통과하는 것이 아니라 글자대로는 통과할 수 없다(N10). 또 `/flow-verify`를 건너뛰어도 흐름이 막히지 않는다는 점이 빠져 있다.

### C11. §5의 "AskUserQuestion 응답이 곧 사용자 입력"은 AskUserQuestion을 쓰는 곳에서만 성립한다

- plan 전환 확인(FP:99), 검증 미통과 계속(FD:65-70), commit 확인(FI:309-322)은 평문 y/n이다.
- Story 시작 승인은 "user's free reply"다(FI:154).
- `batch + auto_start + auto_commit`이면 Story 1 이후 사람 관문이 모두 없어진다(FI:466).
- `force-state`는 확인 없이 실행된다(DC:310-360).

훅 기반 출처 판정을 도입하지 않는다는 결론은 유지한다. 다만 "위조 위협이 약하다"가 아니라 "승인 지점이 적고 일부는 모델의 해석에 달려 있다"가 현재 상태다.

## 8. 설계 관찰: 리뷰 루프의 상태 기계

### 8.1 나란히 놓기

| 항목 | SOURCE (review.md + STATE-025~030·045) | TARGET spec 루프 (`src/`, PR #55 포함) | TARGET plan 루프 | TARGET 최종 리뷰 (`/flow-review`) |
|---|---|---|---|---|
| 상태 | 문서별 `drafting → reviewing(실행 번호, 대상 해시) → reviewed → confirmed(승인 기록)` | `spec:drafting ↔ spec:reviewing → spec:confirmed`(DC:15-17). reviewed 없음 | `plan:ready ↔ plan:reviewing → plan:confirmed`(DC:18-20) | `impl:in-progress → review:in-progress`(DC:21-22). 회차 상태 없음 |
| 회차 식별 | 실행 번호 + 대상 해시. 다르면 결과 미적용 | 보고서 파일명 타임스탬프. 자동은 차집합(AD:199-214), 수동은 정렬 최신(FS:230). 해시 없음 | `planReview` 포인터(PR:129-132) | 없음. 보고서는 끝에 1개(FR:214) |
| 시작 전 조건 | 상태, open 미결 없음, 형식 검사 통과, 선행 문서 승인, 사람 입력(질문·상한 뒤) | phase:status(AD:44-50), Codex 가용성(AD:74-86) | 같음 + `spec:confirmed`(FP:59) | `impl:in-progress`, 미완료 Story 없음(FR:32-55) |
| 리뷰어에게 주는 입력(매 회차) | 하네스가 조립해 stdin으로: 공통 규칙 + 단계 규칙 + 실행 정보 + 문서 전문·관련 확정본 경로 + **이 승인 주기의 모든 지적과 처리 방식**. 저장되어 재현 가능 | 한 줄 프롬프트(AD:126). 리뷰어가 스스로 읽음: spec 전문, `spec-decisions.md` 전체, 직전 보고서 1개, 프로젝트 규칙, 계약(SR:82-88). 저장 안 됨 | 한 줄 프롬프트. plan·spec 전문, git-workflow, commit-scopes(PR:79-85). **이전 회차 정보 없음** | 메인이 계산한 범위(FR:79). 에이전트에 넘길 입력은 미정의(FR:85-93). spec·plan 미전달 |
| 지적으로 인정되는 것 | `fail` 지적, `behavior_impact`가 참인 `note`, 질문. 처리된 지적 가운데 rebutted·accepted는 내용이 바뀌지 않으면 다시 내지 않음 | 8개 체크 가운데 B1–B5에 해당해 FAIL인 것의 Required Fix(CSR:52-64). 그 밖은 NOTE. rejected + Anchor 존재면 제외(SR:107) | 8개 체크의 FAIL. 닫힌 기준 없음(PRC:72 "NOTE or FAIL", PRC:43 "1건 NOTE, 2건 이상 FAIL") | CRITICAL·HIGH(FR:108-116, CR:126-130) |
| 판정 주체 | 하네스가 출력에서 계산. 리뷰어는 판정 필드를 내지 못함 | 리뷰어가 Decision을 씀(SR:111-119). Claude가 헤더 한 줄을 읽음(AD:217, CSD:98) | 리뷰어가 Decision을 쓰고 **상태도 직접 바꿈**(PR:125-130) | 리뷰어 에이전트가 심각도를 매기고 메인 에이전트가 해석 |
| 지적 처리 주체 | 에이전트가 고치거나 반박(사유 기록). 질문은 사용자가 답함 | 기본 accept. 기각 후보는 건별 사용자 승인(RR:101-109). 결정 기록 후 스펙 수정(RR:111-126) | 에이전트가 전량 반영(FP:190). 수동 경로는 플래너를 다시 호출(FP:221) | 메인 에이전트가 CRITICAL·HIGH 수정(FR:116) |
| 통과 뒤 | `reviewed` → 승인 요청 자료 → 사용자 승인 → `confirmed`(대상 해시 기록) | NOTE 일부 반영 → 곧바로 `spec:confirmed`(FS:242-255) | Codex가 `plan:confirmed`. 그 뒤 NOTE 반영(FP:187) | 보고서 작성 후 다음 단계 안내(FR:231-237) |
| 종료(정지) 조건 | READY·READY WITH NOTE / 상한 도달(사람 확인 필요) / 질문(사람 입력 필요) / 리뷰어 사용 불가 / 시작 조건 거부 | READY 계열 / 자동 루프 `attempt > 3`(FS:221) / 조기 경보의 STOP·REWORK(RR:92-94) / 기록 불완전(RR:69) / Codex 사용 불가(FS:209) | READY 계열 / 자동 루프 `attempt > 3`(FP:196) / Codex 사용 불가 | 명시된 조건 없음 |
| 문서가 리뷰 중·후에 바뀌면 | 해시 불일치 → 결과 미적용, `drafting`으로 강등 | 감지하지 못함 | 감지하지 못함 | 감지하지 못함 |

### 8.2 TARGET 루프가 끝나지 않을 수 있는 지점

**spec 루프**

1. **결정 증식.** B2("결정이 스펙에 없음")가 기본 accept(RR:101)라 에이전트가 결정을 써 넣는다. 다음 회차는 스펙 전체를 다시 판정하므로(SR:42) 새 결정에 대한 B1·B2가 다시 나온다. 줄 수 1.5배 경보(RR:42)가 유일한 제동이고 사용자가 CONTINUE를 고르면 계속된다. 기준 줄 수는 REWORK 뒤에만 다시 잡힌다(CSD:52).
2. **상한이 호출마다 초기화된다.** `attempt`는 세션 변수다(FS:203). 3회 뒤 멈춰도 `/flow-spec`을 다시 부르면 1부터 센다. review-engine-select의 보고서 시각이 16:14·16:20·16:22와 16:48·16:51·16:53으로 3개씩 묶여 있어 이 동작과 일치한다. 영속 제동은 조기 경보(count>3)뿐이고 `src/`에만 있다.
3. **변경 없는 재리뷰.** Required Fixes가 0건으로 파싱되는 NOT READY(N14)는 스펙을 바꾸지 않고 다시 리뷰한다. 모든 항목을 기각한 Round도 스펙이 바뀌지 않는다. 이때 종료는 리뷰어가 2a.6(SR:107)을 지켜 그 체크를 NOTE로 내리는 데 달려 있다.
4. **기각 우회.** 기각된 지적을 다른 문단을 근거로 다시 내면 "새 지적"이다(SR:104). 하네스는 이를 검출하지 못한다. 사용자가 다시 기각해야 한다.
5. **판정과 내용의 불일치.** READY인데 FAIL 체크가 있으면 그대로 confirmed가 된다(fail-open). NOT READY인데 항목이 없으면 3번이 된다. 어느 쪽도 검출하지 않는다(AD:217).
6. **이중 실행.** N2대로 한 회차에 보고서가 2개 생기면 `count`가 실제보다 빨리 늘고 첫 보고서의 지적은 반영되지 않는다(추정).
7. **수동 경로의 낡은 보고서.** 스펙을 고친 뒤 리뷰를 다시 돌리지 않고 `/flow-spec`을 부르면 "최신 보고서"(FS:230)가 고치기 전 스펙에 대한 것이어도 READY면 confirmed가 된다. 무한 루프는 아니지만 잘못된 종료다(1차 R4의 구체 사례).

**plan 루프**

8. **기억 없음.** 리뷰어 입력에 이전 회차가 없다(PR:79-85). 닫힌 차단 기준도 없다. 매 회차가 독립 표본이라, 8개 체크 가운데 하나라도 FAIL이 날 확률이 낮아지지 않으면 기대 회차 수가 줄지 않는다. 실측 plan NOT READY 45건(N3)이 이를 보여 준다.
9. **수동 경로의 재계획.** NOT READY면 리뷰 보고서 없이 플래너를 다시 호출한다(FP:221, FP:113-117). 새 plan은 지난 지적을 반영한다는 보장이 없고 새 지적을 만든다.
10. **조기 경보 없음.** plan에는 count 기반 영속 제동이 없다. 자동 루프의 `attempt`(FP:177)는 2번과 같다.
11. **상태 어긋남.** N18의 경우 재진입 표에 맞는 행이 없어 진행도 정지도 정의되지 않는다.

**최종 리뷰와 Story 리뷰**

12. **"수정 후 재리뷰"에 상한이 없다**(FR:116). 재리뷰 범위와 재실행할 리뷰어도 정해져 있지 않다. 수정 커밋이 새 HIGH를 만들면 끝이 없다. SOURCE는 verify 상한 3이다(REQ-REVIEW-029).
13. **Story 리뷰의 자동 수정**(FI:211-227)도 "resolved automatically"를 몇 번 시도할지 정해져 있지 않다.
14. **재진입 불가**(N8). 중간에 끊기면 루프가 끝난 것도 아니고 다시 시작할 수도 없다.

### 8.3 수렴에 직접 기여하는 최소 변경 (비용 순)

| 순서 | 변경 | 막는 지점 | 근거 REQ | 비용 |
|---|---|---|---|---|
| 1 | 루트 self-sync 후 PR #55 적용 상태로 기준선 측정 | 전제 | — | 하 |
| 2 | plan 수동 경로: 플래너 재호출 때 `planReview`와 "지적된 Story만 수정" 전달 | 9 | REVIEW-025 | 하 |
| 3 | 형식 확인 + 판정 재계산 스크립트(N2의 통합 스크립트). NOT READY ↔ Required Fixes ≥ 1 ↔ FAIL 체크 일치 | 3·5·6 | REVIEW-018·019 | 중 |
| 4 | Open Questions 상태 + 결정형 지적(B2)의 사용자 질문화 | 1 | REVIEW-003·014·023, SPEC-022 | 중 |
| 5 | 상한을 파일 기반으로: `attempt`를 `count`로 대체, plan에도 적용 | 2·10 | REVIEW-028~030 | 하 |
| 6 | plan에 B코드와 결정 기록 확장, 하네스가 처리된 지적 목록을 조립 | 4·8, N13 | REVIEW-015·025 | 중 |
| 7 | `/flow-review` 재리뷰 상한 3, 정지 목록, 건별 Resolution | 12·14 | VERIFY-036, REVIEW-020 | 중 |
| 8 | 리뷰 시작 시 문서 sha256 기록, confirmed 시 대조 | 7 | STATE-026·027 | 중 (1차 R4) |
