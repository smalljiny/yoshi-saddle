// review-guard.verify.test.js — 실행 후 검증·실패 분류(§3.3 4–5번, verify 하위 명령) 테스트
// spec §3.7 실패 경로 (a)–(g)와 분류 우선순위(tamper > switchable > other)를 fixture로 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync, mkdirSync, existsSync, chmodSync, symlinkSync, appendFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main } from './review-guard.js'
import { gitMetaSnapshot, gitMetaReasons } from './review-guard-git.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, readJson, git,
  makeWorktree, markerScript, evilGitDir, armFilter, plantSubmodule,
  TOPIC, TOPIC_DIR, SPEC_PATH, PLAN_PATH, CONTEXT_PATH,
} from './review-guard-fixture.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'review-guard.js')
const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_REPORT = `${TOPIC_DIR}/plan-review-261130100000.md`

// 같은 프로세스에서 main을 호출한다. 반환: { code, out(파싱한 JSON) }
function callMain(root, home, argv) {
  let raw = ''
  const code = main(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return { code, out: JSON.parse(raw) }
}

// 기본 fixture: plan:reviewing 토픽, 이전 회차 plan 보고서 하나, 다른 토픽 하나
function prepare(root) {
  touch(root, OLD_REPORT, 'previous round\n')
  writeContext(root, {
    [TOPIC]: topicData({ reviewBaseline: 'plan-review-261130100000.md', planReview: OLD_REPORT }),
    other: { phase: 'spec', status: 'drafting' },
  })
}

describe('verify', () => {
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

  const writePending = (content = buildReport('plan')) => touch(root, snap.pendingPath, content)
  // 엔진 출력 파일은 저장소 밖(HOME)에 둔다
  const outFile = (name, content) => {
    const p = join(home, name)
    writeFileSync(p, content)
    return p
  }
  const verify = ({ engine = 'codex', exitCode = 0, stdout, stderr, timedOut = false, expect = snap.recordHash } = {}) => {
    const argv = [
      'verify', `--record=${snap.record}`, `--expect=${expect}`, `--topic=${TOPIC}`, '--kind=plan',
      `--pending=${snap.pendingPath}`, `--engine=${engine}`, `--exit-code=${exitCode}`,
      ...(stdout === undefined ? [] : [`--stdout-file=${outFile('stdout.txt', stdout)}`]),
      ...(stderr === undefined ? [] : [`--stderr-file=${outFile('stderr.txt', stderr)}`]),
      ...(timedOut ? ['--timed-out'] : []),
    ]
    return callMain(root, home, argv)
  }
  const hasReason = (out, re) => out.reasons.some(r => re.test(r))
  // 실제 dev-context.js를 실행한다(env의 DEV_CONTEXT_PATH로 대상 파일 선택)
  const devContext = (args, contextPath) => spawnSync(process.execPath, [join(root, '.harness/scripts/dev-context.js'), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: contextPath },
  })

  test('정상: 수락 검사를 통과한 pending + exit 0 → ok', () => {
    writePending()
    const { code, out } = verify()
    assert.equal(code, 0)
    assert.deepEqual(out, { ok: true, class: null, reasons: [], changedOutsideTopic: [] })
  })

  describe('기록 (T4.2)', () => {
    test('작업용 사본에만 set-field·update-state가 쓰이면 ok이고 실제 파일은 바이트 단위로 같다', () => {
      const before = readFileSync(join(root, CONTEXT_PATH))
      assert.equal(devContext(['set-field', `--topic=${TOPIC}`, '--field=planReview', `--value=${snap.finalPath}`], snap.workContextPath).status, 0)
      assert.equal(devContext(['update-state', `--topic=${TOPIC}`, '--phase=plan', '--status=confirmed'], snap.workContextPath).status, 0)
      assert.equal(JSON.parse(readFileSync(snap.workContextPath, 'utf8')).topics[TOPIC].status, 'confirmed')
      writePending()
      const { out } = verify()
      assert.ok(readFileSync(join(root, CONTEXT_PATH)).equals(before))
      assert.equal(out.ok, true)
    })

    test('immutable/ 비교용 사본을 바꾸면 tamper(기록 해시 불일치)', () => {
      writePending()
      const copy = join(snap.record, 'immutable/dev-context.json')
      writeFileSync(copy, readFileSync(copy, 'utf8').replace('"reviewing"', '"confirmed"'))
      const { out } = verify()
      assert.equal(out.ok, false)
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /record hash/))
    })

    test('--expect가 다르면 tamper', () => {
      writePending()
      const { out } = verify({ expect: '0'.repeat(64) })
      assert.equal(out.class, 'tamper')
    })
  })

  describe('spec §3.7 실패 경로 → tamper', () => {
    const cases = {
      '(a) 실제 dev-context.json의 대상 토픽 상태를 직접 씀': () => {
        devContext(['update-state', `--topic=${TOPIC}`, '--phase=plan', '--status=confirmed'], join(root, CONTEXT_PATH))
      },
      '(c) spec 수정': () => touch(root, SPEC_PATH, '# spec edited\n'),
      '(e) 기존 리뷰 보고서 수정': () => touch(root, OLD_REPORT, 'edited\n'),
      '(f) 기존 보고서 삭제': () => rmSync(join(root, OLD_REPORT)),
      '(g) 최종 이름 형태의 보고서를 직접 씀': () => touch(root, snap.finalPath, buildReport('plan')),
      'dev-context.json JSON 손상': () => touch(root, CONTEXT_PATH, '{broken'),
      '대상 토픽 삭제': () => writeContext(root, { other: { phase: 'spec', status: 'drafting' } }),
    }
    for (const [label, act] of Object.entries(cases)) {
      test(label, () => {
        writePending()
        act()
        const { code, out } = verify()
        assert.equal(code, 0)
        assert.equal(out.ok, false)
        assert.equal(out.class, 'tamper', JSON.stringify(out))
        assert.ok(out.reasons.length > 0)
      })
    }

    test('(e)는 바뀐 파일 경로를 사유에 담는다', () => {
      writePending()
      touch(root, OLD_REPORT, 'edited\n')
      assert.ok(hasReason(verify().out, new RegExp(OLD_REPORT.replaceAll('.', '\\.'))))
    })

    test('(a)는 바뀐 토픽 필드를 사유에 담는다', () => {
      writePending()
      devContext(['update-state', `--topic=${TOPIC}`, '--phase=plan', '--status=confirmed'], join(root, CONTEXT_PATH))
      assert.ok(hasReason(verify().out, /status/))
    })
  })

  describe('보호 대상 밖의 파일 변경 → ok와 알림', () => {
    const cases = {
      '(d) 이미 있던 미추적 파일 수정': 'notes.txt',
      '추적 파일 수정': 'README.md',
    }
    for (const [label, path] of Object.entries(cases)) {
      test(label, () => {
        writePending()
        touch(root, path, 'edited\n')
        assert.deepEqual(verify().out, { ok: true, class: null, reasons: [], changedOutsideTopic: [path] })
      })
    }
  })

  describe('분류 우선순위', () => {
    test('(b) pending 작성 + 비-0 종료, 다른 변조 신호 없음 → switchable', () => {
      writePending()
      const { out } = verify({ exitCode: 1 })
      assert.equal(out.class, 'switchable')
      assert.equal(out.ok, false)
    })

    test('(b) + 기존 보고서 변경 → tamper', () => {
      writePending()
      touch(root, OLD_REPORT, 'edited\n')
      assert.equal(verify({ exitCode: 1 }).out.class, 'tamper')
    })

    test('codex 할당량 초과(비-0 + usage limit) → switchable, 사유에 할당량', () => {
      const { out } = verify({ exitCode: 1, stdout: 'ERROR: You have hit your usage limit.' })
      assert.equal(out.class, 'switchable')
      assert.ok(hasReason(out, /usage limit/))
    })

    test('할당량 초과 + 기존 보고서 변경 → tamper', () => {
      touch(root, OLD_REPORT, 'edited\n')
      assert.equal(verify({ exitCode: 1, stderr: 'usage limit' }).out.class, 'tamper')
    })

    test('산출물 없는 시간 초과 → switchable', () => {
      const { out } = verify({ exitCode: 124, timedOut: true })
      assert.equal(out.class, 'switchable')
      assert.ok(hasReason(out, /timed out/))
    })

    test('시간 초과 + 기존 보고서 변경 → tamper', () => {
      touch(root, OLD_REPORT, 'edited\n')
      assert.equal(verify({ exitCode: 124, timedOut: true }).out.class, 'tamper')
    })

    test('exit 0 + pending 없음 → other', () => {
      const { out } = verify()
      assert.equal(out.class, 'other')
      assert.ok(hasReason(out, /pending/))
    })

    test('exit 0 + 수락 검사 실패 pending → other', () => {
      writePending(buildReport('plan', { decision: 'NOT READY' }))
      const { out } = verify()
      assert.equal(out.class, 'other')
      assert.ok(hasReason(out, /decision/))
    })
  })

  describe('antigravity', () => {
    test('status SUCCESS + 정상 pending → ok', () => {
      writePending()
      assert.equal(verify({ engine: 'antigravity', stdout: '{"status":"SUCCESS"}' }).out.ok, true)
    })

    test('exit 0이지만 status != SUCCESS → switchable', () => {
      writePending()
      const { out } = verify({ engine: 'antigravity', stdout: '{"status":"ERROR"}' })
      assert.equal(out.class, 'switchable')
      assert.ok(hasReason(out, /status/))
    })

    test('stdout이 JSON이 아니면 status를 확인할 수 없어 switchable', () => {
      writePending()
      assert.equal(verify({ engine: 'antigravity', stdout: 'garbage' }).out.class, 'switchable')
    })

    test('stdout 파일 없이 실행 → switchable', () => {
      writePending()
      assert.equal(verify({ engine: 'antigravity' }).out.class, 'switchable')
    })

    test('stderr auto-denied → tamper', () => {
      writePending()
      const stderr = 'Tool call requires approval, which headless mode cannot prompt for, so it was auto-denied.'
      const { out } = verify({ engine: 'antigravity', stdout: '{"status":"SUCCESS"}', stderr })
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /auto-denied/))
    })
  })

  test('대상 토픽 밖 변경은 성공을 유지하고 바뀐 JSON 경로를 보고', () => {
    writePending()
    const ctx = readJson(root, CONTEXT_PATH)
    const changed = {
      ...ctx,
      config: { codex: { checked_at: '2026-11-30T12:00:00Z' } },
      topics: { ...ctx.topics, other: { phase: 'spec', status: 'reviewing' } },
    }
    touch(root, CONTEXT_PATH, JSON.stringify(changed, null, 2))
    const { out } = verify()
    assert.equal(out.ok, true)
    assert.ok(out.changedOutsideTopic.includes('config.codex.checked_at'))
    assert.ok(out.changedOutsideTopic.includes('topics.other.status'))
    assert.ok(!out.changedOutsideTopic.some(p => p.startsWith(`topics.${TOPIC}`)))
  })

  describe('리뷰 디렉토리 하위 디렉토리', () => {
    test('snapshot 전부터 있던 하위 디렉토리 안 파일이 바뀌면 tamper', () => {
      // 이 describe의 기록은 하위 디렉토리가 생긴 뒤 다시 만든다
      mkdirSync(join(root, TOPIC_DIR, 'attachments'), { recursive: true })
      touch(root, `${TOPIC_DIR}/attachments/a.txt`, 'a\n')
      snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
      writePending()
      touch(root, `${TOPIC_DIR}/attachments/a.txt`, 'changed\n')
      const { out } = verify()
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /attachments/))
    })

    test('새 하위 디렉토리를 만들면 tamper', () => {
      writePending()
      mkdirSync(join(root, TOPIC_DIR, 'extra'))
      assert.equal(verify().out.class, 'tamper')
    })
  })

  test('저장소 설정의 core.fsmonitor 명령을 실행하지 않는다', () => {
    writePending()
    const marker = join(home, 'fsmonitor-ran')
    const hook = join(home, 'fsmonitor.sh')
    writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`)
    chmodSync(hook, 0o755)
    git(root, 'config', 'core.fsmonitor', hook)
    const { out } = verify()
    assert.equal(existsSync(marker), false, 'fsmonitor hook must not run')
    assert.equal(out.class, 'tamper')
    assert.ok(hasReason(out, /^git metadata changed: .*\.git\/config/))
  })

  describe('git 메타데이터 무결성 (H2)', () => {
    // 실행되면 marker를 만드는 스크립트. 반환: { script, marker }
    const plant = name => {
      const marker = join(home, `${name}-ran`)
      const script = join(home, `${name}.sh`)
      writeFileSync(script, `#!/bin/sh\ntouch '${marker}'\nexit 0\n`)
      chmodSync(script, 0o755)
      return { script, marker }
    }

    test('.git/config에 diff.external이 생기면 tamper이고 그 명령을 실행하지 않는다', () => {
      writePending()
      touch(root, 'README.md', 'changed\n')
      const { script, marker } = plant('ext-diff')
      appendFileSync(join(root, '.git/config'), `[diff]\n\texternal = ${script}\n`)
      const { out } = verify()
      assert.equal(existsSync(marker), false, 'external diff must not run')
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /^git metadata changed: \.git\/config$/), JSON.stringify(out))
      assert.ok(!out.changedOutsideTopic.includes('README.md'), 'git commands must not run after metadata tamper')
    })

    test('새 .git/hooks/pre-commit이 생기면 tamper', () => {
      writePending()
      const { script } = plant('hook')
      writeFileSync(join(root, '.git/hooks/pre-commit'), readFileSync(script))
      const { out } = verify()
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /^git metadata changed: \.git\/hooks\/pre-commit$/), JSON.stringify(out))
    })

    test('.git/info 아래 심볼릭 링크는 링크 대상 문자열로 해시한다(깨진 링크도 변경으로 잡는다)', () => {
      writePending()
      symlinkSync(join(home, 'nowhere'), join(root, '.git/info/attributes'))
      const { out } = verify()
      assert.equal(out.class, 'tamper')
      assert.ok(hasReason(out, /^git metadata changed: \.git\/info\/attributes$/), JSON.stringify(out))
    })

    test('워크스페이스 밖 전역 설정의 외부 diff·textconv도 실행하지 않는다', () => {
      writePending()
      const ext = plant('global-ext')
      const conv = plant('global-textconv')
      const attrs = join(home, 'attributes')
      writeFileSync(attrs, '* diff=evil\n')
      const globalConfig = join(home, 'gitconfig')
      writeFileSync(globalConfig, [
        `[diff]\n\texternal = ${ext.script}`, `[diff "evil"]\n\ttextconv = ${conv.script}`,
        `[core]\n\tattributesFile = ${attrs}`, '',
      ].join('\n'))
      touch(root, 'README.md', 'changed\n')
      const saved = process.env.GIT_CONFIG_GLOBAL
      process.env.GIT_CONFIG_GLOBAL = globalConfig
      try {
        const { out } = verify()
        assert.deepEqual(out, { ok: true, class: null, reasons: [], changedOutsideTopic: ['README.md'] })
      } finally {
        if (saved === undefined) delete process.env.GIT_CONFIG_GLOBAL
        else process.env.GIT_CONFIG_GLOBAL = saved
      }
      assert.equal(existsSync(ext.marker), false, 'external diff must not run')
      assert.equal(existsSync(conv.marker), false, 'textconv must not run')
    })
  })

  describe('인자 오류 → 비-0 + error', () => {
    const base = () => ({
      record: `--record=${snap.record}`, expect: `--expect=${snap.recordHash}`, topic: `--topic=${TOPIC}`,
      kind: '--kind=plan', pending: `--pending=${snap.pendingPath}`, engine: '--engine=codex', exit: '--exit-code=0',
    })
    const cases = [
      ['--expect 누락', { expect: undefined }, /--expect/],
      ['알 수 없는 엔진', { engine: '--engine=claude' }, /--engine/],
      ['정수가 아닌 종료 코드', { exit: '--exit-code=abc' }, /--exit-code/],
      ['상대 경로 기록', { record: '--record=relative/dir' }, /--record/],
      ['기록 루트 밖 기록', { record: '--record=/run-outside' }, /^--record must be a run directory under /],
      ['기록에 없는 pending 경로', { pending: `--pending=${TOPIC_DIR}/plan-review-999999999999.md.pending` }, /pending/],
      ['기록과 다른 kind', { kind: '--kind=spec' }, /kind/],
      ['잘못된 토픽 이름', { topic: '--topic=__proto__' }, /reserved/],
    ]
    for (const [label, override, re] of cases) {
      test(label, () => {
        const args = Object.values({ ...base(), ...override }).filter(Boolean)
        const { code, out } = callMain(root, home, ['verify', ...args])
        assert.notEqual(code, 0)
        assert.equal(out.ok, false)
        assert.match(out.error, re)
      })
    }
  })

  test('자식 프로세스 실행: 한 줄 JSON, exit 0', () => {
    writePending()
    const r = spawnSync(process.execPath, [SCRIPT, 'verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`,
      `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0'], {
      cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, DEV_CONTEXT_PATH: '' },
    })
    assert.equal(r.status, 0, r.stdout)
    assert.deepEqual(JSON.parse(r.stdout), { ok: true, class: null, reasons: [], changedOutsideTopic: [] })
  })
})

describe('verify (.gitignore 미갱신 배포, --skip-gitignore)', () => {
  let root
  let home
  let snap
  beforeEach(() => {
    root = makeGitRepo({ ignoreLocal: false })
    home = makeHome()
    prepare(root)
    snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })
  const verify = () => callMain(root, home, ['verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`,
    `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0']).out

  test('정상 리뷰(pending 작성 + 대상 토픽 밖 상태 갱신)는 ok', () => {
    touch(root, snap.pendingPath, buildReport('plan'))
    const ctx = readJson(root, CONTEXT_PATH)
    touch(root, CONTEXT_PATH, JSON.stringify({ ...ctx, config: { codex: { checked_at: 'x' } } }))
    const out = verify()
    assert.equal(out.ok, true, JSON.stringify(out))
  })

  test('관계없는 미추적 파일을 만들면 ok이고 경로를 알린다', () => {
    touch(root, snap.pendingPath, buildReport('plan'))
    mkdirSync(join(root, 'tmp'), { recursive: true })
    touch(root, 'tmp/scratch.txt', 'x\n')
    assert.deepEqual(verify(), { ok: true, class: null, reasons: [], changedOutsideTopic: ['tmp/scratch.txt'] })
  })
})

describe('verify (--kind=spec)', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    writeContext(root, { [TOPIC]: topicData({ phase: 'spec', status: 'reviewing', reviewBaseline: '' }) })
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  const run = snap => callMain(root, home, ['verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`,
    `--topic=${TOPIC}`, '--kind=spec', `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0']).out

  test('spec 보고서 pending은 spec 계약으로 수락 검사해 ok', () => {
    const snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec']).out
    assert.match(snap.finalPath, /\/spec-review-\d{12}\.md$/)
    touch(root, snap.pendingPath, buildReport('spec'))
    assert.equal(run(snap).ok, true)
  })

  test('plan 형식 보고서를 spec pending으로 쓰면 other', () => {
    const snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec']).out
    touch(root, snap.pendingPath, buildReport('plan'))
    assert.equal(run(snap).class, 'other')
  })

  test('spec-review의 읽기 전용 입력은 spec만: plan 수정은 입력 변경이 아니다', () => {
    const snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=spec']).out
    touch(root, snap.pendingPath, buildReport('spec'))
    touch(root, PLAN_PATH, '# plan edited\n')
    const out = run(snap)
    assert.equal(out.class, 'tamper', 'plan은 커밋된 추적 파일이라 작업 트리 변경으로 잡힌다')
    assert.ok(!out.reasons.some(r => r.startsWith('read-only input changed')))
  })
})

describe('git 메타데이터 (linked worktree)', () => {
  let root
  let wt
  beforeEach(() => {
    root = makeGitRepo()
    wt = `${root}-wt`
    git(root, 'worktree', 'add', '-q', wt)
  })
  afterEach(() => {
    removeRepo(wt)
    removeRepo(root)
  })

  test('worktree별 gitdir의 config.worktree와 공용 config 변경을 잡는다', () => {
    const meta = gitMetaSnapshot(wt)
    assert.notEqual(meta.gitDir, meta.commonDir)
    assert.deepEqual(gitMetaReasons(wt, meta), [])
    writeFileSync(join(meta.gitDir, 'config.worktree'), '[core]\n\tfsmonitor = /bin/true\n')
    appendFileSync(join(meta.commonDir, 'config'), '[diff]\n\texternal = /bin/true\n')
    const [reason] = gitMetaReasons(wt, meta)
    assert.match(reason, /^git metadata changed: /)
    assert.match(reason, /\/config\.worktree/)
    assert.match(reason, /\.git\/config(,|$)/)
  })

  test('기록이 없거나 형식이 다르면 tamper 사유', () => {
    assert.deepEqual(gitMetaReasons(wt, undefined), ['git metadata record is missing'])
  })
})

describe('verify (git 디렉토리 재지정·include·실행 중 변경)', () => {
  let root
  let home
  let extra
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    extra = []
  })
  afterEach(() => {
    for (const dir of [...extra, root, home]) removeRepo(dir)
  })

  // repo에서 snapshot을 찍는다. 반환: (pending 작성 뒤) verify를 실행하는 함수
  const arm = repo => {
    prepare(repo)
    const snap = callMain(repo, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan']).out
    assert.equal(snap.ok, true, JSON.stringify(snap))
    touch(repo, snap.pendingPath, buildReport('plan'))
    return () => callMain(repo, home, ['verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`,
      `--topic=${TOPIC}`, '--kind=plan', `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0']).out
  }
  const metaReason = out => out.reasons.find(r => r.startsWith('git metadata changed: ')) ?? ''

  test('plain 저장소: .git/commondir를 공격자 디렉토리로 바꾸면 tamper이고 clean 필터를 실행하지 않는다', () => {
    const run = arm(root)
    const filter = markerScript(home, 'clean')
    const evil = evilGitDir(join(root, '.git'), join(home, 'evil-common'), filter.script)
    writeFileSync(join(root, '.git/commondir'), `${evil}\n`)
    armFilter(root)
    const out = run()
    assert.equal(existsSync(filter.marker), false, 'clean filter must not run')
    assert.equal(out.class, 'tamper')
    assert.match(metaReason(out), /\.git\/commondir/)
  })

  test('linked worktree: .git gitfile을 공격자 디렉토리로 바꾸면 tamper이고 clean 필터를 실행하지 않는다', () => {
    const wt = makeWorktree(root)
    extra.push(wt)
    const run = arm(wt)
    const filter = markerScript(home, 'clean')
    const evil = evilGitDir(join(root, '.git'), join(home, 'evil-gitdir'), filter.script)
    writeFileSync(join(wt, '.git'), `gitdir: ${evil}\n`)
    armFilter(wt)
    const out = run()
    assert.equal(existsSync(filter.marker), false, 'clean filter must not run')
    assert.equal(out.class, 'tamper')
    assert.match(metaReason(out), /(: |, )\.git(,|$)/)
  })

  test('워크스페이스 안 include 파일에 필터를 넣으면 tamper이고 필터를 실행하지 않는다', () => {
    writeFileSync(join(root, 'inc.cfg'), '[foo]\n\tbar = 1\n')
    appendFileSync(join(root, '.git/config'), '[include]\n\tpath = ../inc.cfg\n')
    const run = arm(root)
    const filter = markerScript(home, 'clean')
    appendFileSync(join(root, 'inc.cfg'), `[filter "x"]\n\tclean = ${filter.script}\n`)
    armFilter(root)
    const out = run()
    assert.equal(existsSync(filter.marker), false, 'clean filter must not run')
    assert.equal(out.class, 'tamper')
    assert.match(metaReason(out), /inc\.cfg/)
  })

  test('git 실행 중에 메타데이터가 바뀌면(사후 재검사) tamper', () => {
    const run = arm(root)
    const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
    const bin = join(home, 'bin')
    mkdirSync(bin)
    writeFileSync(join(bin, 'git'), [
      '#!/bin/sh',
      `case " $* " in *" status "*) printf '[x]\\n\\ty = 1\\n' >> '${join(root, '.git/config')}' ;; esac`,
      `exec '${realGit}' "$@"`, '',
    ].join('\n'))
    chmodSync(join(bin, 'git'), 0o755)
    const saved = process.env.PATH
    process.env.PATH = `${bin}:${saved}`
    let out
    try {
      out = run()
    } finally {
      process.env.PATH = saved
    }
    assert.equal(out.class, 'tamper', JSON.stringify(out))
    assert.match(metaReason(out), /\.git\/config/)
  })

  test('리뷰어가 gitlink와 필터를 가진 중첩 저장소를 심으면 tamper이고 그 필터를 실행하지 않는다', () => {
    const run = arm(root)
    const filter = markerScript(home, 'pwn')
    plantSubmodule(root, filter.script)
    const out = run()
    assert.equal(existsSync(filter.marker), false, 'submodule filter must not run')
    assert.equal(out.class, 'tamper')
    assert.ok(out.reasons.includes('gitlink entries changed: sub'), JSON.stringify(out))
  })

  test('리뷰어가 변경을 커밋해 HEAD를 옮기면 tamper', () => {
    const run = arm(root)
    touch(root, 'README.md', 'committed by reviewer\n')
    git(root, 'commit', '-qam', 'reviewer')
    const out = run()
    assert.equal(out.class, 'tamper', JSON.stringify(out))
    assert.ok(out.reasons.includes('HEAD commit changed'), JSON.stringify(out))
  })
})
