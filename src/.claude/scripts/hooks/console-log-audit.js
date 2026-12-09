#!/usr/bin/env node
/**
 * Stop 훅: 작업 중인 저장소의 변경 파일과 추적 안 된 새 파일에서 console.log를 감사한다.
 * 입력은 Stop stdin JSON(session_id, cwd, stop_hook_active)이다.
 * 위반 목록이 이 세션에서 마지막으로 알린 목록과 다를 때만 Stop additionalContext로 모델에게 알린다
 * (같은 목록을 매 턴 알려 턴이 반복 연장되지 않게 한다). 항상 exit 0.
 */

import { execFileSync } from 'child_process'
import { createHash } from 'crypto'
import { readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { contextOutput, readHookInput } from './lib/hook-io.js'

const AUDITED_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx']
const EXCLUDED_MARKERS = ['.test.', '.spec.']
const NEEDLE = 'console' + '.log('

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

// git을 셸 없이 실행하고 stderr는 버린다. 실패하면 예외를 던진다.
function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    timeout: 5000,
    // 추적 안 된 파일이 많은 저장소에서 기본 1MB 상한(ENOBUFS)으로 목록이 비지 않게 한다
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

// -z 출력(NUL 구분)은 한글·특수 문자 파일명을 인용·이스케이프하지 않는다.
function splitNul(output) {
  return output.split('\0').filter(Boolean)
}

function listOrEmpty(cwd, args) {
  try {
    return splitNul(git(cwd, args))
  } catch {
    // HEAD 없는 저장소 등: 이 목록만 비운다
    return []
  }
}

function isAudited(file) {
  return AUDITED_EXTENSIONS.some(ext => file.endsWith(ext)) &&
    !EXCLUDED_MARKERS.some(marker => file.includes(marker))
}

function listTargets(top) {
  const changed = listOrEmpty(top, ['diff', '--name-only', '-z', 'HEAD'])
  const untracked = listOrEmpty(top, ['ls-files', '--others', '--exclude-standard', '-z'])
  return [...new Set([...changed, ...untracked])].filter(isAudited).sort()
}

function findViolations(top, files) {
  return files.flatMap(file => {
    let content
    try {
      content = readFileSync(join(top, file), 'utf-8')
    } catch {
      return [] // 삭제된 파일 등 읽기 실패는 건너뛴다
    }
    return content
      .split(/\r?\n/)
      .flatMap((line, index) => (line.includes(NEEDLE) ? [`${file}:${index + 1}`] : []))
  })
}

function formatMessage(violations) {
  return [
    '[console.log audit] console.log remains at:',
    ...violations.map(v => `  ${v}`),
    'Remove them or replace them with a proper logger before committing.',
  ].join('\n')
}

function readState(path) {
  try {
    return readFileSync(path, 'utf-8')
  } catch {
    return null
  }
}

/** 위반 목록이 마지막으로 알린 목록과 다르면 상태를 갱신하고 true. 목록이 비면 상태를 지운다. */
function shouldNotify(sessionId, violations) {
  const statePath = join(tmpdir(), `harness-console-audit-${sha256(sessionId)}`)
  if (violations.length === 0) {
    try {
      rmSync(statePath, { force: true })
    } catch {
      // 상태 파일 삭제 실패는 무시한다
    }
    return false
  }
  const hash = sha256(JSON.stringify(violations))
  if (readState(statePath) === hash) return false
  try {
    writeFileSync(statePath, hash, 'utf-8')
  } catch {
    // 상태 저장 실패: 이번 알림은 낸다(다음 턴에 다시 알릴 수 있음)
  }
  return true
}

function resolveRepoTop(cwd) {
  try {
    return git(cwd, ['rev-parse', '--show-toplevel']).trim() || null
  } catch {
    return null
  }
}

async function main() {
  const input = await readHookInput()
  if (input === null || input.stop_hook_active === true) process.exit(0)
  const sessionId = input.session_id
  const cwd = input.cwd
  if (typeof sessionId !== 'string' || sessionId === '' || typeof cwd !== 'string' || cwd === '') {
    process.exit(0)
  }

  const top = resolveRepoTop(cwd)
  if (top === null) process.exit(0)

  const violations = findViolations(top, listTargets(top))
  if (shouldNotify(sessionId, violations)) {
    process.stdout.write(contextOutput('Stop', formatMessage(violations)))
  }
  process.exit(0) // 알림만 하고 세션 종료를 막지 않음
}

// 예상하지 못한 오류도 세션을 막지 않는다
main().catch(() => process.exit(0))
