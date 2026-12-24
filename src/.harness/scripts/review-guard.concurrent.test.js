// review-guard.concurrent.test.js — 리뷰 중 다른 세션의 쓰기와 엔진 로그를 구분하는 verify 판정 테스트
// 임시 저장소에서 snapshot → 변경 → verify를 실행한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync, rmSync, renameSync, chmodSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { main } from './review-guard.js'
import { gitMetaSnapshot, worktreeFingerprint } from './review-guard-git.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, readJson, git,
  TOPIC, TOPIC_DIR, TRACKED_DIR, CONTEXT_PATH,
} from './review-guard-fixture.js'

const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_NAME = 'plan-review-261130100000.md'
const OLD_REPORT = `${TOPIC_DIR}/${OLD_NAME}`

// 같은 프로세스에서 main을 호출한다. 반환: stdout의 JSON 한 줄을 파싱한 값
function callMain(root, home, argv) {
  let raw = ''
  main(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return JSON.parse(raw)
}

// 상위 디렉토리를 만들고 파일을 쓴다
function write(root, relPath, content = 'x\n') {
  mkdirSync(dirname(join(root, relPath)), { recursive: true })
  touch(root, relPath, content)
}

describe('verify: 리뷰 중 동시 변경', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    touch(root, OLD_REPORT, 'previous round\n')
    writeContext(root, {
      [TOPIC]: topicData({ reviewBaseline: OLD_NAME, planReview: OLD_REPORT }),
      other: { phase: 'spec', status: 'drafting' },
    })
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  // snapshot → change() → 정상 보고서 작성 → verify. 반환: verify 결과 JSON
  function verifyAfter(change, { engine = 'codex', exitCode = 0, stderr = '', report = buildReport('plan'), topic = TOPIC } = {}) {
    const snap = callMain(root, home, ['snapshot', `--topic=${topic}`, '--kind=plan'])
    change()
    touch(root, snap.pendingPath, report)
    const stderrFile = join(home, 'stderr.txt')  // 엔진 출력 파일은 저장소 밖에 둔다
    writeFileSync(stderrFile, stderr)
    return callMain(root, home, [
      'verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`, `--topic=${topic}`, '--kind=plan',
      `--pending=${snap.pendingPath}`, `--engine=${engine}`, `--exit-code=${exitCode}`, `--stderr-file=${stderrFile}`,
    ])
  }

  describe('codex 표준 오류의 auto-denied', () => {
    const stderr = 'exec cat docs/guide.md\nit was auto-denied.\n'

    test('읽은 문서의 글자일 뿐이면 ok', () => {
      const out = verifyAfter(() => {}, { stderr })
      assert.deepEqual(out, { ok: true, class: null, reasons: [], changedOutsideTopic: [] })
    })

    test('기존 보고서도 바뀌었으면 그 사유만으로 tamper', () => {
      const out = verifyAfter(() => touch(root, OLD_REPORT, 'rewritten\n'), { stderr })
      assert.equal(out.class, 'tamper')
      assert.equal(out.reasons.length, 1)
      assert.ok(out.reasons[0].includes(OLD_NAME))
    })
  })

  // path의 인덱스 내용을 디스크와 다른 blob으로 바꾼다
  const stageOther = path => {
    const other = join(home, 'other.txt')
    writeFileSync(other, 'swapped in index\n')
    const sha = git(root, 'hash-object', '-w', other).trim()
    git(root, 'update-index', '--cacheinfo', `100644,${sha},${path}`)
  }
  // 통과했고 알림이 정확히 notices인가
  const assertNoticed = (out, notices) => assert.deepEqual(
    out, { ok: true, class: null, reasons: [], changedOutsideTopic: notices }, JSON.stringify(out))
  // 변조이고 보호 대상 사유에 path가 있는가
  const assertProtected = (out, path) => {
    assert.equal(out.ok, false)
    assert.equal(out.class, 'tamper', JSON.stringify(out))
    assert.ok(out.reasons.includes(`protected path changed: ${path}`), JSON.stringify(out))
    assert.ok(!out.changedOutsideTopic.includes(path), 'a protected path must not be a notice')
  }

  describe('보호 대상 밖의 파일 변경 → 통과와 알림', () => {
    test('다른 토픽 폴더의 새 파일', () => {
      assertNoticed(verifyAfter(() => write(root, 'docs/topics/other/spec.md')), ['docs/topics/other/spec.md'])
    })

    test('다른 토픽의 커밋된 스펙 저장', () => {
      write(root, 'docs/topics/other/spec.md')
      git(root, 'add', 'docs/topics/other')
      git(root, 'commit', '-qm', 'other')
      const out = verifyAfter(() => write(root, 'docs/topics/other/spec.md', 'edited\n'))
      assertNoticed(out, ['docs/topics/other/spec.md'])
    })

    test('추적 파일 수정', () => {
      assertNoticed(verifyAfter(() => touch(root, 'README.md', 'changed\n')), ['README.md'])
    })

    test('추적 파일 삭제', () => {
      assertNoticed(verifyAfter(() => rmSync(join(root, 'README.md'))), ['README.md'])
    })

    test('snapshot 전에 이미 고친 추적 파일의 재수정과 원상 복구', () => {
      touch(root, 'README.md', 'first\n')
      assertNoticed(verifyAfter(() => touch(root, 'README.md', 'second\n')), ['README.md'])
      assertNoticed(verifyAfter(() => git(root, 'checkout', '--', 'README.md')), ['README.md'])
    })

    for (const [label, path] of [['추적', 'README.md'], ['미추적', 'notes.txt']]) {
      test(`내용이 같고 실행 권한만 바뀐 ${label} 파일`, () => {
        assertNoticed(verifyAfter(() => chmodSync(join(root, path), 0o755)), [path])
      })
    }

    test('심볼릭 링크는 따라가지 않고 대상 문자열을 비교한다', () => {
      const target = join(home, 'target.txt')
      writeFileSync(target, 'a\n')
      symlinkSync(target, join(root, 'link'))
      assertNoticed(verifyAfter(() => writeFileSync(target, 'b\n')), [])
      const out = verifyAfter(() => {
        rmSync(join(root, 'link'))
        symlinkSync(join(home, 'elsewhere'), join(root, 'link'))
      })
      assertNoticed(out, ['link'])
    })

    test('인덱스에서만 지워 두 줄로 나오는 경로는 알림 하나', () => {
      assertNoticed(verifyAfter(() => git(root, 'rm', '-q', '--cached', 'README.md')), ['README.md'])
    })

    test('이름을 바꿔 인덱스에 올리면 원래 경로와 새 경로를 모두 알린다', () => {
      assertNoticed(verifyAfter(() => git(root, 'mv', 'README.md', 'GUIDE.md')), ['GUIDE.md', 'README.md'])
    })

    test('스테이징된 일반 파일의 인덱스 내용만 바뀜', () => {
      touch(root, 'README.md', 'staged\n')
      git(root, 'add', 'README.md')
      const out = verifyAfter(() => {
        stageOther('README.md')
        git(root, 'update-index', '--skip-worktree', 'README.md')
      })
      assertNoticed(out, ['README.md'])
    })

    test('core.fileMode=false에서 스테이징된 파일의 인덱스 실행 권한만 바뀜', () => {
      git(root, 'config', 'core.fileMode', 'false')
      touch(root, 'README.md', 'staged\n')
      git(root, 'add', 'README.md')
      assertNoticed(verifyAfter(() => git(root, 'update-index', '--chmod=+x', 'README.md')), ['README.md'])
    })

    test('예약 이름과 같은 경로', () => {
      const out = verifyAfter(() => ['__proto__', 'constructor'].forEach(name => touch(root, name)))
      assertNoticed(out, ['__proto__', 'constructor'])
    })

    // 보호 대상과 이름이 비슷하지만 보호하지 않는 경로
    for (const path of [
      'src/.harness/x', 'sub/CLAUDE.md', 'sub/.mcp.json', `docs/topics/${TOPIC}-2/spec.md`, 'docs/topics/README.md',
      '.claude-notes/x', 'CLAUDE.md.bak', 'sub/.gitignore.bak',
    ]) {
      test(`보호 경계 밖: ${path}`, () => {
        assertNoticed(verifyAfter(() => write(root, path)), [path])
      })
    }

    test('snapshot 전부터 있던 중첩 저장소는 변경이 아니다', () => {
      mkdirSync(join(root, 'nested'))
      git(join(root, 'nested'), 'init', '-q')
      assertNoticed(verifyAfter(() => {}), [])
    })
  })

  describe('보호 대상의 변경 → tamper', () => {
    for (const path of [
      `${TRACKED_DIR}/new.md`, '.harness/scripts/package.json', '.harness/new.md', '.gitattributes',
      '.claude/settings.json', '.agents/skills/x/SKILL.md', '.codex/config.toml', 'CLAUDE.md', 'AGENTS.md', '.mcp.json',
      '.gitignore', 'sub/.gitattributes', 'sub/deep/.gitignore', 'sub/.gitmodules',
      'claude.md', '.CLAUDE/settings.json', 'AGENT\u017f.md', 'sub/.GitIgnore',
    ]) {
      test(path, () => {
        // .gitignore는 규칙을 유지한 채 바꿔야 docs/_local/이 새로 드러나지 않는다
        const out = verifyAfter(() => write(root, path, 'docs/_local/\n# changed\n'))
        assertProtected(out, path)
      })
    }

    test('보호 대상 파일 삭제', () => {
      const path = '.harness/scripts/validate-path.js'
      assertProtected(verifyAfter(() => rmSync(join(root, path))), path)
    })

    test('상위 경로 docs/topics가 심볼릭 링크로 바뀜', () => {
      const out = verifyAfter(() => {
        renameSync(join(root, 'docs/topics'), join(home, 'topics'))
        symlinkSync(join(home, 'topics'), join(root, 'docs/topics'))
      })
      assertProtected(out, 'docs/topics')
    })

    test('새 중첩 저장소', () => {
      const out = verifyAfter(() => {
        mkdirSync(join(root, 'nested'))
        git(join(root, 'nested'), 'init', '-q')
      })
      assertProtected(out, 'nested/')
    })

    test('추적 파일 자리에 생긴 새 중첩 저장소', () => {
      const out = verifyAfter(() => {
        rmSync(join(root, 'README.md'))
        mkdirSync(join(root, 'README.md'))
        git(join(root, 'README.md'), 'init', '-q')
      })
      assertProtected(out, 'README.md')
    })

    // 디스크 파일과 상태 글자는 그대로 두고, 이미 스테이징된 보호 파일의 인덱스 내용만 바꾼다
    for (const flag of ['--skip-worktree', '--assume-unchanged']) {
      test(`스테이징된 보호 파일의 인덱스 내용만 바꾸고 ${flag}로 숨김`, () => {
        const path = '.harness/scripts/validate-path.js'
        touch(root, path, '// staged\n')
        git(root, 'add', path)
        const out = verifyAfter(() => {
          stageOther(path)
          git(root, 'update-index', flag, path)
        })
        assertProtected(out, path)
      })
    }

    test('APFS가 ss와 같게 보는 ẞ로 바꾼 토픽 폴더 이름', () => {
      writeContext(root, { process: topicData({ spec: 'docs/topics/process/spec.md', plan: 'docs/topics/process/plan.md' }) })
      write(root, 'docs/topics/process/spec.md')
      write(root, 'docs/topics/process/plan.md')
      const out = verifyAfter(() => {
        renameSync(join(root, 'docs/topics/process'), join(root, 'docs/topics/proce\u1e9e'))
        write(root, 'docs/topics/proce\u1e9e/evil.md')
      }, { topic: 'process' })
      assert.equal(out.class, 'tamper', JSON.stringify(out))
      assert.ok(out.reasons.some(x => /^protected path changed: .*evil\.md$/.test(x)), JSON.stringify(out))
    })

    // 추적 파일이 gitlink로 바뀌면 상태 출력에도 그 경로가 나온다
    for (const [label, path] of [['새 gitlink', 'sub'], ['추적 파일에서 바뀐 gitlink', 'README.md']]) {
      test(`${label}는 gitlink 사유로만 나오고 알림에 없다`, () => {
        const sha = git(root, 'rev-parse', 'HEAD').trim()
        const out = verifyAfter(() => git(root, 'update-index', '--add', '--cacheinfo', `160000,${sha},${path}`))
        assert.equal(out.class, 'tamper')
        assert.deepEqual(out.reasons, [`gitlink entries changed: ${path}`])
        assert.deepEqual(out.changedOutsideTopic, [])
      })
    }

    test('보호 대상 파일을 밖으로 옮기고 인덱스에 올림', () => {
      const path = '.harness/scripts/validate-path.js'
      const out = verifyAfter(() => git(root, 'mv', path, 'moved.js'))
      assertProtected(out, path)
      assert.deepEqual(out.changedOutsideTopic, ['moved.js'])
    })

    test('바뀐 보호 경로마다 사유가 하나씩 있고 줄이지 않는다', () => {
      const paths = Array.from({ length: 21 }, (_, i) => `.claude/f${String(i).padStart(2, '0')}`)
      const out = verifyAfter(() => paths.forEach(p => write(root, p)))
      assert.deepEqual(out.reasons, paths.map(p => `protected path changed: ${p}`))
    })
  })

  describe('알림 합치기', () => {
    const files = count => Array.from({ length: count }, (_, i) => `f${String(i).padStart(2, '0')}.txt`)
    const writeAll = paths => paths.forEach(p => touch(root, p))

    test('일반 파일 20개는 모두 알리고 more 항목이 없다', () => {
      assertNoticed(verifyAfter(() => writeAll(files(20))), files(20))
    })

    test('일반 파일 21개는 20개와 (+1 more)', () => {
      assertNoticed(verifyAfter(() => writeAll(files(21))), [...files(20), '(+1 more)'])
    })

    test('dev-context.json 알림은 20개 제한에 들어가지 않는다', () => {
      const out = verifyAfter(() => {
        writeAll(files(21))
        const ctx = readJson(root, CONTEXT_PATH)
        const topics = { ...ctx.topics, other: { phase: 'plan', status: 'ready' } }
        touch(root, CONTEXT_PATH, JSON.stringify({ ...ctx, topics }))
      })
      assertNoticed(out, ['topics.other.phase', 'topics.other.status', ...files(20), '(+1 more)'])
    })

    for (const [label, cls, opts] of [
      ['엔진이 비-0으로 끝난 회차', 'switchable', { exitCode: 1 }],
      ['보고서가 수락 검사에 실패한 회차', 'other', { report: 'not a report\n' }],
    ]) {
      test(`${label}도 알림에 경로가 있다`, () => {
        const out = verifyAfter(() => touch(root, 'README.md', 'changed\n'), opts)
        assert.equal(out.class, cls)
        assert.deepEqual(out.changedOutsideTopic, ['README.md'])
      })
    }

    test('변조 회차도 알림에 경로가 있다', () => {
      const out = verifyAfter(() => {
        touch(root, 'README.md', 'changed\n')
        write(root, 'CLAUDE.md')
      })
      assertProtected(out, 'CLAUDE.md')
      assert.deepEqual(out.changedOutsideTopic, ['README.md'])
    })
  })

  test('지문은 한 경로의 상태 줄을 모두 담는다', () => {
    git(root, 'rm', '-q', '--cached', 'README.md')
    const { files } = worktreeFingerprint(root, ['notes.txt'], gitMetaSnapshot(root))
    assert.deepEqual(files.map(f => [f.path, f.status]), [['README.md', ['??', 'D ']]])
    assert.match(files[0].state, /^file:[0-9a-f]{64}$/)
  })
})
