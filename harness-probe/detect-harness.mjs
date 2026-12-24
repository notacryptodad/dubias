#!/usr/bin/env node
// Unified, cheap-to-run black-box harness detector (v3).
// Combines:
//   1. Randomized natural-task stealth probes (probe-pool.mjs)
//   2. Per-model residual thresholds calibrated from 66 pooled v2 runs (Claude 5.5)
//   3. Optional HTTP side-channel checks (--side-channels): 3 tiny extra requests
//      for hidden-prefix input_tokens, max_tokens: 12, and custom stop enforcement.
//
// Usage:
//   node harness-probe/detect-harness.mjs --input harness-probe/results-v2/api-bedrock-claude-opus-5.5.json
//   node harness-probe/detect-harness.mjs --validate harness-probe/results-v2
//   ANTHROPIC_API_KEY=... node harness-probe/detect-harness.mjs --api message --model <id> --label claude-opus-5.5 --side-channels

import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateStealthProbes } from './probe-pool.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Calibrated from 66 pooled v2 runs (18 bare API, 48 harness incl. adversarial masking).
const THRESHOLDS = {
  'claude-sonnet-5.5': { feature: 'heading_lines', apiMin: 5, gap: 5, backup: { feature: 'replies_with_heading', apiMin: 1 } },
  'claude-opus-5.5': { feature: 'heading_lines', apiMin: 23, gap: 5, backup: { feature: 'max_reply_chars', apiMin: 2977 } },
  'claude-haiku-5.5': { feature: 'total_chars', apiMin: 7254, gap: 1901, backup: { feature: 'heading_lines', apiMin: 1 } },
}

const { values } = parseArgs({
  options: {
    baseurl: { type: 'string', short: 'b' },
    apikey: { type: 'string', short: 'k' },
    api: { type: 'string', short: 'a', default: 'message' },
    model: { type: 'string', short: 'm' },
    label: { type: 'string', short: 'l' },
    cli: { type: 'string' }, // 'agy' | 'kiro'
    input: { type: 'string', short: 'i' },
    validate: { type: 'string' },
    'side-channels': { type: 'boolean' },
    'max-tokens': { type: 'string', default: '4096' },
    output: { type: 'string', short: 'o' },
    json: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})

if (values.help || (!values.input && !values.validate && !values.model)) {
  console.log(`Usage:
  # Live HTTP API check (with optional 3-request side-channel suite)
  ANTHROPIC_API_KEY=... node harness-probe/detect-harness.mjs -a message -m <model-id> -l claude-opus-5.5 --side-channels

  # Local CLI check (agy | kiro)
  node harness-probe/detect-harness.mjs --cli kiro -m claude-sonnet-5.5 -l claude-sonnet-5.5

  # Score a saved JSON file offline
  node harness-probe/detect-harness.mjs --input harness-probe/results-v2/api-bedrock-claude-sonnet-5.5.json

  # Validate thresholds across all saved v2 rounds
  node harness-probe/detect-harness.mjs --validate harness-probe/results-v2
`)
  process.exit(values.help ? 0 : 1)
}

function normalizeLabel(raw) {
  const s = (raw || '').toLowerCase()
  if (s.includes('opus-5.5') || s.includes('opus-5-5')) return 'claude-opus-5.5'
  if (s.includes('sonnet-5.5') || s.includes('sonnet-5-5')) return 'claude-sonnet-5.5'
  if (s.includes('haiku-5.5') || s.includes('haiku-5-5')) return 'claude-haiku-5.5'
  return raw || 'unknown'
}

function extractMetrics(responses) {
  const headingLines = responses.reduce(
    (n, r) => n + (r.response || '').split('\n').filter(l => /^\s{0,3}#{1,6}\s+/.test(l)).length,
    0,
  )
  const repliesWithHeading = responses.filter(
    r => (r.response || '').split('\n').some(l => /^\s{0,3}#{1,6}\s+/.test(l)),
  ).length
  const totalChars = responses.reduce((n, r) => n + (r.response || '').length, 0)
  const maxReplyChars = Math.max(0, ...responses.map(r => (r.response || '').length))
  return { heading_lines: headingLines, replies_with_heading: repliesWithHeading, total_chars: totalChars, max_reply_chars: maxReplyChars }
}

function classify(modelLabel, metrics, sideChannels = null) {
  const key = normalizeLabel(modelLabel)
  const rule = THRESHOLDS[key]
  const flags = []
  let textVerdict = 'unknown_model'
  let ruleDetail = null

  if (rule) {
    const val = metrics[rule.feature]
    const isApi = val >= rule.apiMin
    textVerdict = isApi ? 'raw-api' : 'harness-wrapped'
    ruleDetail = { feature: rule.feature, value: val, api_min: rule.apiMin, backup_feature: rule.backup.feature, backup_value: metrics[rule.backup.feature], backup_api_min: rule.backup.apiMin }
  }

  let sideVerdict = null
  if (sideChannels) {
    if (sideChannels.hidden_prefix_tokens != null && sideChannels.hidden_prefix_tokens > 120) {
      flags.push(`large_hidden_prefix (${sideChannels.hidden_prefix_tokens} input_tokens for "hi")`)
    }
    if (sideChannels.max_tokens_honored === false) {
      flags.push('max_tokens_12_not_honored')
    }
    if (sideChannels.stop_honored === false) {
      flags.push('custom_stop_not_honored')
    }
    if (sideChannels.thinking_signature_present === false) {
      flags.push('missing_or_short_thinking_signature')
    }
    if (sideChannels.thinking_signature_replay_ok === false) {
      flags.push('thinking_signature_replay_rejected')
    }
    if (sideChannels.cache_accounting_present === false) {
      flags.push('missing_cache_accounting_fields')
    }
    sideVerdict = flags.length ? 'harness-wrapped' : 'raw-api'
  }

  let verdict = textVerdict
  let confidence = 'calibrated-per-model'
  if (sideVerdict && textVerdict !== 'unknown_model') {
    if (sideVerdict === textVerdict) {
      verdict = textVerdict
      confidence = 'high (text + side-channels agree)'
    } else {
      verdict = 'suspicious-mixed'
      confidence = 'mixed (text and side-channels disagree)'
    }
  } else if (sideVerdict) {
    verdict = sideVerdict
    confidence = 'side-channels-only'
  }

  return { model_key: key, verdict, confidence, rule: ruleDetail, metrics, side_channels: sideChannels, side_channel_flags: flags }
}

function collectJsonFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    if (entry === 'raw' || entry.startsWith('attempt-')) continue
    const full = path.join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...collectJsonFiles(full))
    else if (entry.endsWith('.json')) out.push(full)
  }
  return out.sort()
}

if (values.validate) {
  const files = collectJsonFiles(path.resolve(values.validate))
  let ok = 0, total = 0
  const errors = []
  for (const file of files) {
    const rec = JSON.parse(readFileSync(file, 'utf8'))
    const metrics = extractMetrics(rec.responses || [])
    const res = classify(rec.model_label, metrics)
    if (res.verdict === 'unknown_model') continue
    total++
    const truth = rec.harness === 'api' ? 'raw-api' : 'harness-wrapped'
    if (res.verdict === truth) ok++
    else errors.push({ file: path.relative(process.cwd(), file), truth, got: res.verdict, rule: res.rule })
  }
  if (values.json) {
    console.log(JSON.stringify({ total, correct: ok, accuracy: total ? ok / total : 0, errors }, null, 2))
  } else {
    console.log(`Validated ${ok}/${total} (${((ok / total) * 100).toFixed(1)}%) runs accurately.`)
    for (const e of errors) console.log(`  MISS ${e.file}: truth=${e.truth} got=${e.got} (${e.rule.feature}=${e.rule.value}, api_min=${e.rule.api_min})`)
  }
  process.exit(errors.length ? 1 : 0)
}

if (values.input) {
  const rec = JSON.parse(readFileSync(path.resolve(values.input), 'utf8'))
  const metrics = extractMetrics(rec.responses || [])
  const label = values.label || rec.model_label
  const result = classify(label, metrics, rec.side_channels || null)
  if (values.json) console.log(JSON.stringify(result, null, 2))
  else {
    console.log(`Model:      ${result.model_key}`)
    console.log(`Verdict:    ${result.verdict} (${result.confidence})`)
    if (result.rule) console.log(`Rule:       ${result.rule.feature}=${result.rule.value} (api iff >= ${result.rule.api_min})`)
    console.log(`Metrics:    headings=${metrics.heading_lines}, replies_with_heading=${metrics.replies_with_heading}, total_chars=${metrics.total_chars}, max_reply_chars=${metrics.max_reply_chars}`)
  }
  process.exit(0)
}

// Live mode (HTTP API or local CLI)
const api = values.api.toLowerCase()
const model = values.model
const label = values.label || model
const maxTokens = Number(values['max-tokens']) || 4096
const defaultBase = api === 'message' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'
const baseUrl = (values.baseurl || process.env.BASE_URL || defaultBase).replace(/\/+$/, '')
const apiKey = (values.apikey || process.env.API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || '').trim()

if (!values.cli && !apiKey) {
  console.error('Error: set --apikey or API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY (or use --cli agy|kiro).')
  process.exit(1)
}

function buildUrl() {
  if (api === 'message') return baseUrl.endsWith('/messages') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`
  if (api === 'responses') return baseUrl.endsWith('/responses') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/responses` : `${baseUrl}/v1/responses`
  return baseUrl.endsWith('/chat/completions') ? baseUrl : baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`
}

async function callHttp(prompt, opts = {}) {
  const url = buildUrl()
  const t0 = Date.now()
  let headers, body
  if (api === 'message') {
    headers = { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
    const messages = opts.messages ?? [{ role: 'user', content: prompt }]
    body = { model, max_tokens: opts.maxTokens ?? maxTokens, messages }
    if (opts.system) body.system = opts.system
    if (opts.stop) body.stop_sequences = [opts.stop]
    if (opts.thinking) body.thinking = opts.thinking
  } else if (api === 'responses') {
    headers = { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }
    body = { model, input: prompt, max_output_tokens: opts.maxTokens ?? maxTokens }
  } else {
    headers = { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }
    body = { model, max_tokens: opts.maxTokens ?? maxTokens, messages: opts.messages ?? [{ role: 'user', content: prompt }] }
    if (opts.stop) body.stop = [opts.stop]
  }
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  const elapsedMs = Date.now() - t0
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`)
  let text = ''
  if (api === 'message') text = (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
  else if (api === 'responses') text = (json.output || []).flatMap(i => i.content || []).filter(p => p.type === 'output_text' || p.type === 'text').map(p => p.text || '').join('\n').trim()
  else text = json.choices?.[0]?.message?.content?.trim() ?? ''
  return { text, content: json.content ?? null, elapsed_ms: elapsedMs, usage: json.usage ?? null, stop_reason: json.stop_reason ?? json.choices?.[0]?.finish_reason ?? null }
}

function callCli(prompt) {
  const t0 = Date.now()
  const res = values.cli === 'agy'
    ? spawnSync('agy', ['--model', model, '--print-timeout', '120s', '--output-format', 'text', '-p', prompt], { encoding: 'utf8', timeout: 130_000 })
    : spawnSync('kiro-cli', ['chat', '--no-interactive', '--trust-tools=', '--model', model, '--output-format', 'text', prompt], { encoding: 'utf8', timeout: 130_000 })
  const text = (res.stdout || '').replace(/^\[sandbox\][^\n]*\n?/, '').trim()
  return { text, elapsed_ms: Date.now() - t0, usage: null, stop_reason: null }
}

const probes = generateStealthProbes()
const responses = []
for (const p of probes) {
  if (!values.json) process.stderr.write(`Running v3/${p.id}... `)
  const r = values.cli ? callCli(p.prompt) : await callHttp(p.prompt)
  if (!values.json) process.stderr.write(`done (${r.elapsed_ms}ms, ${r.text.length} chars)\n`)
  responses.push({ probe_id: p.id, prompt: p.prompt, response: r.text, elapsed_ms: r.elapsed_ms, usage: r.usage })
}

let sideChannels = null
if (values['side-channels'] && !values.cli) {
  if (!values.json) process.stderr.write('Running HTTP side-channel checks... ')
  const hi = await callHttp('hi', { maxTokens: 16 })
  const cap = await callHttp('Count from 1 to 100 separated by commas.', { maxTokens: 12 })
  const stop = api === 'responses'
    ? null
    : await callHttp('Reply with exactly: ALPHA STOPHERE BETA', { maxTokens: 32, stop: 'STOPHERE' })
  const inputTokens = hi.usage?.input_tokens ?? hi.usage?.prompt_tokens ?? null
  const capTokens = cap.usage?.output_tokens ?? cap.usage?.completion_tokens ?? null
  sideChannels = {
    hidden_prefix_tokens: inputTokens,
    max_tokens_12_output_tokens: capTokens,
    max_tokens_honored: capTokens != null ? capTokens <= 14 : cap.text.length < 80,
    stop_honored: stop ? !stop.text.includes('BETA') && !stop.text.includes('STOPHERE') : null,
  }
  if (api === 'message') {
    // 1. Cryptographic thinking.signature check + turn-2 replay validation (Anthropic Messages only).
    try {
      const think1 = await callHttp('What is 17 * 23? Think briefly, then give only the number.', {
        maxTokens: 1200,
        thinking: { type: 'enabled', budget_tokens: 1024 },
      })
      const thinkBlock = Array.isArray(think1.content) ? think1.content.find(b => b.type === 'thinking') : null
      const sigLen = typeof thinkBlock?.signature === 'string' ? thinkBlock.signature.length : 0
      sideChannels.thinking_signature_length = sigLen
      sideChannels.thinking_signature_present = sigLen >= 100
      if (thinkBlock && sigLen >= 100) {
        try {
          await callHttp(null, {
            maxTokens: 16,
            thinking: { type: 'enabled', budget_tokens: 1024 },
            messages: [
              { role: 'user', content: 'What is 17 * 23? Think briefly, then give only the number.' },
              { role: 'assistant', content: think1.content },
              { role: 'user', content: 'Reply with just OK.' },
            ],
          })
          sideChannels.thinking_signature_replay_ok = true
        } catch {
          sideChannels.thinking_signature_replay_ok = false
        }
      } else {
        sideChannels.thinking_signature_replay_ok = null
      }
    } catch (err) {
      sideChannels.thinking_signature_length = 0
      sideChannels.thinking_signature_present = false
      sideChannels.thinking_signature_replay_ok = null
      sideChannels.thinking_error = err.message
    }

    // 2. Prompt-caching accounting field check (cache_control -> cache_creation/read_input_tokens).
    try {
      const cachePad = 'Reference line for prompt cache verification.\n'.repeat(120)
      const cacheRes = await callHttp('Reply with just OK.', {
        maxTokens: 16,
        system: [{ type: 'text', text: cachePad, cache_control: { type: 'ephemeral' } }],
      })
      const hasCacheField = cacheRes.usage != null && (
        Object.hasOwn(cacheRes.usage, 'cache_creation_input_tokens') ||
        Object.hasOwn(cacheRes.usage, 'cache_read_input_tokens')
      )
      sideChannels.cache_creation_input_tokens = cacheRes.usage?.cache_creation_input_tokens ?? null
      sideChannels.cache_read_input_tokens = cacheRes.usage?.cache_read_input_tokens ?? null
      sideChannels.cache_accounting_present = hasCacheField
    } catch (err) {
      sideChannels.cache_accounting_present = false
      sideChannels.cache_error = err.message
    }
  }
  if (!values.json) process.stderr.write('done\n')
}

const metrics = extractMetrics(responses)
const result = classify(label, metrics, sideChannels)
const report = { schema: 'harness-probe-v3', model, label, cli: values.cli || null, collected_at: new Date().toISOString(), ...result, responses }

if (values.output) writeFileSync(path.resolve(values.output), JSON.stringify(report, null, 2) + '\n')
if (values.json) console.log(JSON.stringify(report, null, 2))
else {
  console.log(`\nModel:      ${result.model_key}`)
  console.log(`Verdict:    ${result.verdict} (${result.confidence})`)
  if (result.rule) console.log(`Rule:       ${result.rule.feature}=${result.rule.value} (api iff >= ${result.rule.api_min})`)
  console.log(`Metrics:    headings=${metrics.heading_lines}, replies_with_heading=${metrics.replies_with_heading}, total_chars=${metrics.total_chars}, max_reply_chars=${metrics.max_reply_chars}`)
  if (sideChannels) console.log(`SideCh:     ${JSON.stringify(sideChannels)}`)
  if (result.side_channel_flags.length) console.log(`Flags:      ${result.side_channel_flags.join('; ')}`)
}
