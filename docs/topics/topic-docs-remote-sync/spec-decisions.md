# Spec Decisions

- Spec: docs/topics/topic-docs-remote-sync/spec.md
- Initial spec lines: 88

## Round 1 — spec-review-261223004234.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | G1을 "커밋할 변경이 있을 때"로 한정해 §3.1 표·§4와 맞춘다 | accepted | 2. Goals |
| R1-2 | 커밋할 변경이 없어도 원격이 확인 대상 문서를 수정·삭제했으면 성공으로 끝내지 않는다 | accepted | 3.1 처리 순서 |
| R1-3 | 가져온 커밋이 같은 토픽 폴더를 바꿨을 때 retire의 처리와 보존 범위를 정한다 | accepted | 3.1 처리 순서 |

## Round 2 — spec-review-261223004420.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | fast-forward에 `--no-overwrite-ignore`를 붙여 같은 경로의 ignored 파일을 보존하고 검증에 추가한다 | accepted | 3.1 처리 순서 |

## Round 3 — spec-review-261223004606.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | G1·§4·§3.3의 fast-forward 조건에 원격이 이 토픽 폴더를 바꾸지 않았음을 넣고 `remote-topic-changed` 우선을 적는다 | accepted | 2. Goals |
