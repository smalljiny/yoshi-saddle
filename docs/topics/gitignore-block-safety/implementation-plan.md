# Implementation Plan: gitignore-block-safety

## Overview

배포와 배포 해제가 손상된 하네스 블록을 만났을 때 `.gitignore`의 사용자 규칙을 지우지 않게 하고, dry-run의 폴더 예고를 실제 결과와 맞춘다. 블록 판정을 `deploy-manifest.js`의 함수 하나로 모으고 배포와 배포 해제가 그 판정을 쓰게 한다(Story 1). 이어 두 스크립트의 폴더 예고를 고친다(Story 2).

## Spec Reference
> Based on: `docs/topics/gitignore-block-safety/spec.md`

| Spec 목표 | Story |
|---|---|
| G1 손상된 파일은 바이트 단위로 같음 | 1 |
| G2 경고하고 끝까지 진행, dry-run도 같은 경고 | 1 |
| G3 손상된 파일에 직접 실행하면 실패 | 1 |
| G4 줄 끝 공백·CR 인식, 블록 밖 바이트 보존 | 1 |
| G5 정상 파일의 결과 유지 | 1 |
| G6 폴더 예고와 실제 결과의 일치 | 2 |

**의존 관계**: Story 1과 2는 서로 다른 동작을 고치며 독립이다.

**참조 문서 처리**: 스펙 3.4가 산출물로 적은 `docs/specs/infrastructure/deploy-manifest.md`는 Story로 만들지 않는다. 구현과 최종 검증이 끝난 뒤 문서 단계가 토픽 폴더 삭제와 같은 커밋에서 갱신한다(`.harness/rules/git-workflow.md` > PR Workflow). 그 단계에서 다음을 반영한다.
- 하위 명령 표: `gitignore-block-state` 행을 더하고, `strip-gitignore-block` 행에 손상된 파일의 거부, 빈 줄 정리, 블록 밖 바이트의 보존을 적는다.
- 배포와 배포 해제의 동작: `none`·`intact`·`damaged`·판정 실패별 처리를 스펙 3.2의 표와 같게 적는다. 최신 여부의 기준과 폴더 예고의 기준을 적고, 배포 흐름의 `이미 마커 있으면 skip`을 고친다.
- 회귀 방지 표: 손상된 블록, 판정 실패, dry-run의 끊어진 링크와 링크인 최상위 폴더.
- 테스트 커버리지: 실제 단위 시험 수, 배포 (13)·(14), 배포 해제 (16)·(17).
- 결정 표: 스펙 4절의 결정 8개.

**Story 1을 나누지 않는 이유**: 헬퍼가 손상된 파일을 거부하는 변경만 먼저 커밋하면 두 스크립트가 중간에 멈춘다. 배포는 매니페스트를 쓰기 전에 멈추고, 배포 해제는 매니페스트를 지운 뒤 멈춰 다시 실행할 수 없다. 그래서 헬퍼와 두 호출부의 분기를 한 커밋에 넣는다.

**공통 사항**
- 원본은 `src/`와 `scripts/`에서만 고친다. 루트 `.harness/` 사본은 고치지 않는다.
- 동작을 바꾸는 시험은 먼저 추가해 실패를 확인한 뒤 구현한다. 지금 동작을 지키는 시험(G5)은 고치기 전에도 통과해야 한다.
- Completion Criteria의 명령은 저장소 루트에서 실행한다. 한 Story의 시험 스크립트는 서로 독립이므로 동시에 실행한다.

## Story List

### [x] Story 1: 블록 상태 판정과 두 스크립트의 블록 처리
- **Type**: infra
- **Goal**: 헬퍼가 블록 상태를 판정하고 손상된 파일을 거부하며, 배포와 배포 해제가 손상되거나 판정하지 못한 `.gitignore`를 그대로 두고 경고한 뒤 끝까지 진행한다.
- **Tasks**:
  - [x] T1.1 — 블록 상태 판정과 블록 제거의 실패하는 시험을 추가한다
    - 파일: `src/.harness/scripts/deploy-manifest.test.js`. 새 묶음 두 개를 만든다: `describe('gitignore-block-state')`, `describe('strip-gitignore-block')`
    - 상태 시험: `none`(빈 파일, 블록 없음, END만 있음), `intact`(하나, 둘, CRLF, 마커 끝 스페이스), `damaged`(END 없음, END 전에 BEGIN이 다시 나옴), 탭이 붙은 줄은 마커가 아님
    - 읽기 오류 시험: 없는 파일과 폴더 경로는 0이 아닌 코드로 끝나고 stdout이 비어 있다
    - 손실 시험(spec 1.1): END 없음, 첫 블록의 END만 없고 뒤에 정상 블록이 있음. 실행 전후를 Buffer로 비교한다
    - 제거 시험: CRLF 파일, 마커 끝 공백과 CR, 마지막 규칙이 `name\ `, 블록은 LF이고 마지막 사용자 줄만 CRLF, 블록 밖의 `0xff` 바이트, 빈 줄 정리(각 BEGIN 앞과 파일 끝의 빈 줄, 스페이스와 CR만 있는 줄 포함), 블록만 있는 파일은 빈 파일이 됨
    - 지금 동작 유지 시험: 없는 파일에 `strip-gitignore-block`을 실행하면 경고하고 종료 코드 0으로 끝난다
    - `none` 제거 시험: BEGIN 없이 END만 있는 파일에 `strip-gitignore-block`을 실행하면 종료 코드 0으로 끝나고 파일이 바이트 단위로 같다
  - [x] T1.2 — 줄을 마커와 비교하고 상태와 블록 범위를 돌려주는 판정 함수를 만든다
    - 파일: `src/.harness/scripts/deploy-manifest.js`. 마커 상수는 모듈 상단으로 옮긴다
    - 줄 끝의 스페이스와 CR만 뺀 내용을 마커와 비교한다(`trimEnd()`는 탭도 지우므로 쓰지 않는다)
    - 바이트 보존: 파일을 `latin1` 문자열로 읽어 처리한다
  - [x] T1.3 — gitignore-block-state 하위 명령을 추가한다
    - `none`·`intact`·`damaged` 중 하나를 한 줄로 출력한다. 읽지 못하면 `die`로 끝난다
    - `SUBCOMMANDS`, 파일 머리의 사용법, `switch`에 등록한다
  - [x] T1.4 — strip-gitignore-block이 판정 함수를 쓰게 바꾼다
    - `damaged`: 쓰지 않고 `die`로 끝난다
    - `intact`: 블록을 빼고 spec 3.1의 빈 줄 정리를 한다. 남은 줄이 있으면 줄바꿈 하나로 끝낸다
    - `none`: 지울 블록이 없으므로 파일을 쓰지 않는다
    - 파일이 없을 때 경고하고 종료 코드 0으로 끝나는 동작은 그대로 둔다
    - 쓰기: `writeAtomic`에 `Buffer.from(content, 'latin1')`을 넘긴다. `writeFileSync`는 Buffer에 `encoding`을 적용하지 않으므로 `writeAtomic`은 고치지 않는다
  - [x] T1.5 — 배포의 블록 상태별 시험을 추가하고 새 동작의 실패를 확인한다
    - 파일: `scripts/deploy-harness-runtime.test.sh`. 새 묶음 (13)을 `t13` 계열 함수로 만들고 머리 주석의 목록과 `fx_parallel` 줄에 등록한다. `external`은 `--skip-gitignore`를 붙이므로 `deploy`를 직접 부른다
    - 새 동작, dry-run과 실제 실행: END 없음, 첫 블록의 END만 없음, 판정 실패 두 경우
    - 판정 실패 1은 읽기 오류다(`chmod 000`, 비교 전에 권한 복구). 판정 실패 2는 예상 밖의 출력이다: 가짜 `node`가 `gitignore-block-state`에만 종료 코드 0과 세 값이 아닌 한 줄을 돌려주고 나머지는 실제 `node`로 넘긴다
    - 새 동작, dry-run과 실제 실행: 내용이 같은 CRLF 블록, 마커 끝에만 공백이 있는 블록, 규칙 끝에 스페이스만 더 있는 블록
    - 지금 동작 유지: 파일 없음, 블록 없음, 최신 블록, 내용이 다른 블록, 마지막 규칙과 END 사이의 빈 줄, 규칙 줄 중간의 NUL 바이트, 규칙 줄 끝의 NUL 바이트, 최신 블록과 빈 블록이 함께 있음(그대로), 최신 블록 둘(하나로 바뀜). 뒤의 두 경우는 dry-run도 시험한다
    - 지금 동작 유지, dry-run: `.gitignore`가 폴더인 경우와 끊어진 링크인 경우. 가짜 `node`로 호출 인자를 기록해 `gitignore-block-state`를 부르지 않음을 확인한다
  - [x] T1.6 — update_gitignore가 gitignore-block-state로 상태를 정하게 바꾼다
    - 파일: `scripts/deploy-harness.sh`. 일반 파일(링크가 가리키는 경우 포함)일 때만 부르고, 그 밖에는 지금의 경로를 유지한다
    - `set -e`로 중단되지 않게 조건문 안에서 부른다. 실패하거나 세 값이 아닌 출력은 판정 실패로 본다
    - `damaged`와 판정 실패: 백업과 dry-run 예고 전에 경고하고 `return 0`
  - [x] T1.7 — 최신 여부를 줄 끝의 스페이스와 CR을 뺀 내용으로 비교한다
    - 지금의 `awk` 추출에서 각 줄의 끝을 정리한 뒤 마커 비교와 출력을 한다. UTF-8이 아닌 바이트에서 멈추지 않게 `LC_ALL=C`로 실행한다
    - `$(...)`가 끝의 줄바꿈을 빼는 동작과 여러 블록의 줄을 이어 붙이는 동작은 유지한다
    - 규칙 줄의 중간이나 끝에 NUL 바이트가 있는 블록은 지금도 최신으로 본다(macOS의 `awk`와 bash 3.2로 확인). G5의 예외 셋에 없으므로 이 결과를 바꾸지 않는다. git도 이 줄을 NUL 앞까지의 규칙으로 적용한다
  - [x] T1.8 — 손상과 판정 실패의 영어 경고를 추가한다
    - 형식은 기존 `info "warning: ..."`을 따르고 파일 경로를 담는다
    - 손상: END 줄이 맞지 않음, 블록의 경계를 먼저 확인하고 자신이 적은 규칙은 남길 것, END 줄을 되살리거나 블록을 직접 지운 뒤 다시 배포할 것, 그때까지 무시 규칙이 최신이 아닐 수 있음
    - 판정 실패: 상태를 확인하지 못했음, 파일의 종류와 읽기 권한을 확인할 것
  - [x] T1.9 — 배포 해제의 블록 상태별 시험을 추가하고 새 동작의 실패를 확인한다
    - 파일: `scripts/undeploy-harness.test.sh`. 새 묶음 (16)을 만들고 머리 주석의 목록과 `fx_parallel` 줄에 등록한다
    - dry-run과 `--apply`: END 없음, 첫 블록의 END만 없음, 판정 실패 두 경우, 손상된 블록을 가리키는 링크
    - 판정 실패 1은 읽기 오류다(`chmod 000`, 비교 전에 권한 복구). 판정 실패 2는 예상 밖의 출력이다: 가짜 `node`가 `gitignore-block-state`에만 종료 코드 0과 세 값이 아닌 한 줄을 돌려주고 나머지는 실제 `node`로 넘긴다
    - dry-run과 `--apply`: CRLF 블록, 마커 끝에 공백이 있는 블록
    - 지금 동작 유지: 정상 블록, 블록 없음
  - [x] T1.10 — .gitignore 단계가 gitignore-block-state의 결과로 분기하게 바꾼다
    - 파일: `scripts/undeploy-harness.sh`. `[ -f ]` 조건은 유지하고, `set -e`로 중단되지 않게 조건문 안에서 부른다. 실패하거나 세 값이 아닌 출력은 판정 실패로 본다
    - `none`과 `intact`는 지금의 분기를 유지한다
    - `damaged`: 링크이면 링크 안내도 함께 낸다. 백업, 변경, 삭제 예고를 하지 않는다
    - 판정 실패: 백업, 변경, 삭제 예고를 하지 않고 경고한다
  - [x] T1.11 — 손상과 판정 실패의 한국어 경고를 추가한다
    - 형식은 기존 `info "warning: ..."`을 따르고 파일 경로를 담는다
    - 손상: END 줄이 맞지 않음, 블록의 경계를 먼저 확인하고 자신이 적은 규칙은 남길 것, BEGIN 줄과 하네스 규칙을 직접 지울 것. dry-run에도 같은 문구를 쓰므로 매니페스트가 이미 지워졌다고 적지 않는다
    - 판정 실패: 상태를 확인하지 못했음, 파일의 종류와 읽기 권한을 확인할 것
  - [x] T1.12 — 블록 지우기 실패 시험 (15)의 의미가 유지되는지 확인한다
    - 가짜 `node`는 `strip-gitignore-block`만 실패시키므로 상태 판정은 실제 헬퍼가 한다. 이 시험은 고치지 않는다
  - [x] T1.13 — 기존 임시 파일 시험과 두 스크립트의 호출이 그대로 통과하는지 확인한다
- **Completion Criteria**:
  - [x] `node --test 'src/.harness/scripts/deploy-manifest.test.js'`가 종료 코드 0으로 끝난다. 기존 `임시 파일` 묶음도 통과한다
  - [x] 상태 시험이 T1.1의 각 입력에서 `none`·`intact`·`damaged`와 읽기 오류의 실패를 확인한다
  - [x] 손상된 두 입력에서 `strip-gitignore-block`의 종료 코드가 0이 아니고, 파일이 바이트 단위로 같고, 임시 파일이 남지 않음을 시험이 확인한다(G1, G3)
  - [x] T1.1의 각 제거 시험이 결과 전체를 Buffer로 비교해, `name\ `의 끝 공백, 사용자 줄의 CR, `0xff` 바이트가 남음을 확인한다(G4, G5)
  - [x] BEGIN 없이 END만 있는 파일에서 `strip-gitignore-block`이 종료 코드 0으로 끝나고 파일이 바이트 단위로 같음을 시험이 확인한다
  - [x] 없는 파일에서 `strip-gitignore-block`이 stderr에 경고를 내고 종료 코드 0으로 끝나며 파일을 만들지 않음을 시험이 확인한다
  - [x] `node 'src/.harness/scripts/deploy-manifest.js' gitignore-block-state /dev/null`이 `none`을 출력하고 종료 코드 0으로 끝난다
  - [x] `bash scripts/deploy-harness-runtime.test.sh`가 종료 코드 0으로 끝나고 출력에 `PASS (13)` 줄이 있다
  - [x] (13)이 손상된 두 경우와 판정 실패 두 경우(읽기 오류, 종료 코드 0과 예상 밖의 출력)의 dry-run과 실제 실행에서 확인한다: 종료 코드 0, `.gitignore`가 바이트 단위로 같음, 백업에 `.gitignore`가 없음, T1.8의 경고가 같은 문구로 있음, `would update`와 `would append` 줄이 없음. 두 실행 모두 마지막 `done` 줄까지 진행하고, 실제 실행은 `wrote manifest:` 줄도 있다(G1, G2)
  - [x] (13)이 CRLF 블록, 마커 끝 공백, 규칙 끝 스페이스, 마지막 빈 줄, 규칙 줄 중간의 NUL 바이트, 규칙 줄 끝의 NUL 바이트, 최신 블록과 빈 블록의 경우에 파일이 바이트 단위로 그대로이고 최신이라고 알림을 확인한다. T1.5에서 dry-run을 정한 경우는 갱신 예고가 없음도 확인한다(G4, G5)
  - [x] (13)이 파일 없음, 블록 없음, 최신 블록, 다른 블록, 최신 블록 둘의 결과 파일을 기대 내용과 비교하고, 최신 블록 둘의 dry-run이 갱신을 예고함을 확인한다(G5)
  - [x] (13)이 `.gitignore`가 폴더인 경우와 끊어진 링크인 경우의 dry-run에서 확인한다: 종료 코드 0, `would append harness ignore block to .gitignore` 줄이 있음, 호출 기록에 `gitignore-block-state`가 없음, 폴더와 링크가 그대로임(G5)
  - [x] `grep -nE 'grep -Fq "(\$marker_begin|# BEGIN harness)' scripts/deploy-harness.sh`가 출력 없이 종료 코드 1로 끝난다
  - [x] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고 출력에 `PASS (16)` 줄이 있다
  - [x] (16)이 손상된 두 경우와 판정 실패 두 경우(읽기 오류, 종료 코드 0과 예상 밖의 출력)의 dry-run과 `--apply`에서 확인한다: 종료 코드 0, `.gitignore`가 바이트 단위로 같음, 백업에 `.gitignore`가 없음, T1.11의 경고가 같은 문구로 있음, 블록을 지우거나 지울 예정이라는 줄이 없음. dry-run은 `dry run 완료:` 줄까지, `--apply`는 `완료:` 줄까지 진행한다(G1, G2)
  - [x] (16)이 손상된 블록을 가리키는 링크의 dry-run과 `--apply`에서 링크 안내와 손상 경고가 모두 있고 링크와 바깥 파일이 그대로임을 확인한다(G1, G2)
  - [x] (16)이 CRLF 블록과 마커 끝 공백의 dry-run에서 삭제 예고를, `--apply`에서 블록이 없어지고 사용자 줄이 바이트 단위로 남음을 확인한다(G4)
  - [x] (16)이 정상 블록의 백업과 결과 파일, 블록이 없을 때의 안내와 그대로인 파일을 확인한다(G5)
  - [x] 출력에 `PASS (15) removing the block fails -> failure`와 `PASS (15) removing the block fails -> the ignore file and the block are there`가 있다
  - [x] `grep -n 'grep -Fq "# BEGIN harness' scripts/undeploy-harness.sh`가 출력 없이 종료 코드 1로 끝난다
  - [x] `bash scripts/deploy-harness.test.sh`(배포 해제를 부르는 (i) 포함)와 `bash scripts/verify-deploy-parity.sh`가 각각 종료 코드 0으로 끝난다. 뒤의 명령은 rsync가 있는 macOS에서 실행하고, 요약 표의 S1~S5 `parity` 열이 모두 `PASS`다
- **Done**: f4a793869c3a03218464bb6858561390608452a4
- **Commit**: `fix(script): 손상된 .gitignore 블록의 사용자 규칙을 보존하고 경고한다`
  ```
  END 줄이 없으면 파일 끝까지 지우던 문제를 막는다.
  블록 상태를 헬퍼로 판정하고, 손상되었거나 판정하지 못하면 파일을 바꾸지 않고 계속한다.
  줄 끝의 공백과 CR을 마커로 인정하고, 블록 밖의 바이트를 그대로 남긴다.
  ```

### [ ] Story 2: 빈 폴더 삭제의 dry-run 예고
- **Type**: infra
- **Goal**: 배포의 옛 폴더 예고와 배포 해제의 최상위 폴더 예고가 실제 실행의 결과와 같다.
- **Tasks**:
  - [ ] T2.1 — 배포의 폴더 예고와 실제 결과를 비교하는 시험을 추가한다
    - 파일: `scripts/deploy-harness-runtime.test.sh`. 새 묶음 (14)를 만들고 머리 주석의 목록과 `fx_parallel` 줄에 등록한다. dry-run의 `would remove empty dir:` 목록과 실제 실행의 `removed empty dir:` 목록이 같은지 비교한다
    - 경우: 목록에 없는 끊어진 링크가 남는 폴더, 삭제 목록에 있는 끊어진 링크가 남는 폴더, 옛 파일만 있어 실제로 비는 폴더
    - 옛 파일은 `.claude/gone/old.md`처럼 보호되는 최상위 폴더 바로 아래의 폴더 하나에 둔다. 하위 폴더까지 연달아 비는 경우의 예고는 spec 1.1의 상태가 아니므로 다루지 않는다
  - [ ] T2.2 — 배포 해제의 폴더 예고와 실제 결과를 비교하는 시험을 추가한다
    - 파일: `scripts/undeploy-harness.test.sh`. 새 묶음 (17)을 만들고 머리 주석의 목록과 `fx_parallel` 줄에 등록한다. `would remove empty top-level dir:` 목록과 `removed empty top-level dir:` 목록을 비교한다
    - 경우: 매니페스트에 없는 끊어진 링크, 매니페스트에 있는 끊어진 링크, 빈 폴더를 가리키는 링크인 `.codex`(매니페스트에 `.codex` 파일이 없어야 상위 폴더 링크 검사를 통과한다), 링크가 없어 실제로 비는 폴더
    - 대상은 `plain <이름> .claude/a.md .harness/a.md`처럼 최상위 폴더 바로 아래에 파일을 둔다. 하위 폴더까지 연달아 비는 경우의 예고는 spec 1.1의 상태가 아니므로 다루지 않는다
  - [ ] T2.3 — 옛 폴더 정리의 dry-run이 끊어진 링크를 언제나 남는 항목으로 세게 한다
    - 파일: `scripts/deploy-harness.sh`. 삭제 목록과 비교하기 전에 판단한다. 실제 삭제와 폴더 정리 동작은 바꾸지 않는다
  - [ ] T2.4 — 최상위 폴더의 dry-run 예고를 실제 결과와 맞춘다
    - 파일: `scripts/undeploy-harness.sh`. 항목이 있는지는 기존 `exists`로 판단한다. 매니페스트에 있는 링크는 지금의 목록 비교로 제외된다
    - 최상위 폴더가 링크이면 예고하지 않는다. `--apply`의 폴더 정리는 바꾸지 않는다
- **Completion Criteria**:
  - [ ] `bash scripts/deploy-harness-runtime.test.sh`가 종료 코드 0으로 끝나고 출력에 `PASS (14)` 줄이 있다
  - [ ] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고 출력에 `PASS (17)` 줄이 있다
  - [ ] (14)의 세 경우에서 예고한 폴더 목록과 지운 폴더 목록이 같다. 끊어진 링크가 있는 두 경우는 폴더와 링크가 남고, 비는 폴더는 예고되고 지워진다(G6)
  - [ ] (17)의 네 경우에서 예고한 최상위 폴더 목록과 지운 목록이 같다. 매니페스트에 없는 끊어진 링크가 든 폴더와 링크인 `.codex`는 남고, 나머지 두 경우의 `.claude`는 예고되고 지워진다(G6)
  - [ ] `bash scripts/deploy-harness.test.sh`와 `bash scripts/verify-deploy-parity.sh`가 각각 종료 코드 0으로 끝난다. 뒤의 명령은 rsync가 있는 macOS에서 실행하고, 요약 표의 S1~S5 `parity` 열이 모두 `PASS`다
- **Commit**: `fix(script): dry-run의 빈 폴더 삭제 예고를 실제 결과와 맞춘다`
  ```
  배포는 끊어진 링크를 남는 항목으로 센다.
  배포 해제는 끊어진 링크가 남는 최상위 폴더와 링크인 최상위 폴더를 예고하지 않는다.
  ```
