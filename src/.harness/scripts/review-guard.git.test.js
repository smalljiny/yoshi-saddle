// review-guard.git.test.js — git 실행 강화·git 디렉토리 고정·메타데이터 무결성(review-guard-git.js) 단위 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, appendFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { runGit, gitMetaSnapshot, gitMetaReasons, worktreeFingerprint } from './review-guard-git.js'
import {
  makeGitRepo, makeHome, removeRepo, makeWorktree, markerScript, evilGitDir, armFilter, plantSubmodule,
} from './review-guard-fixture.js'

const STATUS = ['status', '--porcelain=v1', '-uall', '-z']

// 테스트 동안만 process.env의 값을 바꾼다
function withEnv(name, value, fn) {
  const saved = process.env[name]
  process.env[name] = value
  try {
    return fn()
  } finally {
    if (saved === undefined) delete process.env[name]
    else process.env[name] = saved
  }
}

describe('runGit 강화', () => {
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

  test('전역 설정의 core.fsmonitor 훅을 실행하지 않는다', () => {
    const hook = markerScript(home, 'fsmonitor')
    const globalConfig = join(home, 'gitconfig')
    writeFileSync(globalConfig, `[core]\n\tfsmonitor = ${hook.script}\n`)
    withEnv('GIT_CONFIG_GLOBAL', globalConfig, () => runGit(root, STATUS))
    assert.equal(existsSync(hook.marker), false, 'fsmonitor hook must not run')
  })

  test('plain 저장소: .git/commondir 재지정을 고정한 git 디렉토리가 무시한다', () => {
    const pin = gitMetaSnapshot(root)
    const filter = markerScript(home, 'clean')
    const evil = evilGitDir(join(root, '.git'), join(home, 'evil-common'), filter.script)
    writeFileSync(join(root, '.git/commondir'), `${evil}\n`)
    armFilter(root)
    runGit(root, STATUS, pin)
    assert.equal(existsSync(filter.marker), false, 'pinned git must not read the redirected config')
    runGit(root, STATUS)
    assert.ok(existsSync(filter.marker), 'fixture check: unpinned git follows commondir and runs the filter')
  })

  test('linked worktree: .git gitfile 재지정을 고정한 git 디렉토리가 무시한다', () => {
    const wt = makeWorktree(root)
    try {
      const pin = gitMetaSnapshot(wt)
      const filter = markerScript(home, 'clean')
      const evil = evilGitDir(join(root, '.git'), join(home, 'evil-gitdir'), filter.script)
      writeFileSync(join(wt, '.git'), `gitdir: ${evil}\n`)
      armFilter(wt)
      runGit(wt, STATUS, pin)
      assert.equal(existsSync(filter.marker), false, 'pinned git must not read the redirected config')
      runGit(wt, STATUS)
      assert.ok(existsSync(filter.marker), 'fixture check: unpinned git follows the gitfile and runs the filter')
    } finally {
      removeRepo(wt)
    }
  })
})

describe('submodule (gitlink)', () => {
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

  test('작업 트리 지문이 심어 둔 submodule의 clean 필터를 실행하지 않는다', () => {
    const pin = gitMetaSnapshot(root)
    const filter = markerScript(home, 'pwn')
    plantSubmodule(root, filter.script)
    worktreeFingerprint(root, [], pin)
    assert.equal(existsSync(filter.marker), false, 'submodule filter must not run')
  })

  test('지문에 gitlink 항목(경로·sha)을 정렬해 담는다', () => {
    const pin = gitMetaSnapshot(root)
    assert.deepEqual(worktreeFingerprint(root, [], pin).gitlinks, [])
    const sha = plantSubmodule(root, '/bin/cat')
    assert.deepEqual(worktreeFingerprint(root, [], pin).gitlinks, [`${sha} sub`])
  })
})

describe('gitMetaSnapshot·gitMetaReasons', () => {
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

  test('plain 저장소의 기록 대상 경로', () => {
    const paths = new Set(gitMetaSnapshot(root).entries.map(e => e.path))
    for (const p of ['.git', '.git/config', '.git/info', '.git/hooks', '.git/config.worktree', '.git/commondir', '.git/gitdir', '.git/HEAD']) {
      assert.ok(paths.has(p), p)
    }
    assert.ok(!paths.has('.git/index'), '.git itself is recorded without descending')
  })

  for (const [label, mutate, re] of [
    ['.git/commondir 생성', r => writeFileSync(join(r, '.git/commondir'), '/elsewhere\n'), /\.git\/commondir/],
    ['.git/gitdir 생성', r => writeFileSync(join(r, '.git/gitdir'), '/elsewhere\n'), /\.git\/gitdir/],
    ['.git/HEAD 변경', r => writeFileSync(join(r, '.git/HEAD'), 'ref: refs/heads/other\n'), /\.git\/HEAD/],
    ['.git 디렉토리를 gitfile로 교체', r => {
      rmSync(join(r, '.git'), { recursive: true, force: true })
      writeFileSync(join(r, '.git'), 'gitdir: /elsewhere\n')
    }, /(^|: |, )\.git(,|$)/],
  ]) {
    test(`${label} → git metadata changed`, () => {
      const meta = gitMetaSnapshot(root)
      mutate(root)
      const [reason] = gitMetaReasons(root, meta)
      assert.match(reason ?? '', /^git metadata changed: /)
      assert.match(reason, re)
    })
  }

  test('include 대상(있는 파일·없는 파일)을 기록하고 변경을 잡는다', () => {
    writeFileSync(join(root, 'inc.cfg'), '[foo]\n\tbar = 1\n')
    appendFileSync(join(root, '.git/config'), '[include]\n\tpath = ../inc.cfg\n[include]\n\tpath = ../later.cfg\n')
    const meta = gitMetaSnapshot(root)
    const paths = meta.entries.map(e => e.path)
    assert.ok(paths.includes('inc.cfg'), JSON.stringify(paths))
    assert.ok(paths.includes('later.cfg'), JSON.stringify(paths))
    assert.deepEqual(gitMetaReasons(root, meta), [])
    appendFileSync(join(root, 'inc.cfg'), '[filter "x"]\n\tclean = /bin/cat\n')
    writeFileSync(join(root, 'later.cfg'), '[core]\n\tfsmonitor = /bin/true\n')
    assert.deepEqual(gitMetaReasons(root, meta), ['git metadata changed: inc.cfg, later.cfg'])
  })

  test('include 경로가 없는 기록(형식 불일치)은 tamper 사유', () => {
    const { includes, ...withoutIncludes } = gitMetaSnapshot(root)
    assert.ok(Array.isArray(includes))
    assert.deepEqual(gitMetaReasons(root, withoutIncludes), ['git metadata record is missing'])
  })
})
