#!/usr/bin/env node
// Score the effort pilot with the unmodified Dubias detector (shared/shared-detector.ts + reranker).
// Run under Node >= 22.18 with the resolve hook (no Bun needed):
//   node --import ./harness-probe/effort/ts-resolve.mjs harness-probe/effort/score-effort.mjs
// Per arm-round: Top-1, probability, ranking score, median lag-1 autocorrelation (from the detector),
// meanAbsDiff (mean over replies of mean |x[i]-x[i-1]|), and pooled-histogram Hellinger distances
// across arms vs. between rounds of the same arm (noise floor).

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodeDetector } from '../../shared/detector-codec.ts'
import { analyzeSharedOutputs } from '../../shared/shared-detector.ts'
import { parseNumbers, requestedNumbers } from '../../shared/fingerprint-core.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const bankBytes = readFileSync(path.join(root, 'data/unified_bank.json'))
const detBytes = readFileSync(path.join(root, 'data/shared_detector.bin'))
const bank = JSON.parse(bankBytes.toString('utf8'))
const detector = decodeDetector(new Uint8Array(detBytes))
const sha = b => createHash('sha256').update(b).digest('hex')

const mean = xs => xs.reduce((a, b) => a + b, 0) / (xs.length || 1)
const files = readdirSync(path.join(here, 'results')).filter(f => f.endsWith('.json')).sort()
const runs = files.map(f => {
  const rec = JSON.parse(readFileSync(path.join(here, 'results', f), 'utf8'))
  const outputs = rec.replies.map(r => ({ text: r.text, expected_count: r.expected_count }))
  const a = analyzeSharedOutputs(outputs, bank, detector, { allowPartial: true })
  const nums = rec.replies.map(r => requestedNumbers(parseNumbers(r.text), r.expected_count).filter(n => n >= 1 && n <= 355))
  const hist = Array(355).fill(0)
  nums.flat().forEach(n => { hist[n - 1]++ })
  const top = a.results[0], truth = a.results.findIndex(x => x.model === rec.model)
  return {
    model: rec.model, arm: rec.arm, round: rec.round,
    valid: a.diagnostics.filter(d => d.accepted).length,
    top1: top?.model, prob: a.probability, score: a.ranking_score ?? top?.score ?? null, truth_rank: truth + 1,
    autocorr: a.sequence?.autocorrelation ?? null,
    meanAbsDiff: mean(nums.map(n => mean(n.slice(1).map((x, i) => Math.abs(x - n[i]))))),
    mean: mean(nums.flat()), uniq: new Set(nums.flat()).size,
    output_tokens: rec.replies.map(r => r.usage?.output_tokens ?? null),
    thinking_blocks: rec.replies.reduce((n, r) => n + r.thinking_blocks, 0),
    hist,
  }
})

function hellinger(p, q) {
  const sp = p.reduce((a, b) => a + b, 0), sq = q.reduce((a, b) => a + b, 0)
  return Math.sqrt(0.5 * p.reduce((s, x, i) => s + (Math.sqrt(x / sp) - Math.sqrt(q[i] / sq)) ** 2, 0))
}

const fmt = (x, d = 4) => (x == null ? '—' : Number(x).toFixed(d))
const lines = []
lines.push(`Bank sha256 ${sha(bankBytes)} | detector sha256 ${sha(detBytes)} (${detector.schema})`, '')
lines.push('| Model | Arm | Round | Valid | Top-1 | Prob | Score | True rank | autocorr | meanAbsDiff | mean | uniq | thinking blocks | output tokens |')
lines.push('| --- | --- | ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
for (const r of runs) lines.push(`| \`${r.model}\` | \`${r.arm}\` | ${r.round} | ${r.valid}/3 | \`${r.top1}\` | ${r.prob == null ? '—' : (r.prob * 100).toFixed(2) + '%'} | ${fmt(r.score)} | ${r.truth_rank} | ${fmt(r.autocorr)} | ${fmt(r.meanAbsDiff, 1)} | ${fmt(r.mean, 1)} | ${r.uniq} | ${r.thinking_blocks}/3 | ${r.output_tokens.join('/')} |`)

lines.push('', '| Model | Arm | Rounds | autocorr mean [min, max] | meanAbsDiff mean [min, max] |', '| --- | --- | ---: | --- | --- |')
const groups = {}
for (const r of runs) (groups[`${r.model}|${r.arm}`] ??= []).push(r)
for (const [k, rs] of Object.entries(groups)) {
  const [model, arm] = k.split('|')
  const ac = rs.map(r => r.autocorr), md = rs.map(r => r.meanAbsDiff)
  lines.push(`| \`${model}\` | \`${arm}\` | ${rs.length} | ${fmt(mean(ac))} [${fmt(Math.min(...ac))}, ${fmt(Math.max(...ac))}] | ${fmt(mean(md), 1)} [${fmt(Math.min(...md), 1)}, ${fmt(Math.max(...md), 1)}] |`)
}

lines.push('', '| Model | Pair | Hellinger mean [min, max] | n pairs |', '| --- | --- | --- | ---: |')
for (const model of [...new Set(runs.map(r => r.model))]) {
  const rs = runs.filter(r => r.model === model)
  const arms = [...new Set(rs.map(r => r.arm))]
  for (let i = 0; i < arms.length; i++) for (let j = i; j < arms.length; j++) {
    const ds = []
    for (const a of rs.filter(r => r.arm === arms[i])) for (const b of rs.filter(r => r.arm === arms[j])) {
      if (i === j && a.round >= b.round) continue
      ds.push(hellinger(a.hist, b.hist))
    }
    if (ds.length) lines.push(`| \`${model}\` | \`${arms[i]}\` vs \`${arms[j]}\`${i === j ? ' (noise)' : ''} | ${fmt(mean(ds))} [${fmt(Math.min(...ds))}, ${fmt(Math.max(...ds))}] | ${ds.length} |`)
  }
}
const report = lines.join('\n') + '\n'
writeFileSync(path.join(here, 'score.md'), report)
console.log(report)
