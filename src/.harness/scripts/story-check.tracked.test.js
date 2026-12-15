// story-check.tracked.test.js — --tracked-dir(추적 토픽 폴더)를 Story 변경 판정·커밋 확인에서 빼는 동작 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  makeRepo, removeRepo, write, readJson, writePlan, report, writeReport, run, args, codes, git,
  REPORTS_DIR, PLAN_PATH, TRACKED_DIR,
} from './story-check-fixture.js'

const TRACKED = `--tracked-dir=${TRACKED_DIR}`
const PLAN = `--plan=${PLAN_PATH}`
const rec = kind => `${REPORTS_DIR}/S2.${kind}.json`

const snapshotWith = (root, extra = [TRACKED]) => run(root, args('snapshot', 'S2', extra))
const verifyWith = (root, extra = [TRACKED]) => run(root, args('verify', 'S2', [PLAN, ...extra]))
const finalizeWith = (root, extra = [TRACKED]) => run(root, args('finalize', 'S2', extra))
const precommitWith = (root, extra = [TRACKED]) => run(root, args('precommit', 'S2', extra))
const postcommitWith = (root, extra = [TRACKED]) => run(root, args('postcommit', 'S2', extra))
const recordCriteria = (root, extra = [TRACKED]) => run(root, args('record-criteria', 'S2', [PLAN, ...extra]), {
  stdin: JSON.stringify([{ text: 'criterion one', pass: true, evidence: 'e' }]),
})
const INVALID_PATH = /^--tracked-dir must be a path inside the repository: /
const NOT_TOPIC_DIR = /^--tracked-dir must be docs\/topics\/<topic>: /
const MISMATCH = /^--tracked-dir=docs\/topics\/other does not match .*S2\.(baseline|precommit)\.json \((docs\/topics\/demo|none)\)$/

// 실행 실패(종료 1)이고 오류 문구가 pattern에 맞는가
const assertFails = ({ code, out }, pattern) => {
  assert.equal(code, 1)
  assert.equal(out.ok, false)
  assert.match(out.error, pattern)
}
const commitPaths = (root, paths) => git(root, '--literal-pathspecs', 'commit', '-qm', 'feat(demo): story 2', '--', ...paths)

// 진행 표시 편집을 흉내 낸다(추적 계획 문서의 끝에 줄을 더한다)
const markProgress = (root, line) => {
  const text = readFileSync(join(root, PLAN_PATH), 'utf8')
  write(root, PLAN_PATH, `${text}${line}\n`)
}

const reportFor = (attempt, changedFiles) => report('S2', attempt, {
  tasks: [{ id: 'T2.1', done: true, evidence: 'e' }], changedFiles,
})

describe('--tracked-dir excludes the tracked topic folder', () => {
  let root
  // tdd Story 2(T2.1). 계획 문서는 앞 Story의 진행 표시처럼 커밋되지 않은 수정 상태로 기준선에 들어간다
  const plan = () => writePlan(root, [{ n: 2, type: 'tdd', tasks: ['T2.1'] }])

  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  test('t1: only the plan changes after snapshot → problems are exactly ["no-change"]', () => {
    plan()
    const { code, out } = snapshotWith(root)
    assert.equal(code, 0)
    assert.equal(readJson(root, rec('baseline')).trackedDir, TRACKED_DIR)
    markProgress(root, '- progress mark')
    writeReport(root, 'S2', reportFor(out.attempt, []))
    assert.deepEqual(codes(verifyWith(root).out), ['no-change'])
  })

  test('t2: plan and src/foo.js change, report lists src/foo.js → ok', () => {
    plan()
    const { attempt } = snapshotWith(root).out
    markProgress(root, '- progress mark')
    write(root, 'src/foo.js', 'export const foo = 1\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
    assert.deepEqual(verifyWith(root).out, { ok: true, problems: [] })
  })

  test('t3: report listing the plan path → phantom-change with the plan path', () => {
    plan()
    const { attempt } = snapshotWith(root).out
    markProgress(root, '- progress mark')
    write(root, 'src/foo.js', 'export const foo = 1\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js', PLAN_PATH]))
    assert.deepEqual(verifyWith(root).out.problems, [{ code: 'phantom-change', detail: PLAN_PATH }])
  })

  describe('precommit and postcommit', () => {
    // snapshot → src/foo.js → verify → finalize → record-criteria, 모두 --tracked-dir 포함
    const prepare = () => {
      plan()
      const { attempt } = snapshotWith(root).out
      write(root, 'src/foo.js', 'export const foo = 1\n')
      writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
      assert.deepEqual(verifyWith(root).out, { ok: true, problems: [] })
      assert.equal(finalizeWith(root).out.ok, true)
      assert.equal(recordCriteria(root).out.ok, true)
    }

    test('t4: a plan edit after finalize is not changed-after-check', () => {
      prepare()
      markProgress(root, '- edited after finalize')
      assert.deepEqual(precommitWith(root).out, { ok: true, finalFiles: ['src/foo.js'], problems: [] })
      assert.equal(readJson(root, rec('precommit')).trackedDir, TRACKED_DIR)
    })

    test('t5: a commit with finalFiles and the plan path passes postcommit', () => {
      prepare()
      markProgress(root, '- progress mark')
      assert.equal(precommitWith(root).out.ok, true)
      git(root, 'add', '--', PLAN_PATH)
      commitPaths(root, ['src/foo.js', PLAN_PATH])
      const { code, out } = postcommitWith(root)
      assert.equal(code, 0)
      assert.equal(out.ok, true)
      assert.deepEqual(out.problems, [])
    })

    test('t6: a committed path outside the tracked folder stays commit-mismatch', () => {
      prepare()
      assert.equal(precommitWith(root).out.ok, true)
      write(root, 'src/extra.js', 'extra\n')
      git(root, 'add', '--', 'src/extra.js', PLAN_PATH)
      commitPaths(root, ['src/foo.js', 'src/extra.js', PLAN_PATH])
      assert.deepEqual(postcommitWith(root).out.problems, [{ code: 'commit-mismatch', detail: 'path: src/extra.js' }])
    })
  })

  test('t7: a baseline taken without --tracked-dir keeps the plan edit as a changed path', () => {
    plan()
    git(root, 'commit', '-qam', 'plan')
    const { attempt } = snapshotWith(root, []).out
    assert.equal(readJson(root, rec('baseline')).trackedDir, null)
    markProgress(root, '- progress mark')
    write(root, 'src/foo.js', 'export const foo = 1\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
    assert.deepEqual(verifyWith(root, []).out.problems, [{ code: 'unreported-change', detail: PLAN_PATH }])
  })

  for (const bad of ['../outside', '/abs/topics/demo', 'docs/../..', '.']) {
    test(`t8: --tracked-dir=${bad} fails with exit 1`, () => {
      plan()
      assertFails(snapshotWith(root, [`--tracked-dir=${bad}`]), INVALID_PATH)
    })
  }

  // 추적 토픽 폴더 형식(docs/topics/<topic>)이 아닌 저장소 안 경로는 거부한다(다른 폴더를 Story 대조에서 빼지 못하게)
  for (const bad of ['src', 'docs', 'docs/topics', 'docs/other/demo', 'docs/topics/demo/sub', 'docs/topics/de mo', 'docs/topics/.hidden']) {
    test(`t8: --tracked-dir=${bad} outside the docs/topics/<topic> form fails with exit 1`, () => {
      plan()
      assertFails(snapshotWith(root, [`--tracked-dir=${bad}`]), NOT_TOPIC_DIR)
    })
  }

  test('t8: a later subcommand given a non-topic folder fails before comparing with the baseline', () => {
    plan()
    const { attempt } = snapshotWith(root).out
    write(root, 'src/foo.js', 'export const foo = 1\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
    assertFails(verifyWith(root, ['--tracked-dir=src']), NOT_TOPIC_DIR)
  })

  test('t8: a baseline whose recorded trackedDir is not docs/topics/<topic> is malformed', () => {
    plan()
    const { attempt } = snapshotWith(root).out
    const baselinePath = join(root, rec('baseline'))
    writeFileSync(baselinePath, JSON.stringify({ ...readJson(root, rec('baseline')), trackedDir: 'src' }))
    write(root, 'src/foo.js', 'export const foo = 1\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
    assertFails(verifyWith(root, []), /S2\.baseline\.json is malformed; run snapshot again$/)
  })

  test('t8: a trailing slash is dropped, so docs/topics/demo/ records and matches docs/topics/demo', () => {
    plan()
    const { code, out } = snapshotWith(root, [`--tracked-dir=${TRACKED_DIR}/`])
    assert.equal(code, 0)
    assert.equal(readJson(root, rec('baseline')).trackedDir, TRACKED_DIR)
    markProgress(root, '- progress mark')
    writeReport(root, 'S2', reportFor(out.attempt, []))
    assert.deepEqual(codes(verifyWith(root).out), ['no-change'])
    assert.deepEqual(codes(verifyWith(root, [`--tracked-dir=${TRACKED_DIR}//`]).out), ['no-change'])
  })

  test('a sibling folder with the same prefix (docs/topics/demo2/) is not excluded', () => {
    plan()
    const { attempt } = snapshotWith(root).out
    write(root, 'src/foo.js', 'export const foo = 1\n')
    write(root, 'docs/topics/demo2/x.md', 'sibling\n')
    writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
    assert.deepEqual(verifyWith(root).out.problems, [{ code: 'unreported-change', detail: 'docs/topics/demo2/x.md' }])
    writeReport(root, 'S2', reportFor(attempt, ['docs/topics/demo2/x.md', 'src/foo.js']))
    assert.deepEqual(verifyWith(root).out, { ok: true, problems: [] })
    assert.equal(finalizeWith(root).out.ok, true)
    assert.equal(recordCriteria(root).out.ok, true)
    assert.equal(precommitWith(root).out.ok, true)
    commitPaths(root, ['src/foo.js'])
    write(root, 'docs/topics/demo2/y.md', 'sibling\n')
    git(root, 'add', '--', 'docs/topics/demo2/y.md')
    git(root, 'commit', '--amend', '-q', '--no-edit', '--', 'src/foo.js', 'docs/topics/demo2/y.md')
    assert.deepEqual(postcommitWith(root).out.problems, [
      { code: 'commit-mismatch', detail: 'path: docs/topics/demo2/y.md' },
      { code: 'commit-mismatch', detail: 'path: docs/topics/demo2/x.md' },
      { code: 'commit-mismatch', detail: 'hash: docs/topics/demo2/x.md' },
    ])
  })

  describe('t9: a --tracked-dir different from the baseline fails', () => {
    test('verify with another folder exits 1', () => {
      plan()
      const { attempt } = snapshotWith(root).out
      write(root, 'src/foo.js', 'export const foo = 1\n')
      writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
      assertFails(verifyWith(root, ['--tracked-dir=docs/topics/other']), MISMATCH)
    })

    test('verify with a folder when the baseline recorded none exits 1', () => {
      plan()
      const { attempt } = snapshotWith(root, []).out
      write(root, 'src/foo.js', 'export const foo = 1\n')
      writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
      assertFails(verifyWith(root), /^--tracked-dir=docs\/topics\/demo does not match .*S2\.baseline\.json \(none\)$/)
    })

    test('finalize, record-retest, record-criteria, precommit and postcommit with another folder exit 1', () => {
      plan()
      const { attempt } = snapshotWith(root).out
      write(root, 'src/foo.js', 'export const foo = 1\n')
      writeReport(root, 'S2', reportFor(attempt, ['src/foo.js']))
      assert.equal(verifyWith(root).out.ok, true)
      const other = ['--tracked-dir=docs/topics/other']
      assertFails(finalizeWith(root, other), MISMATCH)
      assert.equal(finalizeWith(root).out.ok, true)
      assertFails(run(root, args('record-retest', 'S2', other), { stdin: '[]' }), MISMATCH)
      assertFails(recordCriteria(root, other), MISMATCH)
      assert.equal(readJson(root, rec('final')).criteria, null)
      assert.equal(recordCriteria(root).out.ok, true)
      assertFails(precommitWith(root, other), MISMATCH)
      assert.equal(precommitWith(root).out.ok, true)
      commitPaths(root, ['src/foo.js'])
      assertFails(postcommitWith(root, other), MISMATCH)
      assert.equal(postcommitWith(root).out.ok, true)
    })
  })
})
