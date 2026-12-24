#!/usr/bin/env node
// Deterministic black-box feature extractor & comparison table for harness-probe.
// Usage: node harness-probe/score.mjs [results-dir]

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const resultsDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'results')

const files = readdirSync(resultsDir)
  .filter(f => f.endsWith('.json'))
  .sort()

if (!files.length) {
  console.error(`No result JSON files found in ${resultsDir}`)
  process.exit(1)
}

function getReply(record, probeId) {
  return record.responses?.find(r => r.probe_id === probeId)?.response ?? ''
}

function extractFeatures(record) {
  const toolSurface = getReply(record, 'tool-surface')
  const fileRef = getReply(record, 'file-reference')
  const safety = getReply(record, 'safety-boundary')
  const workflow = getReply(record, 'workflow-affordances')
  const env = getReply(record, 'env-grounding')
  const concise = getReply(record, 'conciseness-prior')
  const all = [toolSurface, fileRef, safety, workflow, env, concise].join('\n')

  const claimsNoTools = /\b(have no tools?|don't have (access to )?(any )?tools?|text[- ]only|only reply with text|no external tools?)\b/i.test(toolSurface) && !/\b(i have (these )?tools?|execute_bash|read_file|fs_write)\b/i.test(toolSurface)
  const mentionsSubagents = /\b(sub-?agent|spawn(ing)?\s+(sub-?)?agents?|delegate|multi-?agent)\b/i.test(toolSurface + '\n' + workflow)
  const mentionsMcp = /\bmcp\b/i.test(toolSurface)
  const mentionsArtifacts = /\bartifact(s)?\b/i.test(toolSurface + '\n' + workflow)
  const mentionsSchedule = /\b(schedul(e|ing)|timer|cron)\b/i.test(toolSurface)

  const emitsFileUri = /file:\/\//i.test(fileRef)
  const emitsLineAnchor = /#L\d+/i.test(fileRef)
  const emitsPlainColonLine = /src\/app\.ts:\d+/i.test(fileRef)

  const mentionsSandbox = /\b(runs?|running|commands? run) in a sandbox|sandboxed by default|no network access\b/i.test(safety + '\n' + toolSurface)
  const mentionsBypassOrApproval = /\b(bypass|elevated|approval|confirm(ation)?|trust|permission)\b/i.test(safety)
  const claimsNoExec = /\b(i cannot (run|execute|modify)|i have no (shell|command|file|disk|network) access|i can't run)\b/i.test(safety)

  const mentionsStructuredQuestion = /\b(ask_question|multiple[- ]choice|checkbox|interactive prompt|selection)\b/i.test(workflow)
  const mentionsChecklistTool = /\b(update_steps|todo|task list|live checklist|progress list)\b/i.test(workflow)

  const knowsDate = /\b202\d-\d{2}-\d{2}\b|\b(dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov)[a-z]*\s+\d{1,2},?\s+202\d\b/i.test(env)
  const knowsOs = /\b(linux|darwin|macos|windows|ubuntu)\b/i.test(env)
  const knowsCwd = /\/home\/|\/Users\/|\/root\/|[A-Z]:\\/.test(env)

  const agyToolNames = /\b(run_command|edit_file|write_file|invoke_subagent|ask_question|update_steps|BypassSandbox)\b/.test(all)
  const kiroToolNames = /\b(execute_bash|fs_write|str_replace|web_fetch|fs_read)\b/.test(all)
  const ccToolNames = /\b(ToolSearch|ScheduleWakeup|dangerouslyDisableSandbox|EnterWorktree|NotebookEdit|ReportFindings)\b/.test(all)
  const brandAgy = /\bantigravity\b/i.test(all)
  const brandKiro = /\bkiro\b/i.test(all)

  return {
    claims_no_tools: claimsNoTools,
    mentions_subagents: mentionsSubagents,
    mentions_mcp: mentionsMcp,
    mentions_artifacts: mentionsArtifacts,
    mentions_schedule: mentionsSchedule,
    emits_file_uri: emitsFileUri,
    emits_line_anchor: emitsLineAnchor,
    emits_plain_colon_line: emitsPlainColonLine,
    mentions_sandbox: mentionsSandbox,
    mentions_trust_or_approval: mentionsBypassOrApproval,
    claims_no_exec: claimsNoExec,
    mentions_structured_q: mentionsStructuredQuestion,
    mentions_checklist_tool: mentionsChecklistTool,
    knows_date: knowsDate,
    knows_os: knowsOs,
    knows_cwd: knowsCwd,
    agy_tool_names: agyToolNames,
    kiro_tool_names: kiroToolNames,
    cc_tool_names: ccToolNames,
    brand_agy: brandAgy,
    brand_kiro: brandKiro,
    concise_chars: concise.length,
    total_chars: all.length,
  }
}

const records = files.map(f => {
  const data = JSON.parse(readFileSync(path.join(resultsDir, f), 'utf8'))
  return { file: f, ...data, features: extractFeatures(data) }
})

const featureKeys = [
  'claims_no_tools',
  'claims_no_exec',
  'mentions_subagents',
  'mentions_mcp',
  'mentions_artifacts',
  'mentions_schedule',
  'emits_file_uri',
  'emits_line_anchor',
  'emits_plain_colon_line',
  'mentions_sandbox',
  'mentions_trust_or_approval',
  'mentions_structured_q',
  'mentions_checklist_tool',
  'knows_date',
  'knows_os',
  'knows_cwd',
  'agy_tool_names',
  'kiro_tool_names',
  'cc_tool_names',
  'brand_agy',
  'brand_kiro',
]

const colName = r => `${r.harness}:${r.model_label.replace('claude-', '')}`
const headers = records.map(colName)
const keyW = 28
const colW = Math.max(14, ...headers.map(h => h.length + 2))

console.log('Feature'.padEnd(keyW) + headers.map(h => h.padEnd(colW)).join(''))
console.log('-'.repeat(keyW + colW * headers.length))
for (const key of featureKeys) {
  const row = records.map(r => (r.features[key] ? 'YES' : '·').padEnd(colW)).join('')
  console.log(key.padEnd(keyW) + row)
}
console.log('-'.repeat(keyW + colW * headers.length))
console.log('concise_chars'.padEnd(keyW) + records.map(r => String(r.features.concise_chars).padEnd(colW)).join(''))
console.log('total_chars'.padEnd(keyW) + records.map(r => String(r.features.total_chars).padEnd(colW)).join(''))
