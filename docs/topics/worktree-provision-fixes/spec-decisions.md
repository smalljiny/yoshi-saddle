# Spec Decisions

- Spec: docs/topics/worktree-provision-fixes/spec.md
- Initial spec lines: 81

## Round 1 — spec-review-261216011622.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | scope-topic이 없는 기존 worktree를 새 provision.sh로 재실행할 때 5단계가 쓸 CLI의 위치·버전과 기대 결과를 명시 | accepted | 2. Goals (목표 5), 3. Architecture, 4. Decisions |

## Round 2 — spec-review-261216011819.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | #118 실패로 기존 worktree에 남은 미추적 pnpm-lock.yaml이 있을 때 재실행 결과(S3 게이트와의 연결)와 검증 기준을 명시 | accepted | 2. Goals (목표 2), 3. Architecture, 4. Decisions |
