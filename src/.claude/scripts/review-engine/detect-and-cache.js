#!/usr/bin/env node
/**
 * 리뷰 엔진(codex·antigravity) 가용성을 감지하여 dev-context.json의 config.<engine>.*에 캐시한다.
 * session-start.js와 /codex:setup 양쪽에서 사용하는 단일 진실 원천.
 *
 * 사용법:
 *   node .claude/scripts/review-engine/detect-and-cache.js                         (= --engine=codex)
 *   node .claude/scripts/review-engine/detect-and-cache.js --engine=antigravity
 *   node .claude/scripts/review-engine/detect-and-cache.js --engine=codex --force  (TTL 무시하고 강제 갱신)
 */

import { existsSync, readdirSync } from 'fs'
import { join, resolve, sep } from 'path'
import { spawnSync } from 'child_process'
import { homedir } from 'os'

const cwd = process.env.PWD || process.cwd()
const devContextScript = join(cwd, '.harness/scripts/dev-context.js')

const TTL_MS = 60 * 60 * 1000  // 1시간
const EXEC_TIMEOUT_MS = 8000
const DEV_CONTEXT_TIMEOUT_MS = 5000
const ENGINES = ['codex', 'antigravity']
const AGY_MIN_VERSION = [1, 5, 18]

const args = process.argv.slice(2)
const force = args.includes('--force')

/**
 * --engine=<값>을 읽는다. 없으면 codex. 허용 밖 값이면 null.
 */
function parseEngine(argv) {
  const arg = argv.find(a => a === '--engine' || a.startsWith('--engine='))
  if (arg === undefined) return 'codex'
  const value = arg.slice('--engine='.length)
  return ENGINES.includes(value) ? value : null
}

/**
 * config.<ns> 4개 필드를 저장한다. 오류는 조용히 무시한다.
 */
function writeEngineCache(ns, { available, authenticated, version, checked_at }) {
  const fields = [
    [`config.${ns}.available`,      String(available)],
    [`config.${ns}.authenticated`,  String(authenticated)],
    [`config.${ns}.version`,        version],
    [`config.${ns}.checked_at`,     checked_at],
  ]
  for (const [field, value] of fields) {
    try {
      spawnSync('node', [devContextScript, 'set-field', `--field=${field}`, `--value=${value}`], {
        stdio: 'ignore',
        timeout: DEV_CONTEXT_TIMEOUT_MS,
        killSignal: 'SIGKILL',
      })
    } catch {
      // 무음 실패
    }
  }
}

/**
 * config.codex 4개 필드를 저장한다.
 */
function writeCodexCache(entry) {
  writeEngineCache('codex', entry)
}

/**
 * config.codex.available=false와 함께 4개 필드 전체를 초기화한다.
 */
function setCodexUnavailable() {
  writeCodexCache({
    available: false,
    authenticated: false,
    version: '',
    checked_at: new Date().toISOString(),
  })
}

/**
 * config.<ns>.checked_at을 읽어 TTL 이내이면 true를 반환한다.
 */
function isCacheValid(ns) {
  if (!existsSync(devContextScript)) return false
  try {
    const result = spawnSync('node', [devContextScript, 'read', `--field=config.${ns}.checked_at`], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: DEV_CONTEXT_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })
    const raw = (result.stdout ?? '').trim()
    if (!raw) return false
    const ts = Date.parse(raw)
    return !isNaN(ts) && Date.now() - ts < TTL_MS
  } catch {
    return false
  }
}

/**
 * ~/.claude/plugins/cache/openai-codex/codex/<version>/scripts/codex-companion.mjs
 * 패턴으로 companion을 탐지하여 semver 내림차순 최신 경로를 반환한다.
 * containment 검증 포함. 없으면 null 반환.
 */
function findCompanionPath() {
  try {
    const baseDir = join(homedir(), '.claude/plugins/cache/openai-codex/codex')
    if (!existsSync(baseDir)) return null

    const resolvedBase = resolve(baseDir)

    const versions = readdirSync(baseDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(v => /^\d+\.\d+\.\d+$/.test(v))  // 끝 앵커로 경로 이탈 방지

    if (versions.length === 0) return null

    // semver 내림차순 정렬 (major.minor.patch 숫자 비교)
    versions.sort((a, b) => {
      const pa = a.split('.').map(Number)
      const pb = b.split('.').map(Number)
      for (let i = 0; i < 3; i++) {
        if ((pb[i] ?? 0) !== (pa[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0)
      }
      return 0
    })

    const companionPath = join(baseDir, versions[0], 'scripts/codex-companion.mjs')

    // containment 검증: join 결과가 baseDir 밖을 참조하지 않는지 확인
    if (!resolve(companionPath).startsWith(resolvedBase + sep)) return null

    return existsSync(companionPath) ? companionPath : null
  } catch {
    return null
  }
}

/**
 * codex 상태를 감지하여 dev-context.json에 저장한다.
 * --force 없이 호출 시 TTL 이내면 스킵한다.
 */
function detectAndCacheCodex() {
  if (!existsSync(devContextScript)) return

  if (!force && isCacheValid('codex')) return

  try {
    const companionPath = findCompanionPath()
    if (!companionPath) {
      setCodexUnavailable()
      return
    }

    const result = spawnSync('node', [companionPath, 'setup', '--json'], {
      encoding: 'utf-8',
      timeout: EXEC_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })

    if (result.status !== 0 || !result.stdout) {
      setCodexUnavailable()
      return
    }

    let parsed
    try {
      parsed = JSON.parse(result.stdout)
    } catch {
      setCodexUnavailable()
      return
    }

    writeCodexCache({
      available:     Boolean(parsed.ready && parsed.codex?.available),
      authenticated: Boolean(parsed.auth?.loggedIn && parsed.auth?.verified),
      version:       typeof parsed.codex?.detail === 'string' ? parsed.codex.detail : '',
      checked_at:    new Date().toISOString(),
    })
  } catch {
    setCodexUnavailable()
  }
}

/**
 * 문자열에서 첫 major.minor.patch[-prerelease]를 뽑는다. 없으면 null.
 * text는 pre-release 꼬리를 포함한 전체 일치 문자열이다.
 */
function parseSemver(text) {
  const m = /(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(text ?? '')
  if (!m) return null
  return { text: m[0], parts: m.slice(1, 4).map(Number), prerelease: m[4] ?? '' }
}

/**
 * semver 우선순위로 min 이상인지 판정한다. 숫자 부분이 min과 같고 pre-release가 있으면 min보다 낮다.
 */
function isAtLeast({ parts, prerelease }, min) {
  for (let i = 0; i < min.length; i++) {
    if (parts[i] !== min[i]) return parts[i] > min[i]
  }
  return prerelease === ''
}

/**
 * agy 하위 명령을 인자 배열로 실행한다. 실행 실패(미설치·timeout)는 status null로 돌아온다.
 */
function runAgy(agyArgs) {
  return spawnSync('agy', agyArgs, {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: EXEC_TIMEOUT_MS,
    killSignal: 'SIGKILL',
  })
}

/**
 * agy 가용성을 판정한다.
 * available: `agy --version` exit 0 + 버전 1.5.18 이상
 * authenticated: available이고 `agy models` exit 0 + stdout 비어 있지 않음
 */
function probeAntigravity() {
  const ver = runAgy(['--version'])
  const parsed = ver.status === 0 ? parseSemver(ver.stdout) : null
  if (!parsed) return { available: false, authenticated: false, version: '' }
  if (!isAtLeast(parsed, AGY_MIN_VERSION)) {
    return { available: false, authenticated: false, version: parsed.text }
  }
  const models = runAgy(['models'])
  const authenticated = models.status === 0 && (models.stdout ?? '').trim() !== ''
  return { available: true, authenticated, version: parsed.text }
}

/**
 * antigravity 상태를 감지하여 config.antigravity.*에 저장한다.
 * --force 없이 호출 시 TTL 이내면 스킵한다.
 */
function detectAndCacheAntigravity() {
  if (!existsSync(devContextScript)) return
  if (!force && isCacheValid('antigravity')) return

  let probed
  try {
    probed = probeAntigravity()
  } catch {
    probed = { available: false, authenticated: false, version: '' }
  }
  writeEngineCache('antigravity', { ...probed, checked_at: new Date().toISOString() })
}

const engine = parseEngine(args)
if (engine === null) {
  const given = args.find(a => a === '--engine' || a.startsWith('--engine='))
  const allowed = ENGINES.map(e => `--engine=${e}`).join(' or ')
  process.stderr.write(`detect-and-cache: invalid engine argument '${given}'. Use ${allowed} (default: --engine=codex).\n`)
  process.exit(2)
}

if (engine === 'antigravity') {
  detectAndCacheAntigravity()
} else {
  detectAndCacheCodex()
}
