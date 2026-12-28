# Spec Decisions

- Spec: docs/topics/ci-and-root-drift-check/spec.md
- Initial spec lines: 142

## Round 1 — spec-review-261228095305.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | `systemMessage`가 표시되지 않을 때의 알림 시점을 G4, 3.4, 6에서 통일한다 | accepted | 2. Goals, 3.4 세션 시작 훅, 6. Open Questions |
| R1-2 | `CLAUDE.md`만 다를 때도 세션 시작에서 알리는지 명시한다 | accepted | 3.3 어긋남 검사, 4. Decisions |
| R1-3 | 이전 매니페스트가 없거나 읽을 수 없을 때의 비교, 종료 코드, 훅 메시지를 정한다 | accepted | 3.3 어긋남 검사, 3.4 세션 시작 훅 |

## Round 2 — spec-review-261228095526.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 매니페스트 `files`의 일부 항목이 손상된 경우의 판정을 정하고, 정상적으로 제외되는 경로와 구별한다 | accepted | 3.3 어긋남 검사 |
| R2-2 | 루트 경로가 디렉터리나 심볼릭 링크일 때의 비교 규칙과 분류를 정한다 | accepted | 3.3 어긋남 검사 |

## Round 3 — spec-review-261228095726.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 종료 코드 1과 2가 동시에 성립할 때의 우선순위와 알림을 하나로 정한다 | accepted | 3.3 어긋남 검사, 3.4 세션 시작 훅 |
| R3-2 | 루트 파일이나 상위 폴더를 읽지 못할 때의 처리, 종료 코드, 알림을 정한다 | accepted | 3.3 어긋남 검사, 3.4 세션 시작 훅 |

## Round 4 — spec-review-261228100834.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R4-1 | 매니페스트에 없는 파일의 알림 제외가 `src/`에 있는 경로에는 적용되지 않음을 명시한다 | accepted | 3.3 어긋남 검사 |
| R4-2 | `src/` 목록을 만들 때의 실패와 목록을 얻은 뒤의 실패를 나누고, 비교를 중단하는 경우를 하나로 정한다 | accepted | 3.3 어긋남 검사 |
