// topic-docs.js 테스트 — commit(c1–c17), check(k1–k6), retire(x1–x7)
// 각 테스트는 OS 임시 디렉토리에 bare 원격과 hub를 새로 만들고 끝나면 지운다.
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  TOPIC, TRACKED_DIR, SPEC, DECISIONS, PLAN,
  makeHub, removeHub, write, git, gitStatus, run, readContext, writeContext, defaultContext,
  pushFromOtherClone, rejectPushes, commitCount, headSha, remoteMain, changedPaths, codes,
} from './topic-docs-fixture.js'

const MSG = 'docs(topic): confirm demo spec\n'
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
    assert.deepEqual(r.json, { ok: true, committed: null, pushed: false, problems: [] })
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
    assert.deepEqual(r.json, { ok: true, committed: null, pushed: true, problems: [] })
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
    assert.deepEqual(codes(r.json), ['branch-mismatch'])
    assert.equal(headSha(fx.hub), before)
  })

  it('c6: reports push-rejected without rebasing when the remote is ahead, and again on rerun', () => {
    const remoteSha = pushFromOtherClone(fx)
    writeSpecDocs()
    const r = run(fx.hub, commitArgs('spec'), { input: MSG })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, false)
    assert.ok(r.json.committed)
    assert.equal(r.json.pushed, false)
    assert.deepEqual(codes(r.json), ['push-rejected'])
    assert.equal(headSha(fx.hub), r.json.committed)
    assert.notEqual(gitStatus(fx.hub, 'merge-base', '--is-ancestor', remoteSha, 'HEAD'), 0)
    assert.equal(remoteMain(fx), remoteSha)
    const again = run(fx.hub, commitArgs('spec'))
    assert.equal(again.status, 0, again.stderr)
    assert.equal(again.json.committed, null)
    assert.equal(again.json.pushed, false)
    assert.deepEqual(codes(again.json), ['push-rejected'])
    assert.equal(headSha(fx.hub), r.json.committed)
    assert.notEqual(gitStatus(fx.hub, 'merge-base', '--is-ancestor', remoteSha, 'HEAD'), 0)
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

describe('topic-docs check', () => {
  it('k1: passes when all three docs are in the ref tree and match the working tree', () => {
    commitAllDocs()
    const r = run(fx.hub, ['check', `--topic=${TOPIC}`, '--ref=main'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.json.ok, true)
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
