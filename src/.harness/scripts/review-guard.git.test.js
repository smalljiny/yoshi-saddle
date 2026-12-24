// review-guard.git.test.js — git 실행 강화·git 디렉토리 고정·메타데이터 무결성(review-guard-git.js) 단위 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, appendFileSync, existsSync, rmSync, renameSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { runGit, gitMetaSnapshot, gitMetaReasons, gitMetaCheck, worktreeFingerprint } from './review-guard-git.js'
import {
  makeGitRepo, makeHome, removeRepo, makeWorktree, markerScript, evilGitDir, armFilter, plantSubmodule, git, withGitStandIn,
  branchConfig as branch, currentBranch,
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
    for (const p of ['.git', '.git/info', '.git/hooks', '.git/config.worktree', '.git/commondir', '.git/gitdir', '.git/HEAD']) {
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

  // ---------- 공용 config의 항목 비교 ----------

  const configPath = () => join(root, '.git/config')
  // 기록 전 설정(before)과 기록 뒤 설정(after)을 기본 설정 뒤에 붙여 비교한다
  function checkConfig(before, after) {
    const base = readFileSync(configPath())
    const write = text => writeFileSync(configPath(), Buffer.concat([base, Buffer.from(text)]))
    write(before)
    const meta = gitMetaSnapshot(root)
    write(after)
    return gitMetaCheck(root, meta)
  }
  const ORIGIN = '[remote "origin"]\n\turl = https://example.com/a.git\n'
  const onBranch = name => git(root, 'checkout', '-q', '-b', name)

  // [이름, 기록 전, 기록 뒤, 달라진 허용 키, 준비]
  for (const [label, before, after, configKeys, prepare] of [
    ['주석과 공백만 다르면 알림도 없다', ORIGIN, `# c\n\n${ORIGIN}`, []],
    ['remote 값 .', '', branch('x', 'remote = .'), ['branch.x.remote']],
    ['점이 든 원격 이름', '[remote "a.b"]\nurl = u\n', '[remote "a.b"]\nurl = u\n[branch "x"]\nremote = a.b\n', ['branch.x.remote']],
    ['값이 하나만 바뀐 여러 값', branch('x', 'merge = refs/heads/a', 'merge = refs/heads/b'),
      branch('x', 'merge = refs/heads/a', 'merge = refs/heads/c'), ['branch.x.merge']],
    ['값의 순서만 바뀐 여러 값', branch('x', 'merge = refs/heads/a', 'merge = refs/heads/b'),
      branch('x', 'merge = refs/heads/b', 'merge = refs/heads/a'), ['branch.x.merge']],
    ['여러 값 중 하나 삭제', branch('x', 'merge = refs/heads/a', 'merge = refs/heads/a'),
      branch('x', 'merge = refs/heads/a'), ['branch.x.merge']],
    ['현재 브랜치와 대소문자만 다른 브랜치', '', branch('topic', 'vscode-merge-base = m'),
      ['branch.topic.vscode-merge-base'], () => onBranch('Topic')],
    ['현재 브랜치 이름으로 시작하는 브랜치', '', branch('topic.x', 'vscode-merge-base = m'),
      ['branch.topic.x.vscode-merge-base'], () => onBranch('topic')],
    ['한글 브랜치', '', branch('가지', 'vscode-merge-base = m'), ['branch.가지.vscode-merge-base']],
  ]) {
    test(`허용: ${label}`, () => {
      prepare?.()
      assert.deepEqual(checkConfig(before, after), { reasons: [], configKeys })
    })
  }

  test('허용: 분리된 HEAD에서는 모든 브랜치가 다른 브랜치다', () => {
    const name = currentBranch(root)
    git(root, 'checkout', '-q', '--detach')
    assert.deepEqual(checkConfig('', branch(name, 'vscode-merge-base = m')),
      { reasons: [], configKeys: [`branch.${name}.vscode-merge-base`] })
  })

  const FETCH = values => `[remote "origin"]\n${values.map(v => `fetch = ${v}\n`).join('')}`
  for (const [label, before, after, prepare] of [
    ['비교할 항목의 순서만 바뀜', FETCH(['a', 'b']), FETCH(['b', 'a'])],
    ['값이 없는 허용 키', '', branch('x', 'vscode-merge-base')],
    ['허용하지 않는 브랜치 키', '', branch('x', 'pushRemote = origin')],
    ['url이 없는 원격 이름', FETCH(['a']), `${FETCH(['a'])}${branch('x', 'remote = origin')}`],
    ['리뷰 중 url을 지운 원격', ORIGIN, branch('x', 'remote = origin')],
    ['허용 값에서 허용하지 않는 값으로 바뀜', branch('x', 'merge = refs/heads/a'), branch('x', 'merge = refs/tags/a')],
    ['UTF-8이 아닌 바이트만 다른 값', Buffer.from('[x]y=\xfe', 'latin1'), Buffer.from('[x]y=\xff', 'latin1')],
    ['점이 든 현재 브랜치', '', branch('t/a.b', 'vscode-merge-base = m'), () => onBranch('t/a.b')],
    ['한글 현재 브랜치', '', branch('가지', 'vscode-merge-base = m'), () => onBranch('가지')],
  ]) {
    test(`변조: ${label}`, () => {
      prepare?.()
      assert.deepEqual(checkConfig(before, after), { reasons: ['git metadata changed: .git/config'], configKeys: [] })
    })
  }

  test('HEAD가 심볼릭 링크여도 현재 브랜치를 안다', () => {
    const name = currentBranch(root)
    rmSync(join(root, '.git/HEAD'))
    symlinkSync(`refs/heads/${name}`, join(root, '.git/HEAD'))
    assert.deepEqual(checkConfig('', branch(name, 'vscode-merge-base = m')).reasons, ['git metadata changed: .git/config'])
  })

  test('설정은 저장소 밖에서 git 환경 변수 없이 해석한다', () => {
    const log = join(home, 'log')
    const evil = { GIT_DIR: join(root, '.git'), GIT_CONFIG_COUNT: '0', GIT_CONFIG_PARAMETERS: "'a.b=c'" }
    const meta = gitMetaSnapshot(root)
    appendFileSync(configPath(), branch('x', 'vscode-merge-base = m'))
    const out = withGitStandIn(home, realGit =>
      `{ pwd; env | grep '^GIT_'; } > '${log}'\nexec '${realGit}' "$@"`,
    () => Object.entries(evil).reduce((fn, [k, v]) => () => withEnv(k, v, fn), () => gitMetaCheck(root, meta))())
    assert.deepEqual(out, { reasons: [], configKeys: ['branch.x.vscode-merge-base'] })
    const [cwd, ...vars] = readFileSync(log, 'utf8').trim().split('\n')
    assert.equal(cwd, '/')
    assert.deepEqual(vars.sort(), ['GIT_CONFIG_GLOBAL=/dev/null', 'GIT_CONFIG_NOSYSTEM=1'])
  })

  test('설정 항목 기록이 없거나 형식이 다르면 tamper 사유', () => {
    const meta = gitMetaSnapshot(root)
    const { config, ...withoutConfig } = meta
    const broken = [withoutConfig, ...[
      null, { ...config, branch: undefined }, { ...config, hash: undefined }, { ...config, remotes: 'origin' }, { ...config, kept: [1] },
      { ...config, dropped: [null] }, { ...config, dropped: [{ key: 'k' }] },
    ].map(value => ({ ...meta, config: value }))]
    for (const record of broken) assert.deepEqual(gitMetaReasons(root, record), ['git metadata record is missing'])
  })

  test('일반 파일이 아닌 설정은 snapshot이 거부한다', () => {
    renameSync(configPath(), join(home, 'config'))
    symlinkSync(join(home, 'config'), configPath())
    assert.throws(() => gitMetaSnapshot(root), /git config is not a readable regular file/)
  })
})
