# Spec Decisions

- Spec: docs/topics/gitignore-block-safety/spec.md
- Initial spec lines: 106

## Round 1 — spec-review-261227174752.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | `.gitignore`가 없을 때와 상태 판정이 읽기 오류로 실패했을 때 배포, 배포 해제, dry-run의 동작을 정한다 | accepted | §2 G2, §3.2, §4 |
| R1-2 | 정상 블록이 최신인지 비교하는 기준을 정하고 dry-run과 실제 실행이 같은 판정을 쓰게 한다 | accepted | §3.1, §3.2, §4 |
| R1-3 | 손상된 블록을 가리키는 링크인 `.gitignore`에서 배포 해제의 출력을 G2와 맞춘다 | accepted | §3.2 |

## Round 2 — spec-review-261227175007.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 정상 블록을 지울 때 블록 밖에서 보존할 바이트와 기존 결과의 호환 범위를 정하고, 이스케이프된 끝 공백을 회귀 시험에 넣는다 | accepted | §1.1, §2 G4·G5, §3.1, §3.4, §4 |
| R2-2 | 정상 블록이 둘 이상일 때의 최신 판정을 G5와 맞춘다 | accepted | §3.2, §3.4 |

## Round 3 — spec-review-261227175214.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 최신 판정이 블록 안 규칙의 끝 공백을 무시하는 것을 G5의 호환 예외에 적고, 실제 실행과 dry-run의 기대 결과를 시험에 넣는다 | accepted | §2 G5, §3.4 |
