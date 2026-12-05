// story-check.finalize.test.js — finalize·record-retest·record-criteria(spec 3.3 재시험 판단·기록) 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  makeRepo, removeRepo, write, readJson, exists, writePlan, report, writeReport, run, args,
  snapshot, verify, codes, git, REPORTS_DIR, PLAN_PATH,
} from './story-check-fixture.js'

const finalize = root => run(root, args('finalize', 'S2'))
const recordRetest = (root, runs) => run(root, args('record-retest', 'S2'), { stdin: JSON.stringify(runs) })
const recordCriteria = (root, items, extra = [`--plan=${PLAN_PATH}`]) =>
  run(root, args('record-criteria', 'S2', extra), { stdin: JSON.stringify(items) })
const finalJson = root => readJson(root, `${REPORTS_DIR}/S2.final.json`)
const hashOf = (root, p) => git(root, 'hash-object', '--', p).trim()
const PASS_RUN = { command: 'node --test src/foo.test.js', exitCode: 0, summary: 'pass 1 fail 0' }

describe('finalize, record-retest, record-criteria', () => {
  let root
  let attempt

  // tdd Story 2(T2.1), 기준 3줄. src/foo.js·src/foo.test.js를 만들고 verify까지 통과시킨다
  const verified = () => {
    writePlan(root, [{ n: 2, type: 'tdd', tasks: ['T2.1'], criteria: ['one', 'two', 'three'] }])
    attempt = snapshot(root, 'S2').out.attempt
    write(root, 'src/foo.js', 'export const foo = 1\n')
    write(root, 'src/foo.test.js', 'test\n')
    writeReport(root, 'S2', report('S2', attempt, {
      tasks: [{ id: 'T2.1', done: true, evidence: 'e' }],
      changedFiles: ['src/foo.js', 'src/foo.test.js'],
      testRuns: [PASS_RUN],
    }))
    assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
  }

  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  test('no change after verify → retestNeeded false, finalFiles = changed paths, attempt copied', () => {
    verified()
    const { code, out } = finalize(root)
    assert.equal(code, 0)
    assert.deepEqual(out, { ok: true, finalFiles: ['src/foo.js', 'src/foo.test.js'], retestNeeded: false, problems: [] })
    const final = finalJson(root)
    assert.equal(final.attempt, attempt)
    assert.deepEqual(final.finalFiles, ['src/foo.js', 'src/foo.test.js'])
    assert.equal(final.hashes['src/foo.js'], hashOf(root, 'src/foo.js'))
    assert.equal(final.retestNeeded, false)
    assert.deepEqual(final.retestRuns, [])
  })

  test('review edits a file → retestNeeded true; record-retest fills retestRuns', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    const { out } = finalize(root)
    assert.equal(out.ok, true)
    assert.equal(out.retestNeeded, true)
    assert.deepEqual(finalJson(root).retestRuns, [])
    const r = recordRetest(root, [PASS_RUN])
    assert.deepEqual(r.out, { ok: true, problems: [] })
    assert.deepEqual(finalJson(root).retestRuns, [PASS_RUN])
  })

  test('review adds a file → retestNeeded true and the extra path is in finalFiles', () => {
    verified()
    write(root, 'src/bar.js', 'bar\n')
    const { out } = finalize(root)
    assert.equal(out.retestNeeded, true)
    assert.deepEqual(out.finalFiles, ['src/bar.js', 'src/foo.js', 'src/foo.test.js'])
  })

  test('review reverts a path to its baseline content → the path leaves finalFiles', () => {
    verified()
    git(root, 'clean', '-q', '-f', '--', 'src/foo.test.js')  // 기준선에 없던 새 파일을 지워 기준선 상태로 되돌림
    const { out } = finalize(root)
    assert.deepEqual(out.finalFiles, ['src/foo.js'])
    assert.equal(out.retestNeeded, true)
  })

  test('review reverts every path → no-change and no final.json', () => {
    verified()
    git(root, 'clean', '-q', '-f', '--', 'src/foo.js', 'src/foo.test.js')
    const { out } = finalize(root)
    assert.equal(out.ok, false)
    assert.deepEqual(codes(out), ['no-change'])
    assert.equal(exists(root, `${REPORTS_DIR}/S2.final.json`), false)
  })

  test('baseline-overlap when review touches a path that was modified at the baseline', () => {
    write(root, 'src/keep.js', 'user edit\n')
    verified()
    write(root, 'src/keep.js', 'user edit + review edit\n')
    assert.deepEqual(finalize(root).out.problems, [{ code: 'baseline-overlap', detail: 'src/keep.js' }])
  })

  test('sensitive-path when review writes a sensitive file', () => {
    verified()
    write(root, '.env', 'SECRET=1\n')
    assert.deepEqual(finalize(root).out.problems, [{ code: 'sensitive-path', detail: '.env' }])
  })

  // verify 뒤에 보고서 testRuns가 바뀐 경우: 재시험 직전에 finalize가 명령 형식을 다시 막는다
  const tamperReport = testRuns => writeReport(root, 'S2', { ...readJson(root, `${REPORTS_DIR}/S2.json`), testRuns })

  test('retest needed and the report command was changed to an unsafe one → unsafe-test-command, no final.json', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    tamperReport([{ command: 'node --test\u2060; id', exitCode: 0, summary: 'x' }])
    const { out } = finalize(root)
    assert.deepEqual(out.problems, [{ code: 'unsafe-test-command', detail: JSON.stringify('node --test\u2060; id') }])
    assert.equal(exists(root, `${REPORTS_DIR}/S2.final.json`), false)
  })

  test('retest not needed → the report commands are not rechecked', () => {
    verified()
    tamperReport([{ command: 'echo $(id)', exitCode: 0, summary: 'x' }])
    assert.equal(finalize(root).out.ok, true)
  })

  test('retest needed and the report is unreadable → schema', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    writeReport(root, 'S2', '{ broken')
    assert.deepEqual(codes(finalize(root).out), ['schema'])
  })

  test('finalize without verified.json exits non-zero', () => {
    writePlan(root, [{ n: 2, type: 'tdd', tasks: ['T2.1'] }])
    snapshot(root, 'S2')
    const { code, out } = finalize(root)
    assert.notEqual(code, 0)
    assert.equal(out.ok, false)
  })

  test('record-retest: a non-zero command → retest-failed', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    finalize(root)
    const failing = { command: 'node --test src/foo.test.js', exitCode: 1, summary: 'fail 1' }
    const { out } = recordRetest(root, [PASS_RUN, failing])
    assert.equal(out.ok, false)
    assert.deepEqual(out.problems, [{ code: 'retest-failed', detail: failing.command }])
    assert.deepEqual(finalJson(root).retestRuns, [PASS_RUN, failing])
  })

  test('record-retest: a new file outside .gitignore after the rerun → retest-side-effect', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    finalize(root)
    write(root, 'coverage.txt', 'lines 100\n')
    const { out } = recordRetest(root, [PASS_RUN])
    assert.deepEqual(out.problems, [{ code: 'retest-side-effect', detail: 'coverage.txt' }])
  })

  test('record-retest: a changed Story file after the rerun → retest-side-effect', () => {
    verified()
    finalize(root)
    write(root, 'src/foo.js', 'export const foo = 3\n')
    assert.deepEqual(recordRetest(root, [PASS_RUN]).out.problems, [{ code: 'retest-side-effect', detail: 'src/foo.js' }])
  })

  test('record-retest: an ignored file is not a side effect', () => {
    verified()
    finalize(root)
    write(root, 'docs/_local/tmp.txt', 'ignored\n')
    assert.deepEqual(recordRetest(root, [PASS_RUN]).out, { ok: true, problems: [] })
  })

  test('record-retest: malformed stdin exits non-zero', () => {
    verified()
    finalize(root)
    const { code } = run(root, args('record-retest', 'S2'), { stdin: '{"not":"array"}' })
    assert.notEqual(code, 0)
  })

  test('record-criteria: count matches → criteria overwritten', () => {
    verified()
    finalize(root)
    const items = ['one', 'two', 'three'].map(text => ({ text, pass: true, evidence: `${text} ok` }))
    assert.deepEqual(recordCriteria(root, items).out, { ok: true, problems: [] })
    assert.deepEqual(finalJson(root).criteria, items)
    const again = items.map(i => ({ ...i, pass: false, evidence: 'redo' }))
    recordCriteria(root, again)
    assert.deepEqual(finalJson(root).criteria, again)
  })

  test('record-criteria: count differs → criteria-count, criteria unchanged', () => {
    verified()
    finalize(root)
    const { out } = recordCriteria(root, [{ text: 'one', pass: true, evidence: 'e' }])
    assert.equal(out.ok, false)
    assert.deepEqual(codes(out), ['criteria-count'])
    assert.equal(finalJson(root).criteria, null)
  })

  test('record-criteria: a multi-line prompt Eval Case counts as one top-level line', () => {
    writePlan(root, [{
      n: 2, type: 'prompt', tasks: ['T2.1'],
      criteria: ['Eval 1 [rubric]: Input: "x"\n      Criteria: "y"\n      Pass: score >= 4', 'Acceptance: 1/1 eval 통과'],
    }])
    attempt = snapshot(root, 'S2').out.attempt
    write(root, 'src/foo.js', 'x\n')
    writeReport(root, 'S2', report('S2', attempt, {
      tasks: [{ id: 'T2.1', done: true, evidence: 'e' }], changedFiles: ['src/foo.js'], testRuns: [],
    }))
    verify(root, 'S2')
    finalize(root)
    const items = [{ text: 'Eval 1', pass: true, evidence: 'score 5' }, { text: 'Acceptance', pass: true, evidence: '1/1' }]
    assert.deepEqual(recordCriteria(root, items).out, { ok: true, problems: [] })
  })

  test('record-criteria: missing --plan exits non-zero', () => {
    verified()
    finalize(root)
    const { code, out } = recordCriteria(root, [], [])
    assert.notEqual(code, 0)
    assert.equal(out.ok, false)
  })

  test('the implementer report is byte-identical before and after the three subcommands', () => {
    verified()
    const reportPath = join(root, REPORTS_DIR, 'S2.json')
    const before = readFileSync(reportPath)
    write(root, 'src/foo.js', 'export const foo = 2\n')
    finalize(root)
    recordRetest(root, [PASS_RUN])
    recordCriteria(root, ['one', 'two', 'three'].map(text => ({ text, pass: true, evidence: 'e' })))
    assert.deepEqual(readFileSync(reportPath), before)
  })

  test('review deletes a tracked file → the path is in finalFiles with hash deleted', () => {
    verified()
    rmSync(join(root, 'src/keep.js'))
    const { out } = finalize(root)
    assert.equal(out.retestNeeded, true)
    assert.ok(out.finalFiles.includes('src/keep.js'))
    assert.equal(finalJson(root).hashes['src/keep.js'], 'deleted')
  })

  test('a failed finalize removes the final.json of an earlier successful run', () => {
    verified()
    assert.equal(finalize(root).out.ok, true)
    write(root, '.env', 'SECRET=1\n')
    assert.equal(finalize(root).out.ok, false)
    assert.equal(exists(root, `${REPORTS_DIR}/S2.final.json`), false)
  })

  test('running finalize again resets retestRuns and criteria', () => {
    verified()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    finalize(root)
    recordRetest(root, [PASS_RUN])
    recordCriteria(root, ['one', 'two', 'three'].map(text => ({ text, pass: true, evidence: 'e' })))
    finalize(root)
    assert.deepEqual(finalJson(root).retestRuns, [])
    assert.equal(finalJson(root).criteria, null)
  })

  test('verified.json from another attempt stops finalize with a non-zero exit', () => {
    verified()
    write(root, `${REPORTS_DIR}/S2.verified.json`, JSON.stringify({ ...readJson(root, `${REPORTS_DIR}/S2.verified.json`), attempt: 'old' }))
    assert.notEqual(finalize(root).code, 0)
  })

  test('record-retest and record-criteria without final.json exit non-zero', () => {
    verified()
    assert.notEqual(recordRetest(root, [PASS_RUN]).code, 0)
    assert.notEqual(recordCriteria(root, []).code, 0)
  })

  test('record-criteria: malformed items or empty stdin exit non-zero', () => {
    verified()
    finalize(root)
    assert.notEqual(recordCriteria(root, [{ text: 'one', pass: 'yes', evidence: 'e' }]).code, 0)
    assert.notEqual(run(root, args('record-criteria', 'S2', [`--plan=${PLAN_PATH}`]), { stdin: '' }).code, 0)
  })
})
