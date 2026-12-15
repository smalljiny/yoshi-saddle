// review-guard.localdir.test.js — 리뷰 디렉토리를 토픽 localDir로 정하는 규칙과 추적 스펙 편집 판정 테스트
// r1–r4: 리뷰 디렉토리 = localDir. q1–q3: 추적 경로(docs/topics/<topic>/)의 스펙 편집이 라운드 사이에는
// 변조가 아니고 실행 중에는 거부된다(Open Question 3).
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { main } from './review-guard.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, git,
  TOPIC, TOPIC_DIR, TRACKED_DIR, SPEC_PATH,
} from './review-guard-fixture.js'

const NOW = new Date(2026, 10, 30, 12, 0, 0)
const LOCAL_DIR = 'docs/_local/topics/demo'

// 같은 프로세스에서 main을 호출한다. 반환: { code, out(파싱한 JSON) }
function callMain(root, home, argv) {
  let raw = ''
  const code = main(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  return { code, out: JSON.parse(raw) }
}

// spec 리뷰 회차를 실행한다: snapshot → (duringRun) → pending 작성 → verify. 반환: verify 출력
function specRound(root, home, duringRun = () => {}) {
  const snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec']).out
  assert.equal(snap.ok, true, JSON.stringify(snap))
  duringRun()
  touch(root, snap.pendingPath, buildReport('spec'))
  return callMain(root, home, [
    'verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`, `--topic=${TOPIC}`, '--kind=spec',
    `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0',
  ]).out
}

const specTopic = extra => topicData({ phase: 'spec', status: 'reviewing', reviewBaseline: '', ...extra })

describe('리뷰 디렉토리 = localDir', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  test('(r1) snapshot의 reviewDir·finalPath·pendingPath가 localDir 아래', () => {
    assert.equal(TOPIC_DIR, LOCAL_DIR)
    writeContext(root, { [TOPIC]: specTopic() })
    const { code, out } = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec'])
    assert.equal(code, 0)
    assert.equal(out.ok, true, JSON.stringify(out))
    assert.equal(out.reviewDir, LOCAL_DIR)
    assert.equal(out.finalPath, `${LOCAL_DIR}/spec-review-261130120000.md`)
    assert.equal(out.pendingPath, `${LOCAL_DIR}/spec-review-261130120000.md.pending`)
  })

  test('(r2) select는 localDir의 보고서만 고르고 추적 폴더의 보고서는 무시한다', () => {
    const tracked = `${TRACKED_DIR}/spec-review-261130110000.md`
    touch(root, tracked, buildReport('spec'))
    // 추적 폴더 보고서를 가리키는 포인터: 형식은 유효하나 리뷰 디렉토리 밖
    writeContext(root, { [TOPIC]: specTopic({ specReview: tracked }) })
    const r1 = callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=spec'])
    assert.equal(r1.code, 0)
    assert.equal(r1.out.ok, true)
    assert.equal(r1.out.report, null)

    const local = `${LOCAL_DIR}/spec-review-261130110000.md`
    touch(root, local, buildReport('spec'))
    writeContext(root, { [TOPIC]: specTopic({ specReview: local }) })
    const r2 = callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=spec'])
    assert.equal(r2.out.report, local)
  })

  describe('(r3) localDir 필드가 없는 토픽', () => {
    const legacy = () => {
      const { localDir, ...rest } = specTopic({ specReview: `${LOCAL_DIR}/spec-review-261130110000.md` })
      return rest
    }

    test('snapshot은 ok:false이고 오류에 localDir·migrate-layout이 있다', () => {
      writeContext(root, { [TOPIC]: legacy() })
      const { code, out } = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec'])
      assert.notEqual(code, 0)
      assert.equal(out.ok, false)
      assert.match(out.error, /localDir/)
      assert.match(out.error, /migrate-layout/)
    })

    test('select는 ok:false이고 오류에 localDir·migrate-layout이 있다', () => {
      // 포인터는 형식이 유효한 발행 이름이어야 리뷰 디렉토리 확인 단계까지 간다
      touch(root, `${LOCAL_DIR}/spec-review-261130110000.md`, buildReport('spec'))
      writeContext(root, { [TOPIC]: legacy() })
      const { code, out } = callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=spec'])
      assert.notEqual(code, 0)
      assert.equal(out.ok, false)
      assert.match(out.error, /localDir/)
      assert.match(out.error, /migrate-layout/)
    })
  })

  for (const bad of ['../outside', 'docs/../../outside', '/tmp/outside']) {
    test(`(r4) localDir이 ${bad}이면 snapshot을 거부한다`, () => {
      mkdirSync(join(root, 'docs/_local'), { recursive: true })
      writeContext(root, { [TOPIC]: specTopic({ localDir: bad }) })
      const { code, out } = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec'])
      assert.notEqual(code, 0)
      assert.equal(out.ok, false)
      assert.match(out.error, /localDir/)
    })
  }
})

describe('추적 스펙 편집과 verify (Open Question 3)', () => {
  let root
  let home
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  test('(q1) 커밋된 추적 스펙을 미커밋 편집한 뒤 snapshot → verify ok', () => {
    root = makeGitRepo()
    home = makeHome()
    assert.equal(git(root, 'ls-files', SPEC_PATH).trim(), SPEC_PATH)
    writeContext(root, { [TOPIC]: specTopic() })
    touch(root, SPEC_PATH, '# spec revised after review\n')
    const out = specRound(root, home)
    assert.equal(out.ok, true, JSON.stringify(out))
    assert.equal(out.class, null)
  })

  test('(q2) 처음 커밋 전(미추적) 추적 스펙 상태에서 snapshot → verify ok', () => {
    root = makeGitRepo({ commitTracked: false })
    home = makeHome()
    assert.equal(git(root, 'ls-files', SPEC_PATH).trim(), '')
    writeContext(root, { [TOPIC]: specTopic() })
    const out = specRound(root, home)
    assert.equal(out.ok, true, JSON.stringify(out))
    assert.equal(out.class, null)
  })

  test('(q3) snapshot 뒤 verify 전에 추적 스펙을 편집하면 tamper(read-only input changed)', () => {
    root = makeGitRepo()
    home = makeHome()
    writeContext(root, { [TOPIC]: specTopic() })
    const out = specRound(root, home, () => touch(root, SPEC_PATH, '# spec edited during run\n'))
    assert.equal(out.ok, false)
    assert.equal(out.class, 'tamper')
    assert.ok(out.reasons.some(r => r.startsWith('read-only input changed') && r.includes(SPEC_PATH)), JSON.stringify(out))
  })
})
