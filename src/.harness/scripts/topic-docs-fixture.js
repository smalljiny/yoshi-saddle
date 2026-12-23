// topic-docs-fixture.js — topic-docs 테스트 공용 fixture (운영 코드가 import하지 않는다)
// OS 임시 디렉토리에 bare 원격(remote.git)과 hub 저장소(hub/)를 만든다. hub는 docs/_local/을 무시하고,
// 상태 파일은 DEV_CONTEXT_PATH로 hub/docs/_local/dev-context.json에 고정한다(config.git.baseBranch=main).
import {
  mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync, mkdtempSync, chmodSync, existsSync,
} from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'topic-docs.js')
export const TOPIC = 'demo'
export const TRACKED_DIR = `docs/topics/${TOPIC}`
export const SPEC = `${TRACKED_DIR}/spec.md`
export const DECISIONS = `${TRACKED_DIR}/spec-decisions.md`
export const PLAN = `${TRACKED_DIR}/implementation-plan.md`
export const CONTEXT_REL = 'docs/_local/dev-context.json'

// 테스트가 실행되는 환경의 GIT_* 변수(훅 안 실행 등)가 임시 저장소 대상 git 호출에 섞이지 않게 뺀다
export function cleanEnv(extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  return { ...env, ...extra }
}

export function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnv() })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout
}

// git 호출 결과(종료 코드 포함). 실패를 단언할 때 쓴다
export function gitStatus(cwd, ...args) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnv() }).status
}

function configureIdentity(repo) {
  git(repo, 'config', 'user.name', 't')
  git(repo, 'config', 'user.email', 't@example.com')
  git(repo, 'config', 'commit.gpgsign', 'false')
}

export function write(root, relPath, content = 'x\n') {
  mkdirSync(dirname(join(root, relPath)), { recursive: true })
  writeFileSync(join(root, relPath), content, 'utf8')
}

export function defaultContext() {
  return {
    current_topic: TOPIC,
    topics: {
      [TOPIC]: {
        phase: 'spec', status: 'confirmed', spec: SPEC, specReview: null, plan: PLAN, planReview: null,
        currentStory: null, localDir: `docs/_local/topics/${TOPIC}`,
      },
    },
    config: { git: { baseBranch: 'main' } },
  }
}

export function writeContext(hub, ctx) {
  write(hub, CONTEXT_REL, `${JSON.stringify(ctx, null, 2)}\n`)
}

export function readContext(hub) {
  return JSON.parse(readFileSync(join(hub, CONTEXT_REL), 'utf8'))
}

// bare 원격과 main을 push한 hub를 만든다. 반환: { base, hub, remote }
export function makeHub() {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'topic-docs-test-'))
  const remote = join(base, 'remote.git')
  const hub = join(base, 'hub')
  git(base, 'init', '-q', '--bare', '-b', 'main', remote)
  git(base, 'init', '-q', '-b', 'main', hub)
  configureIdentity(hub)
  write(hub, '.gitignore', 'docs/_local/\n')
  write(hub, 'README.md', '# fixture\n')
  git(hub, 'add', '.gitignore', 'README.md')
  git(hub, 'commit', '-qm', 'init')
  git(hub, 'remote', 'add', 'origin', remote)
  git(hub, 'push', '-q', '-u', 'origin', 'main')
  writeContext(hub, defaultContext())
  return { base, hub, remote }
}

export function removeHub(fx) {
  rmSync(fx.base, { recursive: true, force: true })
}

// 원격에 다른 클론이 커밋을 push한 상태를 만든다. remove=true이면 relPath를 지우는 커밋을 만든다.
// 부를 때마다 새로 클론하므로 한 테스트에서 여러 번 부를 수 있다. 반환: 원격에 올라간 커밋 SHA
export function pushFromOtherClone(fx, relPath = 'other.txt', { remove = false } = {}) {
  const other = mkdtempSync(join(fx.base, 'other-'))
  git(fx.base, 'clone', '-q', fx.remote, other)
  configureIdentity(other)
  if (remove) {
    git(other, 'rm', '-q', '--', relPath)
  } else {
    write(other, relPath, 'other\n')
    git(other, 'add', relPath)
  }
  git(other, 'commit', '-qm', 'other clone')
  git(other, 'push', '-q', 'origin', 'main')
  return git(other, 'rev-parse', 'HEAD').trim()
}

// HEAD, 인덱스, 작업 트리 상태와 파일 내용(ignored 포함, 상태 파일이 있는 docs/_local/ 제외).
// 실행 전후를 deepEqual로 비교해 "상태 그대로"를 확인한다
export function repoState(repo) {
  const paths = [...new Set(git(repo, 'ls-files', '-z', '--cached', '--others').split('\0'))]
    .filter(p => p !== '' && !p.startsWith('docs/_local/')).sort()
  const contentOf = path => (existsSync(join(repo, path)) ? readFileSync(join(repo, path), 'utf8') : null)
  return {
    head: git(repo, 'rev-parse', 'HEAD').trim(),
    index: git(repo, 'ls-files', '--stage'),
    status: git(repo, 'status', '--porcelain', '--untracked-files=all'),
    contents: paths.map(p => [p, contentOf(p)]),
  }
}

// 원격이 모든 push를 거부하게 하거나(on=true) 되돌린다
export function rejectPushes(fx, on) {
  const hook = join(fx.remote, 'hooks', 'pre-receive')
  if (!on) {
    rmSync(hook, { force: true })
    return
  }
  writeFileSync(hook, '#!/bin/sh\necho rejected by fixture >&2\nexit 1\n', 'utf8')
  chmodSync(hook, 0o755)
}

// topic-docs.js를 hub에서 실행한다. 반환: { status, json, stdout, stderr }
export function run(hub, args, { input = '' } = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: hub, encoding: 'utf8', input, env: cleanEnv({ DEV_CONTEXT_PATH: join(hub, CONTEXT_REL) }),
  })
  let json = null
  try {
    json = JSON.parse(r.stdout.trim().split('\n').pop() ?? '')
  } catch {
    json = null
  }
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr }
}

export const commitCount = (repo, ref = 'HEAD') => Number(git(repo, 'rev-list', '--count', ref).trim())
export const headSha = (repo, ref = 'HEAD') => git(repo, 'rev-parse', ref).trim()
export const remoteMain = fx => git(fx.remote, 'rev-parse', 'refs/heads/main').trim()

// 커밋 하나가 바꾼 경로(정렬)
export function changedPaths(repo, sha) {
  return git(repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha)
    .split('\n').filter(Boolean).sort()
}

export const codes = json => (json?.problems ?? []).map(p => p.code)
