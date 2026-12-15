// review-guard.snapshot.test.js — 실행 전 정리·기록(§3.3 1–2번, snapshot 하위 명령) 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main } from './review-guard.js'
import { recordHash } from './review-guard-lib.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, readJson,
  TOPIC, TOPIC_DIR, TRACKED_DIR, SPEC_PATH, PLAN_PATH, CONTEXT_PATH,
} from './review-guard-fixture.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'review-guard.js')
// 로컬 시각 2026-11-30 12:00:00
const NOW = new Date(2026, 10, 30, 12, 0, 0)
const at = name => `${TOPIC_DIR}/${name}`

describe('snapshot', () => {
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

  // main을 같은 프로세스에서 호출한다. 반환: { code, out(파싱한 JSON) }
  const snapshot = (kind = 'spec', topic = TOPIC) => {
    let raw = ''
    const code = main(['snapshot', `--topic=${topic}`, `--kind=${kind}`], {
      cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s },
    })
    assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
    return { code, out: JSON.parse(raw) }
  }
  const exists = rel => existsSync(join(root, rel))

  describe('정리 (§3.3 1번, 두 종류 보고서)', () => {
    test('baseline 뒤 미발행 보고서·pending은 .rejected, 나머지는 보존', () => {
      const keep = {
        [at('spec-review-261130100000.md')]: 'spec old\n',
        [at('plan-review-261130100000.md')]: 'plan old\n',
        [at('spec-review-261130110000.md')]: 'spec published\n',
        [at('plan-review-261130110000.md')]: 'plan published\n',
        [at('review-report-261130120000.md')]: 'not a review report\n',
      }
      for (const [p, c] of Object.entries(keep)) touch(root, p, c)
      touch(root, at('spec-review-261130120000.md'), 'unpublished spec\n')
      touch(root, at('spec-review-261130120000.md.rejected'), 'older rejected\n')
      touch(root, at('plan-review-261130120000.md'), 'unpublished plan\n')
      touch(root, at('spec-review-261130130000.md.pending'), 'pending\n')
      writeContext(root, { [TOPIC]: topicData({
        phase: 'spec', status: 'reviewing', reviewBaseline: 'spec-review-261130100000.md',
        specReview: at('spec-review-261130110000.md'), planReview: at('plan-review-261130110000.md'),
      }) })

      const { code, out } = snapshot('spec')
      assert.equal(code, 0)
      for (const [p, c] of Object.entries(keep)) assert.equal(readFileSync(join(root, p), 'utf8'), c)
      assert.equal(readFileSync(join(root, SPEC_PATH), 'utf8'), '# spec\n')
      assert.equal(readFileSync(join(root, PLAN_PATH), 'utf8'), '# plan\n')
      assert.ok(!exists(at('spec-review-261130120000.md')))
      assert.equal(readFileSync(join(root, at('spec-review-261130120000.md.rejected.1')), 'utf8'), 'unpublished spec\n')
      assert.equal(readFileSync(join(root, at('spec-review-261130120000.md.rejected')), 'utf8'), 'older rejected\n')
      assert.equal(readFileSync(join(root, at('plan-review-261130120000.md.rejected')), 'utf8'), 'unpublished plan\n')
      assert.equal(readFileSync(join(root, at('spec-review-261130130000.md.rejected')), 'utf8'), 'pending\n')
      assert.deepEqual(out.renamed.map(r => r.from).sort(), [
        at('plan-review-261130120000.md'), at('spec-review-261130120000.md'), at('spec-review-261130130000.md.pending'),
      ])
    })

    test('발행 3 충돌 뒤(포인터 복원됨) 남은 충돌 파일은 .rejected', () => {
      touch(root, at('plan-review-261130100000.md'), 'prev round\n')
      touch(root, at('plan-review-261130110000.md'), 'conflict file\n')
      touch(root, at('plan-review-261130110000.md.pending'), 'pending\n')
      writeContext(root, { [TOPIC]: topicData({
        reviewBaseline: 'plan-review-261130100000.md', planReview: at('plan-review-261130100000.md'),
      }) })

      const { code } = snapshot('plan')
      assert.equal(code, 0)
      assert.equal(readFileSync(join(root, at('plan-review-261130100000.md')), 'utf8'), 'prev round\n')
      assert.equal(readFileSync(join(root, at('plan-review-261130110000.md.rejected')), 'utf8'), 'conflict file\n')
      assert.equal(readFileSync(join(root, at('plan-review-261130110000.md.rejected.1')), 'utf8'), 'pending\n')
    })

    test('reviewBaseline 키가 없으면 두 종류 중 최신 보고서 이름을 먼저 기록하고 정리', () => {
      touch(root, at('plan-review-261130100000.md'))
      touch(root, at('plan-review-261130110000.md'))
      touch(root, at('spec-review-261130115900.md'))
      touch(root, at('plan-review-261130120000.md.pending'))
      writeContext(root, { [TOPIC]: topicData({ planReview: at('plan-review-261130110000.md') }) })

      const { code, out } = snapshot('plan')
      assert.equal(code, 0)
      assert.equal(readJson(root, CONTEXT_PATH).topics[TOPIC].reviewBaseline, 'spec-review-261130115900.md')
      assert.ok(exists(at('plan-review-261130110000.md')))
      assert.ok(exists(at('spec-review-261130115900.md')), 'baseline 이하 spec 보고서는 보존')
      assert.ok(exists(at('plan-review-261130120000.md.rejected')))
      assert.deepEqual(out.renamed.map(r => r.from), [at('plan-review-261130120000.md.pending')])
    })

    test('plan 보고서가 없는 첫 plan 리뷰(baseline 키 없음)에서 지난 spec 리뷰 이력을 보존', () => {
      touch(root, at('spec-review-261130100000.md'), 'spec round 1\n')
      touch(root, at('spec-review-261130110000.md'), 'spec round 2\n')
      writeContext(root, { [TOPIC]: topicData({ specReview: at('spec-review-261130110000.md') }) })

      const { code, out } = snapshot('plan')
      assert.equal(code, 0)
      assert.equal(readJson(root, CONTEXT_PATH).topics[TOPIC].reviewBaseline, 'spec-review-261130110000.md')
      assert.equal(readFileSync(join(root, at('spec-review-261130100000.md')), 'utf8'), 'spec round 1\n')
      assert.equal(readFileSync(join(root, at('spec-review-261130110000.md')), 'utf8'), 'spec round 2\n')
      assert.deepEqual(out.renamed, [])
      assert.equal(out.finalPath, at('plan-review-261130120000.md'))
    })

    test('reviewBaseline 키가 없고 보고서도 없으면 빈 문자열을 기록', () => {
      writeContext(root, { [TOPIC]: topicData() })
      const { code } = snapshot('spec')
      assert.equal(code, 0)
      const topic = readJson(root, CONTEXT_PATH).topics[TOPIC]
      assert.ok(Object.hasOwn(topic, 'reviewBaseline'))
      assert.equal(topic.reviewBaseline, '')
    })

    test('빈 baseline이면 포인터가 아닌 모든 .md 보고서가 정리 대상', () => {
      touch(root, at('spec-review-261130100000.md'))
      touch(root, at('spec-review-261130110000.md'))
      writeContext(root, { [TOPIC]: topicData({ reviewBaseline: '', specReview: at('spec-review-261130110000.md') }) })
      snapshot('spec')
      assert.ok(exists(at('spec-review-261130100000.md.rejected')))
      assert.ok(exists(at('spec-review-261130110000.md')))
    })
  })

  describe('출력과 기록 (§3.3 2번)', () => {
    const setup = () => {
      touch(root, at('spec-review-261130100000.md'), 'old\n')
      touch(root, at('spec-review-261130130000.md.pending'), 'stale\n')
      writeContext(root, { [TOPIC]: topicData({
        phase: 'spec', status: 'reviewing', reviewBaseline: 'spec-review-261130100000.md',
        specReview: at('spec-review-261130100000.md'),
      }) })
    }

    test('한 줄 JSON에 이름·기록·실행 전 값을 낸다', () => {
      setup()
      const { code, out } = snapshot('spec')
      assert.equal(code, 0)
      assert.equal(out.ok, true)
      assert.equal(out.topic, TOPIC)
      assert.equal(out.kind, 'spec')
      assert.equal(out.reviewDir, TOPIC_DIR)
      // 정리 뒤 .rejected 이름도 예약되므로 13:00:00 + 1초
      assert.equal(out.finalPath, at('spec-review-261130130001.md'))
      assert.equal(out.pendingPath, `${out.finalPath}.pending`)
      assert.equal(dirname(out.record), join(home, '.cache/harness-review-guard'))
      assert.equal(out.workContextPath, join(out.record, 'work/dev-context.json'))
      assert.match(out.recordHash, /^[0-9a-f]{64}$/)
      assert.deepEqual(out.pre, { phase: 'spec', status: 'reviewing', specReview: at('spec-review-261130100000.md'), planReview: '' })
      // 리뷰 디렉토리(localDir)에는 spec·plan이 없다(추적 폴더에 있음)
      assert.deepEqual(out.beforeList, [
        'spec-review-261130100000.md', 'spec-review-261130130000.md.rejected',
      ])
      assert.deepEqual(out.renamed, [{ from: at('spec-review-261130130000.md.pending'), to: at('spec-review-261130130000.md.rejected') }])
      assert.ok(!exists(out.finalPath))
    })

    test('기록은 immutable/과 work/로 나뉘고 work/는 실제 dev-context.json 사본이다', () => {
      setup()
      const { out } = snapshot('spec')
      assert.deepEqual(readdirSync(out.record).sort(), ['immutable', 'work'])
      const actual = readFileSync(join(root, CONTEXT_PATH))
      assert.ok(readFileSync(out.workContextPath).equals(actual))
      assert.ok(readFileSync(join(out.record, 'immutable/dev-context.json')).equals(actual))
      assert.equal(recordHash(out.record), out.recordHash)
    })

    test('recordHash는 immutable/만 대상: work/ 변경은 해시를 바꾸지 않는다', () => {
      setup()
      const { out } = snapshot('spec')
      writeFileSync(out.workContextPath, '{"changed":true}\n')
      mkdirSync(join(out.record, 'work/extra'), { recursive: true })
      writeFileSync(join(out.record, 'work/extra/x.txt'), 'x')
      assert.equal(recordHash(out.record), out.recordHash)
    })

    test('immutable/ 내용·파일 추가는 해시를 바꾼다', () => {
      setup()
      const { out } = snapshot('spec')
      const copy = join(out.record, 'immutable/dev-context.json')
      writeFileSync(copy, `${readFileSync(copy, 'utf8')} `)
      assert.notEqual(recordHash(out.record), out.recordHash)
      const { out: out2 } = snapshot('spec')
      writeFileSync(join(out2.record, 'immutable/added.txt'), '')
      assert.notEqual(recordHash(out2.record), out2.recordHash)
    })

    test('DEV_CONTEXT_PATH가 있으면 그 파일을 읽고 baseline도 그 파일에 쓴다', () => {
      const alt = join(root, 'alt-context.json')
      writeFileSync(alt, JSON.stringify({ topics: { [TOPIC]: topicData() } }))
      let raw = ''
      const code = main(['snapshot', `--topic=${TOPIC}`, '--kind=spec'], {
        cwd: root, env: { HOME: home, DEV_CONTEXT_PATH: alt }, now: () => NOW, write: s => { raw += s },
      })
      assert.equal(code, 0, raw)
      assert.equal(JSON.parse(readFileSync(alt, 'utf8')).topics[TOPIC].reviewBaseline, '')
      assert.ok(readFileSync(JSON.parse(raw).workContextPath).equals(readFileSync(alt)))
    })
  })

  describe('오류', () => {
    test('잘못된 토픽 이름 → 비-0', () => {
      writeContext(root, { [TOPIC]: topicData() })
      const { code, out } = snapshot('spec', '__proto__')
      assert.notEqual(code, 0)
      assert.equal(out.ok, false)
    })

    test('읽기 전용 입력 파일이 없으면 비-0', () => {
      writeContext(root, { [TOPIC]: topicData({ reviewBaseline: '', spec: `${TRACKED_DIR}/missing.md` }) })
      const { code, out } = snapshot('plan')
      assert.notEqual(code, 0)
      assert.match(out.error, /input/)
    })

    test('git 저장소가 아니면 비-0', () => {
      writeContext(root, { [TOPIC]: topicData({ reviewBaseline: '' }) })
      removeRepo(join(root, '.git'))
      const { code, out } = snapshot('spec')
      assert.notEqual(code, 0)
      assert.match(out.error, /git/)
    })

    test('baseline 기록 명령이 실패하면 비-0', () => {
      writeContext(root, { [TOPIC]: topicData() })
      writeFileSync(join(root, '.harness/scripts/dev-context.js'), 'process.exit(3)\n')
      const { code, out } = snapshot('spec')
      assert.notEqual(code, 0)
      assert.match(out.error, /reviewBaseline/)
    })
  })

  test('자식 프로세스 실행: HOME 아래 기록을 만들고 exit 0', () => {
    writeContext(root, { [TOPIC]: topicData({ reviewBaseline: '' }) })
    const r = spawnSync(process.execPath, [SCRIPT, 'snapshot', `--topic=${TOPIC}`, '--kind=plan'], {
      cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, DEV_CONTEXT_PATH: '' },
    })
    assert.equal(r.status, 0, r.stdout)
    const out = JSON.parse(r.stdout)
    assert.ok(out.record.startsWith(join(home, '.cache/harness-review-guard/')))
    assert.match(out.finalPath, /^docs\/_local\/topics\/demo\/plan-review-\d{12}\.md$/)
  })
})
