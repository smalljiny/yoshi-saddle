## SPEC_NOT_CONFIRMED

```text
worktree 작업은 스펙 확정 이후에 시작합니다.
현재 상태: {phase}:{status}
먼저 /flow-spec 으로 스펙을 확정하세요.
```

## SAME_SURFACE

```text
대상 surface 가 현재 세션과 같습니다. 다른 surface 를 지정하거나 --surface 를 생략하세요.
```

## READY

```text
worktree 준비 완료: {wt}
  브랜치: feature/{topic} (base {branch})
  세션 기동: {target}

이 토픽의 /flow-impl·/flow-review 등은 그 worktree 세션에서만 실행하세요.
main hub 에서 실행하면 dev-context 격리가 깨집니다.

완료 후: /flow-worktree teardown {topic}
```

## TARGET_WORKSPACE_IN_GROUP

```text
{workspace} ({group} 그룹 [{group_ref}] 의 새 workspace)
```

## TARGET_WORKSPACE_UNGROUPED

```text
{workspace} (새 workspace — 호출 workspace 가 그룹에 속하지 않음)
```

## TEARDOWN_WORKSPACE_HINT

```text
teardown 때 세션 workspace 도 닫으려면: /flow-worktree teardown {topic} --workspace {workspace}
```

## READY_MANUAL

```text
worktree 준비 완료: {wt}
cmux 를 쓸 수 없어 세션은 수동으로 여세요. 대상 터미널에서:
  cd {wt} && claude
```

## WT_MISSING

```text
worktree 가 없습니다: {wt} (이미 제거됐거나 토픽 이름이 틀림)
```

## NOT_DONE_YET

```text
토픽이 아직 아카이브되지 않아 worktree 를 제거하지 않았습니다:
  (a) done 아카이브가 없거나 비어 있음, 또는
  (b) done 아카이브가 있어도 worktree 의 backlog·active 에 파일이 남아 있음.
worktree 를 제거하면 이 산출물이 유실됩니다.
worktree 세션에서 /flow-pr → /flow-done 을 먼저 완료하거나,
버리려면 --discard-unarchived 를 붙이세요.
```

## NOT_MERGED_WARN

```text
경고: feature/{topic} 가 {base} 에 아직 머지되지 않았습니다.
worktree 는 제거하지만 브랜치는 보존합니다(docs/specs·코드가 브랜치에만 있음).
PR 머지 후 git branch -d feature/{topic} 로 별도 삭제하세요.
```

## TEARDOWN_DONE

```text
teardown 완료: {topic}
  문서 sync-back: docs/_local/done/{topic}/ → main {sync_state}
  미아카이브 파일 폐기: {discard_state}
  원본: docs/_local/{backlog,active}/{topic} {originals}
  docs/specs·코드: PR 머지 경로로 이관 (브랜치 머지 상태: {merge_state})
  worktree 제거: {wt}
  세션: {session_state}
  브랜치 feature/{topic}: {branch_state}
  main dev-context: 토픽 제거 {context_state}
```

## SESSION_CLOSED

```text
{session} 닫음
```

## SESSION_ALREADY_CLOSED

```text
{session} 이미 닫힘
```

## SESSION_NOT_SPECIFIED

```text
지정 없음(--workspace·--surface 없음)
```

## SESSION_NOT_CLOSED

```text
{session} 닫지 못함({reason})
```

## CLOSE_REASON_INVALID_REF

```text
ref 가 workspace:<N> 또는 surface:<N> 형식이 아님
```

## CLOSE_REASON_CALLER

```text
이 teardown 을 실행하는 세션임
```

## CLOSE_REASON_CLAUDE_BUSY

```text
Claude Code 가 작업 중이거나 입력을 기다리는 중
```

## CLOSE_REASON_BLOCKED

```text
닫기 명령 뒤에도 남아 있음 — 실행 중인 프로세스가 닫기를 거부함
```

## CLOSE_REASON_LAST_SURFACE

```text
{workspace} 의 유일한 surface 임 — 대신 --workspace {workspace} 를 쓰세요
```

## CLOSE_REASON_UNDECIDABLE

```text
cmux 상태를 읽지 못함({detail})
```

## SESSION_CLOSE_STOPPED

```text
worktree 가 사용 중이고 세션 {session} 을 닫지 못했습니다: {reason}
teardown 을 멈췄습니다. worktree 는 제거하지 않았습니다.
```

## RERUN_STILL_IN_USE

```text
세션을 닫거나 이미 닫힌 것을 확인한 뒤에도 worktree 가 사용 중입니다. 더 닫거나 다시 실행하지 않고 teardown 을 멈췄습니다.
아직 worktree 를 사용하는 프로세스:
```

## RECHECK_UNDECIDABLE

```text
제거 직전에 worktree 를 사용하는 프로세스가 없는지 확인하지 못했습니다: {reason}
세션은 닫지 않았습니다. 원인을 해결한 뒤 같은 teardown 을 다시 실행하세요.
```

## RERUN_RECHECK_UNDECIDABLE

```text
세션: {session_state}
재실행에서 제거 직전에 worktree 를 사용하는 프로세스가 없는지 확인하지 못했습니다: {reason}
다른 세션은 닫지 않았습니다. 원인을 해결한 뒤 같은 teardown 을 다시 실행하세요.
```

## IN_USE_NO_SESSION

```text
worktree 가 사용 중입니다. --workspace·--surface 로 지정한 세션이 없어 어떤 세션도 닫지 않았습니다.
worktree 를 사용하는 프로세스:
```

## TTY_MATCH

```text
  pid {pid} ({command}): workspace {workspace} "{name}", surface {surface}
```

## TTY_OUTSIDE

```text
  pid {pid} ({command}): cmux 밖
```

## TTY_PROCESS

```text
  pid {pid} ({command})
```

## TTY_RERUN_HINT

```text
제거 전에 그 세션을 닫으려면: /flow-worktree teardown {topic} --workspace {workspace}{options}
```

## TTY_CALLER_WORKSPACE

```text
{workspace} 는 이 teardown 을 실행하는 workspace 라 --workspace 재실행을 안내하지 않습니다. 그 프로세스를 끝내거나 worktree 밖으로 옮긴 뒤 같은 teardown 을 다시 실행하거나, 다른 세션에서 teardown 을 실행하세요.
```

## CHANGE_NONE

```text
main·worktree 변경 없음.
```

## CHANGE_UNCONFIRMED

```text
변경을 확인하지 못했습니다: 결과 줄을 읽을 수 없는 실행이 main 이나 worktree 를 바꿨을 수 있습니다. 위 스크립트 출력(있으면)과 main 의 docs/_local 에서 변경 내용을 확인하세요.
```

## CHANGE_PARTIAL

```text
지금까지의 변경: 문서 sync-back {sync_state}, 원본 {originals}.
worktree 는 남아 있습니다. 같은 teardown 을 다시 실행하면 이어서 제거합니다.
```

## ORIGINALS_PURGED

```text
폐기됨
```

## ORIGINALS_KEPT

```text
보존됨(--keep-original)
```

## SYNC_DONE

```text
완료
```

## SYNC_SKIPPED

```text
건너뜀(done 아카이브에 파일 없음)
```

## ORIGINALS_ABSENT

```text
폐기할 원본 없음(main 에 원본 없음)
```

## ORIGINALS_UNTOUCHED

```text
손대지 않음(sync-back 안 함)
```

## DISCARD_NONE

```text
없음
```

## DISCARD_COUNT

```text
{count}개 폐기됨(--discard-unarchived)
```

## MERGE_MERGED

```text
머지됨
```

## MERGE_NOT_MERGED

```text
미머지
```

## BRANCH_DELETED

```text
삭제됨
```

## BRANCH_KEPT

```text
보존됨
```

## CONTEXT_REMOVED

```text
됨
```

## CONTEXT_NOT_APPLICABLE

```text
해당 없음
```

## BASE_NOT_CONFIGURED

```text
기준 브랜치가 설정되지 않았습니다. /flow-setup git으로 config.git.baseBranch를 설정한 뒤 다시 실행하세요.
```
