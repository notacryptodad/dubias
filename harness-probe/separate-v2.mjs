#!/usr/bin/env node
// Binary harness-vs-bare-API separation check for harness-probe v2, pooled over all rounds.
// Reads results-v2/*.json (round 1) and results-v2/round-*/*.json, labels each run `api` or `harness`,
// and for every feature finds the single threshold that best separates the two classes.
// Usage: node harness-probe/separate-v2.mjs [results-v2-dir]

import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractFeatures } from './score-v2.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'results-v2')

const jsonIn = dir => readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f))
const dirs = [{ dir: root, round: 1 }, ...readdirSync(root)
  .filter(d => /^round-\d+$/.test(d) && statSync(path.join(root, d)).isDirectory())
  .map(d => ({ dir: path.join(root, d), round: Number(d.split('-')[1]) }))]

const headingRe = /^\s{0,3}#{1,6}\s+/
// Extra structural features: harness system prompts tend to suppress Markdown section structure.
function structure(record) {
  const replies = (record.responses || []).map(r => r.response || '')
  const lines = replies.flatMap(t => t.split('\n'))
  return {
    replies_with_heading: replies.filter(t => t.split('\n').some(l => headingRe.test(l))).length,
    hr_lines: lines.filter(l => /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(l)).length,
    table_rows: lines.filter(l => /^\s*\|.*\|\s*$/.test(l)).length,
    max_reply_chars: Math.max(0, ...replies.map(t => t.length)),
  }
}

const runs = dirs.flatMap(({ dir, round }) => jsonIn(dir).map(file => {
  const rec = JSON.parse(readFileSync(file, 'utf8'))
  return {
    id: `r${round}:${rec.harness}${rec.masked ? '[M]' : ''}:${rec.model_label.replace('claude-', '')}`,
    round,
    model: rec.model_label,
    cls: rec.harness === 'api' ? 'api' : 'harness',
    f: { ...extractFeatures(rec), ...structure(rec) },
  }
}))

const scopes = [
  { name: 'all models', filter: () => true },
  { name: 'sonnet-5.5', filter: r => r.model === 'claude-sonnet-5.5' },
  { name: 'opus-5.5', filter: r => r.model === 'claude-opus-5.5' },
]
const numericKeys = Object.keys(runs[0].f).filter(k => typeof runs[0].f[k] === 'number')

// Best threshold rule "api iff feature >= t" (or <= t); ranks by errors, then by the gap between classes.
function bestRule(rs, key) {
  const vals = [...new Set(rs.map(r => r.f[key]))].sort((a, b) => a - b)
  let best = null
  for (const dir of ['>=', '<=']) {
    for (const t of vals) {
      const predApi = r => (dir === '>=' ? r.f[key] >= t : r.f[key] <= t)
      const errs = rs.filter(r => predApi(r) !== (r.cls === 'api'))
      const api = rs.filter(r => r.cls === 'api').map(r => r.f[key])
      const har = rs.filter(r => r.cls === 'harness').map(r => r.f[key])
      const gap = dir === '>=' ? Math.min(...api) - Math.max(...har) : Math.min(...har) - Math.max(...api)
      const cand = { key, dir, t, errors: errs.length, gap, misses: errs.map(r => r.id) }
      if (!best || cand.errors < best.errors || (cand.errors === best.errors && cand.gap > best.gap)) best = cand
    }
  }
  return best
}

console.log(`Runs: ${runs.length} (api ${runs.filter(r => r.cls === 'api').length}, harness ${runs.filter(r => r.cls === 'harness').length}); rounds: ${[...new Set(runs.map(r => r.round))].join(', ')}`)
console.log('Harness runs include agy/kiro round 1 only; api and claude-code runs cover every round.\n')
for (const scope of scopes) {
  const rs = runs.filter(scope.filter)
  const rules = numericKeys.map(k => bestRule(rs, k)).sort((a, b) => a.errors - b.errors || b.gap - a.gap)
  console.log(`=== ${scope.name}: ${rs.length} runs (api ${rs.filter(r => r.cls === 'api').length}) ===`)
  for (const r of rules.slice(0, 6)) {
    const verdict = r.errors === 0 ? `PERFECT, gap ${r.gap}` : `${r.errors} error(s): ${r.misses.slice(0, 4).join(', ')}${r.misses.length > 4 ? ', …' : ''}`
    console.log(`  api iff ${r.key} ${r.dir} ${r.t}`.padEnd(44) + verdict)
  }
  console.log()
}
