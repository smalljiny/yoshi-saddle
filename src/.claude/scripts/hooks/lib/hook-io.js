/**
 * 훅 공통 입력·출력 모듈.
 * - stdin JSON 판독(readHookInput)
 * - 프로젝트 루트 결정(resolveProjectRoot), 파일 단위 훅의 탐색 범위(resolveSearchScope)
 * - 설정 파일 상위 탐색(findUp)
 * - 사용자 전용 상태 디렉토리와 원자적 쓰기(ensureStateDir, writeFileAtomic, readRegularFile)
 * - additionalContext·systemMessage 출력 문자열(contextOutput, systemMessageOutput, contextWithMessageOutput)
 * - 진입점 판정(isEntryPoint)
 * 패키지 의존성 없이 node: 내장 모듈만 쓴다.
 */

import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAX_OUTPUT_CHARS = 2000
export const TRUNCATION_MARK = '\n…(truncated)'
const DEFAULT_TIMEOUT_MS = 2000

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseObject(text) {
  if (text.trim() === '') return null
  try {
    const parsed = JSON.parse(text)
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * stdin 전체를 읽어 JSON 객체를 돌려준다. 비었거나, 객체가 아니거나, 파싱에 실패하거나,
 * timeoutMs 안에 끝나지 않거나, 스트림 오류가 나면 null. reject하지 않는다.
 */
export function readHookInput({ stdin = process.stdin, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise(resolvePromise => {
    const chunks = []
    let settled = false

    const finish = value => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      stdin.removeListener('data', onData)
      stdin.removeListener('end', onEnd)
      stdin.removeListener('error', onError)
      // 판독이 끝난 뒤의 스트림 오류가 처리되지 않은 예외로 훅을 죽이지 않게 한다
      stdin.on('error', () => {})
      if (typeof stdin.pause === 'function') stdin.pause()
      resolvePromise(value)
    }
    const onData = chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
    const onEnd = () => finish(parseObject(Buffer.concat(chunks).toString('utf8')))
    const onError = () => finish(null)

    const timer = setTimeout(() => finish(null), timeoutMs)
    if (typeof timer.unref === 'function') timer.unref()

    stdin.on('data', onData)
    stdin.on('end', onEnd)
    stdin.on('error', onError)
  })
}

/** 비어 있지 않은 문자열이면 그 값, 아니면 null. */
export function nonEmptyString(value) {
  return typeof value === 'string' && value !== '' ? value : null
}

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

/** dir가 root 자신이거나 그 아래면 true. */
export function isInside(dir, root) {
  const rel = relative(root, dir)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

function realpathOrSelf(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** dir가 속한 git 저장소(worktree 포함)의 최상위 디렉토리. git 저장소가 아니거나 실패하면 null. */
export function gitToplevel(dir) {
  try {
    const out = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: dir,
      encoding: 'utf-8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out === '' ? null : resolve(out)
  } catch {
    return null
  }
}

/** CLAUDE_PROJECT_DIR → input.cwd → processCwd 가운데 비어 있지 않은 첫 값. */
export function resolveProjectRoot(input, env, processCwd) {
  return (
    nonEmptyString(env?.CLAUDE_PROJECT_DIR) ??
    nonEmptyString(isPlainObject(input) ? input.cwd : null) ??
    processCwd
  )
}

/**
 * startDir부터 상위로 올라가며 names 중 하나가 있는 첫 디렉토리를 돌려준다.
 * stopDir 자신까지 검사하고 그 위로는 올라가지 않는다. stopDir이 null이면 파일 시스템 루트까지.
 * startDir이 stopDir 밖이면 탐색하지 않는다. stopDir 도달 판정은 path.relative로 해서
 * Windows의 드라이브 문자·대소문자 차이(c:\a 와 C:\a)에도 멈춘다.
 * 없으면 null.
 */
export function findUp(startDir, names, stopDir) {
  const stop = stopDir == null ? null : resolve(stopDir)
  let dir = resolve(startDir)
  if (stop !== null && !isInside(dir, stop)) return null
  for (;;) {
    if (names.some(name => existsSync(join(dir, name)))) return dir
    if (stop !== null && relative(stop, dir) === '') return null
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/**
 * 파일 단위 훅(type-check, prettier-format)의 설정 탐색 범위를 정한다.
 * - 편집 파일이 프로젝트 루트 아래: 파일 디렉토리부터 루트까지.
 * - 루트 밖(다른 worktree 등): 파일이 속한 git 저장소 최상위까지. git 저장소가 아니면 null(검사하지 않음).
 *   공유 디렉토리(/tmp 등)의 상위에 심어 둔 설정·실행 파일을 쓰지 않게 한다.
 * 상대 file_path는 stdin cwd(없으면 processCwd) 기준으로 절대화한다. file_path가 없으면 null.
 * 돌려주는 값: { filePath, startDir, stopDir }
 */
export function resolveSearchScope(input, env, processCwd, deps = { gitToplevel }) {
  const rawPath = nonEmptyString(input?.tool_input?.file_path)
  if (rawPath === null) return null
  const filePath = resolve(nonEmptyString(input.cwd) ?? processCwd, rawPath)
  const fileDir = dirname(filePath)
  const root = resolve(resolveProjectRoot(input, env, processCwd))
  if (isInside(fileDir, root)) return { filePath, startDir: fileDir, stopDir: root }

  // git은 실제 경로(symlink 해소)로 최상위를 알려 주므로 비교도 실제 경로로 한다.
  const realDir = realpathOrSelf(fileDir)
  const top = deps.gitToplevel(realDir)
  if (top === null || !isInside(realDir, top)) return null
  return { filePath, startDir: realDir, stopDir: top }
}

/** binPath의 실제 경로가 baseDir/node_modules 아래에 있으면 true(다른 곳을 가리키는 symlink는 쓰지 않는다). */
export function isLocalBinary(binPath, baseDir) {
  try {
    return isInside(realpathSync(binPath), realpathSync(join(baseDir, 'node_modules')))
  } catch {
    return false
  }
}

/**
 * baseDir/node_modules/<pkg>/package.json의 bin 항목(문자열 또는 { [binName]: 경로 })이 가리키는 JS 파일 경로.
 * 실제 경로가 baseDir/node_modules 안일 때만 돌려주고, 없거나 밖이면 null.
 * node로 직접 실행할 진입 파일을 찾는 데 쓴다(.bin 셸 스크립트·.cmd·npx를 거치지 않는다).
 */
export function resolvePackageBin(baseDir, pkg, binName) {
  const pkgDir = join(baseDir, 'node_modules', pkg)
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf-8'))
  } catch {
    return null
  }
  const bin = typeof manifest?.bin === 'string' ? manifest.bin : manifest?.bin?.[binName]
  if (typeof bin !== 'string' || bin === '') return null
  const binPath = resolve(pkgDir, bin)
  return isLocalBinary(binPath, baseDir) ? binPath : null
}

/**
 * 훅 상태 파일을 두는 사용자 전용 디렉토리(base/harness-hooks-<uid>, 권한 0700)를 돌려준다.
 * 이미 있으면 symlink가 아닌 자기 소유 디렉토리일 때만 쓰고(권한이 넓으면 0700으로 좁힘),
 * 아니면 null. 공유 /tmp에서 다른 사용자가 상태 파일 경로에 symlink를 심는 것을 막는다.
 */
export function ensureStateDir(base = tmpdir()) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null
  const dir = join(base, `harness-hooks-${uid ?? 'user'}`)
  try {
    mkdirSync(dir, { mode: 0o700 })
  } catch (error) {
    if (error?.code !== 'EEXIST') return null
  }
  try {
    const stat = lstatSync(dir)
    if (!stat.isDirectory()) return null
    if (uid !== null) {
      if (stat.uid !== uid) return null
      if ((stat.mode & 0o077) !== 0) chmodSync(dir, 0o700)
    }
    return dir
  } catch {
    return null
  }
}

/** 같은 디렉토리의 새 임시 파일(0600, 기존 파일이면 실패)에 쓴 뒤 rename한다. 실패하면 예외를 던진다. */
export function writeFileAtomic(path, content) {
  const tmpPath = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmpPath, content, { encoding: 'utf-8', flag: 'wx', mode: 0o600 })
    renameSync(tmpPath, path)
  } catch (error) {
    rmSync(tmpPath, { force: true })
    throw error
  }
}

/** 일반 파일일 때만 내용을 읽는다(symlink·디렉토리·읽기 실패는 null). */
export function readRegularFile(path) {
  try {
    if (!lstatSync(path).isFile()) return null
    return readFileSync(path, 'utf-8')
  } catch {
    return null
  }
}

/**
 * 스크립트가 직접 실행됐는지 판정한다(테스트의 import 시 main 실행 방지).
 * symlink 경유 실행도 고려해 realpath로 비교하고, 실패하면 path.resolve 비교로 폴백한다.
 * 같은 판정이 .claude/scripts/harness-audit.js와 .harness/scripts/validate-path.js에도 있다(디렉토리가 달라 각자 둔다).
 */
export function isEntryPoint(importMetaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false
  const self = fileURLToPath(importMetaUrl)
  try {
    return realpathSync.native(argv1) === realpathSync.native(self)
  } catch {
    return resolve(argv1) === resolve(self)
  }
}

function truncate(text) {
  const value = String(text)
  if (value.length <= MAX_OUTPUT_CHARS) return value
  // 서로게이트 쌍을 반쪽으로 자르지 않는다
  const code = value.charCodeAt(MAX_OUTPUT_CHARS - 1)
  const end = code >= 0xd800 && code <= 0xdbff ? MAX_OUTPUT_CHARS - 1 : MAX_OUTPUT_CHARS
  return value.slice(0, end) + TRUNCATION_MARK
}

/** 모델에게 전달하는 additionalContext 출력 문자열. */
export function contextOutput(eventName, text) {
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: eventName, additionalContext: truncate(text) },
  })
}

/** 사용자에게만 보이는 systemMessage 출력 문자열. */
export function systemMessageOutput(text) {
  return JSON.stringify({ systemMessage: truncate(text) })
}

/** 사용자에게 보이는 systemMessage와 모델에게 전달하는 additionalContext를 함께 담은 출력 문자열. */
export function contextWithMessageOutput(eventName, message, context) {
  return JSON.stringify({
    systemMessage: truncate(message),
    hookSpecificOutput: { hookEventName: eventName, additionalContext: truncate(context) },
  })
}
