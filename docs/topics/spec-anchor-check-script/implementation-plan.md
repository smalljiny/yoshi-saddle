# Implementation Plan: spec-anchor-check-script

## Overview

스펙 리뷰의 앵커 검사는 긴 인라인 `node -e` 명령이라 agy 허용 목록에 없고, 결정 행이 있는 스펙의 agy 자동 리뷰는 자동 거부로 끝난다. 검사를 전용 스크립트로 옮기고 기존 명령과 결과가 같은지 확인한다(Story 1). 그다음 스킬 지침, 허용 목록, 변조 감시 목록, 관련 문서를 한 커밋에서 새 명령으로 바꾸고, 실제 agy 리뷰가 보고서를 발행하는지 확인한다(Story 2).

## Spec Reference
> Based on: `docs/topics/spec-anchor-check-script/spec.md`

공통 규칙:

- 하네스 컴포넌트는 `src/`에서만 고친다. 루트의 `.claude/`, `.agents/`, `.harness/`, `AGENTS.md`는 고치지 않는다.
- 완료 기준의 명령은 따로 적지 않으면 저장소 루트에서 zsh로 실행한다. 도구에 넘기는 glob은 따옴표로 감싼다.
- 새 주석과 시험 이름은 한국어, 스크립트 출력과 컴포넌트 본문은 영어로 쓴다.
- 한 번 하는 확인(스펙 3.4)의 명령과 결과는 Story 보고서에 적는다. 이 확인은 파일을 바꾸는 Story 안에서 한다.
- `docs/specs/`의 참조 문서 갱신은 이 계획에 넣지 않는다. 구현 뒤의 문서 단계에서 한다.

| Story | 선행 Story | 스펙 목표 |
|---|---|---|
| 1. 앵커 검사 스크립트 | 없음 | G2 |
| 2. 새 명령으로 전환 | 1 | G1, G3, G4, G5 |

## Story List

### [x] Story 1: 앵커 검사 스크립트를 추가한다
- **Type**: tdd
- **Goal**: `spec-anchor-check.js`가 스펙 3.1의 동작을 하고, 인자 두 개를 받으면 기존 명령과 표준 출력, 종료 코드가 같다.
- **Tasks**:
  - [x] T1.1 — Add failing tests for the anchor check script
    - 새 파일 `src/.harness/scripts/spec-anchor-check.test.js`. `docs/_local/topics/spec-anchor-check-script/reference/anchor-check.test.js`를 복사해 파일명과 import를 맞춘다. 사본이 없으면 스펙 3.1과 3.3으로 새로 쓴다.
    - 사본에 이미 있는 것: 줄 끝 공백, Round 밖의 앵커, 한 줄이 아닌 앵커, 울타리 안의 `## Reset`, 닫히지 않은 울타리, CRLF, 결정 기록 없음, 인자 1개와 3개의 종료 코드.
    - 사본에 없어 추가할 것:
      - 결정 기록은 있으나 스펙을 읽지 못함: 종료 코드 1, 표준 출력 없음, 표준 오류에 내용이 있음
      - 명령으로 실행했을 때 완전한 앵커가 없음(헤더만 있는 결정 기록): 종료 코드 0, 표준 출력 없음
      - 인자 0개. 0개, 1개, 3개 모두 표준 출력이 없고 표준 오류에 새 파일명이 든 사용법이 있음
      - 인자가 두 개이면 빈 문자열이어도 개수 오류가 아님: 결정 기록 경로가 빈 문자열이면 기존 명령처럼 종료 코드 0, 출력 없음
      - 울타리 안의 `### Anchor R9-9`를 새 앵커로 읽지 않음
      - 앵커 제목과 울타리 사이의 공백만 있는 줄은 건너뛰고, 그다음 줄이 울타리가 아니면 완전한 앵커로 보지 않음
      - 여러 Round의 앵커를 파일 순서대로 냄
    - 스크립트를 만들기 전에 실행해 실패를 확인하고 결과를 Story 보고서에 적는다.
  - [x] T1.2 — Implement spec-anchor-check.js as a read-only command
    - 새 파일 `src/.harness/scripts/spec-anchor-check.js`. 사본 `reference/anchor-check.js`에서 시작하고, 파일명, 사용법 문구, 주석 언어를 맞춘다.
    - 사본은 빈 문자열 인자도 개수 오류로 보아 기존 명령과 다르다. 인자의 개수만 검사하도록 고친다.
    - 앵커를 읽는 규칙은 `src/.harness/contracts/spec-decisions.md`의 Parsing 0–5를 따른다. 파일을 쓰는 코드는 넣지 않는다.
  - [x] T1.3 — Compare the script with the old inline command
    - 새 임시 폴더에 커밋하지 않는 비교 스크립트를 만든다. 기존 명령은 `git show HEAD:src/.agents/skills/spec-review/references/rules-and-inputs.md`의 Anchor check 코드 블록에서 뽑는다. 뽑은 코드가 비어 있으면 중단한다.
    - 각 입력에서 기존 코드(`node -e <코드> <결정 기록> <스펙>`)와 새 스크립트를 셸 없이 별도 프로세스로 실행하고 표준 출력과 종료 코드를 비교한다. 표준 오류의 문구는 비교하지 않는다.
    - 정해 둔 사례: T1.1에서 인자가 두 개인 모든 입력.
    - 무작위 사례: 시드를 고정해 1,000개 이상 만든다. Round, Reset, 앵커 제목, 길이가 다른 울타리, 빈 줄, 본문 줄, LF와 CRLF를 섞는다. `present`가 나온 사례, `absent`가 나온 사례, 출력이 없는 사례가 각각 100개 이상이어야 한다.
    - 비교한 뒤 스크립트가 바뀌면 다시 비교한다. 끝나면 임시 폴더를 지운다.
- **Completion Criteria**:
  - [x] `(cd src && node --test .harness/scripts/spec-anchor-check.test.js)`가 종료 코드 0으로 끝나고, T1.1에 적은 모든 경우에 시험이 있다.
  - [x] Story 보고서에 구현 전 시험이 실패한 명령과 결과가 있다.
  - [x] Story 보고서에 기존 명령과의 비교 결과가 있다: 기존 명령을 뽑은 커밋, 시드, 정해 둔 사례와 무작위 사례의 수, `present`·`absent`·출력 없음의 사례 수, 불일치 0건.
  - [x] `grep -nE 'writeFile|appendFile|createWriteStream|mkdir|rename|unlink|rmSync' src/.harness/scripts/spec-anchor-check.js`가 출력 없이 종료 코드 1로 끝난다.
- **Done**: e67e058d793300fb24e0784c0066e5548581c728
- **Commit**: `feat(script): 스펙 결정 기록의 앵커 검사 스크립트를 추가한다`
  ```
  긴 인라인 명령으로 하던 검사를 파일로 옮겨, 이 검사만 골라 실행을
  허용할 수 있게 한다. 인자가 두 개가 아니면 사용법을 내고 2로 끝난다.
  ```

### [ ] Story 2: 스펙 리뷰의 앵커 검사를 새 스크립트로 바꾼다
- **Type**: config
  - 스킬, 에이전트, 설정, 문서에 적힌 명령을 바꾸는 일이고 프롬프트를 개선해 평가하는 일이 아니므로 `prompt`가 아니라 `config`다. 일치 시험은 이 변경을 검증하므로 함께 둔다.
- **Goal**: 스킬 지침, 허용 목록, 변조 감시 목록이 같은 스크립트를 가리키고, 결정 행이 있는 스펙의 agy 자동 리뷰가 보고서를 발행한다.
- **Tasks**:
  - [ ] T2.1 — Add failing consistency tests for the new command
    - `src/.harness/scripts/spec-anchor-check.test.js`에 추가한다. 트리의 위치와 건너뛰는 조건은 `agent-command-safety.test.js`의 `TREE_ROOT`, `IS_HARNESS_SOURCE`를 따른다.
    - 지침: `rules-and-inputs.md`의 `### Anchor check` 절에 있는 코드 블록이 `node .harness/scripts/spec-anchor-check.js "<decisions-path>" "<spec-path>"` 한 줄이다.
    - 허용 목록: `antigravity-settings.json`의 `permissions.allow`에 `command(node .harness/scripts/spec-anchor-check.js)`가 있다.
    - 감시 목록: `adapter-review-cli/SKILL.md`의 `### R5` 절에 있는 `shasum -a 256` 명령의 인자에 `.harness/scripts/spec-anchor-check.js`가 있다.
    - 금지 항목: `node`로 시작하는 허용 항목은 모두 `.harness/scripts/` 아래의 `.js` 파일 하나를 지정한다. 판정은 함수로 두고, `command(node)`, `command(node -e)`, `command(node .harness/scripts/)`를 찾아내는지도 시험한다.
    - 절이나 코드 블록을 찾지 못하면 실패한다. 파일을 바꾸기 전에 실행해 앞의 세 시험이 각각 실패하는지 확인한다.
  - [ ] T2.2 — Switch the skill, allowlist, hash list, and doc-reviewer
    - `src/.agents/skills/spec-review/references/rules-and-inputs.md`: Anchor check의 코드 블록만 새 명령으로 바꾸고 Behavior 설명은 그대로 둔다. 이 파일에는 `version`이 없으므로 `src/.agents/skills/spec-review/SKILL.md`의 `version`을 1 올린다.
    - `src/.harness/review/antigravity-settings.json`: `lang.js` 항목 다음에 새 항목 하나를 더한다.
    - `src/.claude/skills/adapter-review-cli/SKILL.md`: R5의 `shasum` 인자에 새 스크립트를 더하고 `version`을 1 올린다. R7은 바꾸지 않는다.
    - `src/.claude/agents/doc-reviewer.md`: 건너뛰는 단계의 `` `node -e` ``를 `` `node .harness/scripts/spec-anchor-check.js` ``로 바꾸고 `version`을 1 올린다.
  - [ ] T2.3 — Run a real agy spec review in a temporary repository
    - **실행 주체**: 메인 세션. 에이전트에는 맡기지 않는다. agy는 로그인 때문에 실제 `HOME`이 필요하고, 저장소 밖에 대화 기록을 쓴다.
    - **준비**:
      1. `mktemp -d`로 저장소 밖에 폴더를 만들고 실제 경로를 적어 둔다. 추적 파일과 새 파일(`git ls-files --cached --others --exclude-standard`)을 그 폴더에 복사한다.
      2. 그 폴더에서 `git init`, `git add -A -f`, 커밋을 한 뒤 `bash scripts/deploy-harness.sh`를 실행한다. 이후의 모든 명령은 이 폴더에서 실행하고 `DEV_CONTEXT_PATH`가 설정돼 있지 않은지 확인한다.
      3. 표본 토픽의 이름은 `anchor-sample-<현재 시각 HHMMSS>`로 한다. 매번 달라야 다른 대화 기록과 섞이지 않는다.
      4. `docs/topics/<표본>/spec.md`에 짧은 스펙을, `spec-decisions.md`에 `accepted` 행 R1-1, `rejected` 행 R1-2, R1-2의 완전한 앵커 블록을 쓴다. 앵커 줄은 스펙에 있는 줄이다. 형식은 `src/.harness/contracts/spec-decisions.md`를 따른다.
      5. Round 제목이 가리키는 이전 보고서를 `docs/_local/topics/<표본>/spec-review-<12자리 과거 시각>.md`에 만든다. 판정은 `NOT READY`이고 Required Fixes는 두 개다.
      6. `dev-context.js`의 `register-topic`, `update-state`(`spec:reviewing`), `set-field`로 토픽을 등록하고 `current_topic`을 표본으로, `config.review.engine`을 `antigravity`로 정한다.
    - **실행**: 기준 시각이 될 빈 파일 `<marker>`를 임시 폴더 밖에 새로 만든 뒤, 배포된 `.claude/skills/adapter-review-cli/SKILL.md`의 Run Review를 kind `spec`으로 R1부터 R9까지 실행한다. `agy --version`도 적는다.
    - **통과 조건**: 아래 둘을 모두 만족한다. 판정이 `NOT READY`여도 통과다. 확인하려는 것은 발행까지 가는지다.
      - R9의 publish가 `ok:true`를 출력한다.
      - 이번 실행의 대화 기록에 실제 경로를 넣은 명령과 그 출력이 있다. 기록에는 리뷰어가 읽은 스킬 본문도 들어 있어 파일명만으로는 실행을 알 수 없다. 스킬 본문에는 `<decisions-path>`와 `R<n>-<k> present`만 있으므로, 표본의 실제 경로와 `R1-2 present`로 구분한다.
        ```bash
        find ~/.gemini/antigravity-cli/conversations -name '*.db*' -newer '<marker>' \
          -exec grep -laE 'spec-anchor-check\.js[^a-zA-Z<]+docs/topics/<표본>/spec-decisions\.md' {} +
        grep -acE 'R1-2 present' '<위에서 찾은 파일>'
        ```
    - **통과하지 못한 경우**:
      - 시간 초과, 할당량, 로그인, 네트워크처럼 이 변경과 무관한 원인이면 통과로 보지 않고 다시 실행한다. Claude로 전환한 회차도 통과가 아니다.
      - 자동 거부이면 대화 기록에서 거부된 명령을 확인한다. 앵커 검사 명령이면 고친 뒤 다시 실행하고, 다른 명령이면 사용자에게 알린다.
      - 발행됐지만 실행 흔적이 없으면 통과로 보지 않고 새 표본으로 다시 실행한다.
      - agy를 쓸 수 없으면 이 Story를 완료하지 않고 사용자에게 알린다.
    - 통과한 뒤 스크립트나 T2.2의 파일이 바뀌면 다시 실행한다.
  - [ ] T2.4 — Verify that the R5 hash check detects a changed script
    - T2.3의 임시 저장소에서 agy 실행이 끝난 뒤 한다. 배포된 어댑터 스킬의 R5 명령을 실행하고, `.harness/scripts/spec-anchor-check.js` 끝에 주석 한 줄을 더한 뒤 다시 실행한다. 두 출력에서 그 파일의 줄만 달라야 한다.
    - 끝나면 임시 저장소와 기준 시각 파일만 지운다. `~/.cache/harness-review-guard/`의 기록과 agy 대화 기록은 도구가 남기는 것이므로 지우지 않는다.
  - [ ] T2.5 — Replace the known-limitation entry in the guide and AGENTS.md
    - `src/.harness/harness-guide.md`와 `src/AGENTS.md`의 `알려진 제한` 항목을 아래 한 줄로 똑같이 바꾼다. `<날짜>`와 `<버전>`은 통과한 T2.3 실행의 값으로 채운다.
      ```markdown
      - **앵커 검사 명령**: spec-review의 결정 기록 앵커 검사는 `node .harness/scripts/spec-anchor-check.js`로 실행하며, 이 명령은 agy allowlist에 있다. 이전의 `node -e` 형식은 결정 행이 있는 토픽에서 3회 모두 자동 거부됐다(2026-12-24, agy 1.6.4). 지금 형식은 `accepted` 행과 `rejected` 행이 있는 토픽에서 발행까지 끝났다(<날짜>, agy <버전>, 1회).
      ```
    - `harness-guide.md`의 `version`을 기준 브랜치의 현재 값에서 1 올린다. `AGENTS.md`에는 `version`이 없다.
- **Completion Criteria**:
  - [ ] `(cd src && node --test .harness/scripts/spec-anchor-check.test.js)`가 종료 코드 0으로 끝나고 건너뛴 시험이 0개다.
  - [ ] Story 보고서에 파일을 바꾸기 전 지침, 허용 목록, 감시 목록의 시험이 각각 실패한 결과가 있다.
  - [ ] `grep -c 'node -e' src/.agents/skills/spec-review/references/rules-and-inputs.md src/.claude/agents/doc-reviewer.md`가 두 파일 모두 `:0`을 출력하고 종료 코드 1로 끝난다.
  - [ ] `git diff --numstat origin/develop -- src/.harness/review/antigravity-settings.json`이 추가 1줄, 삭제 0줄을 출력한다.
  - [ ] Story 보고서에 통과한 실제 agy 리뷰의 날짜, agy 버전, 표본 토픽 이름, publish 출력(`ok:true`), 대화 기록에서 찾은 실행 명령과 `R1-2 present`가 있다. 통과하지 못한 실행이 있으면 그 횟수와 원인도 있다.
  - [ ] Story 보고서에 스크립트를 바꾸기 전후의 R5 출력이 있고, `spec-anchor-check.js`의 해시 줄만 다르다.
  - [ ] `diff <(grep -F 'spec-anchor-check.js' src/.harness/harness-guide.md) <(grep -F 'spec-anchor-check.js' src/AGENTS.md)`가 출력 없이 종료 코드 0으로 끝나고, `grep -cF 'spec-anchor-check.js' src/.harness/harness-guide.md`가 1을 출력한다.
  - [ ] `grep -nE '알려진 제한|<날짜>|<버전>' src/.harness/harness-guide.md src/AGENTS.md`가 출력 없이 종료 코드 1로 끝난다.
  - [ ] `git fetch origin develop` 뒤 아래 명령이 네 파일 모두 `ok`를 출력한다(기준 브랜치의 현재 값보다 1 크다).
    ```bash
    for f in src/.agents/skills/spec-review/SKILL.md src/.claude/skills/adapter-review-cli/SKILL.md \
      src/.claude/agents/doc-reviewer.md src/.harness/harness-guide.md; do
      old=$(git show "origin/develop:$f" | sed -n 's/^version: \([0-9][0-9]*\)$/\1/p' | head -n 1)
      new=$(sed -n 's/^version: \([0-9][0-9]*\)$/\1/p' "$f" | head -n 1)
      if [ -n "$old" ] && [ "$new" = "$((old + 1))" ]; then echo "ok $f $old -> $new"; else echo "MISMATCH $f $old -> $new"; fi
    done
    ```
  - [ ] `(cd src && node .harness/scripts/i18n-check.js)`가 종료 코드 0으로 끝난다.
- **Commit**: `fix(skill): 결정 기록이 있는 스펙의 agy 리뷰가 거부되지 않게 한다`
  ```
  앵커 검사가 agy 허용 목록에 없는 인라인 명령이라, 결정 행이 생긴 뒤의
  리뷰는 보고서를 발행하지 못했다. 검사 명령을 전용 스크립트로 바꾸고 그
  명령만 허용한다. 스크립트는 리뷰 중 변조 감시 대상에 넣고, 지침과 두
  목록이 서로 어긋나면 시험이 실패하게 한다.
  ```

## Post-Implementation Checks

병합할 때에만 확인할 수 있어 Story의 완료 기준에 넣지 않는다.

- [ ] 병합 직전에 `git fetch origin develop`을 하고 Story 2의 `version` 확인 명령을 다시 실행한다. `ci-and-root-drift-check`도 `src/.harness/harness-guide.md`의 `version`을 올리며, 두 브랜치가 같은 값으로 올리면 git이 충돌로 알리지 않는다(스펙 6). 그 토픽이 먼저 병합됐으면 기준 브랜치의 새 값에서 1을 올린다. 이 토픽이 먼저 병합되면 그 토픽이 다시 올린다.
- [ ] 병합 뒤 원본 저장소에서 `bash scripts/deploy-harness.sh`로 루트 사본을 맞춘다. 그 전까지 원본 저장소의 agy 리뷰는 옛 명령을 쓴다.

## Risks

| 위험 | 대응 |
|---|---|
| agy가 시간 초과나 할당량으로 끝나 G1을 확인하지 못한다 | 통과로 보지 않고 다시 실행한다. agy를 쓸 수 없으면 Story 2를 완료하지 않는다 |
| 리뷰어가 읽은 스킬 본문을 실행 흔적으로 잘못 본다 | 표본의 실제 경로가 든 명령과 `R1-2 present` 출력을 함께 확인한다 |
| agy 버전에 따라 대화 기록의 위치나 형식이 다르다 | agy 1.6.4 기준의 방법이다. 찾지 못하면 기록 위치를 다시 확인하고, 흔적을 찾기 전에는 통과로 보지 않는다 |
| 지침만 바뀌고 허용 목록이 빠져 같은 문제가 다시 생긴다 | Story 2의 변경을 한 커밋에 넣고 일치 시험을 둔다 |
