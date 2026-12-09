#!/usr/bin/env node
/**
 * PreToolUse 훅(Bash): git push 명령 전에 변경 사항 검토 체크리스트를 사용자에게만 보여 준다.
 * 입력은 stdin JSON의 tool_input.command다. push를 막지 않는다(항상 exit 0).
 */

import { realpathSync } from 'fs'
import { resolve } from 'path'
import { fileURLToPath } from 'url'
import { readHookInput, systemMessageOutput } from './lib/hook-io.js'

const CHECKLIST = [
  '[Pre-push checklist]',
  '  □ Have you completed /flow-review?',
  '  □ Have all /flow-verify gates passed?',
  '  □ No console.log left behind?',
  '  □ No secrets included in the commit?',
]

// 다음 토큰을 인자로 받는 git 전역 옵션
const GLOBAL_OPTIONS_WITH_ARG = new Set(['-C', '-c'])
const SEGMENT_SEPARATOR = /&&|\|\||;|\||\n/
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

function stripQuotes(token) {
  return token.replace(/^["']+|["']+$/g, '')
}

function segmentIsGitPush(segment) {
  const tokens = segment.trim().split(/\s+/).filter(Boolean).map(stripQuotes)
  let i = 0
  while (i < tokens.length && ASSIGNMENT.test(tokens[i])) i += 1
  if (tokens[i] !== 'git') return false
  i += 1
  while (i < tokens.length && tokens[i].startsWith('-')) {
    i += GLOBAL_OPTIONS_WITH_ARG.has(tokens[i]) ? 2 : 1
  }
  return tokens[i] === 'push'
}

/**
 * 명령을 &&, ||, ;, |, 줄바꿈으로 나눠 어느 부분이든 git push이면 참.
 * 따옴표 안의 구분자는 해석하지 않는다(오탐은 체크리스트가 한 번 더 뜨는 것으로 끝난다).
 * 공백 분할이라 `git -C "my dir" push`, `&` 백그라운드, `sudo`·서브셸 감싸기는 잡지 못한다(알림 누락뿐).
 */
export function isGitPush(command) {
  if (typeof command !== 'string' || command === '') return false
  return command.split(SEGMENT_SEPARATOR).some(segmentIsGitPush)
}

async function main() {
  const input = await readHookInput()
  const command = input?.tool_input?.command
  if (isGitPush(command)) {
    process.stdout.write(systemMessageOutput(CHECKLIST.join('\n')))
  }
  // push를 막지 않음 (정보 제공만)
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
