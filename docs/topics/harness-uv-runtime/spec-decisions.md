# Spec Decisions

- Spec: docs/topics/harness-uv-runtime/spec.md
- Initial spec lines: 152

## Round 1 — spec-review-261222184701.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R1-1 | 시작하지 못하는 인터프리터의 감지 방법과 환경 실패·스크립트 실패의 구분을 정한다 | accepted | 3.2 준비 상태, 3.4 `run.sh` |
| R1-2 | 복구 예외가 확인할 JSON 필드와 직렬화 차이·잘못된 입력의 처리 기준을 정한다 | accepted | 3.4 `run.sh` 복구 명령 검사 |
| R1-3 | 훅이 입력을 소비하고 실패해도 원래 입력으로 복구 예외를 판정하는 입출력 계약을 정한다 | accepted | 3.4 `run.sh`, 3.6 검증 |
| R1-4 | 하위 폴더에서도 실행되는 복구 명령과 작업 폴더의 계약을 정한다 | accepted | 3.3 `setup.sh`, 3.4 `run.sh` |

## Round 2 — spec-review-261222184903.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R2-1 | 스크립트 자체의 exit 78과 환경 실패의 exit 78을 구분하는 수단과 검증을 정한다 | accepted | 3.4 `run.sh` 종료 코드, 3.6 검증 |
| R2-2 | 설치 기록을 실제 설치에 쓴 환경 정의에 연결하고, 정의 변경·설치 겹침 때의 기록 조건과 재시도를 정한다 | accepted | 3.3 `setup.sh`, 3.6 검증 |
| R2-3 | 배포 해제가 매니페스트 밖의 `.venv`를 지우는 조건, 링크 처리, 실패 뒤 재시도와 삭제 순서를 정한다 | accepted | 3.5 배포 해제, 3.6 검증 |

## Round 3 — spec-review-261222185111.md

- Early warning: none

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R3-1 | 설치 중 "준비 안 됨"이 적용되는 시점과, 판정을 통과한 실행이 설치와 겹친 경우의 처리를 정한다 | accepted | 3.2 준비 상태, 3.3 `setup.sh`, 3.4 종료 코드 |
| R3-2 | 설치 기록이 uv에 실제로 제공된 정의를 나타내도록 배포의 정의 교체와 설치 사이의 계약을 정한다 | accepted | 3.3 `setup.sh` 설치 과정(정의 사본으로 설치), 3.6 검증 |
| R3-3 | uv 설정 파일과 환경 변수의 적용 범위, 하네스 옵션의 우선순위와 충돌 검증을 정한다 | accepted | 3.3 `setup.sh` uv 설정의 범위, 3.6 검증 |

## Round 4 — spec-review-261222190916.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R4-1 | 신·구 정의가 섞인 사본을 설치가 받아들이지 않도록 완결된 정의의 기준을 정하고, 혼합 상태가 남은 경우를 검증에 넣는다 | accepted | 3.1 파일(체크섬), 3.2 준비 상태, 3.3 `setup.sh`, 3.6 검증 |
| R4-2 | Python은 시작되지만 하네스 가상환경을 인식하지 못하는 경우의 판정과 일반·보호 모드의 처리를 정한다 | accepted | 3.2 준비 상태, 3.3 `setup.sh`, 3.4 종료 코드, 3.6 검증 |

## Round 5 — spec-review-261222200923.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R5-1 | 체크섬 불일치·누락이 `run.sh`와 `setup.sh`의 준비 판정에 똑같이 반영되게 하고, 체크섬만 교체된 경우를 검증에 넣는다 | accepted | 3.2 준비 상태, 3.3 `setup.sh`, 3.6 검증 |
| R5-2 | 실행 후 재판정에서 준비 상태와 시험 실행의 조합과 우선순위를 종료 코드 표와 일치시킨다 | accepted | 3.2 준비 상태, 3.4 종료 코드, 3.6 검증 |
| R5-3 | `lockf`가 없는 Linux에서 설치를 진행하는지 설치 절차와 결정 표에서 일치시킨다 | accepted | 3.3 `setup.sh` 잠금, 4 지원 플랫폼 |

## Round 6 — spec-review-261222204904.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R6-1 | 같은 대상의 설치와 배포 해제가 겹칠 때의 순서와 종료 조건을 정하고 검증에 넣는다 | accepted | 3.3 `setup.sh` 잠금, 3.5 배포 해제, 3.6 검증 |

## Round 7 — spec-review-261222205217.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R7-1 | 첫 배포 전부터 대상에 있던 `.venv`의 소유권과 처리 기준, 중단된 첫 설치와의 구분, 실패 뒤 복구와 배포 해제의 결과를 정한다 | accepted | 3.5 소유권·배포·worktree, 3.6 검증, 4 Decisions |

## Round 8 — spec-review-261222205339.md

- Early warning: count -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R8-1 | 소유권 충돌 때 자기 동기화와 worktree 준비가 어디까지 진행하는지 일치시키고, 원본 저장소 경로의 검증을 넣는다 | accepted | 3.5 소유권·worktree, 3.6 검증, 4 Decisions |

## Round 9 — spec-review-261222205843.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R9-1 | 첫 설치가 `.venv/.gitignore`를 쓰기 전에 끊겨도 생성 파일이 git에 나타나지 않게 하고 세 경로에서 검증한다 | accepted | 3.1 파일(`.gitignore`), 3.6 검증, 4 Decisions |
| R9-2 | 옛 배포본으로 되돌린 뒤 재배포·배포 해제할 때 `.venv`의 소유권과 정리 절차를 정한다 | accepted | 3.5 소유권·상태 표·옛 버전으로 되돌리기, 3.6 검증 |

## Round 10 — spec-review-261222211150.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R10-1 | 설치와 겹친 스크립트 종료의 판정을 종료 코드 표와 일치시키고, 재판정 전에 설치가 끝난 경우와 exit 2를 검증에 넣는다 | accepted | 3.3 `setup.sh` 겹침, 3.6 검증 |

## Round 11 — spec-review-261222215955.md

- Early warning: count+lines -> continue

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R11-1 | `.harness`나 `.harness/runtime`이 링크일 때 설치와 배포가 쓰기 전에 거부하도록 정한다 | accepted | 3.3 `setup.sh` 설치 과정, 3.5 배포 |
| R11-2 | 링크인 `.venv`를 남기는 상태 표와 배포 해제의 삭제·성공 조건을 일치시킨다 | accepted | 3.5 배포 해제 |
