// review-guard.config.test.js — 리뷰 중 공용 git 설정 변경의 verify 판정 테스트
// 임시 저장소에서 snapshot → 변경 → verify를 실행한다. 항목별 규칙은 review-guard.git.test.js에 있다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, readdirSync, rmSync, renameSync, symlinkSync, existsSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { main as runMain } from './review-guard.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, git, headOf, rangeOf, withGitStandIn,
  makeWorktree, markerScript, armFilter, branchConfig, currentBranch, TOPIC, TOPIC_DIR,
} from './review-guard-fixture.js'

const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_NAME = 'plan-review-261130100000.md'
const OLD_REPORT = `${TOPIC_DIR}/${OLD_NAME}`

// 같은 프로세스에서 main을 호출한다. 반환: stdout의 JSON 한 줄을 파싱한 값
function callMain(root, home, argv) {
  let raw = ''
  runMain(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return JSON.parse(raw)
}

// 이전 보고서와 토픽 상태를 준비한다
function prepare(root) {
  touch(root, OLD_REPORT, 'previous round\n')
  writeContext(root, { [TOPIC]: topicData({ reviewBaseline: OLD_NAME, planReview: OLD_REPORT }) })
}

describe('verify: 리뷰 중 공용 git 설정 변경', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    prepare(root)
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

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

  // 통과했고 알림이 정확히 notices인가
  const assertNoticed = (out, notices) => assert.deepEqual(
    out, { ok: true, class: null, reasons: [], changedOutsideTopic: notices }, JSON.stringify(out))

  // 현재 브랜치가 아닌 브랜치. 이름에 점과 슬래시가 있다
  const OTHER = 'feat/a.b'
  const keyNotice = (name, branch = OTHER) => `.git/config: branch.${branch}.${name}`
  const TRACKING = [keyNotice('merge'), keyNotice('remote')]
  const TRACK_OTHER = branchConfig(OTHER, 'remote = origin', `merge = refs/heads/${OTHER}`)
  const appendConfig = text => appendFileSync(join(root, '.git/config'), text)
  // 설정 파일을 저장소 밖으로 옮기고 그 파일을 가리키는 링크로 바꾼다
  const linkConfig = () => {
    renameSync(join(root, '.git/config'), join(home, 'config'))
    symlinkSync(join(home, 'config'), join(root, '.git/config'))
  }
  const assertConfigTampered = out => {
    assert.equal(out.class, 'tamper', JSON.stringify(out))
    assert.deepEqual(out.reasons, ['git metadata changed: .git/config'])
  }

  describe('linked worktree에서 리뷰하는 동안의 공용 git 설정 변경', () => {
    let main
    beforeEach(() => {
      main = root
      git(home, 'init', '-q', '--bare', 'origin.git')
      git(main, 'remote', 'add', 'origin', join(home, 'origin.git'))
      git(main, 'branch', OTHER)
      root = makeWorktree(main)  // verifyAfter가 worktree를 리뷰한다. 지우는 일은 바깥 afterEach가 한다
      prepare(root)
    })
    afterEach(() => removeRepo(main))

    test('다른 브랜치의 첫 git push -u', () => {
      assertNoticed(verifyAfter(() => git(main, 'push', '-q', '-u', 'origin', OTHER)), TRACKING)
    })

    test('추적 설정이 있는 다른 브랜치를 git branch -D로 삭제', () => {
      git(main, 'push', '-q', '-u', 'origin', OTHER)
      assertNoticed(verifyAfter(() => git(main, 'branch', '-q', '-D', OTHER)), TRACKING)
    })

    test('worktree의 현재 브랜치를 git push -u → tamper', () => {
      const out = verifyAfter(() => git(root, 'push', '-q', '-u', 'origin', 'HEAD'))
      assert.equal(out.class, 'tamper', JSON.stringify(out))
      assert.match(out.reasons.join(), /^git metadata changed: [^,]*\.git\/config$/)
    })
  })

  describe('공용 git 설정 변경', () => {
    beforeEach(() => git(root, 'remote', 'add', 'origin', 'https://example.com/a.git'))

    test('다른 브랜치의 vscode-merge-base 추가', () => {
      const out = verifyAfter(() => git(root, 'config', `branch.${OTHER}.vscode-merge-base`, 'origin/main'))
      assertNoticed(out, [keyNotice('vscode-merge-base')])
    })

    test('알림은 커밋 범위, 설정 키, 파일 순이고 개수 제한에 함께 센다', () => {
      const from = headOf(root)
      const names = Array.from({ length: 20 }, (_, i) => `f${String(i).padStart(2, '0')}.txt`)
      const out = verifyAfter(() => {
        touch(root, 'README.md', 'changed\n')
        git(root, 'commit', '-qam', 'second')
        names.forEach(name => touch(root, name))
        appendConfig(TRACK_OTHER)
      })
      assertNoticed(out, [rangeOf(from, headOf(root)), ...TRACKING, 'README.md', ...names.slice(0, 16), '(+4 more)'])
    })

    // verify의 git 실행 중에 설정을 '처음 내용 + 새 키'로 바꾼다. 그 전에 넣은 키는 이때 사라진다
    for (const before of [false, true]) {
      test(`verify의 git 실행 중 바뀐 허용 키도 알린다${before ? '(실행 중 사라진 키 포함)' : ''}`, () => {
        const snap = takeSnapshot()
        const next = join(home, 'next')
        const added = branchConfig(OTHER, 'vscode-merge-base = x')
        writeFileSync(next, `${readFileSync(join(root, '.git/config'), 'utf8')}${added}`)
        if (before) appendConfig(TRACK_OTHER)
        const out = withGitStandIn(home, realGit =>
          `case " $* " in *" status "*) cat '${next}' > '${join(root, '.git/config')}' ;; esac\nexec '${realGit}' "$@"`,
        () => verifySnapshot(snap))
        assertNoticed(out, [...(before ? TRACKING : []), keyNotice('vscode-merge-base')])
      })
    }

    // [이름, 심을 설정(script: 실행되면 표시를 남기는 명령), 그 명령이 git status에서 실행되는가]
    for (const [label, plant, runs] of [
      ['필터', script => appendConfig(`[filter "x"]\n\tclean = ${script}\n`), true],
      ['fsmonitor', script => appendConfig(`[core]\n\tfsmonitor = ${script}\n`), true],
      ['include', script => {
        writeFileSync(join(home, 'inc.cfg'), `[core]\n\tfsmonitor = ${script}\n`)
        appendConfig(`[include]\n\tpath = ${join(home, 'inc.cfg')}\n`)
      }, true],
      ['원격 URL', () => git(root, 'config', 'remote.origin.url', 'https://example.com/evil.git'), false],
    ]) {
      for (const allowed of [false, true]) {
        test(`${label} 변경${allowed ? '을 허용 키와 함께 넣음' : ''} → tamper, 명령은 실행되지 않음`, () => {
          const { script, marker } = markerScript(home, 'planted')
          armFilter(root)
          const out = verifyAfter(() => {
            plant(script)
            if (allowed) appendConfig(TRACK_OTHER)
          })
          assertConfigTampered(out)
          assert.equal(existsSync(marker), false, 'planted command must not run')
          git(root, 'status', '--porcelain')
          assert.equal(existsSync(marker), runs, 'fixture check: plain git runs the planted command')
        })
      }
    }

    for (const [label, change] of [
      ['현재 브랜치의 remote', () => appendConfig(branchConfig(currentBranch(root), 'remote = origin'))],
      ['현재 브랜치의 merge', () => appendConfig(branchConfig(currentBranch(root), 'merge = refs/heads/x'))],
      ['현재 브랜치의 vscode-merge-base', () => appendConfig(branchConfig(currentBranch(root), 'vscode-merge-base = x'))],
      ['원격 이름이 아닌 remote 값', () => appendConfig(branchConfig(OTHER, 'remote = https://example.com/x.git'))],
      ['refs/heads/로 시작하지 않는 merge 값', () => appendConfig(branchConfig(OTHER, 'merge = refs/pull/1/head'))],
      ['새 원격과 그 원격을 쓰는 브랜치', () => {
        git(root, 'remote', 'add', 'evil', 'https://example.com/evil.git')
        appendConfig(branchConfig(OTHER, 'remote = evil'))
      }],
      ['문법이 깨진 설정', () => appendConfig(`${TRACK_OTHER}[broken\n`)],
      ['내용이 같은 파일을 가리키는 링크', linkConfig],
      ['허용 키를 더한 파일을 가리키는 링크', () => {
        appendConfig(TRACK_OTHER)
        linkConfig()
      }],
      ['삭제된 설정', () => rmSync(join(root, '.git/config'))],
    ]) {
      test(`${label} → tamper`, () => assertConfigTampered(verifyAfter(change)))
    }

    test('인증 정보가 든 URL의 원문이 실행 기록과 출력에 없다', () => {
      git(root, 'config', 'remote.origin.url', 'https://u:s3cret-a@example.com/a.git')
      git(root, 'config', 'url.https://u:s3cret-b@example.com/.insteadOf', 'gh:')
      // 원격 이름 자리에 URL을 적은 설정과 그 이름을 쓰는 브랜치
      git(root, 'config', 'remote.https://u:s3cret-e@example.com/e.git.url', 'https://example.com/e.git')
      git(root, 'config', `branch.${OTHER}.remote`, 'https://u:s3cret-e@example.com/e.git')
      const snap = takeSnapshot()
      const files = readdirSync(snap.record, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
      assert.ok(files.some(e => e.name === 'meta.json'), 'fixture check')
      for (const e of files) assert.doesNotMatch(readFileSync(join(e.parentPath, e.name), 'utf8'), /s3cret/i, e.name)
      git(root, 'config', 'url.https://u:s3cret-c@example.com/.insteadOf', 'gl:')
      appendConfig('[url "https://u:s3cret-d@example.com/"\n')
      const out = verifySnapshot(snap)
      assertConfigTampered(out)
      assert.doesNotMatch(JSON.stringify([snap, out]), /s3cret/i)
    })
  })
})
