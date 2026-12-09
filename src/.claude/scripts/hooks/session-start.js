#!/usr/bin/env node
/**
 * SessionStart 훅: dev-context.json을 로드하고 이전 작업 컨텍스트를 복원한다.
 * 리뷰 엔진 가용성 감지는 .claude/scripts/review-engine/detect-and-cache.js에 위임한다.
 * Codex는 항상, Antigravity는 config.review.engine이 antigravity일 때만 감지한다.
 */

import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'
import { resolveProjectRoot } from './lib/hook-io.js'

// 루트: CLAUDE_PROJECT_DIR → process.cwd(). 하위 디렉토리에서 시작해도 프로젝트 루트를 쓴다.
const cwd = resolveProjectRoot(null, process.env, process.cwd())
const contextPath = join(cwd, 'docs/_local/dev-context.json')
const detectScript = join(cwd, '.claude/scripts/review-engine/detect-and-cache.js')
// 감지 1회 상한. 세션 시작 지연을 제한한다.
const DETECT_TIMEOUT_MS = 30000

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

function main() {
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
          console.log(`[Context restore] Topic: ${topic} | phase: ${topicData.phase}`)

          if (topicData.currentStory) {
            console.log(`[Context restore] Next Story: ${topicData.currentStory}`)
            console.log(`  → Continue with /flow-impl.`)
          }

          if (topicData.plan) {
            console.log(`[Context restore] Plan file: ${topicData.plan}`)
          }
        }
      }
    } catch {
      // 파일 파싱 오류 무시
    }
  }

  // Codex 감지는 항상(flow-review adversarial-review가 사용), Antigravity는 선택 시에만
  if (existsSync(detectScript)) {
    runDetect([])
    if (reviewEngine === 'antigravity') runDetect(['--engine=antigravity'])
  }

  process.exit(0)
}

main()
