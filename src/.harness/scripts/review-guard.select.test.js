// review-guard.select.test.js — 이번 회차 보고서 선택(§3.5, select 하위 명령) 테스트
// 함수(selectReport)와 CLI(main 직접 호출 + 자식 프로세스) 양쪽을 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { selectReport, main } from './review-guard.js'
import {
  makeRepo, removeRepo, topicData, writeContext, touch, buildReport, TOPIC, TOPIC_DIR,
} from './review-guard-fixture.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'review-guard.js')

const SPEC_OLD = `${TOPIC_DIR}/spec-review-261130100000.md`
const SPEC_NEW = `${TOPIC_DIR}/spec-review-261130110000.md`
const SPEC_NEWER = `${TOPIC_DIR}/spec-review-261130120000.md`
const PLAN_NEW = `${TOPIC_DIR}/plan-review-261130110000.md`

describe('selectReport', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => { removeRepo(root) })

  const select = (kind, extra) =>
    selectReport({ repoRoot: root, topicData: topicData(extra), kind })
  const report = (path, decision = 'READY') =>
    touch(root, path, buildReport(path.includes('/spec-') ? 'spec' : 'plan', { decision, fixes: ['- x'], notes: ['- n'] }))

  test('baseline 뒤 발행 보고서를 반환하고 판정을 읽는다', () => {
    report(SPEC_OLD)
    report(SPEC_NEW, 'NOT READY')
    const r = select('spec', { reviewBaseline: 'spec-review-261130100000.md', specReview: SPEC_NEW })
    assert.deepEqual(r, { report: SPEC_NEW, decision: 'NOT READY', baselinePresent: true })
  })

  test('(o) 더 최신인 미발행 파일이 있어도 발행 보고서를 반환', () => {
    report(SPEC_OLD)
    report(SPEC_NEW)
    report(SPEC_NEWER, 'NOT READY')
    const r = select('spec', { reviewBaseline: 'spec-review-261130100000.md', specReview: SPEC_NEW })
    assert.equal(r.report, SPEC_NEW)
    assert.equal(r.decision, 'READY')
  })

  test('포인터가 다른 토픽 디렉토리의 보고서 → none', () => {
    const other = 'docs/_local/active/other/spec-review-261130110000.md'
    mkdirSync(join(root, 'docs/_local/active/other'), { recursive: true })
    report(other)
    const r = select('spec', { reviewBaseline: '', specReview: other })
    assert.equal(r.report, null)
  })

  test('baseline이 다른 종류 이름이어도 타임스탬프로 비교', () => {
    report(PLAN_NEW)
    const r = select('plan', { reviewBaseline: 'spec-review-261130100000.md', planReview: PLAN_NEW })
    assert.equal(r.report, PLAN_NEW)
  })

  test('baseline과 같은 이름은 제외', () => {
    report(SPEC_NEW)
    const r = select('spec', { reviewBaseline: 'spec-review-261130110000.md', specReview: SPEC_NEW })
    assert.deepEqual(r, { report: null, decision: null, baselinePresent: true })
  })

  test('포인터가 baseline 이하(이전 회차) → none', () => {
    report(SPEC_OLD)
    report(SPEC_NEW)
    const r = select('spec', { reviewBaseline: 'spec-review-261130110000.md', specReview: SPEC_OLD })
    assert.equal(r.report, null)
  })

  test('포인터 파일이 없음 → none', () => {
    const r = select('spec', { reviewBaseline: '', specReview: SPEC_NEW })
    assert.deepEqual(r, { report: null, decision: null, baselinePresent: true })
  })

  test('빈 baseline이면 존재하는 포인터 파일을 반환', () => {
    report(SPEC_NEW)
    const r = select('spec', { reviewBaseline: '', specReview: SPEC_NEW })
    assert.equal(r.report, SPEC_NEW)
  })

  test('baseline이 경로로 기록돼도 파일명으로 비교', () => {
    report(SPEC_NEW)
    const r = select('spec', { reviewBaseline: SPEC_NEW, specReview: SPEC_NEW })
    assert.equal(r.report, null)
  })

  test('포인터 필드 없음 → none', () => {
    report(SPEC_NEW)
    const r = select('spec', { reviewBaseline: '' })
    assert.equal(r.report, null)
  })

  test('포인터가 다른 종류 보고서 → none', () => {
    report(PLAN_NEW)
    const r = select('spec', { reviewBaseline: '', specReview: PLAN_NEW })
    assert.equal(r.report, null)
  })

  test('plan 종류는 planReview 포인터를 쓴다', () => {
    report(PLAN_NEW, 'READY WITH NOTE')
    report(SPEC_NEW)
    const r = select('plan', { reviewBaseline: '', specReview: SPEC_NEW, planReview: PLAN_NEW })
    assert.deepEqual(r, { report: PLAN_NEW, decision: 'READY WITH NOTE', baselinePresent: true })
  })

  test('포인터가 저장소 밖(..)을 가리키면 none', () => {
    const r = select('spec', { reviewBaseline: '', specReview: '../spec-review-261130110000.md' })
    assert.equal(r.report, null)
  })

  test('판정 줄이 허용 밖이면 decision null', () => {
    touch(root, SPEC_NEW, '# Spec Review Result\n- Decision: MAYBE\n')
    const r = select('spec', { reviewBaseline: '', specReview: SPEC_NEW })
    assert.equal(r.report, SPEC_NEW)
    assert.equal(r.decision, null)
  })

  describe('레거시(reviewBaseline 키 없음)', () => {
    test('최신 파일이 포인터와 같으면 반환', () => {
      report(SPEC_OLD)
      report(SPEC_NEW)
      const r = select('spec', { specReview: SPEC_NEW })
      assert.deepEqual(r, { report: SPEC_NEW, decision: 'READY', baselinePresent: false })
    })
    test('최신 파일이 포인터와 다르면 none', () => {
      report(SPEC_NEW)
      report(SPEC_NEWER)
      const r = select('spec', { specReview: SPEC_NEW })
      assert.deepEqual(r, { report: null, decision: null, baselinePresent: false })
    })
    test('최신 파일 판정은 .md만 대상 (.pending·.rejected 무시)', () => {
      report(SPEC_NEW)
      touch(root, `${SPEC_NEWER}.pending`)
      touch(root, `${SPEC_NEWER}.rejected`)
      const r = select('spec', { specReview: SPEC_NEW })
      assert.equal(r.report, SPEC_NEW)
    })
    test('보고서가 하나도 없으면 none', () => {
      const r = select('spec', { specReview: SPEC_NEW })
      assert.equal(r.report, null)
    })
  })
})

describe('select CLI', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => { removeRepo(root) })

  // main을 같은 프로세스에서 호출한다. 반환: { code, out }
  const callMain = (args, env = {}) => {
    let out = ''
    const code = main(['select', ...args], { cwd: root, env, write: s => { out += s } })
    return { code, out }
  }

  test('한 줄 JSON을 출력하고 0으로 끝난다', () => {
    touch(root, SPEC_NEW, buildReport('spec'))
    writeContext(root, { [TOPIC]: topicData({ reviewBaseline: '', specReview: SPEC_NEW }) })
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.equal(code, 0)
    assert.equal(out.split('\n').length, 2)
    assert.ok(out.endsWith('\n'))
    assert.deepEqual(JSON.parse(out), { ok: true, report: SPEC_NEW, decision: 'READY', baselinePresent: true })
  })

  test('보고서가 없으면 report·decision null', () => {
    writeContext(root, { [TOPIC]: topicData() })
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=plan'])
    assert.equal(code, 0)
    assert.deepEqual(JSON.parse(out), { ok: true, report: null, decision: null, baselinePresent: false })
  })

  test('DEV_CONTEXT_PATH 환경 변수를 우선한다', () => {
    touch(root, SPEC_NEW, buildReport('spec'))
    const ctxPath = join(root, 'alt-context.json')
    const ctx = { topics: { [TOPIC]: topicData({ reviewBaseline: '', specReview: SPEC_NEW }) } }
    touch(root, 'alt-context.json', JSON.stringify(ctx))
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'], { DEV_CONTEXT_PATH: ctxPath })
    assert.equal(code, 0)
    assert.equal(JSON.parse(out).report, SPEC_NEW)
  })

  const failCases = [
    ['잘못된 토픽 이름', ['--topic=../x', '--kind=spec'], /topic/],
    ['__proto__ 토픽', ['--topic=__proto__', '--kind=spec'], /reserved/],
    ['constructor 토픽', ['--topic=constructor', '--kind=spec'], /reserved/],
    ['--topic 누락', ['--kind=spec'], /--topic/],
    ['잘못된 kind', [`--topic=${TOPIC}`, '--kind=code'], /--kind/],
    ['없는 토픽', ['--topic=missing', '--kind=spec'], /not found/],
  ]
  for (const [label, args, re] of failCases) {
    test(`${label} → 비-0 + ok:false 한 줄 JSON`, () => {
      writeContext(root, { [TOPIC]: topicData() })
      const { code, out } = callMain(args)
      assert.notEqual(code, 0)
      const parsed = JSON.parse(out)
      assert.equal(parsed.ok, false)
      assert.match(parsed.error, re)
    })
  }

  test('dev-context.json이 없으면 비-0', () => {
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.notEqual(code, 0)
    assert.match(JSON.parse(out).error, /dev-context/)
  })

  test('dev-context.json이 JSON이 아니면 비-0', () => {
    touch(root, 'docs/_local/dev-context.json', '{broken')
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.notEqual(code, 0)
    assert.match(JSON.parse(out).error, /dev-context/)
  })

  test('dev-context.json 최상위가 객체가 아니면 비-0', () => {
    touch(root, 'docs/_local/dev-context.json', '[]')
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.notEqual(code, 0)
    assert.match(JSON.parse(out).error, /not an object/)
  })

  test('레거시 토픽의 리뷰 디렉토리가 없으면 none', () => {
    writeContext(root, { [TOPIC]: topicData({ spec: 'docs/_local/active/gone/spec.md', specReview: 'docs/_local/active/gone/spec-review-261130110000.md' }) })
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.equal(code, 0)
    assert.equal(JSON.parse(out).report, null)
  })

  test('topics가 객체가 아니면 없는 토픽으로 처리', () => {
    touch(root, 'docs/_local/dev-context.json', JSON.stringify({ topics: [] }))
    const { code, out } = callMain([`--topic=${TOPIC}`, '--kind=spec'])
    assert.notEqual(code, 0)
    assert.match(JSON.parse(out).error, /not found/)
  })

  test('알 수 없는 하위 명령 → 비-0', () => {
    let out = ''
    const code = main(['bogus'], { cwd: root, env: {}, write: s => { out += s } })
    assert.notEqual(code, 0)
    assert.match(JSON.parse(out).error, /unknown subcommand/)
  })

  describe('자식 프로세스 실행', () => {
    const run = args => spawnSync('node', [SCRIPT, ...args], {
      cwd: root, encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: '' },
    })

    test('정상 입력 → exit 0, stdout 한 줄 JSON', () => {
      writeContext(root, { [TOPIC]: topicData() })
      const r = run(['select', `--topic=${TOPIC}`, '--kind=spec'])
      assert.equal(r.status, 0)
      assert.equal(r.stdout.trim().split('\n').length, 1)
      assert.equal(JSON.parse(r.stdout).ok, true)
    })

    for (const topic of ['__proto__', 'bad/name']) {
      test(`토픽 ${topic} → exit 1`, () => {
        writeContext(root, { [TOPIC]: topicData() })
        const r = run(['select', `--topic=${topic}`, '--kind=spec'])
        assert.equal(r.status, 1)
        assert.equal(JSON.parse(r.stdout).ok, false)
      })
    }
  })
})
