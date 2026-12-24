// review-guard.protection.test.js — 엔진이 자동으로 읽는 지침 파일과 숨은 변경의 verify 판정 테스트
// 임시 저장소에서 snapshot → 변경 → verify를 실행한다. 정상 보고서와 종료 코드 0을 주므로 실패 원인은 보호 대상 판정뿐이다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, appendFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { main } from './review-guard.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, git, headOf, rangeOf,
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
})
