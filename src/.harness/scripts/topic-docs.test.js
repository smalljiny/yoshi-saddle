// topic-docs.js 테스트 — commit(c1–c33), check(k1–k6), retire(x1–x13)
// 각 테스트는 OS 임시 디렉토리에 bare 원격과 hub를 새로 만들고 끝나면 지운다.
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  TOPIC, TRACKED_DIR, SPEC, DECISIONS, PLAN,
  makeHub, removeHub, write, git, gitStatus, run, readContext, writeContext, defaultContext,
  pushFromOtherClone, rejectPushes, repoState,
  commitCount, headSha, remoteMain, changedPaths, codes,
} from './topic-docs-fixture.js'

const MSG = 'docs(topic): confirm demo spec\n'
const RETIRE_MSG = 'docs(topic): retire demo\n'
const RETIRE_ARGS = ['retire', `--topic=${TOPIC}`]
const commitArgs = kind => ['commit', `--topic=${TOPIC}`, `--kind=${kind}`]

let fx
beforeEach(() => {
  fx = makeHub()
})
afterEach(() => {
  removeHub(fx)
})

function writeSpecDocs({ decisions = true } = {}) {
  write(fx.hub, SPEC, '# spec\n')
  if (decisions) write(fx.hub, DECISIONS, '# decisions\n')
}

function commitAllDocs() {
  writeSpecDocs()
  write(fx.hub, PLAN, '# plan\n')
  git(fx.hub, 'add', TRACKED_DIR)
  git(fx.hub, 'commit', '-qm', 'docs')
}

function pushAllDocs() {
  commitAllDocs()
  git(fx.hub, 'push', '-q', 'origin', 'main')
}

// 무관한 스테이징·수정을 만든다. 반환: 그 상태가 그대로인지 확인하는 함수
function makeUnrelatedEdits() {
  write(fx.hub, 'src/staged.js', 'export const s = 1\n')
  git(fx.hub, 'add', 'src/staged.js')
  write(fx.hub, 'README.md', '# changed\n')
  const staged = git(fx.hub, 'diff', '--cached')
  const unstaged = git(fx.hub, 'diff')
  return () => {
    assert.equal(git(fx.hub, 'diff', '--cached'), staged)
    assert.equal(git(fx.hub, 'diff'), unstaged)
  }
}

const PRE_COMMIT = '.git/hooks/pre-commit'
function failCommits() {
  write(fx.hub, PRE_COMMIT, '#!/bin/sh\nexit 1\n')
  chmodSync(join(fx.hub, PRE_COMMIT), 0o755)
}

// 종료 코드 0이고 커밋 없이 problems로 끝났으며 저장소 상태가 before와 같은지
function assertStopped(r, before, problems) {
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(r.json, {
    ok: problems.length === 0, committed: null, pushed: false, fastForwarded: 0, problems,
  })
  assert.deepEqual(repoState(fx.hub), before)
}

// 원격이 토픽 폴더에서 바꾸는 파일과 방법
const REMOTE_TOPIC_CHANGES = [
  { name: 'adds', path: `${TRACKED_DIR}/extra.md`, opts: {} },
  { name: 'modifies', path: SPEC, opts: {} },
  { name: 'deletes', path: DECISIONS, opts: { remove: true } },
]

function setContext(mutate) {
  const ctx = defaultContext()
  mutate(ctx)
  writeContext(fx.hub, ctx)
}

describe('topic-docs commit', () => {
  it('c1: commits untracked spec.md and spec-decisions.md in one commit and pushes', () => {
    writeSpecDocs()
    const before = commitCount(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.pushed, true)
    assert.equal(r.json.committed, headSha(fx.hub))
    assert.deepEqual(r.json.problems, [])
    assert.equal(commitCount(fx.hub), before + 1)
    assert.deepEqual(changedPaths(fx.hub, 'HEAD'), [DECISIONS, SPEC].sort())
    assert.equal(remoteMain(fx), headSha(fx.hub))
    assert.equal(git(fx.hub, 'log', '-1', '--format=%B').trim(), MSG.trim())
  })

  it('c2: leaves other staged and modified hub state out of the commit and unchanged', () => {
    writeSpecDocs()
    write(fx.hub, 'src/staged.js', 'export const s = 1\n')
    git(fx.hub, 'add', 'src/staged.js')
    write(fx.hub, 'README.md', '# changed\n')
    const stagedBefore = git(fx.hub, 'diff', '--cached')
    const unstagedBefore = git(fx.hub, 'diff')
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.deepEqual(changedPaths(fx.hub, r.json.committed), [DECISIONS, SPEC].sort())
    assert.equal(git(fx.hub, 'diff', '--cached'), stagedBefore)
    assert.equal(git(fx.hub, 'diff'), unstagedBefore)
  })

  it('c3: does nothing when the docs are already committed and pushed', () => {
    writeSpecDocs()
    assert.equal(run(fx.hub, commitArgs('spec'), { input: MSG }).json.ok, true)
    const before = commitCount(fx.hub)
    const r = run(fx.hub, commitArgs('spec'))
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json, { ok: true, committed: null, pushed: false, fastForwarded: 0, problems: [] })
    assert.equal(commitCount(fx.hub), before)
  })

  it('c4: pushes without a new commit when an earlier run committed but the push failed', () => {
    writeSpecDocs()
    rejectPushes(fx, true)
    const first = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(first.status, 0, first.stderr)
    assert.equal(first.json.ok, false)
    assert.equal(first.json.pushed, false)
    assert.ok(first.json.committed)
    assert.deepEqual(codes(first.json), ['push-rejected'])
    rejectPushes(fx, false)
    const before = commitCount(fx.hub)
    const r = run(fx.hub, commitArgs('spec'))
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json, { ok: true, committed: null, pushed: true, fastForwarded: 0, problems: [] })
    assert.equal(commitCount(fx.hub), before)
    assert.equal(remoteMain(fx), first.json.committed)
  })

  it('c5: refuses to commit when the checked-out branch is not the base branch', () => {
    git(fx.hub, 'checkout', '-q', '-b', 'feature/x')
    writeSpecDocs()
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(codes(r.json), ['branch-mismatch'])
    assert.equal(headSha(fx.hub), before)
  })

  it('c6: keeps the commit when the push is rejected, and reports base-diverged on rerun after the remote moved', () => {
    writeSpecDocs()
    rejectPushes(fx, true)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.ok(r.json.committed)
    assert.equal(r.json.pushed, false)
    assert.deepEqual(codes(r.json), ['push-rejected'])
    assert.equal(headSha(fx.hub), r.json.committed)
    rejectPushes(fx, false)
    const remoteSha = pushFromOtherClone(fx)
    const again = run(fx.hub, commitArgs('spec'))
    assert.equal(again.status, 0, again.stderr)
    assert.equal(again.json.committed, null)
    assert.equal(again.json.pushed, false)
    assert.deepEqual(again.json.problems, [{ code: 'base-diverged', detail: 'ahead 1, behind 1' }])
    assert.equal(headSha(fx.hub), r.json.committed)
    assert.equal(remoteMain(fx), remoteSha)
  })

  it('c7: does not push when an unpushed local commit changes paths outside docs/topics/', () => {
    write(fx.hub, 'src/a.js', 'export const a = 1\n')
    git(fx.hub, 'add', 'src/a.js')
    git(fx.hub, 'commit', '-qm', 'unrelated')
    const remoteBefore = remoteMain(fx)
    writeSpecDocs()
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.ok(r.json.committed)
    assert.equal(r.json.pushed, false)
    assert.deepEqual(codes(r.json), ['unrelated-local-commits'])
    assert.equal(remoteMain(fx), remoteBefore)
  })

  it('c8: rejects a spec path outside docs/topics/<topic>/', () => {
    setContext(ctx => {
      ctx.topics[TOPIC].spec = 'docs/specs/demo.md'
    })
    write(fx.hub, 'docs/specs/demo.md', '# spec\n')
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(codes(r.json), ['outside-topic-dir'])
    assert.equal(headSha(fx.hub), before)
  })

  it('c9: kind=plan commits only implementation-plan.md', () => {
    writeSpecDocs()
    write(fx.hub, PLAN, '# plan\n')
    const r = run(fx.hub, commitArgs('plan'), { input: 'docs(topic): confirm demo plan\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.deepEqual(changedPaths(fx.hub, r.json.committed), [PLAN])
    assert.match(git(fx.hub, 'status', '--porcelain', '--untracked-files=all'), /spec\.md/)
  })

  it('c10: reports base-not-configured when no base branch is set', () => {
    setContext(ctx => {
      ctx.config = {}
    })
    writeSpecDocs()
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(codes(r.json), ['base-not-configured'])
    assert.equal(headSha(fx.hub), before)
  })

  it('c11: fails with exit 1 and no commit when a commit is needed but the message is empty', () => {
    writeSpecDocs()
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: '  \n' })
    assert.equal(r.status, 1)
    assert.equal(r.json.ok, false)
    assert.equal(typeof r.json.error, 'string')
    assert.equal(headSha(fx.hub), before)
    assert.equal(git(fx.hub, 'diff', '--cached', '--name-only'), '')
  })

  it('c12: commits spec.md alone when spec-decisions.md is in neither the working tree nor HEAD', () => {
    writeSpecDocs({ decisions: false })
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.deepEqual(r.json.problems, [])
    assert.deepEqual(changedPaths(fx.hub, r.json.committed), [SPEC])
  })

  it('c13: reports doc-missing when spec.md is in neither the working tree nor HEAD', () => {
    write(fx.hub, DECISIONS, '# decisions\n')
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(r.json.problems, [{ code: 'doc-missing', detail: SPEC }])
    assert.equal(headSha(fx.hub), before)
  })

  it('c14: reports doc-missing when implementation-plan.md is in neither the working tree nor HEAD', () => {
    writeSpecDocs()
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('plan'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.deepEqual(r.json.problems, [{ code: 'doc-missing', detail: PLAN }])
    assert.equal(headSha(fx.hub), before)
  })

  it('c17: reports doc-missing and makes no commit when a committed spec.md is deleted from the working tree', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    git(fx.hub, 'rm', '-q', SPEC)
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.deepEqual(r.json.problems, [{ code: 'doc-missing', detail: SPEC }])
    assert.equal(headSha(fx.hub), before)
    assert.equal(remoteMain(fx), before)
  })

  it('c15: records a spec-decisions.md removed with git rm in the commit', () => {
    writeSpecDocs()
    git(fx.hub, 'add', TRACKED_DIR)
    git(fx.hub, 'commit', '-qm', 'spec')
    git(fx.hub, 'push', '-q', 'origin', 'main')
    git(fx.hub, 'rm', '-q', DECISIONS)
    write(fx.hub, SPEC, '# spec edited\n')
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.deepEqual(changedPaths(fx.hub, r.json.committed), [DECISIONS, SPEC].sort())
    assert.equal(gitStatus(fx.hub, 'cat-file', '-e', `HEAD:${DECISIONS}`) === 0, false)
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  it('c16: includes the exit code in the error when git commit fails without stderr output', () => {
    writeSpecDocs()
    write(fx.hub, '.git/hooks/pre-commit', '#!/bin/sh\nexit 1\n')
    chmodSync(join(fx.hub, '.git/hooks/pre-commit'), 0o755)
    const before = headSha(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 1)
    assert.equal(r.json.ok, false)
    assert.match(r.json.error, /git commit failed: .*exit code 1/)
    assert.equal(headSha(fx.hub), before)
  })
})

describe('topic-docs commit with a remote that moved', () => {
  it('c18: fast-forwards, commits on top of the remote commit, and keeps unrelated edits', () => {
    writeSpecDocs()
    const assertEditsKept = makeUnrelatedEdits()
    const remoteSha = pushFromOtherClone(fx)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json, {
      ok: true, committed: headSha(fx.hub), pushed: true, fastForwarded: 1, problems: [],
    })
    assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
    assert.equal(remoteMain(fx), headSha(fx.hub))
    assert.deepEqual(changedPaths(fx.hub, 'HEAD'), [DECISIONS, SPEC].sort())
    assertEditsKept()
  })

  const assertFastForwardFailed = path => {
    const before = repoState(fx.hub)
    const stashBefore = git(fx.hub, 'stash', 'list')
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.deepEqual(codes(r.json), ['fast-forward-failed'])
    const { detail } = r.json.problems[0]
    assert.ok(detail.includes(path), detail)
    assert.equal(detail.includes('\n'), false)
    assertStopped(r, before, r.json.problems)
    assert.equal(git(fx.hub, 'stash', 'list'), stashBefore)
  }

  it('c19: reports fast-forward-failed and keeps an overlapping local edit even with merge.autostash=true', () => {
    git(fx.hub, 'config', 'merge.autostash', 'true')
    writeSpecDocs()
    write(fx.hub, 'README.md', '# local edit\n')
    pushFromOtherClone(fx, 'README.md')
    assertFastForwardFailed('README.md')
  })

  it('c20: reports fast-forward-failed and keeps an ignored file at a path the remote starts tracking', () => {
    write(fx.hub, '.git/info/exclude', 'ignored.txt\n')
    write(fx.hub, 'ignored.txt', 'mine\n')
    writeSpecDocs()
    pushFromOtherClone(fx, 'ignored.txt')
    assertFastForwardFailed('ignored.txt')
  })

  for (const edited of [true, false]) {
    it(`c21: reports base-diverged ${edited ? 'with' : 'without'} changes to commit`, () => {
      commitAllDocs()
      write(fx.hub, SPEC, '# spec second\n')
      git(fx.hub, 'commit', '-qam', 'docs second')
      pushFromOtherClone(fx)
      if (edited) write(fx.hub, SPEC, '# spec edited\n')
      const before = repoState(fx.hub)
      const r = run(fx.hub, commitArgs('spec'), { input: MSG })
      assertStopped(r, before, [{ code: 'base-diverged', detail: 'ahead 2, behind 1' }])
    })
  }

  it('c22: reports fetch-failed and makes no commit when the remote cannot be fetched', () => {
    writeSpecDocs()
    git(fx.hub, 'remote', 'set-url', 'origin', join(fx.base, 'missing.git'))
    const before = repoState(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.deepEqual(codes(r.json), ['fetch-failed'])
    assert.match(r.json.problems[0].detail, /^[^\n]*\(exit code \d+\)$/)
    assertStopped(r, before, r.json.problems)
  })

  it('c23: succeeds without moving HEAD when there is nothing to commit', () => {
    pushAllDocs()
    pushFromOtherClone(fx)
    const before = repoState(fx.hub)
    assertStopped(run(fx.hub, commitArgs('spec')), before, [])
  })

  for (const { name, path, opts } of REMOTE_TOPIC_CHANGES) {
    for (const edited of [true, false]) {
      it(`c24: reports remote-topic-changed when the remote ${name} a topic file ${edited ? 'with' : 'without'} changes to commit`, () => {
        pushAllDocs()
        pushFromOtherClone(fx, path, opts)
        if (edited) write(fx.hub, SPEC, '# spec edited\n')
        const before = repoState(fx.hub)
        const r = run(fx.hub, commitArgs('spec'), { input: MSG })
        assertStopped(r, before, [{ code: 'remote-topic-changed', detail: path }])
      })
    }
  }

  it('c25: fails with exit 1 and no fast-forward when the message is empty', () => {
    writeSpecDocs()
    pushFromOtherClone(fx)
    const before = repoState(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: '  \n' })
    assert.equal(r.status, 1)
    assert.deepEqual(Object.keys(r.json).sort(), ['error', 'ok'])
    assert.deepEqual(repoState(fx.hub), before)
  })

  it('c26: fast-forwards over a file already staged with the same content as the remote', () => {
    writeSpecDocs()
    write(fx.hub, 'other.txt', 'other\n')
    git(fx.hub, 'add', 'other.txt')
    const entry = git(fx.hub, 'ls-files', '--stage', '--', 'other.txt')
    pushFromOtherClone(fx, 'other.txt')
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.fastForwarded, 1)
    assert.equal(git(fx.hub, 'ls-files', '--stage', '--', 'other.txt'), entry)
    assert.equal(readFileSync(join(fx.hub, 'other.txt'), 'utf8'), 'other\n')
  })

  it('c27: keeps the fast-forward count when the push is rejected', () => {
    writeSpecDocs()
    pushFromOtherClone(fx)
    rejectPushes(fx, true)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(codes(r.json), ['push-rejected'])
    assert.equal(r.json.committed, headSha(fx.hub))
    assert.equal(r.json.pushed, false)
    assert.equal(r.json.fastForwarded, 1)
  })

  it('c28: reports the fast-forward count when the commit fails after it, and finishes on rerun', () => {
    writeSpecDocs()
    const remoteSha = pushFromOtherClone(fx)
    failCommits()
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 1)
    assert.equal(r.json.ok, false)
    assert.equal(typeof r.json.error, 'string')
    assert.equal(r.json.fastForwarded, 1)
    assert.equal(headSha(fx.hub), remoteSha)
    assert.equal(readFileSync(join(fx.hub, SPEC), 'utf8'), '# spec\n')
    assert.equal(readFileSync(join(fx.hub, DECISIONS), 'utf8'), '# decisions\n')
    rmSync(join(fx.hub, PRE_COMMIT))
    const again = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(again.json.ok, true)
    assert.equal(again.json.pushed, true)
    assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  for (const [key, value] of [
    ['branch.main.mergeOptions', '--squash'],
    ['branch.main.mergeOptions', '-s ours'],
    ['pull.twohead', 'ours'],
  ]) {
    it(`c29: fast-forwards even when ${key} is "${value}"`, () => {
      git(fx.hub, 'config', key, value)
      writeSpecDocs()
      const remoteSha = pushFromOtherClone(fx)
      const r = run(fx.hub, commitArgs('spec'), { input: MSG })
      assert.equal(r.status, 0, r.stderr)
      assert.deepEqual(r.json, {
        ok: true, committed: headSha(fx.hub), pushed: true, fastForwarded: 1, problems: [],
      })
      assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
      assert.equal(git(fx.hub, 'status', '--porcelain'), '')
    })
  }

  it('c30: reports fast-forward-failed and commits no docs when HEAD is not the remote commit after the merge', () => {
    writeSpecDocs()
    const remoteSha = pushFromOtherClone(fx)
    write(fx.hub, '.git/hooks/post-merge', '#!/bin/sh\ngit commit -q --allow-empty -m hook\n')
    chmodSync(join(fx.hub, '.git/hooks/post-merge'), 0o755)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.deepEqual(codes(r.json), ['fast-forward-failed'])
    assert.ok(r.json.problems[0].detail.includes(remoteSha))
    assert.match(r.json.problems[0].detail, /local branch or index may have changed/)
    assert.equal(git(fx.hub, 'ls-tree', '-r', '--name-only', 'HEAD', '--', TRACKED_DIR), '')
    assert.equal(remoteMain(fx), remoteSha)
  })

  it('c31: keeps --verify-signatures from branch mergeOptions and refuses unsigned remote commits', () => {
    git(fx.hub, 'config', 'branch.main.mergeOptions', '--squash --verify-signatures')
    writeSpecDocs()
    pushFromOtherClone(fx)
    const before = repoState(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(codes(r.json), ['fast-forward-failed'])
    assert.deepEqual(repoState(fx.hub), before)
  })

  it('c32: stops with branch-mismatch when the checkout switches during the fetch', () => {
    git(fx.hub, 'branch', 'feature/x')
    const script = join(fx.base, 'upload-pack.sh')
    write(fx.base, 'upload-pack.sh', `#!/bin/sh\ngit -C '${fx.hub}' symbolic-ref HEAD refs/heads/feature/x\nexec git upload-pack "$@"\n`)
    chmodSync(script, 0o755)
    git(fx.hub, 'config', 'remote.origin.uploadpack', script)
    writeSpecDocs()
    const remoteSha = pushFromOtherClone(fx)
    const before = repoState(fx.hub)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.deepEqual(r.json.problems, [{ code: 'branch-mismatch', detail: 'feature/x != main' }])
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(repoState(fx.hub), before)
    assert.equal(remoteMain(fx), remoteSha)
  })

  it('c33: stops with branch-mismatch and fastForwarded when the checkout switches after the fast-forward', () => {
    write(fx.hub, '.git/hooks/post-merge', '#!/bin/sh\ngit checkout -q -b feature/x\n')
    chmodSync(join(fx.hub, '.git/hooks/post-merge'), 0o755)
    writeSpecDocs()
    const remoteSha = pushFromOtherClone(fx)
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.deepEqual(codes(r.json), ['branch-mismatch'])
    assert.deepEqual([r.json.committed, r.json.pushed, r.json.fastForwarded], [null, false, 1])
    assert.equal(headSha(fx.hub), remoteSha)
    assert.equal(headSha(fx.hub, 'main'), remoteSha)
    assert.equal(remoteMain(fx), remoteSha)
  })
})

describe('topic-docs check', () => {
  it('k1: passes when all three docs are in the ref tree and match the working tree', () => {
    commitAllDocs()
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(Object.hasOwn(r.json, 'fastForwarded'), false)
    assert.deepEqual(r.json.problems, [])
  })

  it('k2: reports not-committed for an uncommitted plan', () => {
    writeSpecDocs()
    git(fx.hub, 'add', TRACKED_DIR)
    git(fx.hub, 'commit', '-qm', 'spec')
    write(fx.hub, PLAN, '# plan\n')
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.deepEqual(r.json.problems, [{ code: 'not-committed', detail: PLAN }])
  })

  it('k3: reports not-committed when a committed doc is modified in the working tree', () => {
    commitAllDocs()
    write(fx.hub, SPEC, '# spec edited\n')
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.deepEqual(r.json.problems, [{ code: 'not-committed', detail: SPEC }])
  })

  it('k4: does not require spec-decisions.md when it is in neither the working tree nor the ref', () => {
    writeSpecDocs({ decisions: false })
    write(fx.hub, PLAN, '# plan\n')
    git(fx.hub, 'add', TRACKED_DIR)
    git(fx.hub, 'commit', '-qm', 'docs')
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
  })

  it('k5: uses resolve-base without pinning when --ref is omitted', () => {
    commitAllDocs()
    git(fx.hub, 'checkout', '-q', '-b', 'feature/x')
    write(fx.hub, PLAN, '# plan only on feature\n')
    git(fx.hub, 'commit', '-qam', 'feature plan')
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.ref, 'main')
    assert.deepEqual(r.json.problems, [{ code: 'not-committed', detail: PLAN }])
    assert.equal(Object.hasOwn(readContext(fx.hub).topics[TOPIC], 'baseBranch'), false)
  })

  it('k6: compares raw content even when a textconv driver hides the change', () => {
    commitAllDocs()
    git(fx.hub, 'config', 'diff.same.textconv', 'sh -c "echo same"')
    write(fx.hub, '.git/info/attributes', '*.md diff=same\n')
    write(fx.hub, SPEC, '# spec edited\n')
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.deepEqual(r.json.problems, [{ code: 'not-committed', detail: SPEC }])
  })
})

describe('topic-docs retire', () => {
  it('x1: removes the tracked topic folder in one commit and pushes it', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    const before = commitCount(fx.hub)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.pushed, true)
    assert.equal(r.json.committed, headSha(fx.hub))
    assert.equal(commitCount(fx.hub), before + 1)
    assert.deepEqual(changedPaths(fx.hub, 'HEAD'), [DECISIONS, PLAN, SPEC].sort())
    assert.equal(git(fx.hub, 'ls-files', '--', TRACKED_DIR), '')
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  it('x2: reports committed:null when the tracked folder is already gone', () => {
    const before = commitCount(fx.hub)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.equal(commitCount(fx.hub), before)
  })

  it('x3: reports untracked-left for untracked files remaining in the topic folder', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    const leftover = `${TRACKED_DIR}/notes.md`
    write(fx.hub, leftover, '# notes\n')
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, headSha(fx.hub))
    assert.equal(r.json.pushed, true)
    assert.deepEqual(r.json.problems, [{ code: 'untracked-left', detail: leftover }])
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  it('x4: reports uncommitted-changes and makes no commit when a tracked file in the folder has local edits', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    write(fx.hub, SPEC, '# spec edited\n')
    const before = headSha(fx.hub)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.equal(r.json.pushed, false)
    assert.equal(r.json.fastForwarded, 0)
    assert.deepEqual(r.json.problems, [{ code: 'uncommitted-changes', detail: SPEC }])
    assert.equal(headSha(fx.hub), before)
    assert.equal(git(fx.hub, 'show', `HEAD:${SPEC}`), '# spec\n')
  })

  it('x5: resumes a retire whose deletion is only staged (an earlier commit failed)', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    git(fx.hub, 'rm', '-r', '-q', TRACKED_DIR)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.committed, headSha(fx.hub))
    assert.equal(r.json.pushed, true)
    assert.equal(git(fx.hub, 'ls-files', '--', TRACKED_DIR), '')
  })

  it('x6: reports uncommitted-changes when a staged edit is reverted in the working tree', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    write(fx.hub, SPEC, '# spec staged\n')
    git(fx.hub, 'add', SPEC)
    write(fx.hub, SPEC, '# spec\n')
    const before = headSha(fx.hub)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.deepEqual(r.json.problems, [{ code: 'uncommitted-changes', detail: SPEC }])
    assert.equal(headSha(fx.hub), before)
  })

  it('x7: reports uncommitted-changes and keeps the staged edit when the file is then deleted from the working tree', () => {
    commitAllDocs()
    git(fx.hub, 'push', '-q', 'origin', 'main')
    write(fx.hub, SPEC, '# spec staged\n')
    git(fx.hub, 'add', SPEC)
    rmSync(join(fx.hub, SPEC))
    const before = headSha(fx.hub)
    const r = run(fx.hub, ['retire', `--topic=${TOPIC}`], { input: 'docs(topic): retire demo\n' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.equal(r.json.committed, null)
    assert.deepEqual(r.json.problems, [{ code: 'uncommitted-changes', detail: SPEC }])
    assert.equal(headSha(fx.hub), before)
    assert.equal(remoteMain(fx), before)
  })
})

describe('topic-docs retire with a remote that moved', () => {
  it('x8: fast-forwards two commits, retires on top of them, and keeps unrelated edits', () => {
    pushAllDocs()
    const assertEditsKept = makeUnrelatedEdits()
    pushFromOtherClone(fx, 'other-1.txt')
    const remoteSha = pushFromOtherClone(fx, 'other-2.txt')
    const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json, {
      ok: true, committed: headSha(fx.hub), pushed: true, fastForwarded: 2, problems: [],
    })
    assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
    assert.equal(remoteMain(fx), headSha(fx.hub))
    assert.deepEqual(changedPaths(fx.hub, 'HEAD'), [DECISIONS, PLAN, SPEC].sort())
    assertEditsKept()
  })

  it('x9: resumes a retire whose deletion is only staged after a fast-forward', () => {
    pushAllDocs()
    git(fx.hub, 'rm', '-r', '-q', TRACKED_DIR)
    const remoteSha = pushFromOtherClone(fx)
    const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
    assert.equal(r.json.pushed, true)
    assert.equal(r.json.fastForwarded, 1)
    assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
    assert.equal(git(fx.hub, 'ls-files', '--', TRACKED_DIR), '')
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  for (const { name, path, opts } of REMOTE_TOPIC_CHANGES) {
    it(`x10: reports remote-topic-changed and deletes nothing when the remote ${name} a topic file`, () => {
      pushAllDocs()
      pushFromOtherClone(fx, path, opts)
      const before = repoState(fx.hub)
      const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
      assertStopped(r, before, [{ code: 'remote-topic-changed', detail: path }])
    })
  }

  for (const leftover of [null, `${TRACKED_DIR}/notes.md`]) {
    it(`x11: does not fast-forward when the folder is already gone ${leftover ? 'but has an untracked file' : 'and empty'}`, () => {
      if (leftover) write(fx.hub, leftover, '# notes\n')
      pushFromOtherClone(fx)
      const before = repoState(fx.hub)
      const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
      assertStopped(r, before, leftover ? [{ code: 'untracked-left', detail: leftover }] : [])
    })
  }

  it('x12: reports only untracked-left with the fast-forward count after a pushed retire', () => {
    pushAllDocs()
    const leftover = `${TRACKED_DIR}/notes.md`
    write(fx.hub, leftover, '# notes\n')
    pushFromOtherClone(fx)
    const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json, {
      ok: false, committed: headSha(fx.hub), pushed: true, fastForwarded: 1,
      problems: [{ code: 'untracked-left', detail: leftover }],
    })
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })

  it('x13: reports the fast-forward count when the retire commit fails after it, and finishes on rerun', () => {
    pushAllDocs()
    const remoteSha = pushFromOtherClone(fx)
    failCommits()
    const r = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
    assert.equal(r.status, 1)
    assert.equal(r.json.ok, false)
    assert.equal(typeof r.json.error, 'string')
    assert.equal(r.json.fastForwarded, 1)
    assert.equal(headSha(fx.hub), remoteSha)
    rmSync(join(fx.hub, PRE_COMMIT))
    const again = run(fx.hub, RETIRE_ARGS, { input: RETIRE_MSG })
    assert.equal(again.json.ok, true)
    assert.equal(again.json.pushed, true)
    assert.equal(headSha(fx.hub, 'HEAD^'), remoteSha)
    assert.equal(git(fx.hub, 'ls-files', '--', TRACKED_DIR), '')
    assert.equal(remoteMain(fx), headSha(fx.hub))
  })
})
