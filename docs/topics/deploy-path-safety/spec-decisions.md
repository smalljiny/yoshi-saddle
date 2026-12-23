# Spec Decisions

- Spec: docs/topics/deploy-path-safety/spec.md
- Initial spec lines: 104

## Round 1 — spec-review-261223121233.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | `.harness`·`.harness/runtime`과 다른 상위 폴더가 함께 링크일 때의 출력 계약을 확정하고 G2·G3·시험 표와 맞춘다 | accepted | §2 Goals, §3.1 링크 검사, §3.3 시험 |

## Round 2 — spec-review-261223121405.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 상위 폴더 링크와 기존 런타임 오류가 겹칠 때의 진단 순서, `setup.sh`가 폴더를 가리키는 링크일 때의 규칙, 대표 기대 결과를 정한다 | accepted | §2 Goals, §3.1 링크 검사, §3.3 시험 |

## Round 3 — spec-review-261223121555.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 링크인 상위 폴더 아래까지 검사하고 알릴지 정하고, 같은 가지에 링크가 겹칠 때의 기대 출력을 시험에 넣는다 | accepted | §2 Goals, §3.1 링크 검사, §3.3 시험 |
