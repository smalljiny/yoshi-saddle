#!/usr/bin/env node
/**
 * SessionStart 훅: dev-context.json을 로드하고 이전 작업 컨텍스트를 복원한다.
 * 리뷰 엔진 가용성 감지는 .claude/scripts/review-engine/detect-and-cache.js에 위임한다.
 * Codex는 항상, Antigravity는 config.review.engine이 antigravity일 때만 감지한다.
 * 하네스 원본 저장소에서는 루트 사본이 src/와 다른지도 검사해 알린다.
 */

import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'
import { contextWithMessageOutput, resolveProjectRoot } from './lib/hook-io.js'

// 루트: CLAUDE_PROJECT_DIR → process.cwd(). 하위 디렉토리에서 시작해도 프로젝트 루트를 쓴다.
const cwd = resolveProjectRoot(null, process.env, process.cwd())
const contextPath = join(cwd, 'docs/_local/dev-context.json')
const detectScript = join(cwd, '.claude/scripts/review-engine/detect-and-cache.js')
// 감지 1회 상한. 세션 시작 지연을 제한한다.
const DETECT_TIMEOUT_MS = 30000
const DRIFT_SCRIPT = 'scripts/check-root-drift.mjs'
// 세 경로가 모두 있으면 하네스 원본 저장소다. 배포 대상에는 없다.
const SOURCE_REPO_PATHS = ['scripts/deploy-harness.sh', DRIFT_SCRIPT, 'src/.claude']
const DRIFT_TIMEOUT_MS = 5000
const DRIFT_FAILED = 'Could not check whether the harness root copies match src/.'
const MANIFEST = '.harness/.deploy-manifest.json'
const SYNC_HINT = 'run: bash scripts/deploy-harness.sh (edits made directly in the root copies are lost)'
// 매니페스트를 다시 만들면 옛 파일의 기록이 사라져 다음 검사가 남은 파일을 찾지 못한다.
const LEFTOVER_WARNING =
  'Files removed from src/ earlier may remain in the root copies. The sync may not remove them and later checks may not report them; check them yourself.'

/**
 * context.config.review.engine을 hasOwn 가드로 읽는다. 없으면 빈 문자열.
 */
function readReviewEngine(context) {
  const config = context?.config
  if (!config || typeof config !== 'object' || !Object.hasOwn(config, 'review')) return ''
  const review = config.review
  if (!review || typeof review !== 'object' || !Object.hasOwn(review, 'engine')) return ''
  return typeof review.engine === 'string' ? review.engine : ''
}

/**
 * 감지 스크립트를 실행한다. TTL(1h) 내 캐시가 유효하면 스크립트가 스스로 스킵한다.
 */
function runDetect(detectArgs) {
  try {
    spawnSync('node', [detectScript, ...detectArgs], {
      stdio: 'ignore',
      timeout: DETECT_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })
  } catch {
    // 무음 실패
  }
}

function isSummary(value, textKeys) {
  return (
    Number.isInteger(value?.total) &&
    Array.isArray(value.examples) &&
    value.examples.every(item => textKeys.every(key => typeof item?.[key] === 'string'))
  )
}

/**
 * 검사의 --json 출력을 해석한다. 모양이 다르거나 종료 코드와 맞지 않으면 null, JSON이 아니면 예외.
 * 검사는 예상하지 못한 오류에도 코드 2로 끝나므로 종료 코드만으로 판단하지 않는다.
 */
function parseDriftResult(status, stdout) {
  if (status !== 1 && status !== 2) return null
  const result = JSON.parse(stdout)
  if (!isSummary(result?.drift, ['kind', 'path']) || !isSummary(result.unchecked, ['path', 'reason'])) return null
  return (status === 1 ? result.drift : result.unchecked).total > 0 ? result : null
}

const more = ({ total, examples }) => (total > examples.length ? [`  ... and ${total - examples.length} more`] : [])

function formatDriftNotice({ drift, unchecked }) {
  const lines = []
  if (drift.total > 0) {
    lines.push(
      `${drift.total} harness root path(s) differ from src/`,
      `To sync, ${SYNC_HINT}`,
      ...drift.examples.map(
        ({ kind, path, notRegular }) => `  ${kind}: ${path}${notRegular ? ' (not a regular file)' : ''}`
      ),
      ...more(drift)
    )
    if (drift.examples.some(item => item.notRegular)) {
      lines.push('If a path that is not a regular file remains after the sync, check it yourself.')
    }
  }
  if (unchecked.total > 0) {
    lines.push(`${unchecked.total} item(s) could not be checked when comparing the harness root copies with src/`)
    if (unchecked.examples.some(item => item.path === MANIFEST)) {
      if (drift.total === 0) lines.push(`To recreate the manifest, ${SYNC_HINT}`)
      lines.push(LEFTOVER_WARNING)
    }
    lines.push(...unchecked.examples.map(({ path, reason }) => `  ${path}: ${reason}`), ...more(unchecked))
  }
  return lines.join('\n')
}

/**
 * 하네스 원본 저장소에서 루트 사본을 검사해 알림 문구를 돌려준다. 알릴 것이 없으면 빈 문자열.
 */
function checkRootDrift() {
  if (!SOURCE_REPO_PATHS.every(path => existsSync(join(cwd, path)))) return ''
  try {
    const { status, stdout } = spawnSync(process.execPath, [DRIFT_SCRIPT, '--json'], {
      cwd,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: DRIFT_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })
    if (status === 0) return ''
    const result = parseDriftResult(status, stdout)
    return result ? formatDriftNotice(result) : DRIFT_FAILED
  } catch {
    return DRIFT_FAILED
  }
}

/**
 * 알림이 없으면 토픽 복원 줄을 평문으로, 있으면 알림과 함께 JSON 객체 하나로 낸다.
 */
function printOutput(notice, restoreLines) {
  if (notice === '') {
    for (const line of restoreLines) console.log(line)
    return
  }
  // 2026-12-28 Claude Code 2.1.358 대화형 세션에서 확인: 두 필드를 함께 내면 systemMessage는 첫 입력 전에
  // 화면에 보이고 additionalContext는 모델에 전달된다. 그래서 첫 답변에서 전하라는 문장은 넣지 않는다.
  // 길이 제한에 걸려도 알림이 남도록 토픽 복원 줄보다 앞에 둔다.
  console.log(contextWithMessageOutput('SessionStart', notice, [notice, ...restoreLines].join('\n')))
}

function main() {
  const restoreLines = []
  let reviewEngine = ''
  if (existsSync(contextPath)) {
    try {
      const context = JSON.parse(readFileSync(contextPath, 'utf-8'))
      reviewEngine = readReviewEngine(context)
      const topic = context.current_topic

      if (topic) {
        const topicData = context.topics?.[topic]
        if (topicData) {
          // 이전 컨텍스트 출력 (Claude Code가 시스템 메시지로 인식)
          restoreLines.push(`[Context restore] Topic: ${topic} | phase: ${topicData.phase}`)

          if (topicData.currentStory) {
            restoreLines.push(`[Context restore] Next Story: ${topicData.currentStory}`)
            restoreLines.push(`  → Continue with /flow-impl.`)
          }

          if (topicData.plan) {
            restoreLines.push(`[Context restore] Plan file: ${topicData.plan}`)
          }
        }
      }
    } catch {
      // 파일 파싱 오류 무시
    }
  }

  printOutput(checkRootDrift(), restoreLines)

  // Codex 감지는 항상(flow-review adversarial-review가 사용), Antigravity는 선택 시에만
  if (existsSync(detectScript)) {
    runDetect([])
    if (reviewEngine === 'antigravity') runDetect(['--engine=antigravity'])
  }

  process.exit(0)
}

main()
