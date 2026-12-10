#!/usr/bin/env node
/**
 * Stop 훅: 작업 중인 저장소의 변경 파일과 추적 안 된 새 파일에서 console.log를 감사한다.
 * 입력은 Stop stdin JSON(session_id, cwd, stop_hook_active)이다.
 * 위반 목록이 이 세션에서 마지막으로 알린 목록과 다를 때만 Stop additionalContext로 모델에게 알린다
 * (같은 목록을 매 턴 알려 턴이 반복 연장되지 않게 한다). 항상 exit 0.
 */

import { execFileSync } from 'child_process'
import { lstatSync, readFileSync, rmSync } from 'fs'
import { join } from 'path'
import {
  contextOutput,
  ensureStateDir,
  readHookInput,
  readRegularFile,
  sha256,
  writeFileAtomic,
} from './lib/hook-io.js'

const AUDITED_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx']
const EXCLUDED_MARKERS = ['.test.', '.spec.']
const NEEDLE = 'console' + '.log('
// Stop 훅은 매 턴 동기로 돈다. 큰 생성 파일·대량의 추적 안 된 파일로 턴 종료가 늦어지지 않게 상한을 둔다.
export const MAX_FILES = 200
export const MAX_FILE_BYTES = 1024 * 1024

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

/** 일반 파일이고 MAX_FILE_BYTES 이하일 때만 내용을 읽는다(symlink·FIFO·큰 파일·삭제된 파일은 null). */
function readAuditable(path) {
  try {
    const stat = lstatSync(path)
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null
    return readFileSync(path, 'utf-8')
  } catch {
    return null
  }
}

function findViolations(top, files) {
  return files.flatMap(file => {
    const content = readAuditable(join(top, file))
    if (content === null) return []
    return content
      .split(/\r?\n/)
      .flatMap((line, index) => (line.includes(NEEDLE) ? [`${file}:${index + 1}`] : []))
  })
}

function formatMessage(violations, skipped) {
  return [
    '[console.log audit] console.log remains at:',
    // 출력은 2,000자에서 잘리므로 건너뛴 수 안내를 목록 앞에 둔다
    ...(skipped > 0 ? [`(${skipped} more files were not audited: over the ${MAX_FILES}-file limit)`] : []),
    ...violations.map(v => `  ${v}`),
    'Remove them or replace them with a proper logger before committing.',
  ].join('\n')
}

/**
 * 위반 목록이 마지막으로 알린 목록과 다르면 상태를 갱신하고 true. 목록이 비면 상태를 지운다.
 * 상태는 사용자 전용 디렉토리에 둔다. 디렉토리를 쓸 수 없으면 알리지 않는다(매 턴 같은 알림 방지).
 */
function shouldNotify(sessionId, violations) {
  const stateDir = ensureStateDir()
  if (stateDir === null) return false
  const statePath = join(stateDir, `harness-console-audit-${sha256(sessionId)}`)
  if (violations.length === 0) {
    try {
      rmSync(statePath, { force: true })
    } catch {
      // 상태 파일 삭제 실패는 무시한다
    }
    return false
  }
  const hash = sha256(JSON.stringify(violations))
  if (readRegularFile(statePath) === hash) return false
  try {
    writeFileAtomic(statePath, hash)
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

  const targets = listTargets(top)
  const violations = findViolations(top, targets.slice(0, MAX_FILES))
  if (shouldNotify(sessionId, violations)) {
    const skipped = Math.max(0, targets.length - MAX_FILES)
    process.stdout.write(contextOutput('Stop', formatMessage(violations, skipped)))
  }
  process.exit(0) // 알림만 하고 세션 종료를 막지 않음
}

// 예상하지 못한 오류도 세션을 막지 않는다
main().catch(() => process.exit(0))
