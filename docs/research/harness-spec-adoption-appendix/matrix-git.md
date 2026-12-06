# harness 명세 → yoshi-saddle 요구사항별 대조 (git · ci · issue · dist · canon)

*작성: 2026-12-01 | SOURCE: `/Users/mario/Workspace/mario/harness/docs/specs/{git,ci,issue,dist,canon}.md`(202개 REQ), `docs/decisions/1~4` | TARGET: yoshi-saddle `experiment/harness-v2` @ `990135e`*

## 0. 읽는 법

- **TARGET 상태**: 있음(같은 효과가 이미 있다) / 부분(일부만 있거나 지시문으로만 있다) / 없음 / 해당없음(전제 구조가 TARGET에 없어 성립하지 않는다).
- **도입 판단**: 도입 / 부분(축소해서 도입) / 보류(전제 작업이 먼저다) / 불필요.
- 근거 경로는 모두 `src/` 기준이다. 줄 번호는 `990135e`의 값이다. 약칭:
  - `provision.sh` = `src/.claude/skills/wf-worktree-context/scripts/provision.sh`
  - `teardown.sh` = 같은 폴더의 `teardown.sh`
  - `flow-X` = `src/.claude/skills/flow-X/SKILL.md`
  - `git-workflow` = `src/.harness/rules/git-workflow.md`
  - `deploy.sh` = `scripts/deploy-harness.sh`, `manifest.js` = `src/.harness/scripts/deploy-manifest.js`
  - `dev-context.js` = `src/.harness/scripts/dev-context.js`
- "없음 — `검색어`"는 `grep -rn '<검색어>' src`가 0건(또는 무관한 결과뿐)이라는 뜻이다.
- 직접 확인하지 못한 판단은 **추정**으로 표시했다. 배포 스크립트는 실행하지 않았다. 스크립트 동작은 코드 독해로 판단했다.
- 1차 분석 = `docs/research/harness-spec-adoption-20261201.md`. 그 문서의 ID(D1~D5, P1~P9 등)를 그대로 쓴다.

### 상태 집계

| 명세 | REQ 수 | 있음 | 부분 | 없음 | 해당없음 |
|---|---|---|---|---|---|
| git | 60 | 3 | 17 | 25 | 15 |
| ci | 25 | 0 | 0 | 13 | 12 |
| issue | 38 | 0 | 1 | 34 | 3 |
| dist | 35 | 2 | 14 | 16 | 3 |
| canon | 44 | 0 | 7 | 19 | 18 |
| 합계 | 202 | 5 | 39 | 107 | 51 |

### 도입 판단 집계

| 명세 | 도입 | 부분 | 보류 | 불필요 |
|---|---|---|---|---|
| git | 7 | 17 | 3 | 33 |
| ci | 5 | 3 | 5 | 12 |
| issue | 3 | 15 | 10 | 10 |
| dist | 5 | 16 | 5 | 9 |
| canon | 2 | 10 | 10 | 22 |
| 합계 | 22 | 61 | 33 | 86 |

---

## 1. 요구사항별 대조표

### 1.1 git.md (60)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| GIT-001 | `sync`·`commits accept`·`pr submit`·`pr status`·`cancel close`·`cleanup`·`delta scan`·`canon renumber` 명령 제공 | 부분 | `flow-pr`:151-213(=pr submit), `flow-worktree`:109-194(=cleanup). 나머지는 없음 — `sync`는 self-sync·sync-back 뜻으로만 나온다 | 부분 | `pr status`(병합 확인)와 cleanup 조건만 가져온다. 나머지는 각 행 참고 |
| GIT-002 | `[git]` 설정은 정해진 키만 받고 형식이 틀리면 오류 | 부분 | 검증이 스킬 지시문에 있다: `flow-pr`:102-105, `flow-setup`:86-99. `dev-context.js`의 `set-field`는 `config.<ns>.<key>` 깊이만 본다(:33-36). 모르는 키도 저장된다 | 부분 | `dev-context.js check-config`를 추가한다. `config.git`의 키 집합과 형식을 스크립트가 검사한다 |
| GIT-003 | push 원격·PR 저장소·이슈 저장소의 기본값 파생 | 부분 | 기본값: `flow-pr`:97-100(origin/origin/main). PR 저장소는 `pullRemote` URL에서 뽑는다(:170). 이슈 저장소 개념은 없다 | 부분 | 기본값을 한 곳에서 정한다(D5). `issue_repo`는 불필요 |
| GIT-004 | type은 허용 목록, scope는 정규식. 커밋·브랜치·PR 제목에 같게 적용 | 부분 | type 8종: `git-workflow`:14. PR 제목 정규식: `flow-pr`:130-132(목록을 따로 하드코딩). scope는 경고만: `commit-scopes.md`:26, `.codex/skills/plan-review/SKILL.md`:98. 커밋 시점 검사는 없다 | 부분 | 이력 414건 중 형식 위반 8건(모두 04-18 이전), 목록 밖 scope 12건. 지금은 잘 지켜진다. CI에서 PR 제목과 커밋 제목을 lint하는 정도면 충분하다 |
| GIT-005 | `start <이슈> --name --type [--base]`, 이름 규칙·길이 제한 | 부분 | `/flow-spec <topic>` + `/flow-worktree <topic> --base`. 토픽 이름: `^[A-Za-z0-9_-]+$`(`provision.sh`:43). 길이 상한·type·이슈 인자가 없다 | 부분 | `--type`을 받아 브랜치 접두사로 쓴다(GIT-006). 이슈 인자는 선택(ISSUE-004) |
| GIT-006 | 토픽 이름·브랜치·worktree 경로의 규칙 | 부분 | worktree 경로는 같은 규칙이다: `<주 worktree>.worktrees/<topic>`(`provision.sh`:55). 브랜치는 `feature/<topic>` 고정(:56) | 부분 | `git-workflow`:96-98은 `fix/`·`chore/`도 정하지만 만드는 코드는 `feature/`뿐이다. §2 N7 |
| GIT-007 | 시작 절차: 이슈 확인 → 기준 브랜치 fetch → `worktree add -b` → base 기록. 실패 시 롤백 | 부분 | `provision.sh`:65-75. fetch 없이 **로컬** 브랜치에서 갈라진다(:73). 기준 커밋을 기록하지 않는다. 중간 단계가 실패해도 worktree와 브랜치가 남는다(`set -e`, 롤백 없음) | 도입 | `git fetch <pullRemote> <base>` 뒤 `<pullRemote>/<base>`에서 만든다. 이후 단계가 실패하면 worktree와 브랜치를 지운다 |
| GIT-008 | 토픽별 기준 브랜치를 기록하고 반영·PR·정리에 같게 쓴다 | 부분 | 읽는 쪽만 있다: `flow-pr`:94가 `topics[topic].baseBranch`를 읽는다. 쓰는 곳이 없다 — `field=baseBranch`는 이 한 줄뿐. `--base`는 worktree 생성에만 쓰인다(`provision.sh`:32). teardown은 `develop` 고정(`flow-worktree`:142-144). `flow-docs`:76-80·96은 config만 본다 | 도입 | §2 N6. D5·P5를 "기본값 통일"에서 "토픽에 기록하고 모든 소비자가 읽는다"로 넓힌다 |
| GIT-009 | 메시지 구성(제목·본문·트레일러 문단), LF | 부분 | 형식: `git-workflow`:6-12. HEREDOC 커밋: `flow-docs`:231-236. 트레일러 문단 규정은 없다 | 불필요 | 트레일러는 GIT-010에서 다룬다 |
| GIT-010 | 트레일러 `Task:`/`Harness:`/`Refs:` | 없음 | 이력 전체에서 `Refs:` 트레일러 0건. plan `**Commit**` 필드에 트레일러 자리가 없다 | 부분 | 토픽에 이슈가 있을 때만 `Refs: #N` 한 줄(P4). `Task:`·`Harness:`는 불필요 |
| GIT-011 | 하네스 커밋의 제목과 종류를 고정 | 부분 | 고정 형식 커밋 2종: `flow-docs`:225-226(`docs: add\|update <name> reference`), `git-workflow`:86-90(`fix: review feedback`) | 불필요 | 상태 CLI 커밋 구조는 1차 분석 §5에서 제외. 다만 `flow-docs` 템플릿이 부정확하다(§2 N10) |
| GIT-012 | 만든 커밋을 `git.commits`에 기록 | 없음 | 없음 — `git.commits`, `commits` | 불필요 | 1차 §5 |
| GIT-013 | 프로젝트 git 훅을 건너뛰지 않음. 작성자는 git 설정. 추가 트레일러(Co-Authored-By) 금지 | 없음 | 없음 — `no-verify`, `Co-Authored`. 이력에는 `Co-Authored-By` 120건이 있다. 지금 막는 것은 사용자 전역 `~/.claude/CLAUDE.md`뿐이다 | 도입 | `git-workflow`에 두 줄을 넣는다: `--no-verify` 금지, 생성 문구·Co-Authored-By 금지. 하네스를 배포받은 다른 사용자에게는 지금 규칙이 없다 |
| GIT-014 | 병합 커밋의 확인 기준(첫 부모 대비) | 해당없음 | 커밋 전 승인본 대조가 없다 | 불필요 | |
| GIT-015 | 커밋 제목에 하네스 명령·스킬·전이를 적지 않음 | 있음 | `git-workflow`:25-66(PR #43). 정책 이후 제목에 슬래시 커맨드 0건 | 불필요 | TARGET 쪽이 더 넓다(PR 제목·본문까지) |
| GIT-016 | spec·plan 승인 커밋 | 해당없음 | spec·plan이 git-ignored다(`.gitignore`:7 `docs/_local/`) | 불필요 | §4 관찰 6과 연결 |
| GIT-017 | `sync` 실행 조건 | 없음 | 기준 브랜치 반영 절차가 없다 | 부분 | GIT-018·029와 묶는다 |
| GIT-018 | `sync` 절차: fetch → 조상이면 no-op → `merge --no-ff` → 확정본 복원 | 없음 | 없음. 반대로 `flow-pr`:166은 push 실패 때 `git pull --rebase`를 권한다 | 부분 | `--rebase` 권고를 지운다. "뒤처졌으면 `git merge --no-ff <pullRemote>/<base>`"로 바꾼다. 확정본 복원은 불필요 |
| GIT-019 | 반영 기록과 그에 따른 강등 | 없음 | 없음 | 불필요 | |
| GIT-020 | 충돌 시 반영 중 기록 | 없음 | 없음 | 불필요 | |
| GIT-021 | 반영 중 명령 제한 | 없음 | 없음 | 불필요 | |
| GIT-022 | `sync --continue` | 없음 | 없음 | 불필요 | |
| GIT-023 | `sync --abort` | 없음 | 없음 | 불필요 | |
| GIT-024 | 끊긴 반영의 자동 정리 | 없음 | 없음 | 불필요 | |
| GIT-025 | 모르는 커밋 판별 | 없음 | 없음 | 불필요 | 1차 §5 |
| GIT-026 | 모르는 커밋이 있으면 진행 거부 | 없음 | 없음 | 불필요 | |
| GIT-027 | `commits accept` | 없음 | 없음 | 불필요 | |
| GIT-028 | `pr submit` 조건: 단계, 제목 형식, 작업 트리 clean | 있음 | 단계: `flow-pr`:52-58. clean: :68-72. 제목: :130-132 | 불필요 | 제목 정규식의 type 목록을 `git-workflow`:14에서 파생하면 중복이 준다(낮은 우선순위) |
| GIT-029 | PR 전 기준 브랜치가 앞서 있으면 거부 | 없음 | `flow-pr`에 `fetch` 0건. 뒤처짐 검사가 없다 | 도입 | Step 3에 `git fetch <pullRemote> <base>`와 `git merge-base --is-ancestor <pullRemote>/<base> HEAD`를 넣는다. 아니면 멈추고 반영을 안내한다. 검증 뒤 base가 바뀐 PR을 막는다 |
| GIT-030 | 변경 문서 제거 커밋 | 해당없음 | 변경 문서가 git에 없다 | 불필요 | |
| GIT-031 | `git push -u`, 강제 푸시 금지 | 부분 | `flow-pr`:161. 강제 푸시 금지 문구가 없고 `settings.json`:11이 `Bash(git:*)`를 통째로 허용한다 | 부분 | 규칙 한 줄 + 1차 G2(셸 관문) |
| GIT-032 | PR 생성·갱신, 번호·URL 기록, fork면 `--head owner:branch`, 모든 `gh`에 `--repo` | 부분 | 생성: `flow-pr`:174-181(`--repo`·`--base` 있음, `--head` 없음). 갱신: :186-191(번호와 `--repo` 없음). PR 번호를 저장하지 않는다(:204는 출력만) | 도입 | §2 N5. `topics[topic].pr = {number,url}`를 기록한다. `gh pr edit <n> --repo …`, fork면 `--head` |
| GIT-033 | 링크 커밋 | 해당없음 | | 불필요 | |
| GIT-034 | PR 본문을 결정적으로 조립(Summary, Closes, Requirements, Approvals, Change documents, Follow-up, 통계) | 부분 | `templates/pr-body.md`:15-61(Changes/Purpose/Impact/Testing/Checklist/Reference Docs/Related Issues). 모델이 채운다. `Closes`는 주석뿐(:61) | 부분 | §2 N4. Related Issues 자동 채움, 죽은 Spec 링크 제거, Follow-up 절(P8), Testing은 실행 결과로 |
| GIT-035 | PR 본문의 토픽 통계(리뷰 회차 등) | 없음 | 없음 | 부분 | `spec-review-*.md`·`plan-review-*.md` 개수만 세어 한 줄로 넣는다. 비수렴이 PR에서 보인다(§2 N14) |
| GIT-036 | 본문 길이 상한 처리 | 없음 | 없음 | 불필요 | 본문이 짧다 |
| GIT-037 | PR을 만든 뒤에는 스스로 반영하지 않고 제목·본문만 고침 | 있음 | `flow-pr`:60-62·153-157 | 불필요 | |
| GIT-038 | 변경 문서 복원 커밋 | 해당없음 | | 불필요 | |
| GIT-039 | `pr status`: PR 병합을 확인하고 done 처리, 이슈 닫기 | 없음 | `flow-done` 게이트는 `pr:created`뿐이다(:40-47). `gh pr view`가 없다. `flow-pr`:236은 "병합 후 /flow-done"이라고만 적는다. teardown T3은 `develop` 고정으로 조상 관계만 보고 경고에 그친다(`flow-worktree`:139-151) | 도입 | `flow-done` Step 2에 `gh pr view <n> --repo … --json state,mergeCommit`을 넣는다. 병합 전이면 멈춘다. GIT-032의 기록이 전제다 |
| GIT-040 | `cancel close`: 취소 기록 커밋·PR 닫기 | 없음 | 취소 흐름이 없다. `remove-topic`(`dev-context.js`:241)과 `force-state`(:310)뿐이다 | 부분 | §2 N13. `/flow-topic cancel <topic> --reason`: 산출물을 `done/<topic>-cancelled/`로 옮기고 사유 파일을 남긴다. 커밋과 PR은 불필요 |
| GIT-041 | 취소 PR 제목·본문 | 없음 | 없음 | 불필요 | |
| GIT-042 | 취소 뒤 `sync`·`pr` 거부 | 해당없음 | | 불필요 | |
| GIT-043 | `cleanup` 조건: 토픽 없는 worktree에서, 끝난 토픽만 | 부분 | hub에서만: `flow-worktree`:116-127. done 아카이브 게이트: :131-135. 토픽 상태는 보지 않는다 | 부분 | GIT-039와 함께 "PR 병합 확인됨"을 조건으로 넣는다 |
| GIT-044 | `cleanup` 전 병합 여부를 fetch해서 확인. 실패하면 삭제 안 함 | 부분 | `flow-worktree`:139-151. `origin`·`develop`·`feature/` 고정. 미병합이어도 worktree를 지운다(브랜치만 남김) | 도입 | #49의 일부. base는 토픽 기록에서 읽는다 |
| GIT-045 | worktree 제거, 로컬 브랜치 삭제(`-d`), 원격은 유지 | 부분 | `teardown.sh`:81-85. 브랜치는 `--delete-branch`일 때만 `-d`(`flow-worktree`:163-171). 원격은 건드리지 않는다 | 부분 | 병합이 확인되면 기본으로 `-d`. 지금 로컬에 병합된 `feature/doc-format-unification`, `feature/language-resolution`이 남아 있다 |
| GIT-046 | 다른 브랜치의 delta 훑기 대상 | 해당없음 | delta가 없다 | 불필요 | |
| GIT-047 | 겹침 판정(같은 ID·절) | 없음 | 없음 | 보류 | 경량판: 다른 worktree 브랜치의 `git diff --name-only`와 겹치는 파일 목록. 필요성은 관찰되지 않았다(§4) |
| GIT-048 | `delta scan` 명령 | 없음 | 없음 | 보류 | 047과 같다 |
| GIT-049 | 겹침을 리뷰 출력과 승인 자료에 표시 | 해당없음 | | 불필요 | |
| GIT-050 | 다음 번호가 다른 브랜치의 번호를 피함 | 해당없음 | | 불필요 | |
| GIT-051 | `canon renumber` 조건 | 해당없음 | | 불필요 | |
| GIT-052 | 번호 치환과 커밋(blame 기준) | 해당없음 | | 불필요 | |
| GIT-053 | 번호 바꾸기 뒤 리뷰 결과 이어받기 | 해당없음 | | 불필요 | |
| GIT-054 | verify 이어받기 | 해당없음 | | 불필요 | |
| GIT-055 | 번호 바꾸기 뒤 승인 순서 | 해당없음 | | 불필요 | |
| GIT-056 | `harness-pr` 스킬의 순서(상태 확인 → submit → 병합 안내 → status → 후속) | 부분 | `flow-pr` 전체. 병합 확인과 후속 절차 단계가 없다(:225-236) | 부분 | GIT-039, ISSUE-034를 넣으면 채워진다 |
| GIT-057 | `harness-cancel`의 정리 순서 | 없음 | 없음 | 보류 | GIT-040이 먼저다 |
| GIT-058 | canonicalize의 번호 바꾸기 순서 | 해당없음 | | 불필요 | |
| GIT-059 | 종료 코드·`--json`, `topic.json`의 `git` 필드 | 없음 | `die()`는 항상 1(`dev-context.js`:120-123). `git`·`pr` 필드 없음 | 부분 | 1차 S5 + `pr` 필드(GIT-032) |
| GIT-060 | 커밋 의도 기록과 커밋 잠금 | 없음 | 잠금 없음(`dev-context.js`:96-104는 rename만) | 불필요 | 1차 §5, S2 |

### 1.2 ci.md (25)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| CI-001 | 로컬 상태와 무관하게 로컬·CI에서 같은 결과를 내는 `ci check`/`ci checks` | 없음 | `.github/` 없음. 손으로 돌리는 것: `i18n-check.js`, `harness-audit.js`, `scripts/verify-deploy-parity.sh`, 테스트 12개 | 도입 | `scripts/ci-check.sh` 하나를 진입점으로 둔다. 로컬과 Actions가 같은 스크립트를 부른다(P2의 구체화) |
| CI-002 | `--base` 필수, `--head-ref`가 있으면 PR 판별 | 없음 | 없음 | 부분 | PR 판별은 불필요. 인자는 `--base`만 둔다(변경 파일 계산용) |
| CI-003 | 이벤트의 SHA가 아니라 `origin`에서 fetch한 기준 브랜치 끝을 쓴다 | 없음 | 없음 | 보류 | base 대비 검사를 넣을 때 적용한다 |
| CI-004 | 실패 0/3, `::error file=,line=::` 주석, 경고는 종료 코드 불변, `--json` | 없음 | 가장 가깝다: `i18n-check.js`:5-8(`<file>:<line>: <kind>: <detail>`, 종료 0/1/2) | 부분 | `GITHUB_ACTIONS=true`일 때 이 형식을 `::error`로 바꿔 찍는 래퍼만 추가한다 |
| CI-005 | 워크플로 내용: `permissions: contents: read`, 헤드 ref는 환경 변수로, `fetch-depth: 0`, `pull_request_target` 금지 | 없음 | 없음 | 부분 | 원칙만 가져온다. uv·설치 단계는 불필요(Node만 쓴다). `pull_request.branches` 필터는 두지 않는다 — 이 저장소의 PR base는 `develop`·`integration/graphify`·`experiment/harness-v2`로 바뀌어 왔다 |
| CI-006 | 워크플로는 프로젝트 자원이라 갱신이 덮어쓰지 않음 | 해당없음 | 워크플로가 없다. `deploy.sh`의 ITEMS(:392-398)에 `.github`가 없어 도입해도 자연히 지켜진다 | 불필요 | |
| CI-007 | 저장소 전체 검사를 모두 실행하고 실패를 전부 보고 | 없음 | 없음. `flow-verify`는 첫 실패에서 멈춘다(1차 V1) | 도입 | `ci-check.sh`는 검사를 끝까지 돌리고 마지막에 합산한다 |
| CI-008 | 추적되는 `CLAUDE.md` 금지 | 해당없음 | 설계가 반대다 | 불필요 | 대신 "루트 `CLAUDE.md` = `src/CLAUDE.md`" 검사를 넣는다(§2 N8) |
| CI-009 | 지침 파일의 숨은 유니코드 검사 | 없음 | 없음. 실제로 스캔했다: 추적되는 md·json·js·sh 291개 중 지침 md에서 0건. U+FEFF 4건은 `i18n-check.js`(:193, :577)와 그 테스트의 코드다 | 도입 | 30줄 이하로 된다. 대상: `src/**/*.md`, `CLAUDE.md`, `docs/specs/**` |
| CI-010 | `AGENTS.md` 200줄·32KiB 초과 경고 | 없음 | 없음. 지금 값: `src/AGENTS.md` 390줄·21,928B. `CLAUDE.md`와 `@import` 7개의 합은 약 42KB(이 중 `harness-guide.md`가 23,179B) | 도입 | 경고만. 대상을 `CLAUDE.md` + import 합으로 바꾼다. 1차 G4의 회귀 방지 장치가 된다 |
| CI-011 | PR 판별(도입/예외/취소/하네스/알 수 없음) | 해당없음 | "하네스 PR" 표식이 없다 | 불필요 | |
| CI-012 | `[ci] exempt_heads` 형식 | 해당없음 | | 불필요 | |
| CI-013 | 예외 목록은 merge-base의 설정에서 읽음 | 해당없음 | | 불필요 | 원칙("판정 기준은 PR 헤드가 아니라 base에서 읽는다")만 기억해 둔다 |
| CI-014 | 도입 PR 판별 | 해당없음 | | 불필요 | |
| CI-015 | 알 수 없는 PR은 실패 | 해당없음 | | 불필요 | |
| CI-016 | 제거 커밋의 형태 확인 | 해당없음 | | 불필요 | |
| CI-017 | 변경 폴더 잔존 확인 | 해당없음 | | 불필요 | |
| CI-018 | 트리 해시를 검증 증거와 대조 | 없음 | 검증 증거가 커밋되지 않는다 | 보류 | 1차 V1을 도입한 뒤 다시 본다 |
| CI-019 | 보고서 판정과 증거 결과 확인 | 없음 | 같다 | 보류 | 같다 |
| CI-020 | 확정본 재계산 | 해당없음 | | 불필요 | |
| CI-021 | 증거의 base = merge-base = 기준 브랜치 끝 | 없음 | 없음 | 보류 | GitHub 브랜치 보호의 "up to date" 설정으로 대신할 수 있다(추정) |
| CI-022 | delta 없는 PR의 확정본 변경 금지 | 해당없음 | | 불필요 | |
| CI-023 | 기준선 PR의 diff 제한 | 해당없음 | | 불필요 | |
| CI-024 | 커밋의 `Refs:` 트레일러 대조 | 없음 | `Refs:` 0건 | 보류 | GIT-010을 도입한 뒤 |
| CI-025 | 프로젝트 검사와 전체 테스트를 CI에서 다시 실행 | 없음 | 테스트 12개(`*.test.js` 10, `*.test.sh` 2). 묶어 돌리는 스크립트가 없다. `package.json`에 `test` 스크립트도 없다 | 도입 | P2의 핵심. PR #55 본문이 "node --test 502 pass"를 손으로 적었다 |

### 1.3 issue.md (38)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| ISSUE-001 | `issue show/draft/create/cancel`, `followup list/draft/create` 명령 | 없음 | 없음 — `gh issue` 0건 | 부분 | 명령 체계는 불필요. `gh issue view`·`gh issue close` 호출 두 개만 스킬에 넣는다 |
| ISSUE-002 | 이슈 표기 `#N` / `<repo>#N`을 트레일러·PR 본문에 같게 | 없음 | `pr-body.md`:59-61은 주석뿐 | 부분 | `#N`만. 교차 저장소 표기는 불필요 |
| ISSUE-003 | 모든 `gh` 호출에 `--repo` | 부분 | `flow-pr`:175에는 있고 :186-191(`gh pr edit`)에는 없다 | 도입 | GIT-032와 함께 |
| ISSUE-004 | 시작할 때 이슈가 OPEN인지 확인 | 없음 | 없음 | 부분 | `/flow-spec <topic> --issue N`(선택 인자). 주면 `gh issue view N --json state,title`로 확인한다 |
| ISSUE-005 | 이슈 번호·제목·URL·본문 해시를 상태에 기록 | 없음 | 토픽 필드에 이슈가 없다(`docs/_local/dev-context.json` 확인) | 부분 | `topics[topic].issue = N`만 |
| ISSUE-006 | `issue show`: 본문 변경과 닫힘 감지 | 없음 | 없음 | 보류 | |
| ISSUE-007 | 스펙을 쓰기 전에 이슈 본문을 참고. 바뀌었으면 사용자에게 묻는다 | 없음 | 없음 | 부분 | #45~#49는 현상·원인·제안·완료 기준을 갖춘 본문이다. `--issue`가 있으면 본문을 초안 입력으로 읽는다 |
| ISSUE-008 | 이슈 초안 형식(Background/Desired outcome/Links) | 없음 | 없음 | 보류 | |
| ISSUE-009 | `issue draft` 등록 | 없음 | 없음 | 불필요 | |
| ISSUE-010 | `issue create`(사용자 입력 확인 뒤) | 없음 | 없음 | 보류 | ISSUE-018이 먼저다 |
| ISSUE-011 | `issue create` 재실행은 멱등 | 없음 | 없음 | 불필요 | |
| ISSUE-012 | 토픽 없는 worktree의 입력 기록 | 해당없음 | 입력 기록 체계가 없다(1차 §5) | 불필요 | |
| ISSUE-013 | 이슈 없이 시작하면 이슈부터 만든다 | 없음 | 없음 | 보류 | 이슈를 필수로 만들 이유가 아직 없다 |
| ISSUE-014 | 병합 뒤 이슈가 열려 있으면 닫는다(기본 브랜치가 아닌 base 대응) | 없음 | 없음. 비기본 base로 병합된 PR이 11건이다(#33~36 `integration/graphify`, #44·#50~55 `experiment/harness-v2`). 기본 브랜치는 `develop` | 도입 | `flow-done`에서 한다. 단 PR 본문이 `Closes #N`일 때만 닫는다. `Refs`는 닫지 않는다(§3 C1) |
| ISSUE-015 | 닫기 실패 시 재시도 | 없음 | 없음 | 부분 | `flow-done` 재실행이 닫기만 다시 하게 한다 |
| ISSUE-016 | 후속 할 일 후보의 출처(accepted NOTE, deferred 미결, Follow-ups, 취소 발견) | 없음 | 구조화된 출처가 없다. `contracts/spec-decisions.md`:28-29의 처분은 `accepted`/`rejected`뿐이다. 미룬 일은 스펙 본문에 산문으로 남는다(예: `docs/_local/done/spec-review-convergence/spec.md`:185·189) | 부분 | 출처 둘만: 스펙 `## Non-goals`의 "후속 토픽" 줄, review-report의 미해결 항목 |
| ISSUE-017 | `progress.md`의 Follow-ups 절 | 없음 | 없음 | 보류 | |
| ISSUE-018 | PR 본문 `## Follow-up candidates` | 없음 | 템플릿에 없다. PR #53은 `### Known Issues`를 즉석으로 만들어 적었다 | 도입 | P8. 템플릿에 절을 추가하고 없으면 `None` |
| ISSUE-019 | 스펙 분할 때 떼어 낸 목표를 deferred 후속 과제로 기록 | 없음 | 없음. 분할 흔적: `docs/_local/backlog-split/language-io-separation/`(수명 주기 밖 임시 폴더) | 부분 | §2 N13 |
| ISSUE-020 | 후속 과제 항목의 키 줄 예외 | 해당없음 | | 불필요 | |
| ISSUE-021 | `followup list` | 없음 | 없음 | 보류 | |
| ISSUE-022 | `followup draft` | 없음 | 없음 | 불필요 | |
| ISSUE-023 | 후속 이슈 본문 첫 줄 `Follow-up of #N (PR #M)` | 없음 | 없음 | 부분 | 관례 문구로만 |
| ISSUE-024 | `followup create`(pick/skip + 사유) | 없음 | 없음 | 보류 | |
| ISSUE-025 | 후속 처리 결과를 PR 코멘트로 | 없음 | 없음 | 불필요 | |
| ISSUE-026 | followup 명령은 done·cancelled에서만 | 해당없음 | | 불필요 | |
| ISSUE-027 | 취소 때 이슈에 코멘트를 남기고 닫거나 열어 둠 | 없음 | 없음 | 보류 | GIT-040이 먼저다 |
| ISSUE-028 | `issue cancel` 재실행 멱등 | 없음 | 없음 | 불필요 | |
| ISSUE-029 | 취소 발견을 ADR 이슈로 승격 | 없음 | `docs/decisions/` 없음 | 부분 | P3(ADR)에 "취소·기각에서 배운 것"을 후보로 넣는다 |
| ISSUE-030 | `cleanup`은 이슈 마무리와 후속 절차가 끝나야 진행 | 없음 | 없음 | 부분 | teardown 보고에 "이슈 #N 열림"을 경고로 표시한다 |
| ISSUE-031 | `topics`가 정리 가능 / 후속 남음을 표시 | 없음 | `flow-topic`에 PR·정리 표시가 없다 | 부분 | `pr:created` 토픽에 PR 번호를 보여 준다 |
| ISSUE-032 | 인자 없는 진입 시 `pr` 단계 토픽과 후속 남은 토픽 안내 | 없음 | 없음 | 부분 | 1차 G3(SessionStart)에 한 줄 |
| ISSUE-033 | `harness-start`의 이슈 분기 | 없음 | 없음 | 불필요 | |
| ISSUE-034 | `harness-pr`의 병합 뒤 순서(닫기 확인 → 후속 → cleanup 안내) | 없음 | `flow-pr`:225-236 | 부분 | `flow-done`의 순서로 옮긴다: 병합 확인 → 이슈 닫기 → 후속 후보 표시 → teardown 안내 |
| ISSUE-035 | `harness-cancel`의 이슈 절차 | 없음 | 없음 | 보류 | |
| ISSUE-036 | 취소 발견의 기록(`--finding`) | 없음 | 없음 | 보류 | |
| ISSUE-037 | 상태 필드 `issue.{closed,followup,cancel}` | 없음 | 없음 | 부분 | `issue`, `pr` 두 필드 |
| ISSUE-038 | 출력(`--json`) | 없음 | 없음 | 불필요 | |

### 1.4 dist.md (35)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| DIST-001 | 설치 도구의 동작 `install`/`check`/`upgrade`/`adopt`/`ci` | 부분 | `deploy.sh`(설치·갱신 겸용, `--dry-run`), `scripts/undeploy-harness.sh`. `check`가 없다 | 부분 | `check`만 추가한다(P1) |
| DIST-002 | 태그에 고정된 커밋의 설치기에 위임 | 없음 | 버전 고정이 없다. 매니페스트에 출처 커밋만 적는다(`manifest.js`:148-156) | 보류 | |
| DIST-003 | 작업 트리가 아니라 고정 커밋의 git 객체에서 읽음 | 없음 | `src/` 작업 트리에서 rsync(`deploy.sh`:304·196). 그런데 매니페스트에는 `HEAD`를 적는다(:345). 커밋 안 된 변경을 배포해도 그렇다 | 부분 | §2 N3. `src/`가 dirty면 매니페스트에 `dirty: true`를 적고 경고한다 |
| DIST-004 | Claude Code 세션 안에서는 설치 거부 | 없음 | 없음 — `CLAUDECODE`. self-sync는 Story마다 세션 안에서 돌리는 것이 흐름이다(#49 본문) | 불필요 | |
| DIST-005 | 전제 도구 확인(git, worktree, Claude Code 최소 버전) | 없음 | `deploy.sh`:338-339는 helper 파일만 확인한다. `node`·`git` 확인이 없다 | 부분 | `node` 존재와 최소 버전, 대상이 git 저장소인지 확인. 훅 입력 방식(D1)을 고치면 Claude Code 하한도 넣는다 |
| DIST-006 | 하위 폴더에서 실행해도 worktree 루트에 설치 | 부분 | self-sync는 스크립트 위치로 루트를 구한다(`deploy.sh`:302-303). 외부 배포는 준 경로를 그대로 쓴다(:354) | 불필요 | |
| DIST-007 | 종료 코드 0/1/2/3, 바꾼·안 바꾼 파일 목록, `--json` | 부분 | `die`는 1(:42-45). 파일 목록은 `--dry-run`에서만 나온다(:193-194) | 부분 | 실제 실행에서도 바뀐 파일 수와 목록을 출력한다 |
| DIST-008 | 설치하는 본체 파일의 범위 | 있음 | ITEMS: `AGENTS.md`, `CLAUDE.md`, `.claude`, `.codex`, `.harness`(`deploy.sh`:392-398) | 불필요 | |
| DIST-009 | 매니페스트에 파일별 해시와 설정 항목 기록 | 부분 | `.harness/.deploy-manifest.json`: `manifest_version`, `deployed_at`, `source`, `files`(`manifest.js`:148-156). 해시가 없다 | 도입 | P1. `files`를 `[{path, hash}]`로 바꾸고 `manifest_version: 2` |
| DIST-010 | 로컬 상태를 읽거나 바꾸지 않음 | 부분 | 복사에서는 제외한다(`deploy.sh`:379-385). 그러나 매니페스트에 `src/.claude/sessions/*.jsonl`이 들어간다(`manifest.js`:57-71에 제외 규칙이 없다). obsolete 정리(:430-447)와 undeploy(`undeploy-harness.sh`:178-179)가 대상의 세션 로그를 지울 수 있다 | 도입 | §2 N1. 결함이다 |
| DIST-011 | `info/exclude`의 관리 블록만 고치고 `.gitignore`는 안 건드림 | 부분 | 외부 배포: 대상 `.gitignore`에 BEGIN/END 블록(`deploy.sh`:200-267). worktree: 공용 `info/exclude`에 마커 없이 줄을 붙인다(`provision.sh`:144-153). teardown이 지우지 않는다 | 부분 | exclude 쪽에 마커 블록을 쓰고 teardown에서 정리한다 |
| DIST-012 | 설치 경로가 git 추적 대상이면 거부 | 없음 | 확인이 없다. 이 저장소의 루트 `CLAUDE.md`는 추적되면서 self-sync 대상이다(`git ls-files`) | 부분 | §2 N8 |
| DIST-013 | 설정 파일에서 하네스 항목만 다시 씀 | 없음 | `.claude/settings.json`을 통째로 복사한다(ITEMS의 `.claude`). 병합 코드가 없다 — `settings`는 `deploy.sh`에서 제외 목록에만 나온다 | 부분 | §2 N9. 대상이 손본 `settings.json`(권한 목록 등)이 재배포 때 덮인다 |
| DIST-014 | 훅 등록 형식(인자 배열, 실패 시 block) | 부분 | `src/.claude/settings.json`:24-110. 셸 문자열 + 없는 환경 변수(1차 D1) | 도입 | D1과 같은 작업 |
| DIST-015 | 사용자 상태 줄이 있으면 하네스 상태 줄을 넣지 않음 | 없음 | `settings.json`:2-5가 무조건 넣는다 | 보류 | DIST-013의 병합이 전제다 |
| DIST-016 | 상태 줄 끼워 넣기 안내 | 없음 | 없음 | 불필요 | |
| DIST-017 | `check`: 아무것도 바꾸지 않고 설치 상태 확인 | 없음 | `--dry-run`은 "복사할 것"만 보인다. `verify-deploy-parity.sh`는 스크립트 시험이지 설치본 점검이 아니다 | 도입 | P1. §2 N2의 한 줄 검사부터 시작할 수 있다 |
| DIST-018 | 해시가 매니페스트와 같은 파일만 교체 | 없음 | rsync가 전부 덮는다(`deploy.sh`:196). self-sync는 백업도 없다(:351) | 도입 | P1 |
| DIST-019 | `--overwrite <경로>` | 없음 | 없음 | 부분 | 018과 함께 |
| DIST-020 | `upgrade <태그>` | 없음 | 없음 | 보류 | |
| DIST-021 | 갱신 때의 옮기는 동작(마이그레이션) 범위 | 없음 | 임시 안내만 있다: `deploy.sh`:535-545(언어 블록이 없으면 `/flow-init` 안내). worktree 브랜치 커밋 `51e9ec7`(옛 리뷰 스킬 경로 경고) | 부분 | 안내가 늘고 있다. `src/.harness/upgrade-notes.md` 같은 목록으로 모은다 |
| DIST-022 | 새 worktree에는 복사로 주입. 네트워크와 `info/exclude`를 건드리지 않음 | 부분 | `.harness`는 복사(`provision.sh`:93-102). 나머지는 심볼릭 링크(:90). `info/exclude`를 쓴다(:144-153) | 부분 | P6, #45, #49 |
| DIST-023 | 주입한 설정 파일에는 하네스 항목만 | 없음 | src는 `.claude` 전체가 링크라 설정을 공유한다. 루트 로컬 패치는 `settings.local.json`을 통째로 복사한다 | 보류 | |
| DIST-024 | 주입 뒤 버전이 달라도 실패가 아니고 세션 시작에서 알림 | 없음 | 버전 개념이 없다 | 부분 | 1차 G3 + §2 N2 |
| DIST-025 | 도입은 브랜치·커밋·PR을 만들지 않음 | 있음 | `deploy.sh`는 git 쓰기를 하지 않는다. 기존 `CLAUDE.md`·`AGENTS.md`·`commit-scopes.md`를 보존한다(:487-506) | 불필요 | |
| DIST-026 | 도입이 쓰는 파일(설정, CI 워크플로, `.gitattributes`, 안내 문단) | 부분 | 배포: ITEMS + `.gitignore` 블록. `/flow-init`: 프로젝트 절과 config(`flow-init`:124-411). CI 워크플로와 `.gitattributes`는 없다 | 부분 | CI 워크플로 템플릿은 선택 배포 |
| DIST-027 | 도입 때 버전 고정 | 없음 | 없음 | 보류 | |
| DIST-028 | 안내 문단을 멱등하게 삽입 | 부분 | `/flow-init`이 블록 단위로 쓴다(`flow-init`:124-336) | 불필요 | |
| DIST-029 | `CLAUDE.md`를 `AGENTS.md`로 이전 | 해당없음 | | 불필요 | 1차 §5 |
| DIST-030 | `CLAUDE.local.md` 경고 | 해당없음 | | 불필요 | |
| DIST-031 | `.gitattributes` 줄바꿈 관리 블록 | 부분 | 이 저장소에는 있다(`.gitattributes`: `* text=auto eol=lf`, `*.sh text eol=lf`). 배포 대상에는 넣지 않는다 | 부분 | `.sh`·`.js` 훅이 CRLF로 체크아웃되면 깨진다(Windows 대상, PR #44 맥락. 추정). 대상에 블록을 넣거나 안내한다 |
| DIST-032 | 도입 때 선언 초안 감지(테스트 묶음, base) | 부분 | `flow-setup`:60-99(원격·baseBranch), `flow-init`:338-411(sourceFilter·graphify) | 부분 | 검증 명령 감지는 1차 V1 |
| DIST-033 | 도입 출력: 다음 할 일과 호스팅 설정 안내 | 부분 | `deploy.sh`:535-545의 한 줄뿐 | 부분 | 이 저장소는 squash·rebase·merge가 모두 허용되고 병합 뒤 브랜치 자동 삭제가 꺼져 있다(`gh repo view`). 병합된 원격 브랜치 5개가 남아 있다 |
| DIST-034 | CI용 설치 | 해당없음 | | 불필요 | |
| DIST-035 | 원본은 `payload/`에. 설치 위치에 추적 파일을 두지 않음 | 부분 | `src/`가 원본이고 루트 산출물은 무시된다(`.gitignore`:2-4). 예외: 루트 `CLAUDE.md`는 추적된다 | 부분 | §2 N8 |

### 1.5 canon.md (44)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| CANON-001 | 명세 파일은 `area` frontmatter를 갖고 파일명이 영역 코드 | 부분 | `docs/specs/`: 분류 폴더 6개에 20개, 루트에 16개 + README. `area:` 0건 | 부분 | "영역 파일 목록 고정(README가 정본) + 새 파일은 예외 절차"만 |
| CANON-002 | 영역 코드는 유일하고 재사용 금지 | 없음 | 없음 | 보류 | |
| CANON-003 | frontmatter는 `area`·`coverage`만 | 없음 | 없음 | 보류 | |
| CANON-004 | 절 구성(`## 목적`, `## 요구사항`이 마지막) | 부분 | 전면 재작성 틀: Overview / Structure·Schema / Behavior / Constraints(`flow-docs`:165-189). 기존 문서는 `## 개요`·`## 동작`·`## 제약사항`이다 | 부분 | 필수 절 lint(1차 V4). 틀은 영어, 기존 문서는 한글이라 "제목 정확 일치" 규칙과 부딪친다(§2 N11) |
| CANON-005 | 요구사항 밖 절에 소제목 금지 | 해당없음 | | 불필요 | |
| CANON-006 | 요구사항 블록 형식(ID 제목 + 인수 조건) | 없음 | 참조 문서에 요구사항 ID가 없다 | 보류 | P7 장기 |
| CANON-007 | 블록 순서와 ID 중복 금지 | 해당없음 | | 불필요 | |
| CANON-008 | 요구사항 머리말 | 해당없음 | | 불필요 | |
| CANON-009 | ID 형식 | 없음 | 없음 | 보류 | 1차 V3(Goal ID)이 먼저다 |
| CANON-010 | ID를 다시 쓰지 않음 | 해당없음 | | 불필요 | |
| CANON-011 | 폐기 ID 이력 문서 | 해당없음 | | 불필요 | |
| CANON-012 | 삭제한 영역의 이력 행 | 해당없음 | | 불필요 | |
| CANON-013 | delta의 절은 닫힌 집합 | 없음 | 변경 지시 문서가 없다. `flow-docs`가 diff와 스펙을 보고 추론한다(:127-152) | 부분 | 스펙에 `## Docs Delta` 절을 두고 "절 교체"와 "새 파일" 두 종류만 받는다 |
| CANON-014 | 대상 파일은 경로가 아니라 영역 코드로 찾음 | 없음 | 후보를 추론하고 사용자가 승인한다(`flow-docs`:127-152) | 부분 | 013과 함께. 대상이 추론이 아니라 선언이 된다 |
| CANON-015 | ADDED | 없음 | 없음 | 보류 | |
| CANON-016 | MODIFIED는 블록 통째 교체 | 없음 | 없음 | 부분 | "절 통째 교체"로 대응(019) |
| CANON-017 | REMOVED와 대체 표기 | 없음 | 없음 | 보류 | |
| CANON-018 | 메모 줄은 병합 때 버림 | 해당없음 | | 불필요 | |
| CANON-019 | 절 교체: 같은 이름의 절 본문을 통째로 바꿈 | 부분 | 부분 갱신 규칙이 있다: 제목 1~2개, 정확 일치, 못 찾으면 전면 재작성(`flow-docs`:160-168) | 도입 | 가장 값이 큰 조각. 절 교체를 스크립트로 한다(제목 정확 일치, 다른 절은 바이트 불변). 못 찾으면 재작성이 아니라 정지 |
| CANON-020 | 요구사항 머리말 교체 | 해당없음 | | 불필요 | |
| CANON-021 | 새 파일은 경로·제목을 선언하고 만듦 | 부분 | 새 파일 이름: `^[a-zA-Z0-9_-]+\.md$`(`flow-docs`:149). 폴더를 줄 수 없다 | 부분 | §2 N11. 분류 폴더를 지정할 수 있어야 한다 |
| CANON-022 | 파일 속성 `coverage` | 해당없음 | | 불필요 | |
| CANON-023 | 파일 삭제 | 없음 | 없음 | 불필요 | |
| CANON-024 | delta 검사 명령 | 없음 | 없음 | 보류 | 013을 도입하면 필요하다 |
| CANON-025 | 리뷰 시작 전 delta 검사 | 없음 | 없음 | 보류 | 1차 V2 |
| CANON-026 | delta가 없는 경로 | 해당없음 | | 불필요 | |
| CANON-027 | 병합은 승인된 해시와 같을 때만 | 없음 | 게이트는 `review:in-progress`뿐(`flow-docs`:55-59) | 보류 | 1차 R4·S1 뒤 |
| CANON-028 | 병합 입력은 작업 트리가 아니라 merge-base의 확정본 | 없음 | 작업 트리 + `git diff <pullRemote>/<baseBranch>...HEAD`(`flow-docs`:96). fetch가 없어 base가 낡을 수 있다 | 부분 | diff 전에 fetch(GIT-029와 같은 수정) |
| CANON-029 | 적용 순서 | 해당없음 | | 불필요 | |
| CANON-030 | 가리키지 않은 부분은 바꾸지 않음. UTF-8·LF | 부분 | 전면 재작성 조건이 넓다: 제목 불일치 또는 절반 이상 영향(`flow-docs`:165-168) | 부분 | 019와 함께. 전면 재작성은 사용자 승인 뒤에만 |
| CANON-031 | 승인 이후 base에서 대상이 바뀌었으면 병합 거부 | 없음 | 없음 | 보류 | 순차 진행으로 피하고 있다(§4 관찰 5) |
| CANON-032 | 승인 때 merge-base 기록 | 해당없음 | | 불필요 | |
| CANON-033 | 폐기 이력 갱신 | 해당없음 | | 불필요 | |
| CANON-034 | 병합 커밋은 `docs/specs`·`docs/decisions`만 담음 | 부분 | `docs/specs/` 파일만 stage해서 한 커밋(`flow-docs`:216-236) | 불필요 | 메시지 틀만 고친다(§2 N10) |
| CANON-035 | 병합 기록 | 부분 | `topics[topic].refDoc`(`flow-docs`:208-212) + `docs:generated` | 불필요 | |
| CANON-036 | 결과가 같으면 커밋하지 않음 | 없음 | 재진입은 항상 새 커밋을 만든다(`flow-docs`:63) | 불필요 | |
| CANON-037 | 다음 번호 | 해당없음 | | 불필요 | |
| CANON-038 | 확정본 형식 검사 | 없음 | 없음 | 부분 | 링크·경로·필수 절 검사(1차 V4). `docs/specs` 상대 링크 49개 중 1개가 깨져 있다. 백틱 안의 옛 파일 이름은 따로 4건(§2 N12) |
| CANON-039 | CI에서 병합 재계산 | 해당없음 | | 불필요 | |
| CANON-040 | 기준선 범위 | 해당없음 | | 불필요 | |
| CANON-041 | 기준선 delta 제약 | 해당없음 | | 불필요 | |
| CANON-042 | ID 유지 / 새 ID 규칙 | 해당없음 | | 불필요 | |
| CANON-043 | 해결된 "결정" 항목을 ADR 후보로 출력 | 없음 | 후보의 원천은 있다: 스펙 `## Decisions` 표(예: `docs/_local/done/spec-review-convergence/spec.md`:170 이하), `spec-decisions.md`. 둘 다 git-ignored | 도입 | P3 |
| CANON-044 | 병합 전에 ADR 후보를 사용자에게 고르게 함 | 없음 | 없음 | 부분 | `flow-docs` Step 4 뒤에 한 단계 추가 |

---

## 2. 1차 분석에 없던 발견

### N1. 매니페스트가 복사하지 않은 세션 로그를 "설치한 파일"로 적는다 (결함, 확인)

- **근거**
  - `manifest.js`:57-71의 `list-src`는 `src/` 아래 모든 파일을 낸다. 복사 쪽 제외 규칙(`deploy.sh`:379-385)을 적용하지 않는다.
  - 루트 `.harness/.deploy-manifest.json`의 `files` 245개 중 6개가 `.claude/sessions/2026-11-{13,17,18,24,25,26}.jsonl`이다.
  - `src/.claude/sessions/`는 실제로 있다(N15의 훅 결함이 만든다). 그래서 `.gitignore`:10에 `/src/.claude/sessions/`가 따로 들어 있다.
- **결과**
  - obsolete 정리: `PREV − CURRENT`에 든 경로를 `rm -f`한다(`deploy.sh`:430-447). `src/.claude/sessions/2026-11-13.jsonl`을 지우고 self-sync하면 루트의 같은 이름 로그(다른 내용)가 지워진다. self-sync는 백업이 없다(:351).
  - undeploy: 매니페스트의 모든 파일을 지운다(`undeploy-harness.sh`:178-179). 외부 대상에서 날짜가 같은 세션 로그가 지워진다.
  - `docs/specs/infrastructure/deploy-manifest.md`:120의 "대상 로컬 데이터 보존" 계약과 어긋난다.
- **시험이 못 잡는 이유**: `verify-deploy-parity.sh`:114와 `deploy-harness.test.sh`:123이 시험 전에 `src/.claude/sessions`를 지운다.
- **제안**: `list-src`에 복사와 같은 제외 목록을 적용한다. 회귀 시험은 "src에 sessions 미끼 → 배포 → 매니페스트에 없음 → 미끼 삭제 후 재배포 → 대상 세션 파일 유지".
- 실행으로 재현하지는 않았다. 코드와 매니페스트 내용으로 판단했다.

### N2. 표류 전수 조사와, 해시 없이 되는 감지

`diff -rq src/{.claude,.harness,.codex} <루트>` 결과다. 세션 로그는 로컬 데이터라 뺐다.

| # | 파일 | 분류 | 근거 |
|---|---|---|---|
| 1 | `.claude/rules/common/development-workflow.md` | 루트가 뒤처짐 | 루트 = src@`948e801` |
| 2 | `.claude/skills/flow-done/SKILL.md` | 루트가 뒤처짐 | 루트 = src@`d057450` |
| 3 | `.claude/skills/flow-spec/SKILL.md` | 루트가 뒤처짐 | 루트 = src@`0efb388` |
| 4 | `.claude/skills/flow-spec/templates/messages.en.md` | 루트가 뒤처짐 | 루트 = src@`0efb388` |
| 5 | `.claude/skills/flow-spec/templates/messages.ko.md` | 루트가 뒤처짐 | 루트 = src@`0efb388` |
| 6 | `.claude/skills/flow-spec/references/`(review-reflection.md) | 루트가 뒤처짐 | src에만 있다 |
| 7 | `.harness/README.md` | 루트가 뒤처짐 | 루트 = src@`a01ac45` |
| 8 | `.harness/contracts/spec-review.md` | 루트가 뒤처짐 | 루트 = src@`362be8a` |
| 9 | `.harness/contracts/spec-decisions.md` | 루트가 뒤처짐 | src에만 있다 |
| 10 | `.harness/i18n/residual-allow.json` | 루트가 뒤처짐 | 루트 = src@`81f837d` |
| 11 | `.codex/skills/spec-review/SKILL.md` | 루트가 뒤처짐 | 루트 = src@`81f837d` |
| 12 | `.codex/skills/spec-review/references/checklist-template.md` | 루트가 뒤처짐 | 루트 = src@`08b018b` |
| 13 | `.codex/skills/spec-review/references/rules-and-inputs.md` | 루트가 뒤처짐 | 루트 = src@`08b018b` |
| 14 | `.claude/skills/flow-worktree/SKILL.md` | 루트에 로컬 패치 | 어느 src 커밋과도 다르다. src HEAD와 12줄 차이(base를 `config.git.baseBranch`에서 읽음, #49) |
| 15 | `.claude/skills/wf-worktree-context/scripts/provision.sh` | 루트에 로컬 패치 **+ 뒤처짐** | 어느 src 커밋과도 다르다. src HEAD와 43줄, `7caffdc`(07-15)와 37줄 차이. 패치가 `932ed6a`(출력 영어화) 이전 판 위에 얹혀 있어 루트 판은 한글 메시지다 |
| 16 | `.harness/.deploy-manifest.json` | 루트 전용(정상) | 배포 산출물 |
| 17 | `.claude/skills/.claude/sessions/2026-11-25.jsonl` | 루트 전용(쓰레기) | N15 |

- 1~13번은 PR #55가 바꾼 src 파일 13개와 정확히 같다(`git diff --stat fea8d00..990135e`).
- `CLAUDE.md`, `AGENTS.md`는 src와 같다.
- 매니페스트: `deployed_at` 2026-11-28T00:49Z, `source.commit` `fea8d00`(PR #54). HEAD는 `990135e`(PR #55, 11-30).
- 15번의 mtime(11-28 09:49)은 self-sync와 같은 분이다. self-sync 직후 옛 사본으로 패치를 다시 덮은 것으로 보인다(추정).
- **1차 D3에 더할 것**
  - 15번을 src로 옮길 때는 `932ed6a`의 영어 출력 위에 다시 얹어야 한다. 루트 파일을 그대로 복사하면 영어화가 되돌아간다.
  - 1차 문서가 "추정"으로 둔 것을 확인했다. review-engine-select의 스펙 리뷰는 PR #55의 장치 없이 돌았다. `docs/_local/backlog/review-engine-select/`에 `spec-decisions.md`가 없고 마지막 보고서(`spec-review-261130170949.md`)에 `B1`~`B5` 코드가 0건이다.
- **제안(해시 매니페스트보다 먼저 할 수 있는 것)**: 세션 시작 때 `manifest.source.commit`과 `git log -1 --format=%H -- src/`를 비교한다. 다르면 "루트가 src보다 뒤처짐"을 한 줄로 알린다. 이번 건(1~13번)은 이것만으로 잡힌다. 로컬 패치(14·15번)는 해시(P1)가 있어야 잡힌다.

### N3. 매니페스트의 출처 커밋이 거짓일 수 있다 (확인)

- `deploy.sh`:345는 `git rev-parse HEAD`를 적지만 복사 원본은 작업 트리다(:304). 커밋하지 않은 `src/` 변경을 self-sync해도 매니페스트에는 HEAD가 남는다. #49 본문에 따르면 Story마다 self-sync를 돌리므로 흔한 상황이다.
- **제안**: `git status --porcelain -- src`가 비어 있지 않으면 `source.dirty: true`를 적는다. N2의 비교는 dirty일 때 "알 수 없음"으로 본다.

### N4. PR 본문의 Spec 링크가 죽은 경로다 (확인)

- `flow-pr`:141이 `{{spec_link}}`를 `topics[topic].spec`으로 채운다. 이 값은 `docs/_local/active/<topic>/spec.md`다. git-ignored이고 `/flow-done`이 `done/`으로 옮긴다.
- 실제 PR 본문: #55 `Spec: docs/_local/active/spec-review-convergence/spec.md`, #53 `Spec: docs/_local/active/message-catalogs/spec.md`. 리뷰어가 열 수 없다.
- 같은 템플릿의 다른 문제
  - `pr-body.md`:42-44의 Testing 항목과 :51의 "Passed /flow-verify (build · type-check · lint · test · security)"는 손으로 체크한다. PR #55는 이 줄을 체크해 놓고 바로 아래에 "`package.json`이 없는 저장소라 … 대체했다"고 적었다.
  - `pr-body.md`:5·8·9가 설명하는 `{{topic}}`·`{{branch}}`·`{{base_branch}}`는 본문 어디에도 쓰이지 않는다.
  - PR #52는 Related Issues에 템플릿 주석이 그대로 남았다.
- **제안**: Spec 줄을 지우고 `## Decisions`(스펙의 결정 표 요약)를 본문에 넣는다. Related Issues는 `topics[topic].issue`로 채운다. Testing은 실행한 명령과 결과를 적는 칸으로 바꾼다. 쓰지 않는 플레이스홀더 설명을 지운다.

### N5. `flow-pr` 재진입과 fork 경로가 깨져 있다 (코드 독해로 확인)

- `gh pr edit`에 PR 번호와 `--repo`가 없다(`flow-pr`:186-191). 현재 브랜치의 PR을 gh가 추론하는 데 기댄다. fork 구성(pushRemote ≠ pullRemote)에서는 다른 저장소를 볼 수 있다(추정).
- `gh pr create`에 `--head`가 없다(:174-181). fork 구성을 `flow-setup`:60-62가 감지해 제안하는데, 그 구성에서 PR 생성이 실패하거나 잘못된 헤드를 고를 수 있다(추정).
- PR 번호와 URL을 저장하지 않는다. `/flow-done`과 teardown이 병합을 확인할 수단이 없다(GIT-039).
- `flow-pr`:166은 push 실패 때 `git pull --rebase`를 권한다. "amend 금지"(`git-workflow`:85)와 방향이 반대다. 리뷰 뒤 이력이 바뀐다.
- **제안**: GIT-032 행의 수정 + rebase 권고 삭제.

### N6. 토픽의 기준 브랜치가 여섯 군데에서 따로 정해진다 (확인. D5의 확장)

| 위치 | 값 |
|---|---|
| `provision.sh`:27 | `develop` 또는 `--base`. 기록하지 않는다 |
| `flow-worktree`:142-144 (teardown) | `origin/develop` 고정 |
| `flow-pr`:94·100 | 토픽 `baseBranch` → config → `main`. 토픽 값을 쓰는 곳은 없다 |
| `flow-docs`:76-80·96 | config → `main`. 토픽 값을 읽지 않는다 |
| `flow-review`:72 | config → `main` |
| `flow-setup`:77·99 | 감지 실패 시 `main` |

- `/flow-worktree X --base B`로 만든 토픽은 `/flow-docs`가 config 기준으로 diff하고 `/flow-pr`가 config 기준으로 PR을 연다.
- 이 저장소에서 `main`은 2026-04-20(`c396110`)에서 멈췄다. `develop`은 07-15(`7ec0972`)에서 멈췄고 `experiment/harness-v2`보다 74커밋 뒤다. 기본값 `main`·`develop`은 둘 다 죽은 브랜치를 가리킨다.
- base가 `main`인 PR은 #10과 #21 두 건이고 모두 닫혔다(병합 안 됨). #10은 같은 헤드를 `develop`으로 다시 낸 #11로 병합됐다.
- `docs/specs/workflows/pr.md`:30-36은 토픽 필드 `branchType`이 "plan 단계에서 기록"된다고 적는다. `branchType`은 `git-workflow.md`에만 나온다. 쓰는 스킬이 없다.
- **제안**: `provision.sh`가 `topics[topic].baseBranch`를 쓴다. 다섯 소비자는 "토픽 → config → 오류" 순으로 읽는다. 하드코딩 기본값은 지운다. 값이 없으면 `/flow-setup git`을 안내하고 멈춘다.

### N7. 브랜치 규칙이 문서와 코드에서 다르다 (확인)

- `git-workflow`:96-98은 `feature/<scope>-<description>`, `fix/…`, `chore/…`를 정한다. `flow-pr`:79의 기본 패턴도 `^(feature|fix|chore)/`다.
- 만드는 쪽(`provision.sh`:56)과 지우는 쪽(`flow-worktree`:143·168, `teardown.sh`:87)은 `feature/<topic>`만 안다. 버그 수정 토픽도 `feature/`로 나간다.
- **제안**: `/flow-worktree <topic> --type fix`. 만든 브랜치 이름을 `topics[topic].branch`에 기록하고 teardown이 그 값을 읽는다.

### N8. 루트 `CLAUDE.md`는 추적되면서 self-sync가 덮어쓰는 파일이다 (확인)

- `git ls-files`에 루트 `CLAUDE.md`와 `src/CLAUDE.md`가 둘 다 있다. `deploy.sh`:19-20은 self-sync가 `CLAUDE.md`를 덮는다고 적는다.
- `src/` 구조가 생긴 뒤 두 파일이 커밋에서 어긋난 적이 세 번 있다: `9b4cd7a`, `cfadaba`, `a05cbb6`. 맞추기만 하는 커밋도 있다: `315ad2b` "chore: sync root CLAUDE.md from src/".
- `flow-init`:488은 "항상 루트 `CLAUDE.md`를 수정한다"고 적는다. 이 저장소에서 `/flow-init`을 돌리면 다음 self-sync가 그 수정을 지운다.
- 부수: `.gitignore`의 `AGENTS.md` 줄에는 `/`가 없어 모든 깊이의 `AGENTS.md`를 무시한다(`src/AGENTS.md`는 이미 추적 중이라 영향이 없다).
- **제안**: CI에서 `cmp CLAUDE.md src/CLAUDE.md`. `/flow-init`은 `scripts/deploy-harness.sh`가 있으면 `src/CLAUDE.md`를 고치고 self-sync를 안내한다.

### N9. 재배포가 대상의 `.claude/settings.json`을 통째로 덮는다 (코드 독해로 확인)

- ITEMS의 `.claude`를 rsync로 복사한다. 보존 대상은 `sessions/`, `settings.local.json`, `checkpoints.log`, `CLAUDE.md`, `AGENTS.md`, `commit-scopes.md`뿐이다(`deploy.sh`:379-385·487-506).
- 대상 프로젝트가 `settings.json`의 `permissions.allow`를 프로젝트에 맞게 고쳤으면 재배포 때 사라진다. 외부 배포는 백업이 남지만 알림이 없다.
- 이 저장소의 `settings.json`:6-21은 `Bash(git:*)`, `Bash(gh:*)`, `Skill(*)`을 허용한다. 대상은 이 권한 목록을 그대로 받는다.
- **제안**: 해시 매니페스트(P1)가 들어가면 "손으로 고친 파일은 두고 알린다"로 자연히 풀린다. 그 전에는 배포 출력에 "`settings.json`이 대상에서 수정돼 있었다"는 경고만 넣는다.

### N10. `flow-docs`의 커밋 메시지 틀이 내용과 맞지 않는다 (확인)

- 틀은 첫 실행이면 `docs: add <name> reference`, 재진입이면 `update`다(`flow-docs`:225-226). 파일을 새로 만들었는지와 무관하다.
- 이력의 예
  - `3e30656` "docs: workflows/spec 참조 문서 추가": 11번 고쳐진 기존 파일의 갱신(+76 −4)
  - `96f0948` "docs: add planner-progress-tracking reference": 기존 두 파일의 +2 −2
  - `29d9097` "docs: add wf-task-tracking reference": `impl-workflow.md`를 +195 −138로 재작성
  - `beba52b` "docs: add wf-codex-review reference": `meta-codex-bridge.md` 177줄 삭제
  - `d0dbe4a`와 `7df2afe`: 같은 제목 "message-catalogs 참조 문서 추가"가 두 번
- **제안**: 틀을 `docs: <대표 문서> 참조 문서 갱신`(en: `docs: update <name> reference`) 하나로 줄인다. 새 파일만 있을 때만 `add`.

### N11. `flow-docs`는 분류 폴더에 새 문서를 만들 수 없다 (확인)

- 새 파일 이름 검증이 `^[a-zA-Z0-9_-]+\.md$`다(`flow-docs`:149). 경로 구분자를 받지 않는다. 기록 경로도 `docs/specs/<selected>.md`다(:208-212).
- `flow-pr`:142의 대체 경로 검증도 `^docs/specs/[a-zA-Z0-9_-]+\.md$`다. 하위 폴더의 문서는 통과하지 못한다.
- 결과: PR #36(05-10)이 20개 파일을 분류 폴더 6개로 옮긴 뒤, 새 참조 문서 7개가 모두 루트에 토픽 이름으로 생겼다: `story-type-classification`, `commit-pr-message-policy`, `cross-platform-support`, `language-resolution`, `doc-format-unification`, `flow-init-language-block`, `message-catalogs`.
- 부분 갱신의 "제목 정확 일치"(:165-166)와도 부딪친다. 재작성 틀의 제목은 영어이고 기존 문서의 제목은 한글이다. 기존 문서에 영어 틀의 제목으로 부분 갱신을 시도하면 "제목 없음 → 전면 재작성"으로 넘어갈 수 있다(추정).
- **제안**: 새 파일 입력을 `<category>/<name>.md`로 받고 폴더 목록을 `docs/specs/README.md`에서 읽는다. `flow-pr`의 정규식을 `^docs/specs/([a-z0-9-]+/)?[a-zA-Z0-9_-]+\.md$`로 넓힌다.

### N12. 참조 문서가 없는 것, 틀린 것, 낡은 것 (확인)

- `flow-worktree`·`wf-worktree-context`(`7caffdc`, 07-15)는 전용 참조 문서가 없다. `docs/specs`에서 이 이름은 `cross-platform-support.md`와 `message-catalogs.md`에만 나온다. 이슈 #45·#46은 "docs/specs의 명세도 갱신"을 요구하는데 갱신할 문서가 없다.
- `docs/specs/workflows/pr.md`의 `branchType` 서술은 구현에 없다(N6).
- 백틱 안의 옛 파일 이름 4건: `workflows/pr.md`:37 `reference-docs-workflow.md`, `dev-context-config.md`:113 `impl-workflow.md`, :203 `pr-workflow.md`, `prompt/eval-workflow.md`:131 `impl-workflow.md`. 05-10의 폴더 이동(`778bcfa`) 뒤 7개월째 남아 있다. 링크 검사로는 안 잡힌다.
- `README.md`(루트, 마지막 수정 04-24)의 시작 안내가 틀렸다.
  - :23 `cp -r .claude .harness .codex …` — 이 폴더들은 git-ignored라 clone 직후에는 없다.
  - :32·38-48 `/dev:setup`, `/dev:spec` 등 — 05-18에 `/flow-*`로 바뀌었다.
  - `dev-context.js init` — 그런 하위 명령이 없다(있는 것: `register-topic`, `update-state`, `set-field`, `remove-topic`, `read`, `force-state`).
- **제안**: 1차 V4의 검사에 "백틱 안의 `*.md` 이름이 `docs/specs` 어디에도 없으면 경고"와 "README의 슬래시 커맨드가 `src/.claude/skills`·`commands`에 있는지"를 더한다. README를 `scripts/deploy-harness.sh <target>` 기준으로 다시 쓴다.

### N13. 토픽의 분할·중단을 담는 절차가 없다 (확인)

- `docs/_local/backlog-split/language-io-separation/`: 스펙, 리뷰 4건, `spec-before-cleanup-261125.md`가 수명 주기 밖 임시 폴더에 있다. 토픽을 하위 토픽으로 나눈 흔적이다.
- `dev-context.js`에는 `remove-topic`과 `force-state`만 있고 사유를 남기지 않는다.
- **제안**: `/flow-topic split|cancel <topic> --reason`. 산출물을 `done/<topic>-<cancelled|split>/`로 옮기고 `reason.md`를 남긴다. 분할이면 새 토픽 이름을 적는다. GIT-040·ISSUE-019의 경량판이다.

### N14. 이슈 대조 결과 (확인)

열린 이슈는 #45~#49 다섯 건이다. 닫힌 이슈는 없다.

| 이슈 | 관련 PR | 판정 | 근거 |
|---|---|---|---|
| #45 CLAUDE.md 링크 주입 | 없음 | 열어 둠 | `provision.sh`:90에 `CLAUDE.md`가 그대로 있다 |
| #46 cmux workspace 기동 | 없음 | 열어 둠 | `flow-worktree`:88-92가 `new-pane` 그대로다 |
| #47 spec-review 비수렴 | #55 (`Refs #47`, 병합) | **부분 해결. 그대로 닫으면 안 된다** | §3 C1 |
| #48 `rev-parse --verify --` | #53 (`Refs #48`, 병합) | 열어 둠. **미해결** | `flow-pr`:104, `flow-setup`:94, `flow-docs`:103에 그대로 있다. `git rev-parse --verify -- HEAD`는 git 2.50.1에서 종료 코드 128이다(재현함). PR #53은 이 이슈를 "Known Issues"로 언급했을 뿐이다. 그 PR이 미룬 수동 검증 4건(C381, C454, C457, C460)도 남아 있다 |
| #49 self-sync 저장소의 worktree | 없음 | 열어 둠 | 루트에만 패치가 있다(N2의 14·15번) |

- "병합된 PR이 닫았어야 할 이슈"는 0건이다. 두 PR 모두 `Closes`가 아니라 `Refs`를 썼고 그 선택이 맞다.
- 문제는 반대쪽이다. `Refs`로 연결한 PR이 병합되면 "무엇이 남았는지"가 어디에도 적히지 않는다.
- 참고(범위 밖): plan-review도 수렴하지 않는다. `docs/_local/done/*/plan-review-*.md`의 NOT READY: message-catalogs 20/21, spec-review-convergence 7/8, flow-init-language-block 6/7. 1차 R6의 근거로 쓸 수 있다.

### N15. 세션 로그 훅이 현재 디렉터리 기준으로 쓴다 (확인)

- `session-logger.js`:10·30이 `process.env.PWD`에 `.claude/sessions`를 붙인다. `memory-persist.js`:10-11도 `PWD` 기준이다.
- 쓰레기 폴더 8곳: `src/.claude/sessions`, `.claude/skills/.claude/sessions`, `docs/_local/.claude/sessions`, `docs/_local/backlog/.claude/sessions`, `docs/_local/backlog-split/language-io-separation/.claude/sessions`, `docs/_local/done/{spec-review-convergence,flow-init-language-block}/.claude/sessions`, `docs/_local/done/message-catalogs/extras/.claude/sessions`.
- N1의 직접 원인이다. 1차 D1(훅 입력)과 같은 파일이지만 다른 결함이다.
- **제안**: `CLAUDE_PROJECT_DIR`(없으면 훅 입력의 `cwd`에서 git 루트)로 고정한다. D1 수정에 포함한다.

### N16. `teardown.sh`의 sync-back은 두 번 실행하면 중첩된다 (재현함)

- `teardown.sh`:55 `cp -R "$SRC" "$MAIN/docs/_local/done/$TOPIC"`. 대상 폴더가 이미 있으면 `done/<topic>/<topic>/`이 생긴다(macOS `cp`로 임시 폴더에서 재현).
- 일어나는 경우: `--keep-worktree`로 sync-back만 한 뒤 다시 teardown, 또는 worktree 제거가 실패해 재실행.
- **제안**: `cp -R "$SRC/." "$DEST/"`로 바꾸고 대상이 있으면 내용을 합친다.
- 부수: `flow-worktree`:68이 로그를 `/tmp/flow-worktree-provision.log` 고정 경로에 쓴다. 두 토픽을 동시에 시작하면 `WT` 추출이 섞일 수 있다(추정).

---

## 3. 1차 분석 정정

| # | 1차 분석의 서술 | 정정 |
|---|---|---|
| C1 | D4 "PR #55 병합 뒤 #47이 OPEN … 지금은 손으로 닫는다" | 닫으면 일부가 유실된다. #47의 개선 후보 넷 중 "작성 단계(대상 전수 조사, 닫힌 문법 안내)"는 구현되지 않았다. PR #55는 `wf-brainstorming`을 건드리지 않았고, 그 스펙이 범위에서 뺐다(`docs/_local/done/spec-review-convergence/spec.md`:7·185·189 "후속 토픽으로 둔다"). 남은 항목을 새 이슈로 옮긴 뒤 #47을 닫아야 한다. PR #55가 `Closes`가 아니라 `Refs`를 쓴 것은 맞는 선택이었다 |
| C2 | P4 "비기본 브랜치 병합 → 이슈가 닫히지 않음. D4의 원인" | 원인이 둘인데 하나만 적었다. #55는 `Refs`라서 base가 기본 브랜치였어도 닫히지 않는다. `gh issue close` 자동화는 PR 본문이 `Closes #N`일 때만 적용해야 한다. `Refs`까지 닫으면 #48 같은 미해결 이슈(PR #53이 `Refs #48`)가 닫힌다 |
| C3 | §7 "review-engine-select(현재 worktree에서 `/flow-plan` 대기)", 권고 "§3.5 회차 식별은 플랜 단계에서 R4 방식으로 검토" | 문서 작성 시각(12-01 00:32)에 이미 틀렸다. worktree의 dev-context는 `impl:in-progress`, `currentStory: S17`이고 plan-review 4건 뒤 confirmed다(`plan-review-261130201248.md`). `feature/review-engine-select`에 커밋이 16개 있다. 플랜 단계의 재검토는 불가능하다. R4는 병합 뒤 후속 토픽으로만 낼 수 있다. hub의 dev-context가 `spec:confirmed`로 남아 있어 생긴 오독으로 보인다(설계상 hub는 갱신되지 않는다, `flow-worktree`:175) |
| C4 | D2 "`src/`를 넣는다(review-engine-select G4와 함께 처리)" | worktree 브랜치의 `bf4545e`는 `.codex/`를 `.agents/`로 바꾸는 것까지만 확인했다. `src/` 추가 여부는 확인하지 못했다. 같은 브랜치의 `8954ea6`은 배포 항목 자체를 바꾼다(`scripts/deploy-harness.sh` +54줄). D3·P1·N1의 수정은 그 브랜치가 병합된 뒤의 `deploy.sh` 위에서 해야 충돌이 없다 |
| C5 | P1 "해시 매니페스트 … D3이 그 결과다" | D3의 절반(루트가 뒤처짐)은 해시 없이 잡힌다(N2의 커밋 비교). 해시가 꼭 필요한 것은 로컬 패치 감지뿐이다. 그리고 P1 전에 고쳐야 할 것이 있다. 지금 매니페스트의 `files`는 실제 복사 집합과 다르다(N1). 해시를 붙이기 전에 이 목록부터 바로잡아야 한다 |
| C6 | D3 "로컬 패치(#49)를 src로 옮긴 뒤 self-sync한다" | 루트 `provision.sh`는 옛 판(`932ed6a` 이전) 위의 패치다. 그대로 복사하면 PR #54의 영어 출력이 되돌아간다. 패치 조각 세 개(1b self-sync, base 기본값, current_topic 설정)만 src HEAD에 다시 적용해야 한다(N2의 15번) |
| C7 | P6 "worktree 주입을 링크 대신 복사로. `provision.sh`:109-116의 `ln -s`" | 줄 번호가 다르다. src 기준으로 `ln -s`는 :87, 대상 목록은 :90이다(:109-116은 `.secrets` 복사다). 그리고 "전부 복사"는 하네스 원본 저장소에서는 답이 아니다. #49의 제안은 worktree 안에서 self-sync를 돌려 base 기준의 실파일을 만드는 것이다. 복사는 배포 대상 프로젝트용(#45)이고 원본 저장소는 self-sync다. 두 경로를 구분해야 한다 |
| C8 | D5 "기준 브랜치 기본값이 파일마다 다름 … 기본값을 `dev-context.js` 한 곳에서 정한다" | 범위가 좁다. 기본값만 통일해도 `--base`로 만든 토픽은 여전히 어긋난다(N6). 값을 토픽에 기록하고 다섯 소비자가 읽어야 한다. `flow-review`:72와 `flow-setup`:77·99도 `main`을 쓴다(1차 목록에 없다) |
| C9 | P2 "최소 CI … 숨은 유니코드 검사를 돌린다" | 방향은 맞다. 주의점 둘. ① 숨은 유니코드는 지금 지침 파일에 0건이라 예방용이다. `i18n-check.js`의 U+FEFF 4건은 코드라 대상에서 빼야 한다. ② `deploy-harness.test.sh`와 `verify-deploy-parity.sh`는 `src/.claude/sessions`를 지우고 시작해 N1을 가린다. CI에 넣기 전에 그 시험부터 고쳐야 한다 |
| C10 | P7 "`docs/specs`에 토픽 이름 파일이 쌓인다" | 사실이다(7개). 원인을 더 좁힐 수 있다. `flow-docs`가 하위 폴더의 새 파일을 만들 수 없기 때문이다(N11). 이 원인은 canon 없이 정규식 두 개로 고쳐진다 |
| C11 | §5 "delta 전체판 … P7 경량판으로 충분하다" | 동의하지만 근거를 고친다. 이력에서 delta가 막았을 문제는 두 종류뿐이고(§4), 나머지는 참조 검사·경로 규칙·PR 본문으로 풀린다. P7의 "가치 중 / 비용 상"은 CANON-019(절 교체 스크립트)만 떼면 "중 / 하~중"이 된다 |

---

## 4. 설계 관찰: 참조 문서는 실제로 어떻게 변해 왔나

### 4.1 이력 요약 (`git log --numstat -- docs/specs`)

- 지금 37개 파일(README 포함). 지금까지 있었다가 없어지거나 합쳐진 파일은 11개다.
- **만들고 곧 없앤 문서**

  | 파일 | 생성 | 소멸 | 줄 수 |
  |---|---|---|---|
  | `spec-writing-improvement.md` | 04-16 `ebf1030` | 같은 날 `4223679` | 162 |
  | `brainstorming-spec-contract.md` | 04-16 | 04-17 `d4cb60f` | 60 |
  | `commit-pr-workflow.md` | 04-17 `5138525` | 같은 날 `6e56f99`(셋으로 분리) | 165 |
  | `commit-workflow.md`, `impl-batch-mode.md`, `phase1-skill-adoption.md`, `phase2-skill-adoption.md`, `phase3-commands.md`, `session-error-retrospective.md` | 04-17~04-22 | 04-24 `0a2afc4`(한 번에 삭제, `impl-workflow.md`로 통합) | 702 |
  | `meta-codex-bridge.md` | 04-20(`codex-skill-bridge.md`) | 04-26 `beba52b` | 177 |
  | `git-project-config.md` | 04-20 | 05-10 `8274a44`(`dev-context-config.md`에 병합) | 63 |

- **전체 정합화 커밋(토픽 흐름 밖에서 손으로)**
  - `d6572b3` 04-20 "fix consistency issues across specs": 11개 파일
  - `8f68fbd` 05-10 "docs/specs를 src 구현 현재 상태에 맞게 정합화": 8개 파일
  - `778bcfa` 05-10: 20개 파일을 폴더로 이동
  - `e873dd0` 05-18 "migrate /dev:* refs": 20개 파일, 244줄 치환
- **큰 재작성(다른 토픽의 문서 커밋 안에서)**
  - `impl-workflow.md` `29d9097` +195 −138, `3a8ae3b` +95 −12
  - `topic-lifecycle.md` `864501c` +97 −46
  - `spec-workflow.md` `d4cb60f` +87 −31
  - `command-skill-boundary.md` `d508d8c` +115 −40
  - `deploy-manifest.md` `ae4dec4` +69 −33
  - `language-resolution.md` `2096ab8` +115 −23(만든 날 다음 토픽이 다시 씀)
- **부분 갱신이 주류다**: 최근 일곱 토픽(11-13~11-30)의 문서 커밋은 새 파일 하나 + 기존 파일 2~5개의 1~7줄 수정이다. PR #55만 새 파일 없이 기존 문서를 갱신했다(`workflows/spec.md` +76 −4).
- **자주 바뀌는 파일**: `README.md` 13회, `workflows/impl.md` 12회, `workflows/spec.md` 11회, `dev-context-config.md` 10회, `infrastructure/src-layout.md` 9회, `topic-lifecycle.md` 9회.
- **오래 안 바뀐 파일**: `workflows/pr.md`와 `workflows/docs.md`는 05-18 이후 그대로다. 그 사이 `flow-pr`·`flow-docs`는 11-27에 바뀌었다(메시지 카탈로그 이전. 동작 변경은 없다고 PR이 적었다).

### 4.2 "확정본 + delta"였다면 막았을 문제

| # | 이력에서 본 문제 | canon+delta가 막는가 | 더 싼 대안 |
|---|---|---|---|
| 1 | 토픽 이름 문서가 생기고 며칠 뒤 통째로 지워짐(11개 파일, 약 1,300줄) | **막는다.** 대상이 영역 파일로 고정되고(CANON-001·014) delta는 병합 뒤 사라진다. "토픽의 기록"과 "시스템의 현재 설명"이 처음부터 다른 문서다 | 영역 파일 목록 고정 + 새 파일은 예외 절차(N11의 수정 포함) |
| 2 | 05-10 재편 뒤에도 토픽 이름 문서 7개가 다시 쌓임 | **막는다**(1과 같은 이유) | N11의 정규식 수정만으로 대부분 풀린다 |
| 3 | 손으로 한 전체 정합화 4회 | **일부만.** 이름 바꾸기 치환(`e873dd0`)은 canon에서도 필요하다. "구현과 어긋남" 정합화(`8f68fbd`, `d6572b3`)는 줄어든다. 요구사항마다 인수 조건이 있고 verify가 그것을 확인하기 때문이다 | 참조 검사(1차 V4 + N12) |
| 4 | 구현에 없는 서술(`branchType`), 옮긴 뒤 남은 옛 파일 이름 | **형식으로는 못 막는다.** canon의 형식 검사는 내용의 참·거짓을 보지 않는다. TRACE·verify 쪽 기능이다 | 백틱 안의 파일 이름·스킬 이름 존재 검사 |
| 5 | 같은 문서를 여러 토픽이 연달아 고침(`language-resolution.md`를 11-27 하루에 세 토픽) | **관찰된 피해 없음.** 순차로 진행했다. 충돌 차단(CANON-031)과 훑기(GIT-046~050)는 병렬 토픽에서 값이 있다 | 지금은 불필요. 병렬 worktree가 흔해지면 다시 본다 |
| 6 | 스펙이 git-ignored라 PR에서 열 수 없고(N4), 미룬 일이 로컬 파일에만 남음(C1) | **막는다.** harness는 변경 문서를 추적하다가 PR 직전에 지우고 그 커밋을 본문에 링크한다(GIT-030·033·034) | PR 본문에 결정 표와 후속 후보를 옮겨 적는다(N4, ISSUE-018). 스펙 추적은 불필요 |
| 7 | 문서 커밋의 제목이 내용과 다름(N10) | **막는다**(고정 제목 `docs(specs): apply <토픽>`) | 틀 한 줄 수정 |
| 8 | 흐름 밖에서 들어온 스킬에 참조 문서가 없음(`flow-worktree`, 07-15) | **못 막는다.** harness도 CI가 "하네스 PR이 아니면 실패"로 막는다(CI-015). canon의 기능이 아니다 | CI 경고: `src/.claude/skills/<새 폴더>`가 추가됐는데 `docs/specs`가 안 바뀜 |
| 9 | 전면 재작성으로 무관한 절이 바뀜 | **막는다**(CANON-030). 다만 TARGET에서 내용 손실이 실제로 있었는지는 확인하지 못했다(추정) | CANON-019의 절 교체 스크립트 |

### 4.3 판단

- delta 전체판(ID, ADDED/MODIFIED/REMOVED, 이력 문서, 번호 바꾸기)이 풀 문제는 표의 1·2·6·7·9다. 이 다섯은 모두 더 싼 대안이 있다. 3·4·8은 canon이 아니라 검사(CI·TRACE)의 몫이다. 5는 문제가 관찰되지 않았다.
- 권장 조합. 위에서부터 비용이 낮다.
  1. `flow-docs`·`flow-pr`의 경로 정규식 수정(N11)과 커밋 틀 수정(N10)
  2. 참조 검사(1차 V4 + N12)를 CI에 넣는다
  3. PR 본문에 결정 표와 후속 후보(N4, ISSUE-018)
  4. 절 교체 스크립트(CANON-019): 제목 정확 일치, 다른 절 불변, 못 찾으면 정지
  5. 스펙의 `## Docs Delta` 절(CANON-013·014 경량판): 대상 문서와 절을 스펙 단계에서 선언하고 리뷰를 받는다. `flow-docs`의 추론 단계가 없어진다
- 1~3은 "결함 정리"나 "ci-and-adr" 토픽에 넣을 수 있는 크기다. 4~5가 1차 문서의 P7(canon-lite)에 해당한다.
