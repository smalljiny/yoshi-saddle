#!/usr/bin/env node
// deploy-manifest.js — deploy 매니페스트 JSON I/O + src/ 파일 열거 헬퍼
// 사용법:
//   node .harness/scripts/deploy-manifest.js list-src <src-dir>
//   node .harness/scripts/deploy-manifest.js read-files <manifest-path>
//   node .harness/scripts/deploy-manifest.js write <target-manifest> <files-list-path> --commit=<sha> --branch=<name> [--dirty=true|false]
//   node .harness/scripts/deploy-manifest.js list-excludes
//   node .harness/scripts/deploy-manifest.js strip-gitignore-block <gitignore-path>

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync, statSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join, relative, dirname, sep } from 'node:path'

const SUBCOMMANDS = ['list-src', 'read-files', 'write', 'list-excludes', 'strip-gitignore-block']

// 복사 단계(deploy-harness.sh 의 COMMON_RSYNC_OPTS·apply_excludes)가 옮기지 않는 경로.
// 매니페스트는 "설치한 파일"만 담아야 정리·undeploy 가 대상의 사용자 데이터를 지우지 않으므로
// list-src(새 매니페스트)와 read-files(옛 매니페스트 판독)가 같은 규칙을 쓴다.
// rsync 패턴 형식으로 두며, deploy-harness.test.sh 가 COMMON_RSYNC_OPTS 와 일치하는지 검사한다.
// '.harness/runtime/.venv' 에는 끝 '/' 를 붙이지 않는다 — 붙이면 링크인 .venv 가 빠지지 않는다.
const EXCLUDE_PATTERNS = [
  '.DS_Store',
  '.claude/sessions/',
  '.claude/settings.local.json',
  '.claude/checkpoints.log',
  '.harness/runtime/.venv',
]

// rel: '/' 구분 상대 경로. rsync 의 앵커 없는 --exclude 와 같게 모든 패턴이 어느 깊이에서든 맞는다:
// 끝이 '/'인 패턴은 그 디렉토리 아래 전부, 그 밖의 패턴은 경로 끝 세그먼트들이 패턴과 같은 항목(과 그 아래)이다.
function isExcluded(rel) {
  const padded = '/' + rel + '/'
  return EXCLUDE_PATTERNS.some((pattern) => {
    const dir = pattern.endsWith('/') ? pattern : pattern + '/'
    if (padded.includes('/' + dir)) return true
    return !pattern.endsWith('/') && padded.endsWith('/' + pattern + '/')
  })
}

function die(msg) {
  process.stderr.write(msg + '\n')
  process.exit(1)
}

function warn(msg) {
  process.stderr.write(msg + '\n')
}

// 원자적 쓰기: 같은 폴더의 임시 파일에 쓴 뒤 rename 한다. 대상 폴더의 내용은 믿을 수 없으므로 임시 이름을
// 예측할 수 없게 하고 새로 만들 때만 쓴다('wx') — 미리 놓인 링크를 거쳐 바깥 파일을 덮어쓰지 않는다.
function writeAtomic(path, content) {
  const tmp = `${path}.${randomBytes(8).toString('hex')}.tmp`
  try {
    writeFileSync(tmp, content, { encoding: 'utf8', flag: 'wx' })
    renameSync(tmp, path)
  } catch (error) {
    try {
      rmSync(tmp, { force: true })
    } catch {
      // 정리 실패가 원래 오류를 가리지 않게 한다
    }
    throw error
  }
}

// --key=value 옵션 + positional 인자 분리
function parseArgs(argv) {
  const opts = {}
  const positional = []
  for (const arg of argv) {
    const m = arg.match(/^--([^=]+)=(.*)$/)
    if (m) {
      opts[m[1]] = m[2]
    } else if (/^--[a-zA-Z]/.test(arg)) {
      // boolean flag (값 없음): --flag → opts.flag = true
      opts[arg.slice(2)] = true
    } else {
      positional.push(arg)
    }
  }
  return { opts, positional }
}

function cmdListSrc(positional) {
  if (positional.length < 1) {
    die('list-src: src directory argument required (e.g. list-src src/)')
  }
  const srcDir = positional[0]
  if (!existsSync(srcDir)) {
    die(`list-src: src directory does not exist: ${srcDir}`)
  }
  const st = statSync(srcDir)
  if (!st.isDirectory()) {
    die(`list-src: src path is not a directory: ${srcDir}`)
  }

  // 직접 재귀: readdirSync({recursive:true})는 심링크 디렉토리를 descent 해 외부 파일을
  // 결과에 포함시키므로 사용 불가. lstat 의미의 isSymbolicLink() 로 심링크는 모두 스킵한다.
  const files = []
  const stack = [srcDir]
  while (stack.length > 0) {
    const dir = stack.pop()
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isSymbolicLink()) continue
      const full = join(dir, ent.name)
      if (ent.isDirectory()) {
        stack.push(full)
      } else if (ent.isFile()) {
        // Windows의 path.relative는 '\'를 돌려준다. manifest는 플랫폼 간 공유되고
        // obsolete 정리가 '/'로 경로를 분해하므로 구분자를 '/'로 통일한다.
        const rel = relative(srcDir, full).split(sep).join('/')
        if (!isExcluded(rel)) files.push(rel)
      }
    }
  }
  files.sort((a, b) => a.localeCompare(b))
  if (files.length > 0) {
    process.stdout.write(files.join('\n') + '\n')
  }
}

function cmdReadFiles(positional) {
  if (positional.length < 1) {
    die('read-files: manifest path argument required')
  }
  const manifestPath = positional[0]
  if (!existsSync(manifestPath)) {
    warn(`read-files: manifest file not found (possibly the first deploy): ${manifestPath}`)
    return
  }
  let raw
  try {
    raw = readFileSync(manifestPath, 'utf8')
  } catch (e) {
    warn(`read-files: failed to read manifest: ${e.message}`)
    return
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch (e) {
    warn(`read-files: failed to parse manifest JSON: ${e.message}`)
    return
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.files)) {
    warn(`read-files: manifest files array is missing or malformed: ${manifestPath}`)
    return
  }
  // 호출자(deploy 스크립트)가 매니페스트 경로를 rm/rsync/rmdir 의 인자로 사용하므로,
  // 매니페스트가 사용자 편집·외부 도구로 손상돼 path traversal 시도가 들어와도
  // TARGET_DIR 밖으로 escape 하지 않도록 emit 단계에서 가드한다 (defense-in-depth).
  for (const rawEntry of data.files) {
    if (typeof rawEntry !== 'string') continue
    // 수정 전 Windows 에서 쓰인 매니페스트는 '\' 구분자를 담는다. list-src 출력('/')과
    // 비교되도록 정규화하고, 정규화 후에 가드를 적용해 '..\' traversal 도 차단한다.
    const entry = rawEntry.replaceAll('\\', '/')
    if (entry.startsWith('/') || /(?:^|\/)\.\.(?:\/|$)/.test(entry) || /[\0\n\r]/.test(entry)) {
      warn(`read-files: ignoring suspicious path: ${entry}`)
      continue
    }
    // 제외 규칙 도입 전의 매니페스트에는 복사하지 않은 경로(세션 로그 등)가 들어 있다.
    // 그 경로를 내보내면 정리·undeploy 가 대상의 사용자 데이터를 지우므로 걸러낸다.
    if (isExcluded(entry)) {
      warn(`read-files: ignoring excluded path: ${entry}`)
      continue
    }
    process.stdout.write(entry + '\n')
  }
}

function cmdWrite(positional, opts) {
  if (positional.length < 2) {
    die('write: <target-manifest> and <files-list-path> arguments required')
  }
  const target = positional[0]
  const filesListPath = positional[1]

  if (!existsSync(filesListPath)) {
    die(`write: files-list file does not exist: ${filesListPath}`)
  }

  const raw = readFileSync(filesListPath, 'utf8')
  // 줄 단위 분할 + 양 끝 공백 제거 + 빈 줄 제거 + 중복 제거 + 정렬
  const seen = new Set()
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.length === 0) continue
    seen.add(trimmed)
  }
  const files = [...seen].sort((a, b) => a.localeCompare(b))

  // --commit / --branch: 빈 문자열은 null 로 기록
  const commitOpt = opts.commit
  const branchOpt = opts.branch
  const commit = (commitOpt === undefined || commitOpt === '') ? null : commitOpt
  const branch = (branchOpt === undefined || branchOpt === '') ? null : branchOpt

  // --dirty: 복사 원본은 작업 트리라, 커밋하지 않은 변경이 있으면 commit 과 실제 내용이 다르다.
  // 'true'/'false' 외 값·생략은 null(판정 불가)로 기록한다.
  const dirty = opts.dirty === 'true' ? true : opts.dirty === 'false' ? false : null

  const manifest = {
    manifest_version: 1,
    deployed_at: new Date().toISOString(),
    source: {
      commit,
      branch,
      dirty,
    },
    files,
  }

  // 부모 디렉토리 자동 생성
  const dir = dirname(target)
  mkdirSync(dir, { recursive: true })

  writeAtomic(target, JSON.stringify(manifest, null, 2) + '\n')
}

function cmdStripGitignoreBlock(positional) {
  if (positional.length < 1) {
    die('strip-gitignore-block: .gitignore path argument required')
  }
  const gitignorePath = positional[0]
  if (!existsSync(gitignorePath)) {
    warn(`strip-gitignore-block: .gitignore file not found: ${gitignorePath}`)
    return
  }
  let raw
  try {
    raw = readFileSync(gitignorePath, 'utf8')
  } catch (e) {
    die(`strip-gitignore-block: failed to read file: ${e.message}`)
  }
  const BEGIN = '# BEGIN harness local ignores'
  const END = '# END harness local ignores'
  const lines = raw.split('\n')
  const out = []
  let skip = false
  for (const line of lines) {
    if (line === BEGIN) {
      // BEGIN 직전 빈 줄 제거
      while (out.length > 0 && out[out.length - 1] === '') {
        out.pop()
      }
      skip = true
    }
    if (skip) {
      if (line === END) skip = false
      continue
    }
    out.push(line)
  }
  // 내용이 있으면 단일 개행으로 끝냄
  let content = out.join('\n').trimEnd()
  if (content.length > 0) content += '\n'

  writeAtomic(gitignorePath, content)
}

const [,, subcommand, ...rest] = process.argv
const { opts, positional } = parseArgs(rest)

switch (subcommand) {
  case 'list-src':
    cmdListSrc(positional)
    break
  case 'read-files':
    cmdReadFiles(positional)
    break
  case 'write':
    cmdWrite(positional, opts)
    break
  case 'list-excludes':
    process.stdout.write(EXCLUDE_PATTERNS.join('\n') + '\n')
    break
  case 'strip-gitignore-block':
    cmdStripGitignoreBlock(positional)
    break
  default:
    die(`unknown subcommand: ${subcommand ?? '(none)'}\nAvailable: ${SUBCOMMANDS.join(', ')}`)
}
