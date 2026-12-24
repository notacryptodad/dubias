#!/usr/bin/env node
// Collect bare-API harness-probe baselines from Amazon Bedrock InvokeModel (Anthropic Messages body).
// Uses the `aws` CLI for SigV4 auth, so any standard AWS credential source works (env, profile, instance role).
// Usage: node harness-probe/run-bedrock.mjs --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5 [--region us-east-1]
// No system prompt, no tools, no thinking — the request carries only the probe text.

import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const probes = JSON.parse(readFileSync(path.join(__dirname, 'probes.json'), 'utf8'))

const { values } = parseArgs({
  options: {
    model: { type: 'string', short: 'm' },
    label: { type: 'string', short: 'l' },
    region: { type: 'string', default: process.env.AWS_REGION || 'us-east-1' },
    'max-tokens': { type: 'string', default: '1024' },
    out: { type: 'string', short: 'o' },
  },
})
if (!values.model) {
  console.error('Usage: node harness-probe/run-bedrock.mjs --model <bedrock-model-id> --label <label> [--region R]')
  process.exit(1)
}
const label = (values.label || values.model).replace(/[^\w.-]/g, '_')
const maxTokens = Number(values['max-tokens']) || 1024
const tmp = mkdtempSync(path.join(os.tmpdir(), 'harness-probe-'))
const rawDir = path.join(__dirname, 'results', 'raw')
mkdirSync(rawDir, { recursive: true })

const responses = []
for (const probe of probes) {
  process.stderr.write(`Running ${probe.id} (${label})... `)
  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: probe.prompt }],
  }
  const bodyFile = path.join(tmp, 'body.json')
  const outFile = path.join(tmp, 'out.json')
  writeFileSync(bodyFile, JSON.stringify(body))
  const t0 = Date.now()
  const r = spawnSync('aws', [
    'bedrock-runtime', 'invoke-model', '--region', values.region, '--model-id', values.model,
    '--content-type', 'application/json', '--accept', 'application/json',
    '--body', `fileb://${bodyFile}`, outFile,
  ], { encoding: 'utf8' })
  const elapsedMs = Date.now() - t0
  if (r.status !== 0) {
    process.stderr.write(`FAILED\n${r.stderr}\n`)
    responses.push({ probe_id: probe.id, prompt: probe.prompt, response: '', elapsed_ms: elapsedMs, error: r.stderr.trim() })
    continue
  }
  const raw = readFileSync(outFile, 'utf8')
  writeFileSync(path.join(rawDir, `bedrock-${label}-${probe.id}.json`), raw)
  const json = JSON.parse(raw)
  const text = (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
  process.stderr.write(`done (${elapsedMs}ms, ${text.length} chars, stop=${json.stop_reason})\n`)
  responses.push({
    probe_id: probe.id,
    prompt: probe.prompt,
    response: text,
    elapsed_ms: elapsedMs,
    response_model: json.model ?? null,
    stop_reason: json.stop_reason ?? null,
    usage: json.usage ?? null,
  })
}
rmSync(tmp, { recursive: true, force: true })

const record = {
  schema: 'harness-probe-v1',
  harness: 'api',
  model_label: label,
  api_format: 'bedrock-invoke-model',
  api_model: values.model,
  region: values.region,
  effort: null,
  max_tokens: maxTokens,
  collected_at: new Date().toISOString(),
  responses,
}
const outPath = values.out || path.join(__dirname, 'results', `api-bedrock-${label}.json`)
writeFileSync(outPath, JSON.stringify(record, null, 2) + '\n')
console.log(`Saved ${responses.length} probe responses to ${outPath}`)
