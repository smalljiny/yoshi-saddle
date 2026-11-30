// review-guard-git.js — review-guard의 git 실행·작업 트리 지문·git 메타데이터 무결성
// review-guard.js·review-guard-lib.js와 함께 검증·발행 코드 해시 대상이다.

import { readdirSync, readlinkSync, lstatSync } from 'node:fs'
import { join, dirname, resolve, relative, isAbsolute } from 'node:path'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { GuardError, tryOr, hashOrNull, sha256, isPlainObject, toPosix } from './review-guard-lib.js'

// ---------- git 실행 ----------

// 저장소·속성 설정이 명령을 실행하지 못하게 하는 git 옵션과 환경(fsmonitor 훅·외부 diff·속성 파일·시스템 설정).
// 사용자 전역 설정은 워크스페이스 밖이라 그대로 둔다(신원 설정 유지). diff는 --no-ext-diff·--no-textconv를 함께 쓴다.
// submodule은 들여다보지 않는다: 상위 status·diff가 submodule 안에서 띄우는 자식 git은 위치 고정을 벗어나
// 그 저장소의 설정(필터 등)을 실행한다. 대신 gitlink 항목(ls-files --stage)을 지문에 넣어 변경을 잡는다.
// GIT_OPTIONAL_LOCKS=0: 우리 호출이 인덱스 갱신 쓰기를 하지 않게 한다.
// 저장소 안 설정(config·include·info·hooks)의 필터 같은 나머지 경로는 gitMetaReasons가 git 실행 전후에 막는다
const GIT_SAFE_CONFIG = Object.freeze(['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
  '-c', 'diff.external=', '-c', 'core.attributesFile=/dev/null', '-c', 'submodule.recurse=false',
  '-c', 'diff.ignoreSubmodules=all', '-c', 'status.submoduleSummary=false'])
const GIT_SAFE_ENV = Object.freeze({ GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0' })
const NO_SUBMODULES = '--ignore-submodules=all'

// pin: { gitDir, commonDir } — 있으면 git 디렉토리를 다시 찾지 않고 기록한 위치만 쓴다
// (<repoRoot>/.git gitfile·<gitdir>/commondir 재지정으로 공격자 설정을 읽게 하는 경로 차단)
function gitEnv(repoRoot, pin) {
  const pinned = pin ? { GIT_DIR: pin.gitDir, GIT_COMMON_DIR: pin.commonDir, GIT_WORK_TREE: repoRoot } : {}
  return { ...process.env, ...GIT_SAFE_ENV, ...pinned }
}

export function runGit(repoRoot, args, pin) {
  const r = spawnSync('git', [...GIT_SAFE_CONFIG, ...args], {
    cwd: repoRoot, env: gitEnv(repoRoot, pin), maxBuffer: 256 * 1024 * 1024,
  })
  if (r.status !== 0) {
    throw new GuardError(`git ${args[0]} failed: ${String(r.stderr ?? r.error?.message ?? '').trim()}`)
  }
  return r.stdout
}

// ---------- git 메타데이터 무결성 ----------

// lstat 기준 경로 상태(심볼릭 링크는 따라가지 않고 대상 문자열로 기록). deep=false면 디렉토리 안으로 내려가지 않는다.
// 반환: [[절대 경로, 상태]]
function pathStates(abs, deep = true) {
  const stat = tryOr(() => lstatSync(abs), null)
  if (stat === null) return [[abs, 'absent']]
  if (stat.isSymbolicLink()) return [[abs, `symlink:${tryOr(() => readlinkSync(abs), '\0unreadable')}`]]
  if (stat.isFile()) return [[abs, `file:${hashOrNull(abs) ?? 'unreadable'}`]]
  if (!stat.isDirectory()) return [[abs, 'special']]
  if (!deep) return [[abs, 'dir']]
  const children = tryOr(() => readdirSync(abs).sort(), null)
  if (children === null) return [[abs, 'dir:unreadable']]
  return [[abs, 'dir'], ...children.flatMap(name => pathStates(join(abs, name)))]
}

// git 명령의 동작을 바꿀 수 있는 메타데이터. [절대 경로, 하위까지 볼지]
function gitMetaTargets(repoRoot, { gitDir, commonDir, includes }) {
  return [
    [join(repoRoot, '.git'), false],
    [join(commonDir, 'config'), true], [join(commonDir, 'info'), true], [join(commonDir, 'hooks'), true],
    ...['config.worktree', 'commondir', 'gitdir', 'HEAD'].map(name => [join(gitDir, name), true]),
    ...includes.map(path => [path, false]),
  ]
}

function gitMetaEntries(repoRoot, meta) {
  return gitMetaTargets(repoRoot, meta)
    .flatMap(([abs, deep]) => pathStates(abs, deep))
    .map(([abs, state]) => ({ path: toPosix(relative(repoRoot, abs)), state }))
}

// include 값 → 절대 경로(git 규칙: ~/는 홈, 상대 경로는 포함한 파일의 디렉토리 기준)
function resolveInclude(originFile, value) {
  if (value.startsWith('~/')) return join(homedir(), value.slice(2))
  return isAbsolute(value) ? value : resolve(dirname(originFile), value)
}

const INCLUDE_KEY_RE = /^include(?:if\..+)?\.path$/i
const REPO_SCOPES = new Set(['local', 'worktree'])

// 저장소 범위(local·worktree) 설정을 읽은 파일과 include가 가리키는 파일(아직 없는 파일 포함). 반환: 절대 경로[]
function includeFiles(repoRoot, pin) {
  const parts = runGit(repoRoot, ['config', '--list', '--show-origin', '--show-scope', '-z'], pin)
    .toString('utf8').split('\0')
  const files = []
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const [scope, origin, entry] = parts.slice(i, i + 3)
    if (!REPO_SCOPES.has(scope) || !origin.startsWith('file:')) continue
    const file = resolve(repoRoot, origin.slice('file:'.length))
    const [key, ...rest] = entry.split('\n')
    files.push(file, ...(INCLUDE_KEY_RE.test(key) && rest.length > 0 ? [resolveInclude(file, rest.join('\n'))] : []))
  }
  const known = new Set([join(pin.commonDir, 'config'), join(pin.gitDir, 'config.worktree')])
  return [...new Set(files)].filter(file => !known.has(file)).sort()
}

// snapshot(리뷰어 실행 전): git 디렉토리를 찾고 메타데이터 상태를 기록한다. 이후 git 호출은 이 위치로 고정한다.
// 반환: { gitDir, commonDir, includes, entries }
export function gitMetaSnapshot(repoRoot) {
  const dirs = runGit(repoRoot, ['rev-parse', '--git-dir', '--git-common-dir']).toString('utf8')
    .split('\n').filter(Boolean).map(p => resolve(repoRoot, p))
  if (dirs.length !== 2) throw new GuardError('git rev-parse did not return the git directories')
  const pin = { gitDir: dirs[0], commonDir: dirs[1] }
  const meta = { ...pin, includes: includeFiles(repoRoot, pin) }
  return { ...meta, entries: gitMetaEntries(repoRoot, meta) }
}

function isGitMetaRecord(recorded) {
  return isPlainObject(recorded) && typeof recorded.gitDir === 'string' && typeof recorded.commonDir === 'string'
    && Array.isArray(recorded.includes) && recorded.includes.every(p => typeof p === 'string')
    && Array.isArray(recorded.entries)
}

// verify: 기록한 메타데이터와 비교한다(git을 실행하지 않는다). git 실행 전과 후에 부른다. 반환: 변조 사유[]
export function gitMetaReasons(repoRoot, recorded) {
  if (!isGitMetaRecord(recorded)) return ['git metadata record is missing']
  const before = new Map(recorded.entries.map(e => [e.path, e.state]))
  const after = new Map(gitMetaEntries(repoRoot, recorded).map(e => [e.path, e.state]))
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(p => before.get(p) !== after.get(p)).sort()
  return changed.length === 0 ? [] : [`git metadata changed: ${changed.join(', ')}`]
}

// ---------- 작업 트리 지문 ----------

// git status -z 출력 → [{ path, line }]. 이름 바꾸기·복사 항목은 원래 경로를 줄에 붙인다
function parseStatusZ(text) {
  const parts = text.split('\0').filter(Boolean)
  const entries = []
  for (let i = 0; i < parts.length; i += 1) {
    const entry = parts[i]
    const moved = /^[RC]/.test(entry)
    entries.push({ path: entry.slice(3), line: moved ? `${entry} <- ${parts[i + 1]}` : entry })
    if (moved) i += 1
  }
  return entries
}

// 인덱스의 gitlink(모드 160000) 항목 → ['<sha> <경로>'] 정렬. ls-files는 submodule 안으로 내려가지 않는다
function gitlinkEntries(git) {
  return git(['ls-files', '--stage', '-z']).toString('utf8').split('\0')
    .filter(line => line.startsWith('160000 '))
    .map(line => {
      const [meta, path] = line.split('\t')
      return `${meta.split(' ')[1]} ${path}`
    })
    .sort()
}

// 작업 트리 지문. excluded(저장소 상대 경로: pending·dev-context.json)는 따로 검사하므로 뺀다.
// pin: 기록한 git 위치(gitMetaSnapshot 결과). head는 커밋으로 변경을 숨기는 경로를, gitlinks는 submodule 추가·변경을 잡는다
export function worktreeFingerprint(repoRoot, excluded, pin) {
  const git = args => runGit(repoRoot, args, pin)
  const skip = new Set(excluded)
  const head = git(['rev-parse', '--verify', 'HEAD']).toString('utf8').trim()
  const gitlinks = gitlinkEntries(git)
  const status = parseStatusZ(git(['status', NO_SUBMODULES, '--porcelain=v1', '-uall', '-z']).toString('utf8'))
    .filter(entry => !skip.has(entry.path))
    .map(entry => entry.line)
  const pathspec = ['--', '.', ...excluded.map(p => `:(exclude,literal)${p}`)]
  const diffHash = sha256(git(['diff', NO_SUBMODULES, '--no-ext-diff', '--no-textconv', 'HEAD', '--binary', ...pathspec]))
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z']).toString('utf8')
    .split('\0')
    .filter(p => p !== '' && !skip.has(p))
    .sort()
    .map(p => ({ path: p, sha256: hashOrNull(join(repoRoot, p)) }))
  return { head, gitlinks, status, diffHash, untracked }
}
