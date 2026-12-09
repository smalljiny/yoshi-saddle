#!/usr/bin/env node
/**
 * PostToolUse 훅(Edit|Write): JS/TS 파일 편집 후 Prettier로 자동 포맷한다.
 * 입력은 stdin JSON의 tool_input.file_path다. Prettier 설정은 파일 디렉토리부터 위로 찾고,
 * 설정이 있는 디렉토리에서 prettier를 실행한다. 출력은 없다(부수 작업).
 */

import { spawnSync } from 'child_process'
import { existsSync, realpathSync } from 'fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'path'
import { fileURLToPath } from 'url'
import { findUp, readHookInput, resolveProjectRoot } from './lib/hook-io.js'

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
 * 파일 디렉토리부터 위로 Prettier 설정이 있는 첫 디렉토리를 찾는다. stopDir에서 멈춘다
 * (null이면 파일 시스템 루트까지). 없으면 null.
 */
export function findPrettierConfigDir(filePath, stopDir) {
  return findUp(dirname(filePath), PRETTIER_CONFIGS, stopDir)
}

function isInside(dir, root) {
  const rel = relative(root, dir)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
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

  // 상대 경로는 stdin cwd(없으면 process.cwd()) 기준으로 절대화한다.
  const baseDir = typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : process.cwd()
  const filePath = resolve(baseDir, rawPath)
  // 파일이 프로젝트 루트 아래면 루트에서 탐색을 멈추고, 밖(다른 worktree 등)이면 파일 시스템 루트까지 찾는다.
  const root = resolve(resolveProjectRoot(input, process.env, process.cwd()))
  const stopDir = isInside(dirname(filePath), root) ? root : null

  const configDir = findPrettierConfigDir(filePath, stopDir)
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

// 직접 실행될 때만 main()을 호출한다 (테스트의 import 시 실행 방지). symlink 경유 실행도 고려해 realpath로 비교하고,
// realpath 가 실패하면 path.resolve 비교로 폴백한다. 같은 가드가 .harness/scripts/validate-path.js 에도 있다 — 함께 수정한다.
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
