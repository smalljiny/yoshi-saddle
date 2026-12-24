# Spec Decisions

- Spec: docs/topics/worktree-provision-reliability/spec.md
- Initial spec lines: 124

## Round 1 — spec-review-261224164523.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | 원본 항목이 링크인 경우를 G1·G3의 예외로 적고 최초 준비와 재실행의 기대값을 정한다 | accepted | 2. Goals, 3.1, 3.4 |
| R1-2 | 추적 상태를 존재 여부보다 먼저 판정하고, 삭제된 추적 파일의 재실행 기대값을 더한다 | accepted | 3.1, 3.4 |
| R1-3 | 추적 파일과 미추적 파일이 섞인 폴더를 등록 대상으로 삼을지 정한다 | accepted | 3.2, 3.4 |
| R1-4 | 제외 목록 파일이 없을 때의 결과를 정해 G4와 맞춘다 | accepted | 3.2, 3.4, 5. Non-goals |
| R1-5 | 임시 사본 경로에 다른 파일이 있을 때의 판정과 동작을 정한다 | accepted | 3.1, 3.4 |

## Round 2 — spec-review-261224164718.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 원본 저장소에도 후보 검사를 적용할지 정하고 3.2와 3.4의 기대값을 맞춘다 | accepted | 3.2, 3.4, 4. Decisions |
| R2-2 | `.gitignore`가 후보를 다시 포함하는 경우의 결과와 G4의 보장 조건을 적는다 | accepted | 2. Goals, 3.2, 3.4 |
| R2-3 | worktree와 git 디렉토리가 다른 볼륨일 때의 전환 순서를 정한다 | accepted | 3.1, 3.4, 4. Decisions |

## Round 3 — spec-review-261224164921.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 만들지 못한 임시 폴더 이름을 재실행이 지우지 않도록 소유 확인과 복구 순서를 정한다 | accepted | 3.1, 3.4 |
| R3-2 | G4의 보장을 주입 후보의 미추적 표시로 한정한다 | accepted | 2. Goals, 3.4 |
| R3-3 | 같은 worktree에 대한 중복 실행 정책을 정한다 | accepted | 3.1, 5. Non-goals |

## Round 4 — spec-review-261224165348.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R4-1 | 원본에 없는 항목의 최초 준비 결과를 G1과 3.4에 적는다 | accepted | 2. Goals, 3.4 |
| R4-2 | 재실행 때 원본에서 없어진 후보를 등록할지 정하고 시험 기대값을 더한다 | accepted | 2. Goals, 3.2, 3.4 |

## Round 5 — spec-review-261224165522.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R5-1 | 링크 항목에도 추적 여부를 먼저 검사하고 삭제된 추적 `.mcp.json`의 재실행 기대값을 더한다 | accepted | 3.1, 3.4 |

## Round 6 — spec-review-261224165639.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R6-1 | 3·4단계가 지워진 추적 `.harness`·`.secrets`를 다시 복사하는 경우를 G4의 범위에서 정하고 기대값을 더한다 | accepted | 2. Goals, 3.2, 3.4 |
