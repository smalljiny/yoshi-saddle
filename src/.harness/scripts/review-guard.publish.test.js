// review-guard.publish.test.js — 보고서 발행(§3.4, publish 하위 명령)과 단계별 실패·중단 결과 테스트
// 상태 쓰기는 fixture 저장소의 .harness/scripts/dev-context.js 자식 프로세스로만 하므로, 그 자리에
// 실제 스크립트로 위임하는 래퍼를 두어 특정 단계만 실패시키거나 프로세스를 중단시킨다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, renameSync, symlinkSync, linkSync, chmodSync, mkdirSync, unlinkSync, lstatSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main } from './review-guard.js'
import { stampEngine, moveNoClobber } from './review-guard-lib.js'
import { tmpdir } from 'node:os'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, readJson,
  TOPIC, TOPIC_DIR, CONTEXT_PATH,
} from './review-guard-fixture.js'

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(SCRIPTS_DIR, 'review-guard.js')
const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_PLAN = `${TOPIC_DIR}/plan-review-261130100000.md`
const OLD_SPEC = `${TOPIC_DIR}/spec-review-261130090000.md`
const WRAPPER_CONFIG = '.harness/scripts/dev-context.wrapper.json'

function callMain(root, home, argv, stdin = '') {
  let raw = ''
  const code = main(argv, {
    cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s }, readStdin: () => stdin,
  })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return { code, out: JSON.parse(raw) }
}

// CLI를 자식 프로세스로 실행한다(래퍼가 이 프로세스를 강제 종료하는 중단 시나리오용)
function runCli(root, home, argv) {
  const r = spawnSync(process.execPath, [SCRIPT, ...argv], { cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home } })
  return { status: r.status, signal: r.signal, stdout: r.stdout }
}

// 이전 회차 두 종류 보고서·두 포인터·baseline이 있는 <phase>:reviewing 토픽
function prepare(root, phase) {
  touch(root, OLD_PLAN, 'previous plan round\n')
  touch(root, OLD_SPEC, 'previous spec round\n')
  writeContext(root, {
    [TOPIC]: topicData({
      phase, status: 'reviewing', reviewBaseline: 'plan-review-261130100000.md', planReview: OLD_PLAN, specReview: OLD_SPEC,
    }),
  })
}

// dev-context.js를 규칙 기반 래퍼로 바꾼다. rules: [{ sub, call(1부터, 0=매번), action, path? }]
// action — fail: 위임하지 않고 exit 1 / killBefore: 위임하지 않고 부모 프로세스 SIGKILL / create: 위임 뒤 path 파일 생성 / kill: 위임 뒤 부모 프로세스 SIGKILL
function installWrapper(root, rules) {
  const scripts = join(root, '.harness/scripts')
  renameSync(join(scripts, 'dev-context.js'), join(scripts, 'dev-context.real.js'))
  writeFileSync(join(root, WRAPPER_CONFIG), JSON.stringify({ rules, counts: {} }))
  writeFileSync(join(scripts, 'dev-context.js'), [
    "import { spawnSync } from 'node:child_process'",
    "import { readFileSync, writeFileSync } from 'node:fs'",
    "import { fileURLToPath } from 'node:url'",
    "const cfgPath = fileURLToPath(new URL('./dev-context.wrapper.json', import.meta.url))",
    "const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))",
    'const sub = process.argv[2]',
    'const n = (cfg.counts[sub] ?? 0) + 1',
    'cfg.counts[sub] = n',
    'writeFileSync(cfgPath, JSON.stringify(cfg))',
    'const hits = cfg.rules.filter(r => r.sub === sub && (r.call === 0 || r.call === n))',
    "if (hits.some(r => r.action === 'fail')) process.exit(1)",
    "if (hits.some(r => r.action === 'killBefore')) { process.kill(process.ppid, 'SIGKILL'); process.exit(1) }",
    "const real = fileURLToPath(new URL('./dev-context.real.js', import.meta.url))",
    "const r = spawnSync(process.execPath, [real, ...process.argv.slice(2)], { stdio: 'inherit' })",
    "for (const h of hits.filter(h => h.action === 'create')) writeFileSync(h.path, 'reviewer wrote this\\n')",
    "if (hits.some(h => h.action === 'kill')) process.kill(process.ppid, 'SIGKILL')",
    'process.exit(r.status ?? 1)',
    '',
  ].join('\n'))
}

function removeWrapper(root) {
  const scripts = join(root, '.harness/scripts')
  renameSync(join(scripts, 'dev-context.real.js'), join(scripts, 'dev-context.js'))
}

const notReady = kind => buildReport(kind, {
  decision: 'NOT READY', marks: ['FAIL', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS'], fixes: ['- fix it'],
})
const withNote = kind => buildReport(kind, {
  decision: 'READY WITH NOTE', marks: ['NOTE', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS'], notes: ['- note'],
})

for (const kind of ['plan', 'spec']) {
  describe(`publish (${kind})`, () => {
    let root
    let home
    let snap
    const field = kind === 'plan' ? 'planReview' : 'specReview'
    const oldPointer = kind === 'plan' ? OLD_PLAN : OLD_SPEC
    beforeEach(() => {
      root = makeGitRepo()
      home = makeHome()
      prepare(root, kind)
      snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, `--kind=${kind}`]).out
    })
    afterEach(() => {
      removeRepo(root)
      removeRepo(home)
    })

    const exists = rel => existsSync(join(root, rel))
    const topicOf = () => readJson(root, CONTEXT_PATH).topics[TOPIC]
    const publishArgs = ({ engine = 'codex', beforeJson } = {}) => [
      'publish', `--topic=${TOPIC}`, `--kind=${kind}`, `--pending=${snap.pendingPath}`, `--final=${snap.finalPath}`,
      `--engine=${engine}`, `--record=${snap.record}`, `--before-json=${beforeJson ?? JSON.stringify(snap)}`,
    ]
    const publish = opts => callMain(root, home, publishArgs(opts))
    const select = () => callMain(root, home, ['select', `--topic=${TOPIC}`, `--kind=${kind}`]).out
    const assertPreserved = () => {
      const t = topicOf()
      assert.equal(`${t.phase}:${t.status}`, `${kind}:reviewing`)
      assert.equal(t[field], oldPointer)
    }

    describe('성공 경로 (T6.1)', () => {
      for (const engine of ['codex', 'antigravity', 'claude']) {
        test(`${engine}: Engine 줄 삽입 → 포인터 기록 → 최종 이름 → 상태 전이, 기록 삭제`, () => {
          touch(root, snap.pendingPath, buildReport(kind))
          const { code, out } = publish({ engine })
          assert.equal(code, 0)
          assert.equal(out.ok, true)
          assert.equal(out.stage, kind === 'plan' ? 4 : 3)
          assert.equal(out.report, snap.finalPath)
          assert.equal(out.decision, 'READY')
          assert.equal(exists(snap.pendingPath), false)
          const lines = readFileSync(join(root, snap.finalPath), 'utf8').split('\n')
          const i = lines.indexOf('- Decision: READY')
          assert.equal(lines[i + 1], `- Engine: ${engine}`)
          assert.equal(lines.filter(l => l.startsWith('- Engine:')).length, 1)
          const t = topicOf()
          assert.equal(t[field], snap.finalPath)
          assert.equal(`${t.phase}:${t.status}`, kind === 'plan' ? 'plan:confirmed' : 'spec:reviewing')
          assert.equal(existsSync(snap.record), false)
          assert.equal(out.pendingRemoved, true)
        })
      }

      test('NOT READY·READY WITH NOTE 판정을 그대로 내고 plan은 판정대로 전이한다', () => {
        touch(root, snap.pendingPath, notReady(kind))
        const { code, out } = publish()
        assert.equal(code, 0)
        assert.equal(out.decision, 'NOT READY')
        assert.equal(`${topicOf().phase}:${topicOf().status}`, kind === 'plan' ? 'plan:ready' : 'spec:reviewing')
      })

      test('READY WITH NOTE는 plan을 confirmed로 전이한다', () => {
        touch(root, snap.pendingPath, withNote(kind))
        const { out } = publish()
        assert.equal(out.decision, 'READY WITH NOTE')
        if (kind === 'plan') assert.equal(topicOf().status, 'confirmed')
      })

      test('리뷰어가 넣은 Engine 줄은 지우고 실제 엔진 한 줄만 남긴다', () => {
        const content = buildReport(kind).replace('- Decision: READY', '- Engine: forged\n- Decision: READY')
        touch(root, snap.pendingPath, content)
        assert.equal(publish({ engine: 'claude' }).out.ok, true)
        const engines = readFileSync(join(root, snap.finalPath), 'utf8').split('\n').filter(l => l.startsWith('- Engine:'))
        assert.deepEqual(engines, ['- Engine: claude'])
      })

      test('발행 직후 select가 그 보고서를 반환한다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        publish()
        assert.equal(select().report, snap.finalPath)
      })
    })

    describe('0–2 실패 (T6.2)', () => {
      const assertRolledBack = out => {
        assert.equal(exists(snap.pendingPath), false)
        assert.ok(exists(`${snap.finalPath}.rejected`))
        assert.equal(exists(snap.finalPath), false)
        assertPreserved()
        assert.equal(existsSync(snap.record), false)
        assert.equal(out.recordRemoved, true)
        assert.equal(select().report, null)
      }

      test('0 수락 실패 → stage 0, other', () => {
        touch(root, snap.pendingPath, buildReport(kind, { title: '# Wrong' }))
        const { code, out } = publish()
        assert.equal(code, 1)
        assert.equal(out.ok, false)
        assert.equal(out.stage, 0)
        assert.equal(out.class, 'other')
        assert.ok(out.reasons.length > 0)
        assertRolledBack(out)
      })

      test('0 pending 없음 → stage 0, other, 기록 삭제', () => {
        const { code, out } = publish()
        assert.equal(code, 1)
        assert.equal(out.stage, 0)
        assert.match(out.reasons[0], /pending report was not written/)
        assert.equal(existsSync(snap.record), false)
        assertPreserved()
      })

      test('0 pending이 심볼릭 링크면 거부한다', () => {
        touch(root, `${TOPIC_DIR}/elsewhere.md`, buildReport(kind))
        symlinkSync(join(root, `${TOPIC_DIR}/elsewhere.md`), join(root, snap.pendingPath))
        const { out } = publish()
        assert.equal(out.stage, 0)
        assert.match(out.reasons[0], /regular file/)
      })

      test('0 pending에 하드 링크가 더 있으면 거부한다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        linkSync(join(root, snap.pendingPath), join(root, `${TOPIC_DIR}/alias.md`))
        const { out } = publish()
        assert.equal(out.stage, 0)
        assert.deepEqual(out.reasons, ['pending report has multiple hard links'])
      })

      test('0 실패에서 pending 이름 변경이 실패하면 복구 불가로 끝나고 기록을 남긴다', () => {
        touch(root, snap.pendingPath, buildReport(kind, { title: '# Wrong' }))
        const dir = join(root, TOPIC_DIR)
        chmodSync(dir, 0o555)
        try {
          const { code, out } = publish()
          assert.equal(code, 1)
          assert.equal(out.stage, 0)
          assert.equal(out.unrecoverable, true)
          assert.match(out.renameError, /failed to rename .*\.pending/)
          assert.deepEqual(out.renamed, [])
          assert.ok(existsSync(snap.record))
        } finally {
          chmodSync(dir, 0o755)
        }
        assert.ok(exists(snap.pendingPath))
      })

      test('2 set-field 비-0 → stage 2, other', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        installWrapper(root, [{ sub: 'set-field', call: 0, action: 'fail' }])
        const { code, out } = publish()
        assert.equal(code, 1)
        assert.equal(out.stage, 2)
        assert.equal(out.class, 'other')
        assertRolledBack(out)
      })
    })

    describe('3 충돌 (T6.3)', () => {
      test('2 뒤·3 전에 최종 이름 파일이 생기면 포인터를 실행 전 값으로 복원하고 충돌 파일은 보존한다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        installWrapper(root, [{ sub: 'set-field', call: 1, action: 'create', path: join(root, snap.finalPath) }])
        const { code, out } = publish()
        assert.equal(code, 1)
        assert.equal(out.ok, false)
        assert.equal(out.stage, 3)
        assert.equal(out.class, 'tamper')
        assert.equal(out.collision, snap.finalPath)
        assert.equal(out.pointerRestored, true)
        assert.equal(readFileSync(join(root, snap.finalPath), 'utf8'), 'reviewer wrote this\n')
        assert.equal(exists(snap.pendingPath), false)
        assert.ok(exists(`${snap.finalPath}.rejected`))
        assertPreserved()
        assert.notEqual(select().report, snap.finalPath)
        assert.equal(existsSync(snap.record), false)
      })

      test('사전 검사에서 충돌이 잡히면 2를 실행하지 않고 같은 결과를 낸다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        touch(root, snap.finalPath, 'reviewer wrote this\n')
        installWrapper(root, [])
        const { out } = publish()
        assert.equal(out.stage, 3)
        assert.equal(out.class, 'tamper')
        assert.equal(out.collision, snap.finalPath)
        assert.equal(out.pointerRestored, true)
        const counts = readJson(root, WRAPPER_CONFIG).counts
        assert.equal(counts['set-field'] ?? 0, 0)
        assert.equal(readFileSync(join(root, snap.finalPath), 'utf8'), 'reviewer wrote this\n')
        assertPreserved()
        assert.notEqual(select().report, snap.finalPath)
      })

      test('포인터 복원 set-field가 비-0이면 복구 불가로 끝나고 기록을 남긴다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        installWrapper(root, [
          { sub: 'set-field', call: 1, action: 'create', path: join(root, snap.finalPath) },
          { sub: 'set-field', call: 2, action: 'fail' },
        ])
        const { code, out } = publish()
        assert.equal(code, 1)
        assert.equal(out.stage, 3)
        assert.equal(out.class, 'tamper')
        assert.equal(out.unrecoverable, true)
        assert.equal(out.pointerRestored, false)
        assert.match(out.recoverCommand, /review-guard\.js recover --topic=demo/)
        assert.match(out.recoverCommand, new RegExp(`--review-value=${oldPointer}`))
        assert.ok(existsSync(snap.record))
        // 포인터가 충돌 파일을 가리킨 채 남으므로 충돌 파일을 .rejected로 바꿔 select가 고르지 못하게 한다
        assert.equal(exists(snap.finalPath), false)
        assert.equal(out.collisionRenamed, `${snap.finalPath}.rejected.1`)
        assert.equal(readFileSync(join(root, out.collisionRenamed), 'utf8'), 'reviewer wrote this\n')
        assert.ok(exists(`${snap.finalPath}.rejected`))
        assert.equal(topicOf()[field], snap.finalPath)
        assert.equal(select().report, null)
      })

      test('포인터 복원에 성공하면 충돌 파일 이름을 바꾸지 않는다(collisionRenamed null)', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        touch(root, snap.finalPath, 'reviewer wrote this\n')
        assert.equal(publish().out.collisionRenamed, null)
      })

      test('최종 이름이 깨진 심볼릭 링크여도 사전 검사가 충돌로 잡는다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        symlinkSync(join(root, 'nowhere'), join(root, snap.finalPath))
        installWrapper(root, [])
        const { out } = publish()
        assert.equal(readJson(root, WRAPPER_CONFIG).counts['set-field'] ?? 0, 0)
        assert.equal(out.stage, 3)
        assert.equal(out.class, 'tamper')
        assert.equal(out.collision, snap.finalPath)
      })
    })

    describe('입력 검증', () => {
      test('--topic과 before-json.topic이 다르면 파일·상태를 바꾸지 않고 비-0', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        const { code, out } = publish({ beforeJson: JSON.stringify({ ...snap, topic: 'other' }) })
        assert.equal(code, 1)
        assert.match(out.error, /--topic does not match/)
        assert.ok(exists(snap.pendingPath))
        assert.ok(existsSync(snap.record))
      })

      test('--final이 before-json.finalPath와 다르면 비-0', () => {
        const { code, out } = publish({ beforeJson: JSON.stringify({ ...snap, finalPath: `${TOPIC_DIR}/${kind}-review-261130120001.md` }) })
        assert.equal(code, 1)
        assert.match(out.error, /--final does not match/)
      })

      test('--engine 값이 세 엔진 밖이면 비-0', () => {
        const { code, out } = publish({ engine: 'gpt' })
        assert.equal(code, 1)
        assert.match(out.error, /--engine/)
      })

      test('--pending이 --final + .pending이 아니면 비-0', () => {
        const args = publishArgs().map(a => (a.startsWith('--pending=') ? `--pending=${snap.finalPath}.tmp` : a))
        const { code, out } = callMain(root, home, args)
        assert.equal(code, 1)
        assert.match(out.error, /--pending/)
      })

      test('--final이 다른 디렉토리이거나 다른 종류 이름이면 비-0', () => {
        const other = kind === 'plan' ? 'spec' : 'plan'
        for (const final of [`docs/${kind}-review-261130120000.md`, `${TOPIC_DIR}/${other}-review-261130120000.md`]) {
          const args = publishArgs({ beforeJson: JSON.stringify({ ...snap, finalPath: final, pendingPath: `${final}.pending` }) })
            .map(a => (a.startsWith('--final=') ? `--final=${final}` : a.startsWith('--pending=') ? `--pending=${final}.pending` : a))
          const { code, out } = callMain(root, home, args)
          assert.equal(code, 1)
          assert.match(out.error, /--final/)
        }
      })

      test('--record가 기록 루트 밖이면 비-0', () => {
        const args = publishArgs().map(a => (a.startsWith('--record=') ? `--record=${join(home, 'run-x')}` : a))
        const { code, out } = callMain(root, home, args)
        assert.equal(code, 1)
        assert.match(out.error, /--record must be a run directory/)
      })

      test('--before-json=-는 stdin에서 읽는다', () => {
        touch(root, snap.pendingPath, buildReport(kind))
        const { code } = callMain(root, home, publishArgs({ beforeJson: '-' }), JSON.stringify(snap))
        assert.equal(code, 0)
      })
    })
  })
}

describe('publish 4 실패 (T6.4)', () => {
  let root
  let home
  let snap
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    prepare(root, 'plan')
    snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  const topicOf = () => readJson(root, CONTEXT_PATH).topics[TOPIC]
  const cases = [['READY', () => buildReport('plan'), 'confirmed'], ['NOT READY', () => notReady('plan'), 'ready']]
  for (const [decision, content, next] of cases) {
    test(`${decision}: stage 4·published, 보고서·planReview 보존, plan:reviewing 유지, 래퍼 제거 뒤 ${next}로 전이`, () => {
      touch(root, snap.pendingPath, content())
      installWrapper(root, [{ sub: 'update-state', call: 0, action: 'fail' }])
      const { code, out } = callMain(root, home, [
        'publish', `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, `--final=${snap.finalPath}`,
        '--engine=antigravity', `--record=${snap.record}`, `--before-json=${JSON.stringify(snap)}`,
      ])
      assert.equal(code, 2)
      assert.equal(out.ok, false)
      assert.equal(out.stage, 4)
      assert.equal(out.published, true)
      assert.equal(out.report, snap.finalPath)
      assert.equal(out.decision, decision)
      assert.ok(existsSync(join(root, snap.finalPath)))
      assert.equal(existsSync(join(root, `${snap.finalPath}.rejected`)), false)
      assert.equal(existsSync(join(root, snap.pendingPath)), false)
      assert.equal(topicOf().planReview, snap.finalPath)
      assert.equal(`${topicOf().phase}:${topicOf().status}`, 'plan:reviewing')
      assert.equal(existsSync(snap.record), false)
      const selected = callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=plan']).out
      assert.equal(selected.report, snap.finalPath)
      assert.equal(selected.decision, decision)
      removeWrapper(root)
      const r = spawnSync(process.execPath, ['.harness/scripts/dev-context.js', 'update-state', `--topic=${TOPIC}`,
        '--phase=plan', `--status=${next}`], { cwd: root, encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: join(root, CONTEXT_PATH) } })
      assert.equal(r.status, 0, r.stderr)
      assert.equal(`${topicOf().phase}:${topicOf().status}`, `plan:${next}`)
    })
  }
})

describe('중단 결과 (T6.5)', () => {
  let root
  let home
  let snap
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    prepare(root, 'plan')
    snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
    touch(root, snap.pendingPath, buildReport('plan'))
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  const topicOf = () => readJson(root, CONTEXT_PATH).topics[TOPIC]
  const publishCli = () => runCli(root, home, [
    'publish', `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, `--final=${snap.finalPath}`,
    '--engine=codex', `--record=${snap.record}`, `--before-json=${JSON.stringify(snap)}`,
  ])

  test('(j) 2 직후 중단: select none, 다음 snapshot이 pending을 정리하고 다른 이름을 고른다', () => {
    installWrapper(root, [{ sub: 'set-field', call: 1, action: 'kill' }])
    const r = publishCli()
    assert.equal(r.signal, 'SIGKILL')
    assert.equal(topicOf().planReview, snap.finalPath)
    assert.equal(`${topicOf().phase}:${topicOf().status}`, 'plan:reviewing')
    assert.ok(existsSync(join(root, snap.pendingPath)))
    assert.equal(existsSync(join(root, snap.finalPath)), false)
    assert.equal(callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=plan']).out.report, null)
    removeWrapper(root)
    const next = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
    assert.ok(next.renamed.some(x => x.from === snap.pendingPath))
    assert.ok(existsSync(join(root, `${snap.finalPath}.rejected`)))
    assert.notEqual(next.finalPath, snap.finalPath)
  })

  test('(k) 3 직후·4 직전 중단: select가 그 보고서를 반환한다', () => {
    installWrapper(root, [{ sub: 'update-state', call: 1, action: 'killBefore' }])
    const r = publishCli()
    assert.equal(r.signal, 'SIGKILL')
    assert.ok(existsSync(join(root, snap.finalPath)))
    assert.equal(topicOf().planReview, snap.finalPath)
    assert.equal(`${topicOf().phase}:${topicOf().status}`, 'plan:reviewing')
    const selected = callMain(root, home, ['select', `--topic=${TOPIC}`, '--kind=plan']).out
    assert.equal(selected.report, snap.finalPath)
    assert.equal(selected.decision, 'READY')
  })
})

describe('stampEngine', () => {
  test('Decision 줄 다음에 Engine 줄을 넣는다', () => {
    assert.equal(stampEngine('# T\n- Decision: READY\n\nbody', 'codex'), '# T\n- Decision: READY\n- Engine: codex\n\nbody')
  })

  test('기존 Engine 줄은 모두 지운다', () => {
    assert.equal(stampEngine('- Engine: x\n- Decision: READY\n- Engine: y\n', 'claude'), '- Decision: READY\n- Engine: claude\n')
  })

  test('수락 규칙과 같은 판정 줄만 본다("- Decision:X"는 판정 줄이 아님)', () => {
    assert.equal(stampEngine('- Decision:X\n- Decision: READY\nb', 'codex'), '- Decision:X\n- Decision: READY\n- Engine: codex\nb')
  })

  test('CRLF 줄 끝도 줄로 나눈다', () => {
    assert.equal(stampEngine('# T\r\n- Decision: READY\r\nbody', 'codex'), '# T\n- Decision: READY\n- Engine: codex\nbody')
  })
})

describe('moveNoClobber', () => {
  let dir
  beforeEach(() => {
    dir = join(tmpdir(), `move-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    mkdirSync(dir)
    writeFileSync(join(dir, 'a'), 'A')
  })
  afterEach(() => removeRepo(dir))

  const errno = code => Object.assign(new Error(code), { code })
  const fsWith = overrides => ({ linkSync, renameSync, unlinkSync, lstatSync, ...overrides })

  test('하드 링크로 이동하고 원래 이름을 지운다', () => {
    assert.deepEqual(moveNoClobber(join(dir, 'a'), join(dir, 'b')), { status: 'ok', pendingRemoved: true })
    assert.equal(readFileSync(join(dir, 'b'), 'utf8'), 'A')
    assert.equal(existsSync(join(dir, 'a')), false)
  })

  test('대상이 있으면 collision', () => {
    writeFileSync(join(dir, 'b'), 'B')
    assert.deepEqual(moveNoClobber(join(dir, 'a'), join(dir, 'b')), { status: 'collision' })
    assert.equal(readFileSync(join(dir, 'b'), 'utf8'), 'B')
  })

  for (const code of ['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV']) {
    test(`하드 링크 미지원(${code}): 대상이 없으면 rename으로 이동한다`, () => {
      const fs = fsWith({ linkSync: () => { throw errno(code) } })
      assert.deepEqual(moveNoClobber(join(dir, 'a'), join(dir, 'b'), fs), { status: 'ok', pendingRemoved: true })
      assert.equal(readFileSync(join(dir, 'b'), 'utf8'), 'A')
      assert.equal(existsSync(join(dir, 'a')), false)
    })
  }

  test('하드 링크 미지원: 대상이 있으면(깨진 심볼릭 링크 포함) collision이고 rename하지 않는다', () => {
    symlinkSync(join(dir, 'nowhere'), join(dir, 'b'))
    let renamed = false
    const fs = fsWith({ linkSync: () => { throw errno('EPERM') }, renameSync: () => { renamed = true } })
    assert.deepEqual(moveNoClobber(join(dir, 'a'), join(dir, 'b'), fs), { status: 'collision' })
    assert.equal(renamed, false)
  })

  test('하드 링크 미지원: rename 실패는 error', () => {
    const fs = fsWith({ linkSync: () => { throw errno('EXDEV') }, renameSync: () => { throw errno('EACCES') } })
    const r = moveNoClobber(join(dir, 'a'), join(dir, 'b'), fs)
    assert.equal(r.status, 'error')
    assert.match(r.error, /EACCES/)
  })

  test('목록 밖 오류 코드는 rename으로 넘어가지 않고 error', () => {
    let renamed = false
    const fs = fsWith({ linkSync: () => { throw errno('EACCES') }, renameSync: () => { renamed = true } })
    assert.equal(moveNoClobber(join(dir, 'a'), join(dir, 'b'), fs).status, 'error')
    assert.equal(renamed, false)
  })

  test('원래 이름 삭제가 실패하면 pendingRemoved false', () => {
    const fs = fsWith({ unlinkSync: () => { throw errno('EACCES') } })
    assert.deepEqual(moveNoClobber(join(dir, 'a'), join(dir, 'b'), fs), { status: 'ok', pendingRemoved: false })
    assert.ok(existsSync(join(dir, 'b')))
  })
})

describe('publish 1단계 쓰기 실패', () => {
  let root
  let home
  let snap
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    prepare(root, 'plan')
    snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  test('pending에 쓸 수 없으면 stage 1 other이고 사유에 I/O 오류 메시지가 붙는다', { skip: process.getuid?.() === 0 }, () => {
    touch(root, snap.pendingPath, buildReport('plan'))
    chmodSync(join(root, snap.pendingPath), 0o444)
    const { code, out } = callMain(root, home, [
      'publish', `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, `--final=${snap.finalPath}`,
      '--engine=codex', `--record=${snap.record}`, `--before-json=${JSON.stringify(snap)}`,
    ])
    assert.equal(code, 1)
    assert.equal(out.stage, 1)
    assert.equal(out.class, 'other')
    assert.match(out.reasons[0], /^failed to write the Engine line: .*EACCES/)
    assert.equal(existsSync(join(root, snap.finalPath)), false)
  })
})
