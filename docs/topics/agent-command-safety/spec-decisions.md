# Spec Decisions

- Spec: docs/topics/agent-command-safety/spec.md
- Initial spec lines: 106

## Round 1 — spec-review-261223150342.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | 리뷰어가 원본에서 실행할 수 있는 시험의 조건을 하나로 정하고 공통 규칙과 리뷰어 문구에 같이 적용 | accepted | 2. Goals, 3.1, 3.2 |
| R1-2 | 상속된 git 경로 설정을 지우고 쓰기 위치가 사본 안인지 확인하는 기준을 정하며, 확인할 수 없으면 3.4를 적용 | accepted | 3.3 |

## Round 2 — spec-review-261223150529.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 하위 프로세스가 쓰는 임시 경로를 격리 범위에 넣고 확인 방법을 정하며, 확인할 수 없으면 3.4를 적용 | accepted | 3.2, 3.3, 3.6 |
| R2-2 | 정적 시험이 공통 핵심 금지 문장과 리뷰어용 추가 문장의 누락도 잡게 함 | accepted | 3.6 |

## Round 3 — spec-review-261223150702.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 타입 검사와 린트에도 시험과 같은 원본 실행 조건을 적용하고 공통 규칙과 리뷰어 문구를 맞춤 | accepted | 2. Goals, 3.2 |
