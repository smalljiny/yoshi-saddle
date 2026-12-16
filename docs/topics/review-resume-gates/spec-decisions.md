# Spec Decisions

- Spec: docs/topics/review-resume-gates/spec.md
- Initial spec lines: 135

## Round 1 — spec-review-261216140032.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | 리뷰 시작 기록(reviewStartSha)을 쓰는 순서와 첫 실행·재리뷰 중단 시 이번 회차 기준 커밋을 정한다 | accepted | §3.2 /flow-review 관문 상태 표, §4 Decisions |
| R1-2 | 두 관문이 이번 회차의 유효한 완료 기록을 판정하는 규칙과, 포인터 파일이 없을 때 /flow-review의 동작을 정한다 | accepted | §3.2 /flow-review 관문 상태 표, §3.3 /flow-docs 첫 실행 관문 |
| R1-3 | 중단 전에 수정한 이슈가 새 리뷰어 출력에 나오지 않을 때의 Resolution 입력과 복원 범위를 정한다 | accepted | §2 Goals 완료 기준, §3.2, §4 Decisions |
| R1-4 | 분할 승인 기록이 있는 부모의 정리를 스펙 파일 유무와 무관하게 재개하도록 진입 순서와 데이터를 정한다 | accepted | §3.4 재개 표 보완, §3.5 분할 검사 위치 |
| R1-5 | 기존 등록 토픽을 분할로 만든 하위 토픽으로 인정하는 기준과 이름 충돌 시 동작을 정한다 | accepted | §3.5 분할 검사 위치 |

## Round 2 — spec-review-261216140452.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | G1과 §3.2의 재개 지점을 저장된 출력 유무 기준으로 일치시킨다 | accepted | §2 Goals G1 |
| R2-2 | Step 7 제거에 맞춰 §3.4의 `spec:confirmed` 행의 정상 확정 뒤 동작과 부모 폐기 절차의 위치를 정한다 | accepted | §3.4 재개 표 보완, §3.5 분할 검사 위치 |
| R2-3 | 남아 있는 리뷰어 출력이 이번 회차 것인지 판정하는 규칙을 정한다 | accepted | §3.2 /flow-review 관문 상태 표 |
| R2-4 | Step 6·7 수정 도중 중단 시 이미 내린 결정(`fixed`·`wontfix`와 이유)을 복원하는 방법을 정한다 | accepted | §3.2 /flow-review 관문 상태 표, §4 Decisions |
| R2-5 | 분할 하위 토픽의 소유권 확인 시점, 기존 파일 처리, 생성 완료로 세는 시점, 재분할 시 동작을 정한다 | accepted | §3.5 분할 검사 위치, §4 Decisions |
| R2-6 | 커밋 없이 부모 폴더를 지울 수 있는 전제와, 커밋된 부모의 경로를 정한다 | accepted | §3.5 분할 검사 위치, §4 Decisions |

## Round 3 — spec-review-261216140832.md

- Early warning: lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 같은 SHA를 공유하는 회차의 저장 출력과 결정을 구별하고, 대체 SHA 기록 직후 중단과 HEAD가 같은 재리뷰의 폴더 처리를 정한다 | accepted | §3.2 /flow-review 관문 상태 표, §4 Decisions |
| R3-2 | Step 7 재개에서 저장된 adversarial 출력의 결정 대조와 남은 이슈 처리 시점을 정한다 | accepted | §3.2 /flow-review 관문 상태 표 |
| R3-3 | 하위 토픽의 `spec.md`를 쓴 뒤 `spec-decisions.md` 헤더 전에 끊긴 경우의 재개 조건과 부모가 완료로 세는 시점을 정한다 | accepted | §3.4 재개 표 보완, §3.5 분할 검사 위치 |
| R3-4 | 부모 커밋 이력 확인에서 조회 성공과 실패를 구별하고, 실패 시 보존할 상태와 재시작 지점을 정한다 | accepted | §3.5 분할 검사 위치 |

## Round 4 — spec-review-261216143843.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R4-1 | §4의 시작 기록 순서를 §3.2와 같은 삭제 → 시작 커밋 기록 → 완료 기록 비우기 → 전이 순서로 맞춘다 | accepted | §4 Decisions |
| R4-2 | §4의 하위 토픽 생성 완료 조건에 `spec.md`와 `spec-decisions.md`가 모두 있어야 한다는 조건을 넣는다 | accepted | §4 Decisions |
| R4-3 | 등록 뒤 스펙 파일이 없는 토픽의 폴더 준비 주체와 준비 실패 뒤 재개 지점을 정한다 | accepted | §3.4 재개 표 보완 |

## Round 5 — spec-review-261216144042.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R5-1 | 분할 재개 표의 초안 미완성 하위 토픽 행을 §3.4와 맞춰, 스펙이 없으면 Step 2부터, 스펙만 있으면 헤더 복구 뒤 Step 4로 간다고 명시한다 | accepted | §3.5 분할 검사 위치 |

## Round 6 — spec-review-261216144228.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R6-1 | Step 6 수정 커밋 뒤 재검토의 재개 조건과 Step 7로 넘어가는 조건을 정한다 | accepted | §3.2 /flow-review 관문 상태 표 |
| R6-2 | `adversarial-review.md`가 나타내는 실행 결과와 성공·비정상 종료·건너뜀의 재실행 처리, Step 9의 상태·사유 출처를 정한다 | accepted | §3.2 /flow-review 관문 상태 표, §4 Decisions |

## Round 7 — spec-review-261216144432.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R7-1 | 회차 폴더의 파일을 임시 이름으로 다 쓴 뒤 최종 이름으로 옮겨, 최종 이름의 파일만 완료된 입력으로 인정한다 | accepted | §3.2 /flow-review 관문 상태 표, §4 Decisions |
| R7-2 | 승인한 하위 토픽의 이름별 범위를 `splitTopics` 기록 전에 보존하고, 재개 때 그 범위로 하위 초안을 만든다 | accepted | §3.5 분할 검사 위치, §4 Decisions |

## Round 8 — spec-review-261216144633.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R8-1 | 범위 파일 확인을 생성이 필요한 하위 토픽에만 적용해, 모든 하위 토픽이 생성 완료면 범위 파일 없이도 남은 정리를 이어 가게 한다 | accepted | §3.5 분할 검사 위치 |
| R8-2 | 하위 `spec.md`·`spec-decisions.md`를 임시 이름에 다 쓴 뒤 최종 이름으로 옮겨, 파일 존재가 저장 완료를 뜻하게 한다 | accepted | §3.4 재개 표 보완, §3.5 분할 검사 위치 |
