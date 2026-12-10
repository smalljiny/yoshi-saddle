#!/usr/bin/env node
/**
 * PostToolUse 훅(Edit|Write): JS/TS 파일 편집 후 Prettier로 자동 포맷한다.
 * 입력은 stdin JSON의 tool_input.file_path다. Prettier 설정은 파일 디렉토리부터 위로 찾고,
 * 설정이 있는 디렉토리에서 prettier를 실행한다. 출력은 없다(부수 작업).
 */

import { spawnSync } from 'child_process'
import { join } from 'path'
import { findUp, isEntryPoint, readHookInput, resolvePackageBin, resolveSearchScope } from './lib/hook-io.js'

const SUPPORTED_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']

function isSupportedFile(path) {
  return SUPPORTED_EXTENSIONS.some(ext => path.endsWith(ext))
}

const PRETTIER_CONFIGS = [
  '.prettierrc',
  '.prettierrc.json',
  '.prettierrc.js',
  '.prettierrc.cjs',
  'prettier.config.js',
  'prettier.config.cjs',
]

/**
 * startDir(편집 파일의 디렉토리)부터 위로 Prettier 설정이 있는 첫 디렉토리를 찾는다. stopDir에서 멈춘다.
 * 없으면 null.
 */
export function findPrettierConfigDir(startDir, stopDir) {
  return findUp(startDir, PRETTIER_CONFIGS, stopDir)
}

/**
 * 설정 디렉토리부터 stopDir까지 위로 node_modules/prettier를 찾아 그 bin JS 파일 경로를 돌려준다.
 * 실제 경로가 그 node_modules 안일 때만 쓰고, 없으면 null(포맷하지 않음).
 * npx는 쓰지 않는다: npx는 탐색 범위(stopDir) 위의 node_modules/.bin까지 올라가 실행 파일을 고르고,
 * 로컬에 없으면 패키지를 내려받을 수 있다.
 */
export function findPrettierBin(configDir, stopDir) {
  const baseDir = findUp(configDir, [join('node_modules', 'prettier', 'package.json')], stopDir)
  return baseDir === null ? null : resolvePackageBin(baseDir, 'prettier', 'prettier')
}

/**
 * prettier 실행 방법: node로 prettier의 bin JS 파일을 직접 실행한다(모든 플랫폼 공통).
 * 셸·.cmd·npx를 거치지 않으므로 파일명 메타문자가 해석되지 않는다. 파일 경로는 args 원소 하나다.
 */
export function buildPrettierInvocation({ execPath, binPath, filePath }) {
  return { command: execPath, args: [binPath, '--write', filePath] }
}

async function main() {
  const input = await readHookInput()
  const rawPath = input?.tool_input?.file_path

  // '-' 로 시작하는 값(예: --plugin=./evil.js)은 prettier 옵션으로 해석되어 임의 JS 를
  // 로드할 수 있으므로 포맷 대상에서 제외한다.
  if (typeof rawPath !== 'string' || rawPath === '' || rawPath.startsWith('-') || !isSupportedFile(rawPath)) {
    process.exit(0)
  }

  // 루트 아래 파일은 루트까지, 루트 밖(다른 worktree 등) 파일은 그 git 저장소 최상위까지만 설정을 찾는다.
  // 설정(prettier.config.js 등)은 실행되는 코드이므로 공유 디렉토리의 상위까지 올라가지 않는다.
  const scope = resolveSearchScope(input, process.env, process.cwd())
  if (scope === null) {
    process.exit(0)
  }
  const { filePath } = scope

  const configDir = findPrettierConfigDir(scope.startDir, scope.stopDir)
  if (configDir === null) {
    process.exit(0)
  }

  const binPath = findPrettierBin(configDir, scope.stopDir)
  if (binPath === null) {
    process.exit(0)
  }
  const invocation = buildPrettierInvocation({ execPath: process.execPath, binPath, filePath })

  spawnSync(invocation.command, invocation.args, {
    cwd: configDir,
    timeout: 10000,
    stdio: 'ignore',
  })

  process.exit(0)
}

if (isEntryPoint(import.meta.url)) {
  main().catch(() => process.exit(0))
}
