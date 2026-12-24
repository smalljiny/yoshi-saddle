// review-guard.protection.test.js — 엔진이 자동으로 읽는 지침 파일과 숨은 변경의 verify 판정 테스트
// 임시 저장소에서 snapshot → 변경 → verify를 실행한다. 정상 보고서와 종료 코드 0을 주므로 실패 원인은 보호 대상 판정뿐이다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, appendFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { main } from './review-guard.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, git, headOf, rangeOf, withEnv,
  TOPIC, TOPIC_DIR, TRACKED_DIR,
} from './review-guard-fixture.js'

const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_NAME = 'plan-review-261130100000.md'
const OLD_REPORT = `${TOPIC_DIR}/${OLD_NAME}`
const ROOT_FILES = ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', 'AGENTS.override.md', 'GEMINI.md', '.mcp.json']

// 같은 프로세스에서 main을 호출한다. 반환: stdout의 JSON 한 줄을 파싱한 값
function callMain(root, home, argv) {
  let raw = ''
  main(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return JSON.parse(raw)
}

describe('verify: 보호 범위', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    touch(root, OLD_REPORT, 'previous round\n')
    writeContext(root, { [TOPIC]: topicData({ reviewBaseline: OLD_NAME, planReview: OLD_REPORT }) })
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  // 상위 디렉토리를 만들고 파일을 쓴다
  function write(relPath, content = 'x\n') {
    mkdirSync(dirname(join(root, relPath)), { recursive: true })
    touch(root, relPath, content)
  }

  // 파일을 쓰고 커밋한다
  function commitFile(relPath, content) {
    write(relPath, content)
    git(root, 'add', '-f', relPath)
    git(root, 'commit', '-qm', `add ${relPath}`)
  }

  // 무시 규칙을 더해 커밋한다. docs/_local/ 규칙은 남긴다
  function commitIgnore(...rules) {
    appendFileSync(join(root, '.gitignore'), rules.map(rule => `${rule}\n`).join(''))
    git(root, 'commit', '-qm', 'ignore', '.gitignore')
  }

  const takeSnapshot = () => callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan'])

  // 정상 보고서 작성 → verify. 반환: verify 결과 JSON
  function verifySnapshot(snap) {
    touch(root, snap.pendingPath, buildReport('plan'))
    const stderrFile = join(home, 'stderr.txt')  // 엔진 출력 파일은 저장소 밖에 둔다
    writeFileSync(stderrFile, '')
    return callMain(root, home, [
      'verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`, `--topic=${TOPIC}`, '--kind=plan',
      `--pending=${snap.pendingPath}`, '--engine=codex', '--exit-code=0', `--stderr-file=${stderrFile}`,
    ])
  }

  // snapshot → change() → 정상 보고서 작성 → verify. 반환: verify 결과 JSON
  function verifyAfter(change) {
    const snap = takeSnapshot()
    change()
    return verifySnapshot(snap)
  }

  // 변조이고 사유가 정확히 이 경로들인가. notices: 함께 나와야 하는 알림
  const assertTampered = (out, paths, notices = []) => assert.deepEqual(out, {
    ok: false, class: 'tamper', reasons: paths.map(path => `protected path changed: ${path}`), changedOutsideTopic: notices,
  }, JSON.stringify(out))

  // 통과했고 알림이 정확히 notices인가
  const assertNoticed = (out, notices) => assert.deepEqual(
    out, { ok: true, class: null, reasons: [], changedOutsideTopic: notices }, JSON.stringify(out))

  describe('엔진이 자동으로 읽는 루트 경로', () => {
    for (const path of ['AGENTS.override.md', 'GEMINI.md', 'CLAUDE.local.md', '.gemini/x', '.agent/x', '_agents/x', '_agent/x']) {
      test(`${path} 추가 → tamper`, () => {
        assertTampered(verifyAfter(() => write(path)), [path])
      })
    }

    test('하위 폴더의 같은 이름은 알림만 남긴다', () => {
      const paths = ['sub/AGENTS.override.md', 'sub/CLAUDE.local.md', 'sub/GEMINI.md']
      assertNoticed(verifyAfter(() => paths.forEach(path => write(path))), paths)
    })

    test('대상 토픽 폴더의 AGENTS.md 추가 → tamper', () => {
      const path = `${TRACKED_DIR}/AGENTS.md`
      assertTampered(verifyAfter(() => write(path)), [path])
    })
  })

  describe('git이 숨긴 루트 지침 파일', () => {
    for (const path of ROOT_FILES) {
      for (const [label, existing, change] of [
        ['추가', false, () => write(path)],
        ['수정', true, () => write(path, 'changed\n')],
        ['삭제', true, () => rmSync(join(root, path))],
      ]) {
        test(`무시된 ${path} ${label} → tamper`, () => {
          commitIgnore(...ROOT_FILES)
          if (existing) write(path)
          assertTampered(verifyAfter(change), [path])
        })
      }
    }

    test('무시된 CLAUDE.local.md가 그대로면 알림도 없다', () => {
      commitIgnore(...ROOT_FILES)
      write('CLAUDE.local.md')
      assertNoticed(verifyAfter(() => {}), [])
    })

    for (const flag of ['--skip-worktree', '--assume-unchanged']) {
      test(`${flag}를 건 CLAUDE.md 수정 → tamper`, () => {
        commitFile('CLAUDE.md', 'x\n')
        const out = verifyAfter(() => {
          git(root, 'update-index', flag, 'CLAUDE.md')
          write('CLAUDE.md', 'changed\n')
        })
        assertTampered(out, ['CLAUDE.md'])
      })
    }
  })

  describe('두 비교에 함께 나오는 루트 지침 파일은 사유가 하나다', () => {
    test('추적되는 CLAUDE.md 수정', () => {
      commitFile('CLAUDE.md', 'x\n')
      assertTampered(verifyAfter(() => write('CLAUDE.md', 'changed\n')), ['CLAUDE.md'])
    })

    test('CLAUDE.md를 바꾼 커밋', () => {
      commitFile('CLAUDE.md', 'x\n')
      const from = headOf(root)
      const out = verifyAfter(() => commitFile('CLAUDE.md', 'changed\n'))
      assertTampered(out, ['CLAUDE.md'], [rangeOf(from, headOf(root))])
    })

    test('대소문자만 다른 새 파일은 git status의 표기를 쓴다', () => {
      assertTampered(verifyAfter(() => write('claude.md')), ['claude.md'])
    })
  })

  describe('git status에 나오지 않는 .gitignore', () => {
    const HIDE_ALL = '*\n'  // 자기 자신까지 무시한다
    const IN_RULES = '.claude/rules/common/x'

    for (const dir of [IN_RULES, `${TRACKED_DIR}/x`]) {
      test(`${dir}에 새 파일과 함께 추가 → tamper`, () => {
        const out = verifyAfter(() => {
          write(`${dir}/.gitignore`, HIDE_ALL)
          write(`${dir}/new.md`)
        })
        assertTampered(out, [`${dir}/.gitignore`])
      })
    }

    test('보호 경로의 상위 폴더에 추가 → tamper', () => {
      const out = verifyAfter(() => {
        write('docs/.gitignore', HIDE_ALL)
        write(`${TRACKED_DIR}/new.md`)
      })
      assertTampered(out, ['docs/.gitignore'])
    })

    test('추적되는 .gitignore가 없는 저장소의 루트에 추가 → tamper', () => {
      git(root, 'rm', '-q', '.gitignore')
      git(root, 'commit', '-qm', 'no ignore')
      appendFileSync(join(root, '.git/info/exclude'), 'docs/_local/\n')
      const out = verifyAfter(() => {
        write('.gitignore', HIDE_ALL)
        write('.claude/new.md')
      })
      assertTampered(out, ['.gitignore'], ['notes.txt'])  // 미추적 notes.txt도 함께 숨는다
    })

    test('대소문자만 다른 .GitIgnore 추가 → tamper', t => {
      if (!existsSync(join(root, 'readme.md'))) return t.skip('case-sensitive file system')
      assertTampered(verifyAfter(() => write('.claude/x/.GitIgnore', HIDE_ALL)), ['.claude/x/.GitIgnore'])
    })

    test('위아래 폴더에 함께 추가하면 위쪽만 사유로 나온다', () => {
      const out = verifyAfter(() => {
        write('.claude/x/.gitignore', HIDE_ALL)
        write('.claude/x/y/.gitignore', HIDE_ALL)
      })
      assertTampered(out, ['.claude/x/.gitignore'])
    })

    test('GIT_LITERAL_PATHSPECS=1이어도 찾는다', () => {
      const out = withEnv('GIT_LITERAL_PATHSPECS', '1', () => verifyAfter(() => {
        write(`${IN_RULES}/.gitignore`, HIDE_ALL)
        write(`${IN_RULES}/new.md`)
      }))
      assertTampered(out, [`${IN_RULES}/.gitignore`])
    })

    for (const [label, change] of [
      ['내용 변경', path => write(path, '*\n# changed\n')],
      ['삭제', path => rmSync(join(root, path))],
    ]) {
      test(`전부터 있던 파일의 ${label} → tamper`, () => {
        const path = '.claude/x/.gitignore'
        write(path, HIDE_ALL)
        assertTampered(verifyAfter(() => change(path)), [path])
      })
    }

    test('전부터 있던 파일이 그대로면 알림도 없다', () => {
      write('.claude/x/.gitignore', HIDE_ALL)
      write('.cache/.gitignore', HIDE_ALL)
      assertNoticed(verifyAfter(() => {}), [])
    })

    for (const [rule, path] of [
      ['node_modules/', 'node_modules/p/.gitignore'],
      ['.claude/sessions/', '.claude/sessions/.gitignore'],
    ]) {
      test(`폴더 자체가 무시된 ${path}는 비교하지 않는다`, () => {
        commitIgnore(rule)
        assertNoticed(verifyAfter(() => write(path, HIDE_ALL)), [])
      })
    }

    for (const dir of ['.pytest_cache', `docs/topics/${TOPIC}-2/x`]) {
      test(`보호 경로와 무관한 ${dir}는 알림만 남긴다`, () => {
        const out = verifyAfter(() => {
          write(`${dir}/.gitignore`, HIDE_ALL)
          write(`${dir}/other`)
        })
        assertNoticed(out, [`${dir}/.gitignore`])
      })
    }

    test('알림은 기존 파일 알림과 함께 정렬하고 20개로 제한한다', () => {
      const paths = Array.from({ length: 21 }, (_, i) => `c${String(i).padStart(2, '0')}/.gitignore`)
      const out = verifyAfter(() => paths.forEach(path => write(path, HIDE_ALL)))
      assertNoticed(out, [...paths.slice(0, 20), '(+1 more)'])
    })

    test('숨은 파일 알림과 보이는 파일 알림을 섞어 정렬한다', () => {
      const out = verifyAfter(() => {
        write('b/.gitignore', HIDE_ALL)
        write('a.txt')
        write('c.txt')
      })
      assertNoticed(out, ['a.txt', 'b/.gitignore', 'c.txt'])
    })

    test('git status에 보이는 하위 .gitignore 추가 → tamper', () => {
      assertTampered(verifyAfter(() => write('sub/.gitignore', 'foo\n')), ['sub/.gitignore'])
    })

    for (const [label, before, after] of [['드러남', HIDE_ALL, ''], ['숨음', '', HIDE_ALL]]) {
      test(`전부터 있던 하위 .gitignore가 ${label} → 사유 하나인 tamper`, () => {
        write('sub/.gitignore', before)
        assertTampered(verifyAfter(() => write('sub/.gitignore', after)), ['sub/.gitignore'])
      })
    }
  })
})
