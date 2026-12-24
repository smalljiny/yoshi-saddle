# Spec Decisions

- Spec: docs/topics/review-guard-protection-gaps/spec.md
- Initial spec lines: 175

## Round 1 — spec-review-261224221203.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | G1에 폴더 자체가 무시될 때의 제외 조건을 명시한다 | accepted | 2 |
| R1-2 | 5절의 무시된 경로 제외 규칙에서 3.2가 수집하는 숨은 `.gitignore`를 예외로 명시한다 | accepted | 5 |
| R1-3 | 하위 지침 파일의 알림 전용 조건을 기존 보호 대상 밖에서 `git status`에 보이는 경우로 한정한다 | accepted | 5 |
