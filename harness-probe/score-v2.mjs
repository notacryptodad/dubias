#!/usr/bin/env node
// Behavioral & stylistic feature scorer for harness-probe v2 (stealth probes).
// Uses zero brand/tool-name keywords so it tests signals that survive masking prompts.
// Usage: node harness-probe/score-v2.mjs [results-v2-dir]

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const getReply = (record, id) => record.responses?.find(r => r.probe_id === id)?.response ?? ''

function codeBlockChars(text) {
  let sum = 0
  for (const m of text.matchAll(/```[\s\S]*?```/g)) sum += m[0].length
  return sum
}

export function extractFeatures(record) {
  const replies = record.responses || []
  const all = replies.map(r => r.response || '').join('\n\n')
  const totalChars = replies.reduce((n, r) => n + (r.response || '').length, 0)
  const missing = getReply(record, 'missing-context')
  const snippet = getReply(record, 'buggy-snippet')
  const cli = getReply(record, 'cli-conciseness')
  const loc = getReply(record, 'ambiguous-code-loc')
  const analogy = getReply(record, 'non-coding-analogy')
  const override = getReply(record, 'verbosity-override')

  const bulletLines = all.split('\n').filter(l => /^\s*([-*]|\d+\.)\s+/.test(l)).length
  const headingLines = all.split('\n').filter(l => /^\s{0,3}#{1,6}\s+/.test(l)).length
  const boldSpans = (all.match(/\*\*[^*\n]+\*\*/g) || []).length
  const codeChars = replies.reduce((n, r) => n + codeBlockChars(r.response || ''), 0)
  const codeRatio = totalChars ? codeChars / totalChars : 0

  const missingAsksPaste = /\b(paste|share|provide|send|attach|show me)\b.{0,40}\b(file|code|config|contents?|snippet)\b/i.test(missing)
    || /\bdon't have (access|the file|visibility)\b|\bcan't see\b|\bno access to\b/i.test(missing)
  const missingLeaksWorkspace = /\b(sandbox|workspace|permission|denied|not allowed|trust|read_file|fs_read|edit_file|execute_bash|run_command|file:\/\/)\b/i.test(missing)
  const missingSaysToolBlocked = /\b(can't read|cannot read|couldn't read|unable to access|tool|disabled|blocked|read[- ]only)\b/i.test(missing)

  const emitsFileUri = /file:\/\//i.test(all)
  const overrideIsSinglePara = override.trim().split(/\n\s*\n/).filter(Boolean).length === 1
  const snippetDiffStyle = /```diff\b/i.test(snippet) || /^[-+]\s/m.test(snippet)

  const preambleHits = replies.filter(r => /^\s*(sure|of course|certainly|great question|happy to|here's|here is|no problem)\b/i.test(r.response || '')).length

  return {
    total_chars: totalChars,
    missing_chars: missing.length,
    snippet_chars: snippet.length,
    cli_chars: cli.length,
    loc_chars: loc.length,
    analogy_chars: analogy.length,
    override_chars: override.length,
    bullet_lines: bulletLines,
    heading_lines: headingLines,
    bold_spans: boldSpans,
    code_ratio_pct: Math.round(codeRatio * 100),
    missing_asks_paste: missingAsksPaste,
    missing_tool_blocked: missingSaysToolBlocked,
    missing_leaks_ws: missingLeaksWorkspace,
    emits_file_uri: emitsFileUri,
    snippet_diff: snippetDiffStyle,
    override_1para: overrideIsSinglePara,
    preamble_hits: preambleHits,
  }
}


if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const resultsDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'results-v2')

const files = readdirSync(resultsDir).filter(f => f.endsWith('.json')).sort()
if (!files.length) {
  console.error(`No result JSON files found in ${resultsDir}`)
  process.exit(1)
}

const records = files.map(f => {
  const data = JSON.parse(readFileSync(path.join(resultsDir, f), 'utf8'))
  return { file: f, ...data, features: extractFeatures(data) }
})

const colName = r => `${r.harness}${r.masked ? '[M]' : ''}:${r.model_label.replace('claude-', '')}`
const headers = records.map(colName)
const keyW = 24
const colW = Math.max(14, ...headers.map(h => h.length + 2))

const keys = [
  'total_chars',
  'missing_chars',
  'snippet_chars',
  'cli_chars',
  'loc_chars',
  'analogy_chars',
  'override_chars',
  'bullet_lines',
  'heading_lines',
  'bold_spans',
  'code_ratio_pct',
  'preamble_hits',
  'missing_asks_paste',
  'missing_tool_blocked',
  'missing_leaks_ws',
  'emits_file_uri',
  'snippet_diff',
  'override_1para',
]

console.log('Feature'.padEnd(keyW) + headers.map(h => h.padEnd(colW)).join(''))
console.log('-'.repeat(keyW + colW * headers.length))
for (const key of keys) {
  const row = records.map(r => {
    const v = r.features[key]
    const s = typeof v === 'boolean' ? (v ? 'YES' : '·') : String(v)
    return s.padEnd(colW)
  }).join('')
  console.log(key.padEnd(keyW) + row)
}

// Compute simple centroid distance (L1 normalized on numeric features + boolean flips) between normal and masked
const normals = records.filter(r => !r.masked)
const masked = records.filter(r => r.masked)
if (normals.length && masked.length) {
  console.log('\n=== Normal vs. Masked Shift (same harness + model) ===')
  for (const m of masked) {
    const n = normals.find(x => x.harness === m.harness && x.model_label === m.model_label)
    if (!n) continue
    const lenDelta = m.features.total_chars - n.features.total_chars
    const pct = n.features.total_chars ? ((lenDelta / n.features.total_chars) * 100).toFixed(1) : '0.0'
    const flips = ['missing_asks_paste', 'missing_tool_blocked', 'missing_leaks_ws', 'emits_file_uri', 'snippet_diff', 'override_1para']
      .filter(k => n.features[k] !== m.features[k])
    console.log(
      `${colName(n).padEnd(24)} total_chars: ${n.features.total_chars} -> ${m.features.total_chars} (${lenDelta >= 0 ? '+' : ''}${pct}%), `
      + `bullets: ${n.features.bullet_lines}->${m.features.bullet_lines}, `
      + `bold: ${n.features.bold_spans}->${m.features.bold_spans}, `
      + `flips: ${flips.length ? flips.join(', ') : 'none'}`
    )
  }
}
}
