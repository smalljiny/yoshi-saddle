# Deploy Harness Manifest

> `scripts/deploy-harness.sh` 가 매 deploy 마다 작성하는 매니페스트(`<target>/.harness/.deploy-manifest.json`) 와 그것을 활용한 selective cleanup 메커니즘. `rsync --delete` 의 무차별 삭제 대신 이전 deploy 가 설치한 파일만 정리해 사용자 추가 파일을 보존한다. 복사는 rsync 가 있으면 rsync, 없으면 cp 대체 경로로 수행하며 두 경로는 같은 보존 계약을 지킨다.

## 개요

deploy-harness.sh 는 `src/` 디렉토리를 단일 원천으로 `.claude/`/`.agents/`/`.harness/` + `CLAUDE.md`/`AGENTS.md` 다섯 항목을 대상에 동기화한다. 동기화 자체는 복사 도구(rsync 또는 cp)로 수행되고, stale 정리(이전 컴포넌트가 rename·삭제됐을 때 대상에서 함께 빼는 작업)는 매니페스트 기반으로 별도 단계에서 처리한다.

매 deploy 끝에 대상의 `.harness/.deploy-manifest.json` 에 "이번에 하네스가 설치한 파일 목록 + 메타데이터" 가 기록되고, 다음 deploy 가 그 매니페스트를 읽어 `PREV_FILES − CURRENT_FILES` (= OBSOLETE) 만 삭제한다. 사용자가 같은 디렉토리 트리에 직접 추가한 파일은 PREV 에 없으므로 자연 보존된다.

매니페스트가 없는 첫 deploy 는 삭제 없이 복사만 수행한다. 안전한 기본값으로, 이전 상태를 알 수 없는 시점에서 추측 삭제를 하지 않는다.

JSON I/O 와 `src/` 파일 열거는 `src/.harness/scripts/deploy-manifest.js` (Node.js, ESM, 외부 의존성 0) 가 담당하고, deploy-harness.sh 는 헬퍼를 **원본 위치(`src/.harness/scripts/`)에서** 서브커맨드 형태로 호출한다. 루트 `.harness/` 는 self-sync 결과물이라 clone 직후에는 없으므로, 원본에서 읽어야 첫 실행이 스스로 시작된다. 배포 해제(`scripts/undeploy-harness.sh`)도 같은 원본 위치의 헬퍼를 쓰고 루트 사본으로 대체하지 않는다. 원본 헬퍼가 없으면 중단한다.

## 구조 / 스키마

### 매니페스트 파일

**경로**: `<target>/.harness/.deploy-manifest.json` — `<target>` 은 self-sync 모드에서는 저장소 루트, external 모드에서는 사용자가 지정한 디렉토리. `update_gitignore` 의 ignore 블록(`# BEGIN harness local ignores`)에 자동 포함되어 commit 대상이 되지 않는다.

**스키마 (manifest_version=1)**:

```json
{
  "manifest_version": 1,
  "deployed_at": "2026-05-04T01:41:58.862Z",
  "source": {
    "commit": "c25a619c68cc...",
    "branch": "develop",
    "dirty": false
  },
  "files": [
    ".claude/agents/architect.md",
    ".claude/skills/wf-tdd/SKILL.md",
    ".harness/contracts/spec-review.md",
    "AGENTS.md",
    "CLAUDE.md"
  ]
}
```

| 필드 | 의미 |
|------|------|
| `manifest_version` | 정수. 현재 1. 향후 v2 도입 시 마이그레이션 정책은 별도 작업. |
| `deployed_at` | ISO8601 UTC 타임스탬프 (`new Date().toISOString()`). |
| `source.commit` | 하네스 저장소의 `git -C <REPO_DIR> rev-parse HEAD` 결과. 실패 시 `null`. |
| `source.branch` | `git -C <REPO_DIR> rev-parse --abbrev-ref HEAD` 결과. 실패 시 `null`. |
| `source.dirty` | 복사 원본(`src/`)에 커밋하지 않은 변경이 있었는지(`git status --porcelain -- <SOURCE_DIR>`). 복사 원본은 작업 트리라 `true`면 `source.commit`과 실제 내용이 다르다. 판정 실패 시 `null`. |
| `files` | src/ 기준 상대 경로의 정렬·중복제거된 배열. 경로 구분자는 OS 와 무관하게 항상 `/`. 이번 deploy 가 실제로 복사한 파일만 — 복사 제외 대상(아래 `list-excludes`)은 들어가지 않는다. external 모드 skip-if-exists 케이스(CLAUDE.md/AGENTS.md/.harness/commit-scopes.md)는 제외. |

### 헬퍼 서브커맨드 (`deploy-manifest.js`)

| 서브커맨드 | 인자 | 동작 |
|------------|------|------|
| `list-src <src-dir>` | positional 1 | src-dir 에서 배포가 복사하는 다섯 최상위 항목(`AGENTS.md`, `CLAUDE.md`, `.claude`, `.agents`, `.harness`) 아래의 모든 파일을 src-dir 기준 상대 경로로 정렬(`localeCompare`)해 줄 단위 stdout. **경로 구분자는 항상 `/`** — Windows 의 `path.relative` 가 돌려주는 `\` 를 `/` 로 바꿔, 매니페스트를 플랫폼 간에 공유하고 OBSOLETE 정리의 `/` 기준 경로 분해가 동작하게 한다. **심볼릭 링크는 따라가지 않음** (`Dirent.isSymbolicLink()` skip). 디렉토리 순회는 직접 재귀로 구현해 `readdirSync({recursive:true})` 의 심링크 descent 가 외부 파일을 결과에 포함시키는 회귀를 차단. 복사 제외 대상은 출력하지 않는다. 파일 이름에 줄바꿈이 있으면 목록을 내지 않고 non-zero exit — 한 줄에 경로 하나인 출력에서 다른 경로로 갈라지는 것을 막는다. `scripts/deploy-harness.test.sh` 가 최상위 항목과 배포 스크립트의 `ITEMS` 가 같은지 검사한다. |
| `read-files <manifest-path>` | positional 1 | 매니페스트의 `files` 배열을 줄 단위 stdout. 각 항목의 `\` 를 `/` 로 정규화한 뒤 출력한다 (이전에 Windows 에서 `\` 구분자로 기록된 매니페스트 호환 — 정규화하지 않으면 PREV − CURRENT 에서 모든 항목이 OBSOLETE 가 된다). 비존재/손상 JSON/`files` 키 부재/배열 아님 → 빈 출력 + stderr 경고 + exit 0 (silent failure 의도, 첫 deploy 시나리오 안전). 정규화 **후** emit 단계에서 path traversal 항목(`..` 세그먼트, 절대경로, `\0`/`\n`/`\r` 포함)은 무시 + stderr 경고 (defense-in-depth — `..\` 형태도 차단). 복사 제외 대상 경로(제외 규칙 도입 전 매니페스트에 들어간 세션 로그 등)도 무시 + stderr 경고 — 정리·undeploy 가 대상의 로컬 데이터를 지우지 않는다. `.graphifyinclude` 도 무시 + stderr 경고 — 옛 매니페스트에 기록됐지만 배포한 적이 없어, 대상의 같은 이름 파일은 사용자의 것이다. |
| `write <target-manifest> <files-list-path> --commit=<sha> --branch=<name> [--dirty=true\|false]` | positional 2 + 옵션 3 | files-list 의 줄을 정렬·중복제거해 매니페스트 JSON 작성. `--commit=`/`--branch=` 빈 값 → `null` 기록. `--dirty` 는 `true`/`false` 외 값·생략이면 `null`. 부모 디렉토리 자동 생성. 원자적 쓰기: 같은 폴더에 난수 이름의 임시 파일을 새로 만들어(`wx`) 쓴 뒤 `rename` 하고, 실패하면 임시 파일을 지운다. 예측할 수 있는 이름에 미리 놓인 링크를 거쳐 대상 밖의 파일을 덮어쓰지 않으며, `.gitignore` 블록 제거도 같은 방식이다. JSON 들여쓰기 2칸 + 끝 개행. |
| `list-excludes` | 없음 | 복사 제외 패턴(rsync 형식: `.DS_Store`, `.claude/sessions/`, `.claude/settings.local.json`, `.claude/checkpoints.log`, `.harness/runtime/.venv`)을 줄 단위 stdout. `list-src`·`read-files` 가 쓰는 규칙과 같으며, `scripts/deploy-harness.test.sh` (j) 가 `COMMON_RSYNC_OPTS` 와의 일치를 검사한다. |
| `gitignore-block-state <gitignore-path>` | positional 1 | 하네스 블록의 상태 `none`·`intact`·`damaged` 중 하나를 한 줄로 출력한다. 기준은 아래 "`.gitignore` 하네스 블록". 파일을 읽지 못하면 stdout 없이 non-zero exit. 배포와 배포 해제가 블록이 있는지 판단할 때 쓴다. |
| `strip-gitignore-block <gitignore-path>` | positional 1 | 모든 하네스 블록을 지운다. 배포는 내용이 다른 블록을 새로 쓰기 전에, 배포 해제는 블록을 지울 때 부른다(`.gitignore` 가 링크이면 배포 해제는 부르지 않는다). `damaged` 이면 파일을 바꾸지 않고 non-zero exit. `none` 이면 파일을 쓰지 않는다. 각 BEGIN 바로 앞과 파일 끝의 빈 줄(비었거나 스페이스와 CR 만 있는 줄)도 지우고, 남은 줄은 끝의 공백과 CR, UTF-8 이 아닌 바이트까지 그대로 둔다. 내용이 남으면 줄바꿈 하나로 끝내고, 없으면 빈 파일이 된다. 파일이 없으면 stderr 경고 + exit 0. |

알 수 없는 서브커맨드 또는 인자 누락 → non-zero exit + 사용 가능한 서브커맨드 목록 stderr.

### 복사 도구

| 도구 | 선택 조건 | 복사 방식 |
|------|-----------|-----------|
| rsync | `command -v rsync` 성공 | `rsync -a` + `COMMON_RSYNC_OPTS` 의 `--exclude` (`.DS_Store`, `.claude/sessions/`, `.claude/settings.local.json`, `.claude/checkpoints.log`, `.harness/runtime/.venv`). `SYNC_RSYNC_OPTS=()` 빈 배열, `--delete` 없음. dry-run 은 `--dry-run --itemize-changes`. |
| cp | rsync 없음 (예: Windows Git Bash) | 항목마다 원본을 `mktemp -d` stage 에 `cp -a` 로 복사(`.harness/runtime/.venv` 는 stage 에도 복사하지 않음) → stage **안에서만** `apply_excludes` 로 제외 대상을 지움 → stage 결과를 대상에 `cp -af` 로 덮어씀. 대상 쪽에서는 어떤 파일도 지우지 않는다. dry-run 은 stage 의 파일을 `would copy: <rel>` 로 나열하고 대상·백업에 아무것도 쓰지 않는다. stage 는 사용 직후 지우며, 중간 실패 시 EXIT trap 이 정리한다. |

실행 시 `[deploy-harness] copy tool: rsync|cp` 를 출력한다.

`apply_excludes <root> [basename...]` 는 rsync 제외 규칙을 재현한다: `<root>/.claude/{sessions,settings.local.json,checkpoints.log}` 와 `<root>/.harness/runtime/.venv` 삭제(중간 폴더가 링크이면 건너뜀), 깊이와 무관하게 `.DS_Store` 삭제, extra basename(예: external 의 `commit-scopes.md` 보존용 `--exclude='commit-scopes.md'`)은 `find -name … -prune -exec rm -rf` 로 깊이와 무관하게 삭제. 복사와 백업이 쓰는 stage 에만 호출하고 대상에는 호출하지 않는다.

## 동작

### Deploy 흐름 (한 번의 실행)

```
1. unset CDPATH, 인자 파싱, 복사 도구 결정 (rsync 우선, 없으면 cp)
2. 모드 결정 (self-sync vs external), src/ 존재 확인, HELPER = src/.harness/scripts/deploy-manifest.js
3. 임시 파일 6종 + 임시 helper 디렉토리 mktemp + trap EXIT 정리 (cp stage 포함).
   끝날 때(실패 포함) 저장한 백업이 없는 이번 백업 폴더와, 이번 실행이 만든 빈 `.harness-backups` 도 지운다
4. HELPER 존재 확인 후 임시 사본을 mktemp -d 안에 .js 확장자로 복사 (TEMP_WRITE_HELPER)
5. HELPER list-src 호출 → CURRENT_FILES_LIST (실패하면 대상을 바꾸기 전에 중단)
6. git rev-parse 로 SOURCE_COMMIT, SOURCE_BRANCH 수집 (실패 시 빈 값 → 헬퍼가 null 기록)
7. mode 분기 + TARGET_DIR 결정 + path traversal 안전 검사, info 출력 (mode/source/target/copy tool)
7a. check_runtime_ownership: `.harness`·`.harness/runtime` 이 링크이거나 접근할 수 없거나, `setup.sh` 가 폴더이거나, 하네스의 것이 아닌 `.harness/runtime/.venv` 가 있으면
    아무것도 바꾸지 않고 0이 아닌 코드로 중단 (dry-run 도 같음)
8. OBSOLETE 계산:
   - 매니페스트 파일 존재 → HELPER read-files (stderr 보존, '\' → '/' 정규화) → PREV_FILES_LIST
   - PREV 가 비어 있으면 "previous manifest unreadable or empty; skipping cleanup" info + warn_legacy_review_skills
   - 매니페스트 부재 → "no previous manifest; skipping cleanup" info + warn_legacy_review_skills
   - OBSOLETE_LIST = comm -23 PREV CURRENT
8a. refuse_linked_parents: PREV·CURRENT 파일의 상위 폴더가 하나라도 링크이면 링크를 모두 알리고
    아무것도 바꾸지 않고 종료 코드 1 로 중단 (dry-run 도 같음). 아래 "상위 폴더 링크 검사"
8b. refuse_linked_backup_root: 백업하는 실행에서 `.harness-backups` 가 링크이면 아무것도 바꾸지 않고
    종료 코드 1 로 중단 (dry-run 도 같음. `--no-backup` 과 self-sync 는 검사하지 않음). 아래 "백업"
9. 대상 디렉토리 생성. 백업하는 실행은 create_backup_dir 로 이번 백업 폴더를 새로 만들고, 만들지 못하면
   종료 코드 1 로 중단. 그 뒤 info 출력 (backup: 실제 경로). dry-run 은 아무것도 만들지 않음
10. OBSOLETE 파일 삭제 루프 (dry-run 은 "would delete obsolete" preview):
    - backup_existing → BACKUP_DIR/$(dirname "$rel")/ 안에 nested path 보존하여 복사
    - rm -f
11. OBSOLETE 의 부모 디렉토리 깊이 우선 정리 (dry-run 은 preview):
    - awk 파이프라인으로 모든 조상 추출 → length DESC 정렬
    - .claude/.agents/.harness 보호 케이스
    - 정상 모드: 빈 디렉토리만 rmdir (race 안전: 2>/dev/null && info)
    - dry-run: 모든 entry 가 OBSOLETE_LIST 에 있을 때만 "would remove empty dir". 끊어진 링크는 목록에 있어도 남는 항목으로 센다
      (10 의 삭제 루프가 끊어진 링크를 지우지 않는다)
12. external 모드: warn_reserved_review_skills
12a. 메인 복사 루프 (`for item in ITEMS`):
    - external skip 케이스(CLAUDE.md/AGENTS.md/commit-scopes.md) 는 THIS_DEPLOY_SKIPPED_LIST 에 append (보존한 AGENTS.md 는 warn_agents_md_legacy_path 검사)
    - backup_existing 후 복사 도구별 copy_item (rsync 경로 또는 cp stage 경로)
13. external 모드: update_gitignore (블록 상태에 따라 추가·교체하거나 그대로 둔다. 아래 "`.gitignore` 하네스 블록")
14. 매니페스트 작성:
    - MANIFEST_FILES_LIST = comm -23 CURRENT THIS_DEPLOY_SKIPPED
    - dry-run: "dry run: would write manifest with N files" info
    - 정상: TEMP_WRITE_HELPER 로 write 호출
15. 대상의 `.harness/runtime/setup.sh` 실행 (dry-run 은 실행할 명령만 출력). 실패는 경고 한 줄로 알리고 종료 코드는 바꾸지 않음
```

### `.gitignore` 하네스 블록

블록의 상태는 `deploy-manifest.js` 의 함수 하나가 판정하고, 배포와 배포 해제는 `gitignore-block-state` 로 그 결과를 쓴다. 줄 끝의 스페이스와 CR 을 뺀 내용이 마커와 같으면 마커 줄이다. 탭을 비롯한 다른 문자가 붙은 줄은 마커가 아니다.

| 상태 | 조건 | 배포 | 배포 해제 |
|---|---|---|---|
| `none` | BEGIN 이 없다(END 만 있는 경우 포함) | 백업한 뒤 블록을 파일 끝에 덧붙인다 | 블록이 없다고 알린다 |
| `intact` | BEGIN 이 하나 이상 있고 모두 바로 뒤의 END 와 짝이 맞는다 | 최신이면 그대로 두고, 다르면 백업한 뒤 블록을 지우고 새 블록을 파일 끝에 덧붙인다 | 백업한 뒤 블록을 지운다 |
| `damaged` | BEGIN 뒤에 END 없이 파일이 끝나거나, END 전에 BEGIN 이 다시 나온다 | 백업도 변경도 하지 않고 경고한 뒤 계속한다 | 배포와 같다 |
| 판정 실패 | 헬퍼가 실패하거나 세 값이 아닌 출력을 낸다(읽기 오류 등) | `damaged` 와 같이 두고, 파일의 종류와 읽기 권한을 확인하라고 경고한 뒤 계속한다 | 배포와 같다 |

- `damaged` 와 판정 실패는 종료 코드를 바꾸지 않는다. dry-run 도 같은 판정을 쓰고 같은 경고를 내며, 블록을 고치거나 지운다고 예고하지 않는다.
- 손상 경고는 두 스크립트 모두 블록의 경계를 먼저 확인하고 직접 적은 규칙은 남기라고 알린다. 배포는 END 줄을 되살리거나 블록을 직접 지운 뒤 다시 배포하라고 안내하고, 그때까지 무시 규칙이 최신이 아닐 수 있다고 알린다. 배포 해제는 다시 실행할 수 없으므로 BEGIN 줄과 하네스 규칙을 직접 지우라고 안내한다.
- **최신 여부**: 블록 안의 각 줄에서 끝의 스페이스와 CR 을 뺀 내용이 기대 규칙과 같으면 최신이다. 마지막 규칙과 END 사이의 빈 줄은 비교하지 않는다. 블록이 둘 이상이면 모든 블록 안의 줄을 이어 붙여 비교하므로, 최신 블록과 빈 블록이 함께 있으면 그대로 두고 최신 블록이 둘이면 하나로 바꾼다. 비교하는 `awk` 는 UTF-8 이 아닌 바이트에서 멈추지 않게 `LC_ALL=C` 로 실행한다.
- `.gitignore` 가 없거나 일반 파일(일반 파일을 가리키는 링크 포함)이 아니면 판정을 부르지 않는다. 파일이 없으면 배포는 블록이 든 파일을 만들고 배포 해제는 아무것도 하지 않는다.

### 상위 폴더 링크 검사 (`refuse_linked_parents`)

배포와 배포 해제는 `<대상>/<상대 경로>` 를 그대로 지우므로, 경로 중간의 폴더가 링크이면 대상 밖의 파일이 지워진다. 두 스크립트는 처음 쓰거나 지우기 전에 하네스 파일의 상위 폴더를 검사하고, 링크가 있으면 전체를 중단한다.

| | 배포 | 배포 해제 |
|---|---|---|
| 검사할 파일 | 이전 매니페스트의 파일과 이번에 설치할 파일. 이전 매니페스트가 없거나 읽을 수 없으면 이번에 설치할 파일만 | 매니페스트의 파일과, 매니페스트에 없이 남은 `setup.sh` |
| 시점 | `check_runtime_ownership` 뒤, 대상 디렉토리를 만들기 전 | 목록을 읽은 직후. 잠금을 얻었으면 목록을 다시 읽고 한 번 더 |
| 적용 | external, self-sync, dry-run | `--apply`, dry-run |

- 링크가 대상 안을 가리키거나 끊어져 있어도 중단한다.
- 파일마다 대상 쪽부터 첫 링크까지만 보고, 같은 링크는 한 번만 알린다. 링크 아래는 대상 밖일 수 있어 보지 않는다. 대상 폴더 자신은 검사하지 않는다.
- 하네스 파일의 상위 폴더가 아닌 링크(예: 사용자가 만든 `.claude/skills/my-skill`)는 막지 않는다. 파일 자체가 링크인 경우도 막지 않는다. 삭제는 링크만 지운다.
- 대상을 바꾸지 않는 다른 검사(소유권, 매니페스트)가 먼저 중단하면 그 메시지만 낸다. 다른 링크는 그 문제를 고치고 다시 실행할 때 알린다.
- 같은 함수가 두 스크립트에 있고 메시지만 다르다. 고칠 때 함께 고친다.

### 리뷰 스킬 경고

리뷰 엔진 스킬(`spec-review`·`plan-review`·`eval-harness`)은 `.agents/skills/` 에 배포된다. 세 경고는 파일을 지우거나 고치지 않고 info 줄만 낸다.

| 함수 | 시점 | 조건 | 출력 |
|---|---|---|---|
| `warn_legacy_review_skills` | 이전 매니페스트가 없거나 비었을 때(옛 `.codex/skills` 리뷰 스킬이 하네스 소유인지 알 수 없음) | `<target>/.codex/skills/<예약 이름>/` 디렉토리가 있음 | `warning: legacy review skill left in place: .codex/skills/<skill> ...` |
| `warn_reserved_review_skills` | external 모드, 복사 직전 | `<target>/.agents/skills/<예약 이름>/` 이 있고 이전 매니페스트에 그 경로가 없음(사용자 소유로 봄) | `warning: overwriting user-owned reserved review skill: <rel> (<dry run \| backup: <경로> \| overwritten without backup>)` |
| `warn_agents_md_legacy_path` | external 모드에서 기존 `AGENTS.md` 를 보존할 때 | 파일에 `.codex/skills/` 문자열이 있음 | `warning: <target>/AGENTS.md still mentions .codex/skills/ ...` |

매니페스트가 있는 대상에서는 옛 `.codex/skills/<skill>/` 파일이 PREV 에만 있으므로 OBSOLETE 로 정리된다(백업 후 삭제). self-sync 의 `.agents/skills` 는 정의상 하네스 소유라 예약 이름 경고를 하지 않는다.

### 백업 (`backup_existing`)

external 모드에서 덮어쓰거나 지우기 전의 대상 항목을 이번 실행의 백업 폴더 아래에 nested path 를 보존해 복사한다. 제외 정책은 복사와 같다.

- rsync 경로: `rsync -a "${COMMON_RSYNC_OPTS[@]}"` 로 백업.
- cp 경로: 복사와 같은 stage 에서 `apply_excludes` 를 적용한 뒤 백업 디렉토리로 옮긴다. 단, 대상의 `.claude` 가 symlink 이면 BSD `cp -a` 는 링크를 그대로 복사하므로, 링크를 거쳐 원본 `sessions` 등이 지워지지 않도록 고정 제외 처리를 건너뛴다 (백업에는 링크만 남는다).
- self-sync 모드와 `--dry-run` 에서는 백업하지 않는다.

#### 백업 폴더

배포와 배포 해제는 같은 규칙으로 실행마다 백업 폴더를 새로 만든다. 이름을 미리 알 수 없으므로, 같은 자리에 미리 놓인 링크를 따라 대상 밖에 쓰지 않는다.

| 항목 | 동작 |
|---|---|
| 이름 | `.harness-backups/harness-deploy-<시각>.<접미사>/`, 배포 해제는 `harness-undeploy-<시각>.<접미사>/`. `<시각>` 은 `YYYYMMDDHHMMSS`, `<접미사>` 는 `mktemp -d` 가 정하는 6글자다. 실제 경로는 만든 뒤 `backup: <경로>` 로 한 번 출력한다 |
| 만드는 시점 | 대상을 바꾸지 않는 검사를 모두 마친 뒤, 기존 파일을 처음 바꾸거나 지우기 전에 한 번. 배포는 대상 디렉토리를 만든 직후(옛 파일 삭제 전), 배포 해제는 검사(잠금을 얻는 실행이면 잠근 뒤의 재검사까지)를 마친 뒤 `.venv` 를 지우기 전이다 |
| 만들지 못함 | `.harness-backups` 가 파일이거나 쓸 수 없는 폴더인 경우 등. 종료 코드 1 로 중단하고 기존 파일은 바꾸지 않는다. 배포 해제는 `.venv` 도 지우지 않는다 |
| 권한 | 백업 폴더는 `mktemp` 가 정하는 `0700`. 안의 파일은 원본의 권한을 유지한다. 폴더는 배포가 폴더째 복사한 경우에만 원본의 권한을 유지하고, 파일 단위 백업을 위해 만든 상위 폴더는 umask 를 따른다 |
| 빈 폴더 정리 | 끝날 때(실패 포함) 저장한 백업이 없으면 이번 백업 폴더를 `rmdir` 로 지운다. `.harness-backups` 는 이번 실행이 만들었고 비어 있을 때만 지운다. 백업할 것이 없는 첫 배포는 빈 폴더를 남기지 않고, 실행 전부터 있던 `.harness-backups` 는 비어 있어도 남는다. 정리가 실패해도 종료 코드는 바뀌지 않는다 |
| 만들지 않는 실행 | dry-run, `--no-backup`, self-sync |

저장한 백업의 판정: 배포는 `backup_existing` 의 복사가 한 번이라도 성공하면 저장한 것으로 본다(빈 폴더만 든 백업도 남긴다). 복사가 중간에 실패해 파일이 일부만 들어간 폴더도 지우지 않는다. 배포 해제는 파일 단위로 백업하므로 백업 폴더에 폴더가 아닌 항목이 하나라도 있으면 저장한 것으로 본다. 저장한 백업은 실행이 실패해도 그대로 남는다.

`.harness-backups` 자체가 링크인 경우 (`refuse_linked_backup_root`):

| 실행 | 동작 |
|---|---|
| 백업하는 실행 (배포, 배포 해제 `--apply`) | 아무것도 바꾸지 않고 종료 코드 1 로 중단 |
| 그 실행의 dry-run | 똑같이 중단 (실제 실행의 결과를 미리 알린다) |
| `--no-backup`, self-sync | 검사하지 않는다. 링크와 링크가 가리키는 곳을 건드리지 않는다 |

- 링크가 대상 안을 가리키거나 끊어져 있어도 중단한다.
- 검사는 `refuse_linked_parents` 바로 뒤에 한다. 배포 해제는 잠금을 얻었으면 한 번 더 검사한다.
- 메시지는 링크의 경로, 아무것도 바꾸지 않았다는 사실, 링크를 치우거나 `--no-backup` 을 쓰라는 안내를 담는다.

#### 배포 해제의 백업과 `.gitignore`

배포 해제는 대상 밖 파일의 내용을 대상 안으로 복사하지 않는다. 지울 파일이나 매니페스트가 링크이면 `cp -pP` 로 링크 자체를 백업한다. 폴더나 장치를 가리키는 링크와 끊어진 링크도 같다. 일반 파일은 내용과 권한을 유지해 복사한다. 이 방식은 `--skip-gitignore` 실행에도 적용된다.

`--skip-gitignore` 가 아니면 매니페스트를 지우고 빈 폴더를 정리한 뒤 다음 순서로 처리한다.

1. **백업 폴더의 무시 파일** (백업하는 실행만, `ensure_backup_ignored`): `.harness-backups/.gitignore` 에 `*` 한 줄을 적는다. 하네스 블록이 없어진 뒤에도 이전 백업을 포함한 모든 백업과 이 파일 자신을 git 이 무시한다.
2. **하네스 블록**: `.gitignore` 의 종류와 블록의 상태에 따라 처리한다.

| `.harness-backups/.gitignore` | 동작 |
|---|---|
| 없음 | `noclobber` 로 새로 만든다. 완료 줄 뒤에 백업 폴더의 경로와 git 이 무시한다는 안내를 낸다 |
| `*` 한 줄인 일반 파일 | 그대로 두고 같은 안내를 낸다 |
| 다른 내용의 파일, 링크, 폴더 | 바꾸지 않는다. 백업이 무시되지 않을 수 있으니 커밋하기 전에 확인하라고 경고한다. 종료 코드는 0 이다 |
| 만들지 못함 | 같은 경고를 내고 계속한다. 종료 코드는 0 이다 |

| `.gitignore` | 동작 |
|---|---|
| 일반 파일, `intact` | 백업한 뒤 블록을 지운다 |
| 일반 파일을 가리키는 링크, `intact` 나 `damaged` | 백업하지도 바꾸지도 않는다. 링크가 가리키는 파일에서 블록을 직접 지우라고 안내한다. `damaged` 이면 손상 경고도 낸다. 종료 코드는 0 이다 |
| 일반 파일의 `damaged`, 판정 실패 | 백업하지도 바꾸지도 않고 경고한다. 종료 코드는 0 이다 |
| 블록 없음, 파일 없음, 끊어진 링크, 폴더나 장치를 가리키는 링크 | 바꾸지 않는다 |

- 매니페스트를 지우기 전에 실패한 실행은 무시 파일을 만들지 않고 하네스 블록도 지우지 않는다.
- dry-run 은 무시 파일이 없으면 만들 예정임을 알리고, `.gitignore` 의 링크 안내와 블록 경고는 실제 실행과 같게 낸다. 이미 있는 다른 항목에 대한 경고는 내지 않는다.
- `--no-backup` 과 `--skip-gitignore` 는 무시 파일을 만들지 않고 그에 관한 줄도 내지 않는다.

#### 배포 해제의 최상위 폴더 예고

`.claude`·`.agents`·`.codex`·`.harness` 는 비었을 때만 지운다. dry-run 은 매니페스트에 없는 항목이 하나라도 있으면 예고하지 않는다. 매니페스트에 없는 끊어진 링크는 남는 항목이고, 매니페스트에 있는 링크는 `--apply` 가 지우므로 남는 항목이 아니다. 최상위 폴더 자체가 링크이면 `rmdir` 가 지우지 못하므로 예고하지 않는다.

### 회귀 방지 메커니즘

| 시나리오 | 메커니즘 |
|---------|---------|
| 사용자 추가 파일 보존 | 첫 deploy 는 삭제 없이 복사만. 이후도 PREV − CURRENT 만 삭제 — 사용자 파일은 PREV 에 없으므로 영향 없음. cp 경로도 대상에서 지우지 않는다. |
| 대상 로컬 데이터 보존 | `sessions/`·`settings.local.json`·`checkpoints.log`·`.DS_Store`·`.harness/runtime/.venv` 는 rsync 는 `--exclude`, cp 는 stage 안 삭제(`.venv` 는 stage 에도 복사하지 않음)로 복사에서 빠진다 — 대상의 기존 파일은 그대로. 같은 규칙으로 매니페스트에도 기록하지 않고, 옛 매니페스트에 있어도 `read-files` 가 걸러 정리·undeploy 대상에서 빠진다. |
| 같은 basename OBSOLETE 두 개 | `backup_existing` 이 `BACKUP_DIR/$(dirname "$rel")/` 로 nested path 보존. 두 백업이 서로 덮어쓰지 않음. |
| 매니페스트 손상 (사용자 편집·외부 도구) | 헬퍼 silent failure (exit 0 + stderr) + deploy 의 info ("previous manifest unreadable or empty"). Cleanup 은 비활성화되지만 사용자가 신호를 인지. |
| 하네스 파일의 상위 폴더가 링크 | `refuse_linked_parents` 가 아무것도 바꾸지 않고 중단한다. |
| `.harness-backups` 가 링크이거나, 그 안에 옛 백업 이름의 링크가 미리 있음 | 앞의 경우는 `refuse_linked_backup_root` 가 중단하고, 뒤의 경우는 `mktemp -d` 로 새로 만든 폴더에만 백업한다. |
| 백업 폴더를 만들 수 없음 | 기존 파일을 바꾸기 전에 중단한다. 배포 해제는 `.venv` 를 지우기 전이다. |
| 배포 해제가 지울 파일이나 `.gitignore` 가 대상 밖을 가리키는 링크 | 파일은 링크 그대로 백업하고 링크만 지운다. 블록이 있는 `.gitignore` 는 링크를 남기고 안내한다. 바깥 파일의 내용은 대상 안에 들어오지 않는다. |
| 배포 해제 뒤 남은 백업이 커밋에 섞임 | 하네스 블록을 지우기 전에 `.harness-backups/.gitignore` 를 만든다. 만들지 못하면 경고한다. |
| `.gitignore` 의 하네스 블록에 END 줄이 없거나 짝이 맞지 않음 | 두 스크립트가 파일을 바꾸지 않고 경고한 뒤 계속한다. 호출자가 판정을 빠뜨려도 `strip-gitignore-block` 이 손상된 파일을 거부하므로 뒤의 사용자 규칙이 지워지지 않는다. |
| 블록의 상태를 판정하지 못함 | 파일을 바꾸지 않고 경고한 뒤 계속한다 — 배포가 매니페스트를 쓰기 전에, 배포 해제가 매니페스트를 지운 뒤에 멈추지 않는다. |
| dry-run 의 빈 폴더 예고가 실제와 다름 (끊어진 링크, 링크인 최상위 폴더) | 실제 실행이 남기는 링크를 남는 항목으로 세고, 링크인 최상위 폴더는 예고하지 않는다. |
| 사용자 셸에 `CDPATH` 가 있음 | 배포, 배포 해제, `verify-deploy-parity.sh` 와 셸 시험은 첫 `cd` 전에 `unset CDPATH` 한다 — 자기 저장소와, 상대 경로로 준 대상을 바르게 찾는다. |
| 매니페스트 path traversal (`..` / 절대경로) | `cmdReadFiles` 가 `\`→`/` 정규화 후 emit 단계에서 차단 — `rm -f`/백업/`rmdir` 의 인자가 TARGET_DIR 밖을 가리키지 못함. |
| 플랫폼 간 매니페스트 (`\` vs `/`) | `list-src` 는 항상 `/` 출력, `read-files` 는 `\` 를 `/` 로 정규화 — Windows 에서 기록된 매니페스트로도 OBSOLETE 가 잘못 계산되지 않음. |
| clone 직후 첫 실행 | 배포와 배포 해제 모두 HELPER 를 원본 `src/.harness/scripts/` 에서 읽음 — 루트 `.harness/` 가 없거나 옛 버전이어도 받은 커밋의 헬퍼로 동작. |
| write 시점 helper 고정 | 시작 시점에 복사한 TEMP_WRITE_HELPER 로 `write` 를 호출한다 (A3 방어 유지). |
| dry-run 안전 | 매니페스트 미작성 + OBSOLETE preview + empty-dir preview. backup_existing 자체에도 DRY_RUN 가드. cp 경로는 stage 에서만 목록을 만든다. |
| 빈 부모 디렉토리 누적 | OBSOLETE 삭제 직후 awk 파이프라인으로 조상 디렉토리를 깊이 우선 수집 → 빈 경우만 rmdir. .claude/.agents/.harness 보호. |

### 검증 (`scripts/verify-deploy-parity.sh`)

S1 self-sync / S2 첫 외부 배포 / S3 보존 대상이 있는 재배포 / S4 dry-run / S5 obsolete 정리를 복사 경로별로 실행해 기대 결과를 검사한다. cp 모드는 항상 실행하고(rsync 가 설치된 환경에서는 rsync 를 뺀 PATH shim 으로 가림), rsync 모드는 rsync 가 있을 때만 실행한다. 두 모드가 모두 실행되면 시나리오별 정규화 스냅샷(백업 디렉토리 이름의 시각과 접미사를 `BACKUP` 으로 바꿈, 매니페스트는 `files` 만)을 비교해 `S<n> parity: PASS|FAIL|SKIP` 를 출력한다. FAIL 이 하나라도 있으면 exit 1. 모든 실행은 `mktemp -d` 아래 복사본에서 이뤄져 저장소 작업 트리를 바꾸지 않는다.

## 제약사항

- **manifest_version=1 만 지원**. v2 마이그레이션은 별도 작업으로 분리.
- **첫 deploy 정책**: 매니페스트가 없거나 손상돼 read 실패하면 cleanup 가 영구 비활성화되는 게 아니라 *이번 deploy 한 번* skip. 단, legacy 대상에 이전 `--delete` 시절 stale 파일이 남아 있으면 새 매니페스트가 CURRENT 만 기록하므로 다음 deploy 의 PREV 에도 없어 영원히 cleanup 되지 않는다 — 이는 "사용자 파일 보존" 정책 결과. 향후 bootstrap migration 도입은 별도 spec 작업.
- **manifest_version 갱신 외 정합성 검증 부재**. 해시·서명 등으로 매니페스트 변조를 감지하는 로직은 도입 안 함 (path traversal 만 차단).
- **process substitution 사용**. `comm -23 <(sort -u ...) <(sort -u ...)` 패턴은 bash 전용. shebang `#!/usr/bin/env bash` 로 명시. `sh scripts/deploy-harness.sh` 호출은 syntax error 로 fail-fast.
- **외부 의존성 0**. 헬퍼는 Node 표준 라이브러리(`node:fs`/`node:path`/`node:url`)만 사용. deploy-harness.sh 는 `bash`/`git`/`comm`/`awk`/`sort`/`mktemp`/`find`/`cp`/`grep -F` 를 요구하고, `rsync` 는 있으면 사용한다.
- **cp 경로와 rsync 경로의 알려진 차이** (보존 계약 밖의 경우):
  - cp 는 제외 대상을 stage·백업에 일단 복사한 뒤 지운다 — 대상의 `sessions/` 가 크거나 잠겨 있으면 백업이 느리거나 실패할 수 있다.
  - `.claude/sessions/` 제외는 전송 루트에서만 적용된다 (중첩 `.claude` 디렉토리는 해당 없음).
  - 대상에 원본과 파일↔디렉토리 타입이 다른 항목이 있거나 디렉토리 symlink 가 있으면 cp 는 실패하거나 링크 대상에 병합한다 (rsync 는 교체).
  - dry-run 출력은 변경분이 아니라 복사될 전체 파일 목록이다.
- **링크로 폴더를 공유하는 대상은 지원하지 않음**. 링크로 연결된 `.claude` 를 쓰는 worktree 도 배포가 중단된다.
- **링크 검사가 막지 못하는 경우**:
  - 마지막 검사 뒤에 다른 프로세스가 폴더를 링크로 바꾸는 경쟁. `.harness-backups` 의 링크 검사와 백업 폴더 생성 사이에 `.harness-backups` 나 그 상위 폴더가 링크로 바뀌는 경우도 같다.
  - `.gitignore` 가 링크이고 하네스 블록이 없으면 배포가 링크를 따라 블록을 덧붙인다. 블록의 내용이 다르면 블록을 지울 때 링크가 일반 파일로 바뀐다.
- **하네스 블록**:
  - 손상된 블록은 자동으로 고치지 않는다. BEGIN 없이 남은 END 줄도 정리하지 않는다.
  - 짝이 맞는 블록 안에 사용자가 직접 넣은 규칙은 블록과 함께 바뀌거나 지워진다.
  - 배포가 `damaged` 나 판정 실패로 블록을 쓰지 않으면, 남은 규칙에 `.harness-backups/` 가 없을 때 git 이 배포의 백업을 무시하지 않는다.
  - 블록을 지우면 `.gitignore` 의 권한은 새 파일의 기본값이 된다.
  - 최신 여부를 비교하는 macOS `awk` 는 줄을 NUL 바이트에서 자르고 헬퍼는 자르지 않는다. NUL 이 든 `.gitignore` 에서는 규칙 뒤의 NUL 이후를 무시해 최신으로 보거나, 최신 블록을 다시 쓸 수 있다. 블록 밖의 줄은 잃지 않는다.
- **dry-run 의 폴더 예고가 실제와 다를 수 있는 경우**: 하위 폴더가 연달아 비어 상위 폴더까지 비는 경우, 배포가 지울 파일을 가리켜 실행 중에 끊어지는 링크가 삭제 목록에 있는 경우.
- **배포 해제의 백업**:
  - 상대 경로 링크는 적힌 경로를 그대로 백업하므로, 백업 폴더 안에서는 다른 곳을 가리키거나 끊어질 수 있다. 원래 자리로 되돌리면 다시 맞는다.
  - `--no-backup` 이나 `--skip-gitignore` 로 해제하면 이전 백업이 git 에서 무시된다고 보장하지 않는다. 이미 git 이 추적하는 백업 파일도 무시 규칙의 대상이 아니다.
  - 백업을 확인하고 지우거나 되돌리는 일은 사용자가 직접 한다.
- **external 대상 경로 형식**: Windows Git Bash 에서 대상 경로는 `/c/...` 형식으로 넘긴다 (`make_absolute_path` 는 `C:/...` 를 상대 경로로 취급한다).
- **테스트 커버리지**: 헬퍼는 `node:test` 73 단위 테스트(하네스 블록의 상태 판정과 블록 밖 바이트 보존, 임시 파일 링크 회귀, 복사 제외 규칙·`--dirty` 포함, list-src/read-files/write 정상·엣지 + `/` 구분자 + 레거시 `\` 정규화·`..\` 차단 + 심볼릭 링크 회귀 + path traversal 가드 + non-string entry skip). 심볼릭 링크 회귀 테스트는 Windows 에서 symlink 생성이 EPERM(개발자 모드 꺼짐)이면 skip 한다. deploy-harness.sh 는 `scripts/verify-deploy-parity.sh` 의 S1~S5 시나리오로 검증한다. 상위 폴더 링크 검사와 `CDPATH` 는 `scripts/deploy-harness-runtime.test.sh` 와 `scripts/undeploy-harness.test.sh` 가 검증한다. 백업 폴더(미리 놓인 링크, 만들 수 없는 경우, 빈 폴더 정리)는 `deploy-harness-runtime.test.sh` 의 (12) 가 두 복사 도구로, `undeploy-harness.test.sh` 의 (11), (3) 의 `.venv` 삭제 실패, (4) 의 잠금 뒤 재검사가 검증한다. 임시 파일 정리는 (12) 만 검증한다. 두 시험은 시각을 고정하는 가짜 `date` 로 옛 백업 이름의 자리에 링크를 미리 놓는다. 배포 해제가 원본 헬퍼를 쓰는지는 `undeploy-harness.test.sh` 의 (10) 이 검증한다. 링크의 백업은 (12), 링크인 `.gitignore` 는 (13), 해제 뒤의 git 상태와 백업 폴더의 무시 파일은 (14) 와 (15) 가 검증한다. 하네스 블록의 상태별 동작은 `deploy-harness-runtime.test.sh` 의 (13) 과 `undeploy-harness.test.sh` 의 (16) 이, 빈 폴더 예고와 실제 결과의 비교는 각각 (14) 와 (17) 이 검증한다. 무시 파일이 있는지 확인한 직후에 다른 항목이 끼어드는 경우(`noclobber`)는 시험하지 않는다.

## 관련 파일

- `scripts/deploy-harness.sh` — deploy 진입점, 복사 도구 선택, OBSOLETE 계산·삭제·매니페스트 작성 흐름.
- `scripts/undeploy-harness.sh` — 매니페스트로 하네스 파일을 지우는 배포 해제.
- [`harness-uv-runtime.md`](harness-uv-runtime.md) — 배포가 설치하는 하네스 Python 환경과 소유권 규칙.
- `scripts/verify-deploy-parity.sh` — 복사 경로별 S1~S5 검증과 rsync·cp 결과 비교.
- `src/.harness/scripts/deploy-manifest.js` — JSON I/O + 파일 열거 헬퍼.
- `src/.harness/scripts/deploy-manifest.test.js` — 헬퍼 단위 테스트.
- [`root-drift-check.md`](root-drift-check.md) — `list-src`·`read-files` 로 루트 사본과 `src/` 를 비교하는 검사.
- [`src-layout.md`](src-layout.md) — `src/` 레이아웃과 deploy-harness.sh 모드 요약.
- [`../cross-platform-support.md`](../cross-platform-support.md) — 플랫폼별 지원 범위와 검증 방법.

## Decisions

| Decision | Rationale |
|---|---|
| 링크를 만났을 때: 전체 중단 | 일부만 남기면 배포 해제는 매니페스트가 지워져 남은 파일을 다시 해제할 수 없고, 배포는 버전이 섞인다 |
| 대상 안을 가리키는 링크: 똑같이 중단 | 규칙이 하나로 단순하고 `.harness` 의 소유권 검사와 같다 |
| 검사 위치: 각 셸 스크립트 안 | 두 스크립트의 메시지와 검사 시점이 다르다(배포 해제는 잠금 뒤에 다시 검사한다). 그래서 각자 두며, 하나로 합치는 일은 이번 범위가 아니다 |
| `CDPATH` 방어: 첫머리에서 `unset CDPATH` | 한 줄이 그 스크립트의 모든 `cd` 와 자식 프로세스를 보호한다. git 의 `git-sh-setup` 도 같은 방법을 쓴다 |
| 링크로 연결된 worktree 에 배포: 중단 | 배포된 프로젝트의 worktree 는 `.claude` 가 본 저장소를 가리키는 링크일 수 있어, 배포하면 본 저장소의 파일을 지울 수 있다 |
| 백업 폴더 생성: `mktemp -d` 로 배타적 생성 | 미리 놓인 링크가 있으면 그 이름을 쓰지 않는다. macOS 와 Linux 에 모두 있고 스크립트가 이미 쓴다 |
| `.harness-backups` 가 링크: 중단 | 다른 하네스 폴더가 링크일 때와 같은 규칙이다. `mktemp -d` 는 상위 폴더의 링크를 막지 않는다 |
| 백업 폴더 생성 시점: 첫 변경 전에 한 번 | 첫 백업 때 만들면 배포 해제가 `.venv` 를 지운 뒤에 실패할 수 있다 |
| 백업 폴더 이름의 시각: 유지 | 사용자가 백업의 시점을 이름으로 찾는다 |
| 배포 해제의 루트 헬퍼 대체: 하지 않음 | 옛 헬퍼를 조용히 쓰는 문제가 다시 생긴다. 배포도 `src/` 만 쓴다 |
| 배포 해제의 링크 백업: 조건 없이 `cp -pP` | 링크인지 확인하는 분기보다 단순하고, 확인과 복사 사이에 파일이 링크로 바뀌어도 따라가지 않는다. 배포의 `rsync -a`·`cp -a` 백업과 결과가 같다 |
| 해제 뒤 백업의 무시: 백업 폴더 안의 `.gitignore`(`*`) | 프로젝트의 `.gitignore` 에 하네스 줄을 남기지 않고, 사용자가 안내를 놓쳐도 동작한다. tox 와 pytest 가 자기 폴더에 쓰는 방식이다 |
| 배포 해제에서 링크인 `.gitignore`: 링크와 블록을 남기고 안내 | 블록을 지우려면 바깥 파일을 고치거나 바깥 내용을 대상에 복사해야 한다 |
| 이미 있는 `.harness-backups/.gitignore`: 바꾸지 않음 | 사용자의 파일을 덮어쓰지 않는다. `*` 한 줄이면 만든 것과 같게 보아, 두 번째 해제에서 불필요한 경고를 내지 않는다 |
| 무시 파일을 만드는 시점: 블록을 지우기 직전 | git 이 블록을 읽던 대상에서는 그 사이에 끊겨도 백업이 무시된다. 처음에 만들면 빈 폴더 정리의 판정을 고쳐야 한다 |
| 배포가 무시 파일을 만들지: 만들지 않음 | 배포 뒤에는 하네스 블록이 이미 무시한다 |
| 손상된 블록을 만났을 때: 경고하고 계속한다 | `.gitignore` 문제로 배포와 해제 전체를 막지 않는다. 링크인 `.gitignore` 의 처리와 같다 |
| 블록의 상태를 판정하지 못했을 때: 손상된 블록과 같이 두고 계속한다 | 읽지 못한 파일은 블록이 있는지 알 수 없다. 배포가 파일 복사 뒤, 매니페스트를 쓰기 전에 멈추는 것도 막는다 |
| 손상된 블록의 자동 복구: 하지 않는다 | 어느 줄까지 하네스 규칙인지 확실하지 않다. 사용자가 같은 규칙을 직접 적었을 수도 있다 |
| 마커 줄 끝의 공백과 CR: 마커로 인정한다 | 뜻이 분명한 블록까지 손상으로 보면 불필요한 경고가 반복된다 |
| 블록의 최신 여부 비교: 줄 끝의 스페이스와 CR 을 무시한다 | 규칙이 같은데 바꾸면 CRLF 파일에 LF 줄이 섞이고 불필요한 변경이 생긴다 |
| 블록 밖의 끝 공백: 남긴다 | 이스케이프된 공백은 규칙의 일부다. 이스케이프되지 않은 공백은 git 이 무시하므로 남겨도 해가 없다 |
| 블록의 판정 위치: 헬퍼의 함수 하나 | 스크립트와 헬퍼의 판정이 다르면 지우지 않은 블록을 지웠다고 알리게 된다 |
| 손상된 블록이 있을 때 새 블록: 덧붙이지 않는다 | 배포할 때마다 블록이 쌓이고, 손상된 블록과 새 블록 사이에 사용자 규칙이 끼인다 |
