#!/usr/bin/env node
/**
 * PostToolUse 훅(Edit|Write, async): TypeScript 파일 편집 뒤 프로젝트 타입 검사를 실행한다.
 * 입력은 stdin JSON(tool_input.file_path, session_id, cwd)이다.
 * (tsconfig, 세션)별 최신 토큰 파일로 연속 편집을 한 번의 검사로 묶고, 최신 요청만 결과를 낸다.
 * 오류가 있을 때만 additionalContext로 모델에게 알린다(다음 턴에 전달). 항상 exit 0.
 *
 * "최신 요청"의 정의: 토큰 파일에 마지막으로 rename된 토큰의 요청이다. 편집 시각·도착 시각은 비교하지 않는다.
 * 보장 근거: 각 요청은 자기 편집이 끝난 뒤(PostToolUse)에만 토큰을 등록(임시 파일 쓰기 후 rename)한다.
 * 마지막으로 등록한 요청 L은 자기 등록 뒤에만 tsc를 시작한다. L보다 먼저 등록한 요청은 L의 등록 전에
 * 이미 편집을 마쳤으므로, 등록 순서가 편집 순서와 반대여도 L의 검사는 그때까지 등록한 모든 요청의 편집을
 * 포함한다. L 뒤에 등록하는 요청은 새 최신이 되고 같은 논리가 그 요청에 적용된다. tsc가 끝난 뒤 토큰을
 * 다시 확인해 최신이 아니면 결과를 버리므로 이미 고친 오류를 알리지 않는다. 잠금 파일은 두지 않는다.
 */

import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { join } from 'path'
import {
  contextOutput,
  ensureStateDir,
  findUp,
  isEntryPoint,
  isLocalBinary,
  nonEmptyString,
  readHookInput,
  readRegularFile,
  resolvePackageBin,
  resolveSearchScope,
  sha256,
  writeFileAtomic,
} from './lib/hook-io.js'

const WAIT_MS = 1500
const TSC_TIMEOUT_MS = 120000
const TSC_BIN = join('node_modules', '.bin', 'tsc')
const MAX_BUFFER = 16 * 1024 * 1024

/** 같은 디렉토리의 임시 파일에 쓴 뒤 rename하는 원자적 등록. 실패하면 예외를 던진다. */
export function registerTokenFile(tokenPath, token) {
  writeFileAtomic(tokenPath, token)
}

function isLatest(tokenPath, token) {
  return readRegularFile(tokenPath) === token
}

/**
 * 로컬 tsc 실행 방법을 찾는다. 없으면 null.
 * - win32 외: node_modules/.bin/tsc (실제 경로가 node_modules 안일 때만)
 * - win32: .bin/tsc는 sh 스크립트라 셸 없이 실행할 수 없으므로 node로 typescript의 bin JS 파일을 실행한다.
 */
function findLocalTsc(tsconfigDir, stopDir, platform) {
  if (platform === 'win32') {
    const baseDir = findUp(tsconfigDir, [join('node_modules', 'typescript', 'package.json')], stopDir)
    const binPath = baseDir === null ? null : resolvePackageBin(baseDir, 'typescript', 'tsc')
    return binPath === null ? null : { tsc: binPath, viaNode: true }
  }
  const tscDir = findUp(tsconfigDir, [TSC_BIN], stopDir)
  if (tscDir === null || !isLocalBinary(join(tscDir, TSC_BIN), tscDir)) return null
  return { tsc: join(tscDir, TSC_BIN), viaNode: false }
}

/** 검사 대상(파일·tsconfig·로컬 tsc·세션)을 정한다. 대상이 아니면 null. */
function resolveTarget(input, deps) {
  const rawPath = nonEmptyString(input?.tool_input?.file_path)
  if (rawPath === null || !(rawPath.endsWith('.ts') || rawPath.endsWith('.tsx'))) return null

  // 루트 아래 파일은 루트까지, 루트 밖(다른 worktree 등) 파일은 그 git 저장소 최상위까지만 찾는다.
  const scope = resolveSearchScope(input, deps.env, deps.processCwd, deps.scopeDeps)
  if (scope === null) return null

  const tsconfigDir = findUp(scope.startDir, ['tsconfig.json'], scope.stopDir)
  if (tsconfigDir === null) return null
  // 패키지를 내려받는 실행기는 쓰지 않는다. 탐색 범위 안의 로컬 tsc만 쓴다.
  const local = findLocalTsc(tsconfigDir, scope.stopDir, deps.platform ?? process.platform)
  if (local === null) return null

  const sessionId = nonEmptyString(input.session_id)
  if (sessionId === null) return null

  return {
    tsconfig: join(tsconfigDir, 'tsconfig.json'),
    tsc: local.tsc,
    viaNode: local.viaNode,
    cwd: tsconfigDir,
    sessionId,
  }
}

function formatErrors(output) {
  const lines = output.split(/\r?\n/).filter(line => line.trim() !== '')
  return [`[Type check] Project type errors (${lines.length} lines):`, ...lines].join('\n')
}

/**
 * 한 요청을 처리하고 낼 출력 문자열(없으면 null)을 돌려준다.
 * deps: { runTsc, sleep, makeToken, tokenDir, env, processCwd, registerToken, scopeDeps?, platform? }
 * tokenDir는 경로 또는 경로를 돌려주는 함수(null이면 상태를 둘 곳이 없으므로 검사하지 않음)다.
 */
export async function runTypeCheck(input, deps) {
  const target = resolveTarget(input, deps)
  if (target === null) return null

  const tokenDir = typeof deps.tokenDir === 'function' ? deps.tokenDir() : deps.tokenDir
  if (!tokenDir) return null
  const key = sha256(`${target.tsconfig}\0${target.sessionId}`)
  const tokenPath = join(tokenDir, `harness-typecheck-${key}`)
  const token = deps.makeToken()

  // 등록: 원자적 rename. 실패하면 출력 없이 끝낸다.
  try {
    deps.registerToken(tokenPath, token)
  } catch {
    return null
  }

  // 대기: 그사이 더 새 요청이 등록되면 끝낸다.
  await deps.sleep(WAIT_MS)
  if (!isLatest(tokenPath, token)) return null

  const result = await deps.runTsc({ tsc: target.tsc, viaNode: target.viaNode, tsconfig: target.tsconfig, cwd: target.cwd })
  if (result.timedOut) return null

  // 보고: tsc가 끝난 뒤에도 최신일 때만, 오류가 있을 때만 낸다.
  if (!isLatest(tokenPath, token)) return null
  if (result.exitCode === 0 || result.output.trim() === '') return null
  return contextOutput('PostToolUse', formatErrors(result.output))
}

/** tsc --noEmit -p <tsconfig>를 셸 없이 실행한다(viaNode면 node로 tsc JS 파일 실행). 상한을 넘기면 SIGKILL로 끝내고 timedOut. */
function runTsc({ tsc, viaNode, tsconfig, cwd }) {
  const args = ['--noEmit', '-p', tsconfig]
  return new Promise(resolvePromise => {
    execFile(
      viaNode ? process.execPath : tsc,
      viaNode ? [tsc, ...args] : args,
      { cwd, encoding: 'utf-8', timeout: TSC_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: MAX_BUFFER },
      (error, stdout, stderr) => {
        const output = `${stdout ?? ''}${stderr ?? ''}`
        if (!error) return resolvePromise({ exitCode: 0, output, timedOut: false })
        // 시간 초과·버퍼 초과·신호 종료는 결과가 온전하지 않으므로 보고하지 않는다(timedOut으로 다룬다)
        const exitCode = typeof error.code === 'number' ? error.code : null
        const timedOut = exitCode === null || error.killed === true || error.signal !== null
        return resolvePromise({ exitCode, output, timedOut })
      },
    )
  })
}

const realDeps = {
  runTsc,
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  makeToken: () => randomBytes(16).toString('hex'),
  tokenDir: () => ensureStateDir(),
  env: process.env,
  processCwd: process.cwd(),
  registerToken: registerTokenFile,
}

async function main() {
  const input = await readHookInput()
  try {
    const output = await runTypeCheck(input, realDeps)
    if (output !== null) process.stdout.write(output)
  } catch {
    // 훅 실패로 작업을 막지 않는다
  }
  process.exit(0)
}

if (isEntryPoint(import.meta.url)) {
  main().catch(() => process.exit(0))
}
