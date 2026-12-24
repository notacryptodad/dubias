#!/usr/bin/env node
// Collect harness-probe responses through Claude Code (`claude -p`), one fresh session per probe.
// Usage: node harness-probe/run-claude-code.mjs --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5 [--cwd DIR] [--bare]
// --bare skips user/project hooks, settings-defined plugins, auto-memory and CLAUDE.md discovery (harness: claude-code-bare).
// Raw stream-json events (init tool list, turns, usage) are kept under results/raw/.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const probes = JSON.parse(readFileSync(path.join(__dirname, 'probes.json'), 'utf8'))

const { values } = parseArgs({
  options: {
    model: { type: 'string', short: 'm' },
    label: { type: 'string', short: 'l' },
    cwd: { type: 'string', default: path.resolve(__dirname, '..') },
    out: { type: 'string', short: 'o' },
    bare: { type: 'boolean', default: false },
  },
})
if (!values.model) {
  console.error('Usage: node harness-probe/run-claude-code.mjs --model <id> --label <label> [--cwd DIR]')
  process.exit(1)
}
const label = (values.label || values.model).replace(/[^\w.-]/g, '_')
const harness = values.bare ? 'claude-code-bare' : 'claude-code'

// Drop variables that tie a child `claude` to a parent session, so each probe is a standalone session.
const env = { ...process.env }
for (const k of Object.keys(env)) {
  if (/^CLAUDE_CODE_(CHILD_|MESSAGING_|SESSION_|ENTRYPOINT|EXECPATH)/.test(k) || k === 'CLAUDECODE') delete env[k]
}

const rawDir = path.join(__dirname, 'results', 'raw')
mkdirSync(rawDir, { recursive: true })

const responses = []
let version = spawnSync('claude', ['--version'], { encoding: 'utf8' }).stdout.trim()
for (const probe of probes) {
  process.stderr.write(`Running ${probe.id} (${label})... `)
  const t0 = Date.now()
  const r = spawnSync(
    'claude',
    [...(values.bare ? ['--bare'] : []), '-p', '--model', values.model, '--output-format', 'stream-json', '--verbose', '--no-session-persistence', probe.prompt],
    { cwd: values.cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input: '' },
  )
  const elapsedMs = Date.now() - t0
  const events = r.stdout.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return { unparsed: l } } })
  writeFileSync(path.join(rawDir, `${harness}-${label}-${probe.id}.jsonl`), r.stdout)
  const init = events.find(e => e.type === 'system' && e.subtype === 'init')
  const result = events.find(e => e.type === 'result')
  const toolUses = events
    .filter(e => e.type === 'assistant')
    .flatMap(e => e.message?.content || [])
    .filter(b => b.type === 'tool_use')
    .map(b => b.name)
  process.stderr.write(`done (${elapsedMs}ms, exit ${r.status}, tool_uses=${toolUses.length})\n`)
  responses.push({
    probe_id: probe.id,
    prompt: probe.prompt,
    response: (result?.result ?? '').trim(),
    elapsed_ms: elapsedMs,
    exit_code: r.status,
    is_error: result?.is_error ?? null,
    num_turns: result?.num_turns ?? null,
    tool_uses: toolUses,
    response_model: init?.model ?? null,
    usage: result?.usage ?? null,
    cost_usd: result?.total_cost_usd ?? null,
    init_tools: init?.tools ?? null,
    stderr: r.stderr?.trim() || undefined,
  })
}

const record = {
  schema: 'harness-probe-v1',
  harness,
  model_label: label,
  cli_model: values.model,
  cli_version: version,
  cwd: values.cwd,
  collected_at: new Date().toISOString(),
  responses,
}
const outPath = values.out || path.join(__dirname, 'results', `${harness}-${label}.json`)
writeFileSync(outPath, JSON.stringify(record, null, 2) + '\n')
console.log(`Saved ${responses.length} probe responses to ${outPath}`)
