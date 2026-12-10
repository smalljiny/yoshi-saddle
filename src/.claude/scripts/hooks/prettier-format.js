#!/usr/bin/env node
/**
 * PostToolUse 훅(Edit|Write): JS/TS 파일 편집 후 Prettier로 자동 포맷한다.
 * 입력은 stdin JSON의 tool_input.file_path다. Prettier 설정은 파일 디렉토리부터 위로 찾고,
 * 설정이 있는 디렉토리에서 prettier를 실행한다. 출력은 없다(부수 작업).
 */

import { spawnSync } from 'child_process'
import { existsSync } from 'fs'
import { dirname, join } from 'path'
import { findUp, isEntryPoint, readHookInput, resolveSearchScope } from './lib/hook-io.js'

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
 * prettier 실행 방법을 만든다. 파일 경로는 항상 args 원소 하나로 전달되며 훅 자신의 spawn 은
 * 셸을 거치지 않는다.
 * - `--no`: 로컬에 prettier가 없으면 레지스트리에서 내려받지 않고 실패한다(동기 훅이 편집마다
 *   패키지를 받아 실행하지 않도록). 실패는 조용히 무시된다.
 * - win32 외: `npx --no -- prettier --write <file>`
 * - win32: npx 는 npx.cmd 라 셸 없이 spawn 하면 EINVAL/ENOENT 이고, 셸을 켜면 파일명
 *   인젝션 위험이 있다. node 로 npx-cli.js 를 직접 실행한다. 없으면 null (조용히 건너뜀).
 *   이후 npm exec 가 prettier.cmd 를 cmd.exe 로 실행할 때의 인자 안전성은 npm 의 cmd
 *   이스케이프(@npmcli/promise-spawn)에 의존한다 (통합 테스트로 메타문자 파일명 확인).
 */
export function buildPrettierInvocation({ platform, execPath, filePath, exists }) {
  if (platform !== 'win32') {
    return { command: 'npx', args: ['--no', '--', 'prettier', '--write', filePath] }
  }
  const npxCli = join(dirname(execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js')
  if (!exists(npxCli)) {
    return null
  }
  return { command: execPath, args: [npxCli, '--no', '--', 'prettier', '--write', filePath] }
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

  const invocation = buildPrettierInvocation({
    platform: process.platform,
    execPath: process.execPath,
    filePath,
    exists: existsSync,
  })
  if (!invocation) {
    process.exit(0)
  }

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
