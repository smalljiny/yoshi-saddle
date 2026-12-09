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
import { createHash, randomBytes } from 'crypto'
import { readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'path'
import { fileURLToPath } from 'url'
import { contextOutput, findUp, readHookInput, resolveProjectRoot } from './lib/hook-io.js'

const WAIT_MS = 1500
const TSC_TIMEOUT_MS = 120000
const TSC_BIN = join('node_modules', '.bin', 'tsc')
const MAX_BUFFER = 16 * 1024 * 1024

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

function nonEmptyString(value) {
  return typeof value === 'string' && value !== '' ? value : null
}

function isInside(dir, root) {
  const rel = relative(root, dir)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

/** 같은 디렉토리의 임시 파일에 쓴 뒤 rename하는 원자적 등록. 실패하면 예외를 던진다. */
export function registerTokenFile(tokenPath, token) {
  const tmpPath = `${tokenPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmpPath, token, 'utf-8')
    renameSync(tmpPath, tokenPath)
  } catch (error) {
    rmSync(tmpPath, { force: true })
    throw error
  }
}

function isLatest(tokenPath, token) {
  try {
    return readFileSync(tokenPath, 'utf-8') === token
  } catch {
    return false
  }
}

/** 검사 대상(파일·tsconfig·로컬 tsc·세션)을 정한다. 대상이 아니면 null. */
function resolveTarget(input, deps) {
  const rawPath = nonEmptyString(input?.tool_input?.file_path)
  if (rawPath === null || !(rawPath.endsWith('.ts') || rawPath.endsWith('.tsx'))) return null

  // 상대 경로는 stdin cwd(없으면 processCwd) 기준으로 절대화한다.
  const filePath = resolve(nonEmptyString(input.cwd) ?? deps.processCwd, rawPath)
  const fileDir = dirname(filePath)
  // 파일이 프로젝트 루트 아래면 루트에서 멈추고, 밖(다른 worktree 등)이면 파일 시스템 루트까지 찾는다.
  const root = resolve(resolveProjectRoot(input, deps.env, deps.processCwd))
  const stopDir = isInside(fileDir, root) ? root : null

  const tsconfigDir = findUp(fileDir, ['tsconfig.json'], stopDir)
  if (tsconfigDir === null) return null
  // 패키지를 내려받는 실행기는 쓰지 않는다. 로컬 node_modules/.bin/tsc만 쓴다.
  const tscDir = findUp(tsconfigDir, [TSC_BIN], stopDir)
  if (tscDir === null) return null

  const sessionId = nonEmptyString(input.session_id)
  if (sessionId === null) return null

  return {
    tsconfig: join(tsconfigDir, 'tsconfig.json'),
    tsc: join(tscDir, TSC_BIN),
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
 * deps: { runTsc, sleep, makeToken, tokenDir, env, processCwd, registerToken }
 */
export async function runTypeCheck(input, deps) {
  const target = resolveTarget(input, deps)
  if (target === null) return null

  const key = sha256(`${target.tsconfig}\0${target.sessionId}`)
  const tokenPath = join(deps.tokenDir, `harness-typecheck-${key}`)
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

  const result = await deps.runTsc({ tsc: target.tsc, tsconfig: target.tsconfig, cwd: target.cwd })
  if (result.timedOut) return null

  // 보고: tsc가 끝난 뒤에도 최신일 때만, 오류가 있을 때만 낸다.
  if (!isLatest(tokenPath, token)) return null
  if (result.exitCode === 0 || result.output.trim() === '') return null
  return contextOutput('PostToolUse', formatErrors(result.output))
}

/** tsc --noEmit -p <tsconfig>를 셸 없이 실행한다. 상한을 넘기면 SIGKILL로 끝내고 timedOut. */
function runTsc({ tsc, tsconfig, cwd }) {
  return new Promise(resolvePromise => {
    execFile(
      tsc,
      ['--noEmit', '-p', tsconfig],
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
  tokenDir: tmpdir(),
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

// 직접 실행될 때만 main()을 호출한다 (테스트의 import 시 실행 방지).
function isEntryPoint() {
  if (!process.argv[1]) return false
  const self = fileURLToPath(import.meta.url)
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(self)
  } catch {
    return resolve(process.argv[1]) === resolve(self)
  }
}

if (isEntryPoint()) {
  main()
}
