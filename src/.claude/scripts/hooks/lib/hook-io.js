/**
 * 훅 공통 입력·출력 모듈.
 * - stdin JSON 판독(readHookInput)
 * - 프로젝트 루트 결정(resolveProjectRoot)
 * - 설정 파일 상위 탐색(findUp)
 * - additionalContext·systemMessage 출력 문자열(contextOutput, systemMessageOutput)
 * 패키지 의존성 없이 node: 내장 모듈만 쓴다.
 */

import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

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

function nonEmptyString(value) {
  return typeof value === 'string' && value !== '' ? value : null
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
 * 없으면 null.
 */
export function findUp(startDir, names, stopDir) {
  const stop = stopDir == null ? null : resolve(stopDir)
  let dir = resolve(startDir)
  for (;;) {
    if (names.some(name => existsSync(join(dir, name)))) return dir
    if (stop !== null && dir === stop) return null
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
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
