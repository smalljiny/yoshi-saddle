// story-check.e2e.test.js — 일곱 서브커맨드를 실제 CLI 프로세스와 실제 git 저장소에서 한 Story 흐름으로 잇는 통합 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  makeRepo, removeRepo, write, readJson, exists, writePlan, report, writeReport, git,
  TOPIC_DIR, PLAN_PATH, REPORTS_DIR,
} from './story-check-fixture.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'story-check.js')
const STORY = 'S2'
const SPACED = 'src/a b.js'
const RETEST_CMD = 'node -e "process.stdout.write(\'pass 1 fail 0\')"'
const COMMIT_SUBJECT = 'feat(demo): story 2'

// CLI를 별도 프로세스로 실행한다. 반환: { code, out(stdout JSON) }
function cli(root, sub, { plan = false, stdin } = {}) {
  const argv = [SCRIPT, sub, `--story=${STORY}`, `--topic-dir=${TOPIC_DIR}`, ...(plan ? [`--plan=${PLAN_PATH}`] : [])]
  const r = spawnSync(process.execPath, argv, { cwd: root, input: stdin ?? '', encoding: 'utf8' })
  const lines = r.stdout.split('\n')
  assert.ok(lines.length === 2 && lines[1] === '', `stdout must be one JSON line: ${r.stdout} ${r.stderr}`)
  return { code: r.status, out: JSON.parse(lines[0]) }
}

const okStep = (root, sub, opts) => {
  const { code, out } = cli(root, sub, opts)
  assert.equal(code, 0, `${sub} exit`)
  assert.equal(out.ok, true, `${sub}: ${JSON.stringify(out.problems ?? out.error)}`)
  return out
}

const codes = out => (out.problems ?? []).map(p => p.code)
const head = root => git(root, 'rev-parse', 'HEAD').trim()
const rec = kind => `${REPORTS_DIR}/${STORY}.${kind}.json`

// 보고서 testRuns 명령을 저장소 루트에서 셸로 실행해 결과 배열을 만든다
function rerun(root, testRuns) {
  return testRuns.map(({ command }) => {
    const r = spawnSync(command, { cwd: root, shell: true, encoding: 'utf8' })
    const last = r.stdout.trim().split('\n').pop() ?? ''
    return { command, exitCode: r.status ?? 128, summary: last }
  })
}

// snapshot → 구현(변경) → 보고서 → verify 까지. 반환: attempt
function implement(root, { result = 'complete', failureReason = null } = {}) {
  const { attempt } = okStep(root, 'snapshot')
  write(root, SPACED, 'export const a = 1\n')
  write(root, 'src/old.js', 'export const old = 2\n')
  const done = result === 'complete'
  writeReport(root, STORY, report(STORY, attempt, {
    result,
    failureReason,
    tasks: [{ id: 'T2.1', done, evidence: 'implemented' }],
    changedFiles: [SPACED, 'src/old.js'],
    testRuns: [{ command: RETEST_CMD, exitCode: 0, summary: 'pass 1 fail 0' }],
  }))
  return attempt
}

// finalize 이후 커밋까지: (재시험) → record-criteria → precommit → git commit → postcommit
function completeAndCommit(root, final) {
  if (final.retestNeeded) {
    const runs = rerun(root, readJson(root, `${REPORTS_DIR}/${STORY}.json`).testRuns)
    okStep(root, 'record-retest', { stdin: JSON.stringify(runs) })
  }
  okStep(root, 'record-criteria', {
    plan: true, stdin: JSON.stringify([{ text: 'criterion one', pass: true, evidence: 'checked' }]),
  })
  const pre = okStep(root, 'precommit')
  git(root, '--literal-pathspecs', 'commit', '-qm', COMMIT_SUBJECT, '--', ...pre.finalFiles)
  return okStep(root, 'postcommit')
}

describe('story-check end to end', () => {
  let root

  beforeEach(() => {
    root = makeRepo()
    writePlan(root, [{ n: 2, type: 'infra', tasks: ['T2.1'], commit: COMMIT_SUBJECT }])
  })

  afterEach(() => removeRepo(root))

  test('scenario A: review change triggers retest, literal-path commit passes postcommit', () => {
    implement(root)
    okStep(root, 'verify', { plan: true })
    write(root, SPACED, 'export const a = 2 // review fix\n')

    const final = okStep(root, 'finalize')
    assert.equal(final.retestNeeded, true)
    assert.deepEqual([...final.finalFiles].sort(), [SPACED, 'src/old.js'].sort())

    const before = head(root)
    const post = completeAndCommit(root, final)
    assert.equal(post.sha, head(root))
    assert.notEqual(post.sha, before)
    assert.equal(git(root, 'rev-parse', 'HEAD^').trim(), before)
    assert.deepEqual(git(root, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean).sort(),
      [SPACED, 'src/old.js'].sort())

    const recorded = readJson(root, rec('final'))
    assert.equal(recorded.retestRuns.length, 1)
    assert.equal(recorded.retestRuns[0].command, RETEST_CMD)
    assert.equal(recorded.retestRuns[0].exitCode, 0)
    assert.equal(recorded.criteria.length, 1)
  })

  test('scenario B: no review change skips retest and leaves retestRuns empty', () => {
    implement(root)
    okStep(root, 'verify', { plan: true })

    const final = okStep(root, 'finalize')
    assert.equal(final.retestNeeded, false)

    const post = completeAndCommit(root, final)
    assert.equal(post.sha, head(root))
    assert.deepEqual(readJson(root, rec('final')).retestRuns, [])
  })

  test('scenario C: stop right after commit keeps a recovery candidate until HEAD moves', () => {
    const attempt = implement(root)
    okStep(root, 'verify', { plan: true })
    completeAndCommit(root, okStep(root, 'finalize'))

    const files = [rec('precommit'), rec('baseline'), `${REPORTS_DIR}/${STORY}.json`, rec('verified'), rec('final')]
    for (const f of files) assert.equal(readJson(root, f).attempt, attempt, f)
    assert.equal(git(root, 'log', '-1', '--format=%s', 'HEAD').trim(), COMMIT_SUBJECT)
    okStep(root, 'postcommit')

    write(root, 'src/keep.js', 'export const keep = 2\n')
    git(root, 'commit', '-qam', 'chore: unrelated')
    const { code, out } = cli(root, 'postcommit')
    assert.equal(code, 0)
    assert.equal(out.ok, false)
    assert.ok(codes(out).length > 0 && codes(out).every(c => c === 'commit-mismatch'))
  })

  test('scenario D: rerunning the same Story rotates earlier records and needs a new report', () => {
    const first = implement(root)
    okStep(root, 'verify', { plan: true })
    okStep(root, 'finalize')

    const { attempt: second } = okStep(root, 'snapshot')
    assert.notEqual(second, first)
    const rotated = readdirSync(join(root, REPORTS_DIR, 'attempts'))
    assert.equal(rotated.length, 1)
    const moved = readdirSync(join(root, REPORTS_DIR, 'attempts', rotated[0]))
    assert.deepEqual(moved.sort(),
      [`${STORY}.baseline.json`, `${STORY}.final.json`, `${STORY}.json`, `${STORY}.verified.json`].sort())
    assert.equal(readJson(root, rec('baseline')).attempt, second)
    assert.equal(exists(root, `${REPORTS_DIR}/${STORY}.json`), false)

    const { code, out } = cli(root, 'verify', { plan: true })
    assert.equal(code, 0)
    assert.equal(out.ok, false)
    // 이전 시도의 변경은 새 기준선에 들어가므로 no-change도 함께 나온다
    assert.ok(codes(out).includes('report-missing'))
  })

  test('scenario E: a failed report stops before any commit', () => {
    const before = head(root)
    implement(root, { result: 'failed', failureReason: 'GREEN not reached' })

    const { code, out } = cli(root, 'verify', { plan: true })
    assert.equal(code, 0)
    assert.equal(out.ok, false)
    const failure = out.problems.find(p => p.code === 'reported-failure')
    assert.ok(failure)
    assert.match(failure.detail, /GREEN not reached/)
    assert.equal(head(root), before)
    assert.equal(exists(root, rec('precommit')), false)
  })
})
