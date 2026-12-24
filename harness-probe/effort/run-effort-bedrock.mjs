#!/usr/bin/env node
// Reasoning-effort pilot (Ikaleio/dubias#74) on bare Amazon Bedrock InvokeModel.
// Claude 5.5 models reject `thinking.budget_tokens` (400), so depth is set with `output_config.effort`
// under adaptive thinking; Sonnet 5.5 can also turn thinking off with `thinking: {type: "between_tools"}`.
// Usage: node harness-probe/effort/run-effort-bedrock.mjs [--rounds 3] [--region us-east-1]
// Writes effort/challenges.json once (reused afterwards) and effort/results/<model>-<arm>-r<N>.json.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { parseArgs } from 'node:util'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateChallenges } from '../../shared/challenge-browser.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const { values } = parseArgs({
  options: {
    rounds: { type: 'string', default: '3' },
    region: { type: 'string', default: process.env.AWS_REGION || 'us-east-1' },
    concurrency: { type: 'string', default: '12' },
  },
})

const ARMS = [
  { model: 'claude-opus-5.5', id: 'us.anthropic.claude-opus-5-5', arm: 'low', extra: { output_config: { effort: 'low' } } },
  { model: 'claude-opus-5.5', id: 'us.anthropic.claude-opus-5-5', arm: 'high', extra: { output_config: { effort: 'high' } } },
  { model: 'claude-sonnet-5.5', id: 'us.anthropic.claude-sonnet-5-5', arm: 'off', extra: { thinking: { type: 'between_tools' } } },
  { model: 'claude-sonnet-5.5', id: 'us.anthropic.claude-sonnet-5-5', arm: 'low', extra: { output_config: { effort: 'low' } } },
  { model: 'claude-sonnet-5.5', id: 'us.anthropic.claude-sonnet-5-5', arm: 'high', extra: { output_config: { effort: 'high' } } },
]

const challengeFile = path.join(here, 'challenges.json')
if (!existsSync(challengeFile)) writeFileSync(challengeFile, JSON.stringify(generateChallenges(3), null, 2) + '\n')
const challenges = JSON.parse(readFileSync(challengeFile, 'utf8'))
const resultsDir = path.join(here, 'results')
mkdirSync(resultsDir, { recursive: true })

function invoke(modelId, body) {
  return new Promise(resolve => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'effort-pilot-'))
    const bodyFile = path.join(tmp, 'body.json'), outFile = path.join(tmp, 'out.json')
    writeFileSync(bodyFile, JSON.stringify(body))
    const t0 = Date.now()
    const p = spawn('aws', ['bedrock-runtime', 'invoke-model', '--cli-read-timeout', '900', '--region', values.region,
      '--model-id', modelId, '--content-type', 'application/json', '--accept', 'application/json',
      '--body', `fileb://${bodyFile}`, outFile])
    let stderr = ''
    p.stderr.on('data', d => { stderr += d })
    p.on('close', code => {
      const elapsed_ms = Date.now() - t0
      const json = code === 0 ? JSON.parse(readFileSync(outFile, 'utf8')) : null
      rmSync(tmp, { recursive: true, force: true })
      resolve({ code, elapsed_ms, json, error: code === 0 ? null : stderr.trim() })
    })
  })
}

const jobs = []
for (let round = 1; round <= Number(values.rounds); round++) {
  for (const arm of ARMS) {
    const out = path.join(resultsDir, `${arm.model}-${arm.arm}-r${round}.json`)
    if (existsSync(out)) continue // keep earlier attempts; delete a file to re-collect it
    jobs.push({ arm, round, out })
  }
}

async function runJob({ arm, round, out }) {
  const replies = await Promise.all(challenges.map(async ch => {
    const body = { anthropic_version: 'bedrock-2023-05-31', max_tokens: 16000, messages: [{ role: 'user', content: ch.prompt }], ...arm.extra }
    const r = await invoke(arm.id, body)
    const content = r.json?.content || []
    return {
      challenge_id: ch.id,
      expected_count: ch.expected_count,
      text: content.filter(b => b.type === 'text').map(b => b.text).join('\n'),
      thinking_blocks: content.filter(b => b.type === 'thinking').length,
      stop_reason: r.json?.stop_reason ?? null,
      usage: r.json?.usage ?? null,
      elapsed_ms: r.elapsed_ms,
      error: r.error,
    }
  }))
  writeFileSync(out, JSON.stringify({
    schema: 'effort-pilot-v1', model: arm.model, api_model: arm.id, arm: arm.arm, request_extra: arm.extra,
    max_tokens: 16000, region: values.region, round, collected_at: new Date().toISOString(), replies,
  }, null, 2) + '\n')
  const outTok = replies.map(x => x.usage?.output_tokens ?? 'ERR').join('/')
  console.error(`${arm.model} ${arm.arm} r${round}: output_tokens ${outTok}, thinking ${replies.map(x => x.thinking_blocks).join('/')}${replies.some(x => x.error) ? ' ERROR' : ''}`)
}

const limit = Number(values.concurrency)
let next = 0
await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, async () => {
  while (next < jobs.length) await runJob(jobs[next++])
}))
console.error(`done: ${jobs.length} new arm-rounds`)
