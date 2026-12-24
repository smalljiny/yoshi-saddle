// review-guard-git.js — review-guard의 git 실행·작업 트리 지문·git 메타데이터 무결성
// review-guard.js·review-guard-lib.js와 함께 검증·발행 코드 해시 대상이다.

import { readdirSync, readlinkSync, lstatSync } from 'node:fs'
import { join, dirname, resolve, relative, isAbsolute } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { GuardError, tryOr, hashOrNull, isPlainObject, toPosix, pathExists } from './review-guard-lib.js'

// ---------- git 실행 ----------

// 저장소·속성 설정이 명령을 실행하지 못하게 하는 git 옵션과 환경(fsmonitor 훅·외부 diff·속성 파일·시스템 설정).
// 사용자 전역 설정은 워크스페이스 밖이라 그대로 둔다(신원 설정 유지).
// submodule은 들여다보지 않는다: 상위 status가 submodule 안에서 띄우는 자식 git은 위치 고정을 벗어나
// 그 저장소의 설정(필터 등)을 실행한다. 대신 gitlink 항목(ls-files --stage)을 지문에 넣어 변경을 잡는다.
// GIT_OPTIONAL_LOCKS=0: 우리 호출이 인덱스 갱신 쓰기를 하지 않게 한다.
// core.commitGraph=false: .git/objects/info/commit-graph는 메타데이터 검사 대상이 아닌데, 파일을 꾸미면
// 커밋의 부모를 속일 수 있다. GIT_NO_REPLACE_OBJECTS=1: `git replace`로 부모나 트리를 바꿔 보이지 못하게 한다.
// 저장소 안 설정(config·include·info·hooks)의 필터 같은 나머지 경로는 gitMetaReasons가 git 실행 전후에 막는다
const GIT_SAFE_CONFIG = Object.freeze(['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
  '-c', 'diff.external=', '-c', 'core.attributesFile=/dev/null', '-c', 'submodule.recurse=false',
  '-c', 'diff.ignoreSubmodules=all', '-c', 'status.submoduleSummary=false',
  '-c', 'core.commitGraph=false'])
const GIT_SAFE_ENV = Object.freeze({
  GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1',
})
const NO_SUBMODULES = '--ignore-submodules=all'

// pin: { gitDir, commonDir } — 있으면 git 디렉토리를 다시 찾지 않고 기록한 위치만 쓴다
// (<repoRoot>/.git gitfile·<gitdir>/commondir 재지정으로 공격자 설정을 읽게 하는 경로 차단)
function gitEnv(repoRoot, pin) {
  const pinned = pin ? { GIT_DIR: pin.gitDir, GIT_COMMON_DIR: pin.commonDir, GIT_WORK_TREE: repoRoot } : {}
  return { ...process.env, ...GIT_SAFE_ENV, ...pinned }
}

// input: stdin으로 넘길 문자열(없으면 빈 입력)
export function runGit(repoRoot, args, pin, input = '') {
  const r = spawnSync('git', [...GIT_SAFE_CONFIG, ...args], {
    cwd: repoRoot, env: gitEnv(repoRoot, pin), input, maxBuffer: 256 * 1024 * 1024,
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

// 두 Map에서 값이 다르거나 한쪽에만 있는 키. 반환: 키[] (정렬)
function changedKeys(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].filter(k => before.get(k) !== after.get(k)).sort()
}

// verify: 기록한 메타데이터와 비교한다(git을 실행하지 않는다). git 실행 전과 후에 부른다. 반환: 변조 사유[]
export function gitMetaReasons(repoRoot, recorded) {
  if (!isGitMetaRecord(recorded)) return ['git metadata record is missing']
  const before = new Map(recorded.entries.map(e => [e.path, e.state]))
  const after = new Map(gitMetaEntries(repoRoot, recorded).map(e => [e.path, e.state]))
  const changed = changedKeys(before, after)
  return changed.length === 0 ? [] : [`git metadata changed: ${changed.join(', ')}`]
}

// ---------- 작업 트리 지문 ----------

// 지문의 디스크 상태 값: 중첩 저장소
export const NESTED_REPO = 'dir:git'

// [경로, 값][] → Map(경로 → 값[])
function groupByPath(pairs) {
  const groups = new Map()
  for (const [path, value] of pairs) {
    if (groups.has(path)) groups.get(path).push(value)
    else groups.set(path, [value])
  }
  return groups
}

// git status --no-renames -z 출력 → Map(경로 → 상태 글자[]). `git rm --cached x`처럼 한 경로가
// 두 줄(`D  x`, `?? x`)로 나올 수 있어 모두 모은다
function parseStatusZ(text) {
  return groupByPath(text.split('\0').filter(Boolean).map(entry => [entry.slice(3), entry.slice(0, 2)]))
}

// 디스크에 있는 파일의 종류·내용 해시와 실행 권한. 링크는 따라가지 않는다. .git이 있는 디렉토리는 NESTED_REPO다
function diskState(abs) {
  const [[, state]] = pathStates(abs, false)
  if (state === 'dir' && pathExists(join(abs, '.git'))) return NESTED_REPO
  const stat = tryOr(() => lstatSync(abs), null)
  return stat?.isFile() && (stat.mode & 0o100) !== 0 ? `${state}:x` : state
}

// 인덱스 항목 → [{ path, entry: '<모드> <sha> <stage>' }]. ls-files는 submodule 안으로 내려가지 않는다
function indexEntries(git) {
  return git(['ls-files', '--stage', '-z']).toString('utf8').split('\0').filter(Boolean).map(line => {
    const tab = line.indexOf('\t')
    return { path: line.slice(tab + 1), entry: line.slice(0, tab) }
  })
}

const GITLINK_MODE = '160000'
const TREE_MODE = '040000'

// 인덱스의 gitlink(모드 160000) 항목 → ['<sha> <경로>'] 정렬
function gitlinkEntries(index) {
  return index.filter(({ entry }) => entry.startsWith(`${GITLINK_MODE} `))
    .map(({ path, entry }) => `${entry.split(' ')[1]} ${path}`)
    .sort()
}

// 작업 트리 지문. excluded(저장소 상대 경로: pending·dev-context.json)는 따로 검사하므로 뺀다.
// pin: 기록한 git 위치(gitMetaSnapshot 결과). gitlinks는 submodule 추가·변경을 잡는다.
// HEAD는 담지 않는다: 읽는 순서가 snapshot과 verify에서 반대라 호출자가 headCommit으로 따로 읽는다.
// files: HEAD와 다르거나 추적되지 않는 경로마다 [{ path, status: 상태 글자[], index: 인덱스 항목[], state: 디스크 상태 }]
// (경로 순). index가 없으면 이미 스테이징된 파일의 인덱스 내용만 바꾼 경우를 놓친다.
// 이름 바꾸기는 --no-renames로 원래 경로의 삭제와 새 경로의 추가로 나눈다
export function worktreeFingerprint(repoRoot, excluded, pin) {
  const git = args => runGit(repoRoot, args, pin)
  const skip = new Set(excluded)
  const index = indexEntries(git)
  const status = git(['status', NO_SUBMODULES, '--no-renames', '--porcelain=v1', '-uall', '-z']).toString('utf8')
  const indexByPath = groupByPath(index.map(({ path, entry }) => [path, entry]))
  const files = [...parseStatusZ(status)]
    .filter(([path]) => !skip.has(path))
    .map(([path, codes]) => ({
      path, status: [...codes].sort(), index: indexByPath.get(path) ?? [], state: diskState(join(repoRoot, path)),
    }))
    .sort((a, b) => (a.path < b.path ? -1 : 1))
  return { gitlinks: gitlinkEntries(index), files }
}

// 두 지문의 files에서 상태 글자·인덱스 항목·디스크 상태가 다른 경로. 반환: 경로[] (정렬)
export function changedFiles(before, after) {
  const byPath = files => new Map(files.map(f => [f.path, JSON.stringify([f.status, f.index, f.state])]))
  return changedKeys(byPath(before), byPath(after))
}

// ---------- HEAD 비교 ----------

// 지금 HEAD의 커밋 해시. 지문을 만드는 동안 생긴 커밋이 지문이나 HEAD 비교에 남도록
// snapshot은 지문보다 먼저, verify는 지문보다 나중에 읽는다
export function headCommit(repoRoot, pin) {
  return runGit(repoRoot, ['rev-parse', '--verify', 'HEAD'], pin).toString('utf8').trim()
}

// 객체를 읽어 내용의 해시가 이름과 맞는지 확인한다. cat-file·diff-tree·merge-base는 이를 확인하지 않아, .git/objects의 파일을
// 꾸미면 커밋의 부모나 트리를 속일 수 있다. 반환: Map(sha → 내용 Buffer). 없거나 어긋난 객체가 있으면 던진다
function verifiedObjects(repoRoot, shas, pin) {
  const wanted = [...new Set(shas)]
  const out = runGit(repoRoot, ['cat-file', '--batch'], pin, wanted.map(sha => `${sha}\n`).join(''))
  const objects = new Map()
  let at = 0
  for (const sha of wanted) {
    // `<sha> <종류> <길이>\n<내용>\n`. 없는 객체는 길이가 없는 `<sha> missing\n`이다
    const bodyAt = out.indexOf('\n', at) + 1
    const [, type, size] = out.toString('latin1', at, bodyAt - 1).split(' ')
    const body = out.subarray(bodyAt, bodyAt + Number(size))
    const hash = createHash(sha.length === 64 ? 'sha256' : 'sha1').update(`${type} ${size}\0`).update(body).digest('hex')
    if (hash !== sha) throw new GuardError(`git object does not match its name: ${sha}`)
    objects.set(sha, body)
    at = bodyAt + body.length + 1
  }
  return objects
}

// 커밋 객체의 트리와 부모. git처럼 맨 앞 tree 줄과 바로 뒤에 이어진 parent 줄만 읽는다. 형식이 다르면 던진다
function parseCommit(commit) {
  const [, tree, parents] = commit.toString('latin1').match(/^tree ([0-9a-f]+)\n((?:parent [0-9a-f]+\n)*)/)
  return { tree, parents: parents.split('\n').filter(Boolean).map(line => line.slice('parent '.length)) }
}

// 검증한 커밋(Map)의 부모만 따라 to에서 from에 닿는가. 목록에 없는 커밋으로는 이어 가지 않는다
function reaches(commits, from, to) {
  const seen = new Set([to])
  for (const sha of seen) {  // Set은 순회 중에 더한 값도 이어서 돈다
    if (sha === from) return true
    if (commits.has(sha)) parseCommit(commits.get(sha)).parents.forEach(parent => seen.add(parent))
  }
  return false
}

// diff-tree -t -z의 raw 출력(`:<이전 모드> <이후 모드> <이전 sha> <이후 sha> <상태>`, 경로가 번갈아 나온다)
// → [{ path, modes, trees: 이 항목이 가리키는 트리 sha[] }]
function parseRawDiffZ(text) {
  return [...text.matchAll(/:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) [^\0]*\0([^\0]+)\0/g)]
    .map(([, oldMode, newMode, oldSha, newSha, path]) => ({
      path,
      modes: [oldMode, newMode],
      trees: [[oldMode, oldSha], [newMode, newSha]].filter(([mode]) => mode === TREE_MODE).map(([, sha]) => sha),
    }))
}

// 서로 다른 두 커밋 사이에 바뀐 경로. 반환: [{ path, gitlink: 어느 한쪽이 submodule 항목인가 }].
// from이 to의 조상이 아니거나, 명령이 실패하거나, 비교에 쓴 객체가 꾸며졌으면 null이다.
// 검증 대상은 두 커밋과 그 사이의 커밋, 양쪽 루트 트리, 바뀐 하위 트리다. 해시가 같은 하위 트리는 내용도 같다.
// --ignore-submodules=none: 저장소의 ignore 설정이 gitlink 변경을 숨기지 못하게 한다
export function committedChanges(repoRoot, from, to, pin) {
  return tryOr(() => {
    runGit(repoRoot, ['merge-base', '--is-ancestor', from, to], pin)
    const between = runGit(repoRoot, ['rev-list', `${from}..${to}`], pin).toString('utf8').split('\n').filter(Boolean)
    const commits = verifiedObjects(repoRoot, [from, to, ...between], pin)
    if (!reaches(commits, from, to)) return null
    const roots = [from, to].map(sha => parseCommit(commits.get(sha)).tree)
    const changes = parseRawDiffZ(runGit(repoRoot,
      ['diff-tree', '-r', '-t', '-z', '--no-renames', '--ignore-submodules=none', ...roots], pin).toString('utf8'))
    verifiedObjects(repoRoot, [...roots, ...changes.flatMap(c => c.trees)], pin)
    return changes.filter(c => c.trees.length === 0)
      .map(({ path, modes }) => ({ path, gitlink: modes.includes(GITLINK_MODE) }))
  }, null)
}
