// review-guard.reject.test.js — 실패 산출물 무효화와 상태·리뷰 필드 복구(§3.3 6번, reject·recover 하위 명령) 테스트
// 대상 토픽과 실행 전 값은 메인 세션이 가진 값(--topic, snapshot stdout)만 쓰는지를 fixture로 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, renameSync, copyFileSync, mkdirSync, chmodSync, symlinkSync, lstatSync, linkSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main } from './review-guard.js'
import { parseArgs, parseReviewPairs, rejectFile } from './review-guard-lib.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, readJson,
  TOPIC, TOPIC_DIR, CONTEXT_PATH,
} from './review-guard-fixture.js'

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(SCRIPTS_DIR, 'review-guard.js')
const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_PLAN = `${TOPIC_DIR}/plan-review-261130100000.md`
const OLD_SPEC = `${TOPIC_DIR}/spec-review-261130090000.md`

// 같은 프로세스에서 main을 호출한다. 반환: { code, out(파싱한 JSON) }
function callMain(root, home, argv, stdin = '') {
  let raw = ''
  const code = main(argv, {
    cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s }, readStdin: () => stdin,
  })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return { code, out: JSON.parse(raw) }
}

// 기본 fixture: plan:reviewing 토픽, 두 종류의 이전 회차 보고서와 두 포인터, 다른 토픽 하나
function prepare(root) {
  touch(root, OLD_PLAN, 'previous plan round\n')
  touch(root, OLD_SPEC, 'previous spec round\n')
  writeContext(root, {
    [TOPIC]: topicData({ reviewBaseline: 'plan-review-261130100000.md', planReview: OLD_PLAN, specReview: OLD_SPEC }),
    other: { phase: 'spec', status: 'drafting' },
  })
}

// 실제 dev-context.json의 대상 토픽을 리뷰어가 직접 쓴 것처럼 바꾼다
function editTopic(root, fn) {
  const ctx = readJson(root, CONTEXT_PATH)
  ctx.topics[TOPIC] = fn(ctx.topics[TOPIC])
  writeFileSync(join(root, CONTEXT_PATH), JSON.stringify(ctx, null, 2))
}

const topicOf = root => readJson(root, CONTEXT_PATH).topics[TOPIC]

// 저장소의 dev-context.js를 특정 하위 명령만 exit 1로 만드는 래퍼로 바꾼다(나머지는 실제 스크립트로 위임)
function installFailingWrapper(root, failing) {
  const scripts = join(root, '.harness/scripts')
  renameSync(join(scripts, 'dev-context.js'), join(scripts, 'dev-context.real.js'))
  writeFileSync(join(scripts, 'dev-context.js'), [
    "import { spawnSync } from 'node:child_process'",
    "import { fileURLToPath } from 'node:url'",
    `if (${JSON.stringify(failing)}.includes(process.argv[2])) process.exit(1)`,
    "const real = fileURLToPath(new URL('./dev-context.real.js', import.meta.url))",
    "const r = spawnSync(process.execPath, [real, ...process.argv.slice(2)], { stdio: 'inherit' })",
    'process.exit(r.status ?? 1)',
    '',
  ].join('\n'))
}

describe('reject / recover', () => {
  let root
  let home
  let snap
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    prepare(root)
    snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  const at = name => `${TOPIC_DIR}/${name}`
  const exists = rel => existsSync(join(root, rel))
  const rejectArgs = ({ topic = TOPIC, expect = snap.recordHash, record = true, beforeJson } = {}) => [
    'reject', `--topic=${topic}`, '--kind=plan', `--review-dir=${snap.reviewDir}`, `--pending=${snap.pendingPath}`,
    `--before-json=${beforeJson ?? JSON.stringify(snap)}`,
    ...(record ? [`--record=${snap.record}`, `--expect=${expect}`] : []),
  ]
  const reject = opts => callMain(root, home, rejectArgs(opts))
  // 기록 해시가 맞지 않도록 immutable/ 비교용 사본을 리뷰어 값으로 바꾼다
  const tamperRecordCopy = () => {
    const copy = join(snap.record, 'immutable/dev-context.json')
    const ctx = JSON.parse(readFileSync(copy, 'utf8'))
    Object.assign(ctx.topics[TOPIC], { status: 'confirmed', planReview: snap.finalPath, specReview: '' })
    writeFileSync(copy, JSON.stringify(ctx))
  }
  // 리뷰어가 실제 파일에 상태와 두 포인터를 직접 씀
  const directWrite = status => editTopic(root, t => ({
    ...t, status, planReview: snap.finalPath, specReview: `${TOPIC_DIR}/spec-review-261130120005.md`, extra: 'x',
  }))
  const assertRestored = () => {
    const t = topicOf(root)
    assert.equal(`${t.phase}:${t.status}`, 'plan:reviewing')
    assert.equal(t.planReview, OLD_PLAN)
    assert.equal(t.specReview, OLD_SPEC)
  }

  describe('파일 무효화 (T5.1)', () => {
    test('pending과 실행 전 목록 밖의 두 종류 보고서(확장자 무관)를 .rejected로 바꾸고 기존 파일은 그대로 둔다', () => {
      touch(root, snap.pendingPath, buildReport('plan'))
      touch(root, at('plan-review-261130120009.md'), 'forged final\n')
      touch(root, at('spec-review-261130120010.md.tmp'), 'stray\n')
      touch(root, at('scratch.txt'), 'not a report\n')
      touch(root, OLD_PLAN, 'edited (e)\n')
      const { code, out } = reject()
      assert.equal(code, 0)
      assert.equal(out.ok, true)
      assert.equal(exists(snap.pendingPath), false)
      assert.ok(exists(`${snap.finalPath}.rejected`))
      assert.ok(exists(at('plan-review-261130120009.md.rejected')))
      assert.ok(exists(at('spec-review-261130120010.md.tmp.rejected')))
      assert.ok(exists(at('scratch.txt')))
      assert.equal(readFileSync(join(root, OLD_PLAN), 'utf8'), 'edited (e)\n')
      assert.ok(exists(OLD_SPEC))
      assert.deepEqual(out.renamed.map(r => r.from).sort(), [
        snap.pendingPath, at('plan-review-261130120009.md'), at('spec-review-261130120010.md.tmp'),
      ].sort())
    })

    test('이미 .rejected가 있으면 .rejected.<n>', () => {
      touch(root, snap.pendingPath, 'p\n')
      touch(root, `${snap.finalPath}.rejected`, 'older\n')
      // 실행 전 목록에 없던 .rejected는 이미 무효 형태라 다시 바꾸지 않는다
      const { out } = reject()
      assert.ok(exists(`${snap.finalPath}.rejected.1`))
      assert.equal(readFileSync(join(root, `${snap.finalPath}.rejected`), 'utf8'), 'older\n')
      assert.equal(out.renamed.length, 1)
    })

    test('기록이 변조돼도(--expect 불일치) 같은 이름 변경 결과', () => {
      touch(root, snap.pendingPath, 'p\n')
      touch(root, at('plan-review-261130120009.md'), 'forged\n')
      const { out } = reject({ expect: '0'.repeat(64) })
      assert.equal(out.ok, true)
      assert.ok(exists(`${snap.finalPath}.rejected`))
      assert.ok(exists(at('plan-review-261130120009.md.rejected')))
      assert.ok(exists(OLD_PLAN))
    })

    test('--topic이 before-json.topic과 다르면 파일·상태를 바꾸지 않고 비-0', () => {
      touch(root, snap.pendingPath, 'p\n')
      directWrite('confirmed')
      const before = readFileSync(join(root, CONTEXT_PATH), 'utf8')
      const { code, out } = reject({ topic: 'other' })
      assert.equal(code, 1)
      assert.equal(out.ok, false)
      assert.ok(exists(snap.pendingPath))
      assert.equal(readFileSync(join(root, CONTEXT_PATH), 'utf8'), before)
      assert.ok(existsSync(snap.record))
    })

    test('--before-json=- 이면 stdin에서 읽는다', () => {
      touch(root, snap.pendingPath, 'p\n')
      const { code } = callMain(root, home, rejectArgs({ beforeJson: '-' }), JSON.stringify(snap))
      assert.equal(code, 0)
      assert.ok(exists(`${snap.finalPath}.rejected`))
    })

    test('기록 경로가 기록 루트 밖이면 아무것도 바꾸지 않고 비-0', () => {
      touch(root, snap.pendingPath, 'p\n')
      const args = rejectArgs().map(a => (a.startsWith('--record=') ? `--record=${root}` : a))
      const { code } = callMain(root, home, args)
      assert.equal(code, 1)
      assert.ok(exists(snap.pendingPath))
      assert.ok(existsSync(root))
    })

    test('before-json이 JSON이 아니거나 형식이 틀리면 비-0이고 파일을 바꾸지 않는다', () => {
      touch(root, snap.pendingPath, 'p\n')
      const variants = [
        '{broken',
        JSON.stringify({ ...snap, pre: { phase: 'plan' } }),
        JSON.stringify({ ...snap, beforeList: 'x' }),
        JSON.stringify({ ...snap, kind: 'spec' }),
        JSON.stringify({ ...snap, pendingPath: `${TOPIC_DIR}/other.md.pending` }),
      ]
      for (const beforeJson of variants) assert.equal(reject({ beforeJson }).code, 1, beforeJson)
      assert.ok(exists(snap.pendingPath))
    })
    test('실행 전 포인터가 없는 파일 이름을 가리키고 리뷰어가 그 이름을 만들면 .rejected (발행 2 직후 중단 뒤)', () => {
      const dangling = at('plan-review-261130110000.md')
      editTopic(root, t => ({ ...t, planReview: dangling }))
      const fresh = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
      assert.equal(fresh.pre.planReview, dangling)
      touch(root, dangling, buildReport('plan'))
      const args = ['reject', `--topic=${TOPIC}`, '--kind=plan', `--review-dir=${fresh.reviewDir}`,
        `--pending=${fresh.pendingPath}`, `--before-json=${JSON.stringify(fresh)}`,
        `--record=${fresh.record}`, `--expect=${fresh.recordHash}`]
      const { out } = callMain(root, home, args)
      assert.equal(out.ok, true)
      assert.equal(exists(dangling), false)
      assert.ok(exists(`${dangling}.rejected`))
    })

    test('--expect만 있고 --record가 없으면 비-0이고 파일을 바꾸지 않는다', () => {
      touch(root, snap.pendingPath, 'p\n')
      const args = rejectArgs({ record: false }).concat(`--expect=${snap.recordHash}`)
      assert.equal(callMain(root, home, args).code, 1)
      assert.ok(exists(snap.pendingPath))
    })

    test('이름 변경이 실패해도 상태를 복구하고, 기록을 남긴 복구 불가 형태로 renameError를 낸다', () => {
      touch(root, snap.pendingPath, 'p\n')
      directWrite('confirmed')
      const dir = join(root, TOPIC_DIR)
      chmodSync(dir, 0o555)
      let result
      try {
        result = reject()
      } finally {
        chmodSync(dir, 0o755)
      }
      const { code, out } = result
      assert.equal(code, 1)
      assert.equal(out.ok, false)
      assert.equal(out.unrecoverable, true)
      assert.match(out.renameError, /EACCES|permission/i)
      assert.match(out.recoverCommand, /recover --topic=demo/)
      assert.ok(existsSync(snap.record), 'record directory must be kept')
      assert.ok(exists(snap.pendingPath))
      assertRestored()
    })
  })

  describe('상태·리뷰 필드 복구 (T5.2)', () => {
    test('직접 쓰기로 plan:confirmed가 된 경우 비교용 사본 값으로 복구하고 기록을 지운다', () => {
      directWrite('confirmed')
      const { code, out } = reject()
      assert.equal(code, 0)
      assertRestored()
      assert.deepEqual(out.restored, ['phase:status', 'specReview', 'planReview'])
      assert.deepEqual(out.otherChangedFields, ['extra'])
      assert.equal(topicOf(root).extra, 'x')
      assert.equal(out.recordRemoved, true)
      assert.equal(existsSync(snap.record), false)
    })

    test('직접 쓰기로 plan:ready가 된 경우(실행 전보다 뒤 상태)도 plan:reviewing으로 복구', () => {
      directWrite('ready')
      const { out } = reject()
      assert.equal(out.ok, true)
      assertRestored()
    })

    test('두 필드 변경 + 기록 사본 변조(해시 불일치) → before-json.pre 값으로 복구', () => {
      directWrite('confirmed')
      tamperRecordCopy()
      const { out } = reject()
      assert.equal(out.ok, true)
      assertRestored()
      assert.equal(out.otherChangedFields, null)
      assert.equal(existsSync(snap.record), false)
    })

    test('실행 전에 없던 리뷰 필드는 빈 값으로 복구', () => {
      editTopic(root, ({ specReview, ...t }) => t)
      const fresh = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
      editTopic(root, t => ({ ...t, specReview: 'docs/x.md' }))
      const args = rejectArgs({ beforeJson: JSON.stringify(fresh) })
        .map(a => (a.startsWith('--record=') ? `--record=${fresh.record}` : a))
        .map(a => (a.startsWith('--expect=') ? `--expect=${fresh.recordHash}` : a))
        .map(a => (a.startsWith('--pending=') ? `--pending=${fresh.pendingPath}` : a))
      const { out } = callMain(root, home, args)
      assert.equal(out.ok, true)
      assert.equal(topicOf(root).specReview, '')
    })

    test('대상 토픽이 그대로면 상태를 쓰지 않는다', () => {
      const before = readFileSync(join(root, CONTEXT_PATH), 'utf8')
      const { out } = reject()
      assert.deepEqual(out.restored, [])
      assert.equal(readFileSync(join(root, CONTEXT_PATH), 'utf8'), before)
    })
  })

  describe('복구 불가 (T5.3)', () => {
    const assertUnrecoverable = ({ code, out }) => {
      assert.equal(code, 1)
      assert.equal(out.ok, false)
      assert.equal(out.unrecoverable, true)
      assert.equal(out.topic, TOPIC)
      assert.equal(out.record, snap.record)
      assert.deepEqual(out.pre, { phase: 'plan', status: 'reviewing', specReview: OLD_SPEC, planReview: OLD_PLAN })
      assert.match(out.recoverCommand, /--review-field=specReview .*--review-field=planReview/)
      assert.ok(existsSync(snap.record), 'record directory must be kept')
    }

    test('JSON 손상 → 복구하지 않고 기록을 남긴다(파일 무효화는 한다)', () => {
      touch(root, snap.pendingPath, 'p\n')
      writeFileSync(join(root, CONTEXT_PATH), '{broken')
      const r = reject()
      assertUnrecoverable(r)
      assert.ok(exists(`${snap.finalPath}.rejected`))
      assert.equal(readFileSync(join(root, CONTEXT_PATH), 'utf8'), '{broken')
    })

    test('대상 토픽 삭제 → 복구 불가', () => {
      editTopic(root, () => undefined)
      assertUnrecoverable(reject())
    })

    test('force-state 비-0 → 복구 불가', () => {
      directWrite('confirmed')
      installFailingWrapper(root, ['force-state'])
      assertUnrecoverable(reject())
    })

    test('set-field 비-0 → 복구 불가', () => {
      directWrite('confirmed')
      installFailingWrapper(root, ['set-field'])
      assertUnrecoverable(reject())
    })
  })

  describe('recover (T5.4)', () => {
    const recoverArgs = (pairs = [['specReview', OLD_SPEC], ['planReview', OLD_PLAN]], extra = []) => [
      'recover', `--topic=${TOPIC}`, `--record=${snap.record}`, '--phase=plan', '--status=reviewing',
      ...pairs.flatMap(([f, v]) => [`--review-field=${f}`, `--review-value=${v}`]), ...extra,
    ]

    test('복구 불가로 끝난 reject의 recoverCommand를 상태 파일 수정 뒤 그대로 실행하면 실행 전 값으로 돌아오고 기록이 지워진다', () => {
      directWrite('confirmed')
      tamperRecordCopy()
      const good = readFileSync(join(root, CONTEXT_PATH), 'utf8')
      writeFileSync(join(root, CONTEXT_PATH), '{broken')
      const { out } = reject()
      assert.equal(out.unrecoverable, true)
      // 사용자가 상태 파일을 고친다(리뷰어가 쓴 값은 남아 있음)
      writeFileSync(join(root, CONTEXT_PATH), good)
      // 저장소에 운영 스크립트를 두고 안내된 명령을 셸로 그대로 실행한다
      const scripts = join(root, '.harness/scripts')
      for (const f of ['review-guard.js', 'review-guard-lib.js', 'review-guard-git.js']) copyFileSync(join(SCRIPTS_DIR, f), join(scripts, f))
      mkdirSync(join(root, '.harness/contracts'), { recursive: true })
      const r = spawnSync('sh', ['-c', out.recoverCommand], { cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home } })
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.equal(JSON.parse(r.stdout).ok, true)
      assertRestored()
      assert.equal(existsSync(snap.record), false)
    })

    test('상태 파일이 아직 손상돼 있으면 비-0이고 기록을 남긴다', () => {
      writeFileSync(join(root, CONTEXT_PATH), '{broken')
      const { code, out } = callMain(root, home, recoverArgs())
      assert.equal(code, 1)
      assert.equal(out.unrecoverable, true)
      assert.ok(existsSync(snap.record))
    })

    test('검증 코드 변조로 reject를 못 돌린 경우: snapshot pre로 만든 recover로 복구', () => {
      directWrite('ready')
      const pairs = [['specReview', snap.pre.specReview], ['planReview', snap.pre.planReview]]
      const args = recoverArgs(pairs).map(a => (a === '--status=reviewing' ? `--status=${snap.pre.status}` : a))
      const { code, out } = callMain(root, home, args)
      assert.equal(code, 0)
      assert.equal(out.ok, true)
      assertRestored()
      assert.equal(existsSync(snap.record), false)
    })

    test('한 쌍만 주는 spec 형식은 그 필드만 복구한다', () => {
      directWrite('confirmed')
      const { out } = callMain(root, home, recoverArgs([['planReview', OLD_PLAN]]))
      assert.equal(out.ok, true)
      const t = topicOf(root)
      assert.equal(t.status, 'reviewing')
      assert.equal(t.planReview, OLD_PLAN)
      assert.equal(t.specReview, `${TOPIC_DIR}/spec-review-261130120005.md`)
    })

    test('빈 문자열 값으로 필드를 비운다', () => {
      directWrite('confirmed')
      const { out } = callMain(root, home, recoverArgs([['specReview', ''], ['planReview', OLD_PLAN]]))
      assert.equal(out.ok, true)
      assert.equal(topicOf(root).specReview, '')
    })

    test('인자 오류는 상태를 바꾸지 않고 비-0', () => {
      directWrite('confirmed')
      const before = readFileSync(join(root, CONTEXT_PATH), 'utf8')
      const bad = [
        recoverArgs([['specReview', 'a'], ['specReview', 'b']]),
        recoverArgs([['status', 'x']]),
        recoverArgs([]),
        recoverArgs([['planReview', 'a']], ['--review-field=specReview']),
        recoverArgs().filter(a => !a.startsWith('--topic=')),
        recoverArgs().filter(a => !a.startsWith('--phase=')),
      ]
      for (const args of bad) {
        assert.equal(callMain(root, home, args).code, 1, args.join(' '))
      }
      assert.equal(readFileSync(join(root, CONTEXT_PATH), 'utf8'), before)
      assert.ok(existsSync(snap.record))
    })

    test('CLI: 종료 코드와 한 줄 JSON', () => {
      directWrite('confirmed')
      const r = spawnSync(process.execPath, [SCRIPT, ...recoverArgs()], {
        cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home },
      })
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.equal(JSON.parse(r.stdout).ok, true)
      assertRestored()
    })
  })
})

describe('parseArgs / parseReviewPairs (T5.4)', () => {
  test('--review-field·--review-value는 반복을 순서대로 모은다', () => {
    const args = parseArgs(['--review-field=specReview', '--review-value=a', '--review-field=planReview', '--review-value='])
    assert.deepEqual(args['review-field'], ['specReview', 'planReview'])
    assert.deepEqual(args['review-value'], ['a', ''])
    assert.deepEqual(parseReviewPairs(args), { specReview: 'a', planReview: '' })
  })

  test('다른 키는 기존처럼 문자열', () => {
    assert.deepEqual(parseArgs(['--topic=t', '--flag']), { topic: 't', flag: true })
  })

  test('잘못된 쌍은 GuardError', () => {
    const cases = [
      [],
      ['--review-field=specReview'],
      ['--review-field=specReview', '--review-value=a', '--review-field=specReview', '--review-value=b'],
      ['--review-field=phase', '--review-value=a'],
      ['--review-field=specReview', '--review-value'],
      ['--review-field=specReview', '--review-value=a', '--review-field=planReview', '--review-value=b',
        '--review-field=x', '--review-value=c'],
    ]
    for (const argv of cases) assert.throws(() => parseReviewPairs(parseArgs(argv)), /review/, argv.join(' '))
  })
})

describe('rejectFile (덮어쓰지 않는 무효화)', () => {
  let dir
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'reject-file-'))
    writeFileSync(join(dir, 'r.md.pending'), 'P')
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  test('.rejected 자리에 깨진 심볼릭 링크가 있으면 덮어쓰지 않고 .rejected.1', () => {
    symlinkSync(join(dir, 'nowhere'), join(dir, 'r.md.rejected'))
    assert.equal(rejectFile(join(dir, 'r.md.pending')), join(dir, 'r.md.rejected.1'))
    assert.ok(lstatSync(join(dir, 'r.md.rejected')).isSymbolicLink())
    assert.equal(readFileSync(join(dir, 'r.md.rejected.1'), 'utf8'), 'P')
    assert.equal(existsSync(join(dir, 'r.md.pending')), false)
  })

  test('존재 검사 뒤 대상이 생기는 경쟁에서도 기존 대상을 덮어쓰지 않는다', () => {
    let raced = false
    const fs = {
      linkSync: (from, to) => {
        if (!raced) {
          raced = true
          writeFileSync(join(dir, 'r.md.rejected'), 'racer')
        }
        linkSync(from, to)
      },
    }
    assert.equal(rejectFile(join(dir, 'r.md.pending'), fs), join(dir, 'r.md.rejected.1'))
    assert.equal(readFileSync(join(dir, 'r.md.rejected'), 'utf8'), 'racer')
    assert.equal(readFileSync(join(dir, 'r.md.rejected.1'), 'utf8'), 'P')
  })

  test('원래 이름을 지우지 못하면 만든 대상 링크를 지우고 예외', () => {
    const fs = {
      unlinkSync: p => {
        if (p.endsWith('.pending')) throw Object.assign(new Error('denied'), { code: 'EACCES' })
        return unlinkSync(p)
      },
    }
    assert.throws(() => rejectFile(join(dir, 'r.md.pending'), fs), /failed to remove/)
    assert.equal(existsSync(join(dir, 'r.md.rejected')), false, 'created link must be removed')
    assert.equal(readFileSync(join(dir, 'r.md.pending'), 'utf8'), 'P')
  })
})
