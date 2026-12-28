#!/usr/bin/env node
// deploy-manifest.js — deploy 매니페스트 JSON I/O + src/ 파일 열거 헬퍼
// 사용법:
//   node .harness/scripts/deploy-manifest.js list-src <src-dir>
//   node .harness/scripts/deploy-manifest.js read-files <manifest-path>
//   node .harness/scripts/deploy-manifest.js write <target-manifest> <files-list-path> --commit=<sha> --branch=<name> [--dirty=true|false]
//   node .harness/scripts/deploy-manifest.js list-excludes
//   node .harness/scripts/deploy-manifest.js gitignore-block-state <gitignore-path>
//   node .harness/scripts/deploy-manifest.js strip-gitignore-block <gitignore-path>

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync, statSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join, relative, dirname, sep } from 'node:path'

const SUBCOMMANDS = ['list-src', 'read-files', 'write', 'list-excludes', 'gitignore-block-state', 'strip-gitignore-block']

const GITIGNORE_BEGIN = '# BEGIN harness local ignores'
const GITIGNORE_END = '# END harness local ignores'

// 배포가 복사하는 src/ 의 최상위 항목. deploy-harness.sh 의 ITEMS 와 같아야 하며 deploy-harness.test.sh 가 확인한다.
const DEPLOY_ITEMS = [
  'AGENTS.md',
  'CLAUDE.md',
  '.claude',
  '.agents',
  '.harness',
]

// 옛 list-src 는 복사하지 않는 이 파일도 매니페스트에 기록했다. 대상에 있는 같은 이름의 파일은 사용자의 것이다.
// rsync 제외 옵션과 관계없으므로 EXCLUDE_PATTERNS 에 넣지 않는다.
const NEVER_DEPLOYED = '.graphifyinclude'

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

  // 배포가 복사하는 최상위 항목 아래만 나열한다. 그 밖의 파일을 기록하면 배포 해제가 사용자의 파일을 지운다.
  // 직접 재귀: readdirSync({recursive:true})는 심링크 디렉토리를 descent 해 외부 파일을
  // 결과에 포함시키므로 사용 불가. lstat 의미의 isSymbolicLink() 로 심링크는 모두 스킵한다.
  const files = []
  const stack = [srcDir]
  while (stack.length > 0) {
    const dir = stack.pop()
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isSymbolicLink()) continue
      if (dir === srcDir && !DEPLOY_ITEMS.includes(ent.name)) continue
      const full = join(dir, ent.name)
      if (ent.isDirectory()) {
        stack.push(full)
      } else if (ent.isFile()) {
        // Windows의 path.relative는 '\'를 돌려준다. manifest는 플랫폼 간 공유되고
        // obsolete 정리가 '/'로 경로를 분해하므로 구분자를 '/'로 통일한다.
        const rel = relative(srcDir, full).split(sep).join('/')
        if (isExcluded(rel)) continue
        // 출력은 한 줄에 경로 하나다. 줄바꿈이 든 이름은 다른 경로 둘로 갈라진다.
        if (/[\n\r]/.test(rel)) die(`list-src: file name contains a line break: ${JSON.stringify(rel)}`)
        files.push(rel)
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
    if (entry === NEVER_DEPLOYED) {
      warn(`read-files: ignoring path that was never deployed: ${entry}`)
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

// 줄 끝의 스페이스와 CR 을 뺀 내용. trimEnd() 는 탭도 지워 마커가 아닌 줄을 마커로 만들므로 쓰지 않는다.
function trimLineEnd(line) {
  return line.replace(/[ \r]+$/, '')
}

function dropTrailingBlankLines(lines) {
  return lines.slice(0, lines.findLastIndex((line) => trimLineEnd(line) !== '') + 1)
}

// 하네스 블록의 상태와 범위(BEGIN·END 줄 번호). 블록이 있는지는 이 함수만 판정한다.
// damaged: BEGIN 뒤에 END 없이 파일이 끝나거나 END 전에 BEGIN 이 다시 나온다. 어디까지가 블록인지 알 수 없다.
function parseGitignoreBlocks(lines) {
  const blocks = []
  let begin = -1
  for (const [index, line] of lines.entries()) {
    const text = trimLineEnd(line)
    if (text === GITIGNORE_BEGIN) {
      if (begin !== -1) return { state: 'damaged', blocks: [] }
      begin = index
    } else if (text === GITIGNORE_END && begin !== -1) {
      blocks.push({ begin, end: index })
      begin = -1
    }
  }
  if (begin !== -1) return { state: 'damaged', blocks: [] }
  return { state: blocks.length > 0 ? 'intact' : 'none', blocks }
}

// latin1 은 바이트와 글자가 1:1이라 UTF-8 이 아닌 바이트도 그대로 다시 쓸 수 있다.
function readGitignoreLines(path, subcommandName) {
  try {
    return readFileSync(path, 'latin1').split('\n')
  } catch (e) {
    die(`${subcommandName}: failed to read file: ${e.message}`)
  }
}

function cmdGitignoreBlockState(positional) {
  if (positional.length < 1) {
    die('gitignore-block-state: .gitignore path argument required')
  }
  const lines = readGitignoreLines(positional[0], 'gitignore-block-state')
  process.stdout.write(parseGitignoreBlocks(lines).state + '\n')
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
  const lines = readGitignoreLines(gitignorePath, 'strip-gitignore-block')
  const { state, blocks } = parseGitignoreBlocks(lines)
  // 호출자가 상태를 확인하지 않아도 사용자 규칙을 지우지 않게 하는 마지막 방어다.
  if (state === 'damaged') {
    die(`strip-gitignore-block: harness block has no matching END line; file left unchanged: ${gitignorePath}`)
  }
  if (state === 'none') return

  // 각 BEGIN 앞과 파일 끝의 빈 줄도 지운다. 남은 줄은 끝의 공백과 CR 까지 그대로 둔다.
  let kept = []
  let next = 0
  for (const { begin, end } of blocks) {
    kept = dropTrailingBlankLines([...kept, ...lines.slice(next, begin)])
    next = end + 1
  }
  kept = dropTrailingBlankLines([...kept, ...lines.slice(next)])
  const content = kept.length > 0 ? kept.join('\n') + '\n' : ''

  writeAtomic(gitignorePath, Buffer.from(content, 'latin1'))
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
  case 'gitignore-block-state':
    cmdGitignoreBlockState(positional)
    break
  case 'strip-gitignore-block':
    cmdStripGitignoreBlock(positional)
    break
  default:
    die(`unknown subcommand: ${subcommand ?? '(none)'}\nAvailable: ${SUBCOMMANDS.join(', ')}`)
}
