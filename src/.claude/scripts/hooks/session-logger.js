#!/usr/bin/env node
/**
 * PostToolUse 훅 (비동기): 도구 사용 패턴을 세션 로그에 기록한다.
 * 입력은 stdin JSON(tool_name, tool_input.file_path, session_id)이고,
 * 프로젝트 루트의 .claude/sessions/<date>.jsonl에 { ts, session, tool, file?, topic? }를 덧붙인다.
 * 입력이 없거나 tool_name이 문자열이 아니면 기록하지 않는다.
 */

import { appendFileSync, mkdirSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { readHookInput, resolveProjectRoot } from './lib/hook-io.js'

function getToday() {
  return new Date().toISOString().slice(0, 10) // YYYY-MM-DD
}

function getCurrentTopic(root) {
  const contextPath = join(root, 'docs/_local/dev-context.json')
  if (!existsSync(contextPath)) return null
  try {
    const context = JSON.parse(readFileSync(contextPath, 'utf-8'))
    return typeof context.current_topic === 'string' && context.current_topic !== ''
      ? context.current_topic
      : null
  } catch {
    return null
  }
}

function stringOrNull(value) {
  return typeof value === 'string' && value !== '' ? value : null
}

function buildEntry(input, root) {
  const filePath = stringOrNull(input.tool_input?.file_path)
  const session = stringOrNull(input.session_id)
  const topic = getCurrentTopic(root)
  return {
    ts: new Date().toISOString(),
    ...(session && { session }),
    tool: input.tool_name,
    ...(filePath && { file: filePath }),
    ...(topic && { topic }),
  }
}

async function main() {
  const input = await readHookInput()
  if (input === null || typeof input.tool_name !== 'string' || input.tool_name === '') {
    process.exit(0)
  }

  const root = resolveProjectRoot(input, process.env, process.cwd())
  const sessionsDir = join(root, '.claude/sessions')
  try {
    mkdirSync(sessionsDir, { recursive: true })
    appendFileSync(
      join(sessionsDir, `${getToday()}.jsonl`),
      JSON.stringify(buildEntry(input, root)) + '\n',
      'utf-8',
    )
  } catch {
    // 로그 실패는 무시 (비주요 기능)
  }

  process.exit(0)
}

main()
