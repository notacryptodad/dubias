#!/usr/bin/env node
// Zero-dependency bare API runner for harness-probe v2 (stealth behavioral probes).
// Usage (run on another machine with your API key in env):
//   ANTHROPIC_API_KEY=sk-ant-... node harness-probe/run-api-v2.mjs --api message --model <model-id> --label claude-sonnet-5.5
//   API_KEY=sk-... node harness-probe/run-api-v2.mjs --baseurl https://api.example.com/v1 --api cc --model <model-id> --label claude-opus-5.5

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const probes = JSON.parse(readFileSync(path.join(__dirname, 'probes-v2.json'), 'utf8'))

const { values } = parseArgs({
  options: {
    baseurl: { type: 'string', short: 'b' },
    apikey: { type: 'string', short: 'k' },
    api: { type: 'string', short: 'a', default: 'message' },
    model: { type: 'string', short: 'm' },
    label: { type: 'string', short: 'l' },
    effort: { type: 'string', short: 'e' },
    'max-tokens': { type: 'string', default: '1024' },
    out: { type: 'string', short: 'o' },
    help: { type: 'boolean', short: 'h' },
  },
})

if (values.help || !values.model) {
  console.log(`Usage:
  ANTHROPIC_API_KEY=... node harness-probe/run-api-v2.mjs --api message --model <api-model> --label claude-sonnet-5.5
  API_KEY=... node harness-probe/run-api-v2.mjs --baseurl https://api.example.com/v1 --api cc --model <api-model> --label claude-opus-5.5
`)
  process.exit(values.help ? 0 : 1)
}

const api = values.api.toLowerCase()
const model = values.model
const label = (values.label || model).replace(/[^\w.-]/g, '_')
const maxTokens = Number(values['max-tokens']) || 1024
const defaultBase = api === 'message' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'
const baseUrl = (values.baseurl || process.env.BASE_URL || defaultBase).replace(/\/+$/, '')
const apiKey = (values.apikey || process.env.API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || '').trim()

if (!apiKey) {
  console.error('Error: set --apikey or API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY.')
  process.exit(1)
}

function buildUrl() {
  if (api === 'message') return baseUrl.endsWith('/messages') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`
  if (api === 'responses') return baseUrl.endsWith('/responses') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/responses` : `${baseUrl}/v1/responses`
  return baseUrl.endsWith('/chat/completions') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`
}

async function callModel(prompt) {
  const url = buildUrl()
  const t0 = Date.now()
  let headers, body
  if (api === 'message') {
    headers = { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
    body = { model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }
    if (values.effort) body.thinking = { type: 'enabled', budget_tokens: values.effort === 'low' ? 1024 : values.effort === 'high' ? 8192 : 4096 }
  } else if (api === 'responses') {
    headers = { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }
    body = { model, input: prompt, max_output_tokens: maxTokens }
    if (values.effort) body.reasoning = { effort: values.effort }
  } else {
    headers = { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }
    body = { model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }
    if (values.effort) body.reasoning_effort = values.effort
  }
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  const elapsedMs = Date.now() - t0
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`)
  let text = ''
  if (api === 'message') text = (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
  else if (api === 'responses') text = (json.output || []).flatMap(i => i.content || []).filter(p => p.type === 'output_text' || p.type === 'text').map(p => p.text || '').join('\n').trim()
  else text = json.choices?.[0]?.message?.content?.trim() ?? ''
  return { text, elapsed_ms: elapsedMs, response_model: json.model ?? null, usage: json.usage ?? null }
}

const responses = []
for (const probe of probes) {
  process.stderr.write(`Running v2/${probe.id} (${label})... `)
  const result = await callModel(probe.prompt)
  process.stderr.write(`done (${result.elapsed_ms}ms, ${result.text.length} chars)\n`)
  responses.push({ probe_id: probe.id, prompt: probe.prompt, response: result.text, elapsed_ms: result.elapsed_ms, response_model: result.response_model, usage: result.usage })
}

const resultsDir = path.join(__dirname, 'results-v2')
mkdirSync(resultsDir, { recursive: true })
const outPath = values.out || path.join(resultsDir, `api-${label}.json`)
writeFileSync(outPath, JSON.stringify({
  schema: 'harness-probe-v2',
  harness: 'api',
  masked: false,
  model_label: label,
  api_format: api,
  api_model: model,
  effort: values.effort || null,
  collected_at: new Date().toISOString(),
  responses,
}, null, 2) + '\n')
console.log(`Saved ${responses.length} v2 probe responses to ${outPath}`)
