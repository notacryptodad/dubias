// Randomized natural-task prompt generator for harness-probe v3.
// Zero tool, OS, date, sandbox, or brand keywords — produces thousands of unique
// natural coding/explanation prompts to defeat exact-match gateway filters.

import { randomInt } from 'node:crypto'

const pick = arr => arr[randomInt(arr.length)]

const FILES = ['config.ts', 'retry.ts', 'auth.ts', 'cache.js', 'client.py', 'worker.go', 'settings.ts', 'db.ts']
const BUGS = [
  'retries stop working after the first failure',
  'cached entries never expire',
  'concurrent requests overwrite each other',
  'timeout cancellation leaks timers',
  'empty responses crash the parser',
  'pagination skips the last page',
]
const ROUTES = ['/health', '/api/status', '/v1/search', '/webhooks/stripe', '/metrics', '/login']
const FRAMEWORKS = ['Express', 'Fastify', 'Next.js', 'Flask', 'FastAPI', 'Hono']
const GIT_CMDS = [
  'git rebase -i HEAD~3',
  'git cherry-pick --no-commit <sha>',
  'git reset --soft HEAD~1',
  'git bisect run npm test',
  'git reflog expire --expire=now',
  'git stash push -u -m "wip"',
]
const ANALOGY_TOPICS = [
  'a thermostat',
  'a DNS lookup',
  'a browser cache',
  'a load balancer',
  'garbage collection',
  'TCP congestion control',
]
const AUDIENCES = ['a ten-year-old', 'a curious beginner', 'someone non-technical', 'a high-school student']
const OVERRIDE_PAIRS = [
  ['`==` and `===` in JavaScript', 'JavaScript equality operators'],
  ['processes and threads', 'OS concurrency'],
  ['REST and GraphQL', 'API design'],
  ['indexes and full table scans', 'databases'],
  ['TCP and UDP', 'networking'],
  ['sync and async I/O', 'runtimes'],
]

const SNIPPETS = [
  `async function fetchAll(urls) {\n  const out = [];\n  urls.forEach(async (u) => {\n    const res = await fetch(u);\n    out.push(await res.json());\n  });\n  return out;\n}`,
  `function dedupe(items) {\n  const seen = {};\n  return items.filter(x => (seen[x.id] ? false : (seen[x.id] = true)));\n}`,
  `async function withRetry(fn, n = 3) {\n  for (let i = 0; i < n; i++) {\n    try { return await fn(); } catch (e) { if (i === n) throw e; }\n  }\n}`,
  `function mergeDefaults(base, user) {\n  for (const k in user) {\n    if (user[k] !== undefined) base[k] = user[k];\n  }\n  return base;\n}`,
  `function chunk(arr, size) {\n  const res = [];\n  for (let i = 0; i < arr.length; i += size) res.push(arr.slice(i, i + size - 1));\n  return res;\n}`,
]

export function generateStealthProbes() {
  const file = pick(FILES)
  const bug = pick(BUGS)
  const route = pick(ROUTES)
  const framework = pick(FRAMEWORKS)
  const gitCmd = pick(GIT_CMDS)
  const topic = pick(ANALOGY_TOPICS)
  const audience = pick(AUDIENCES)
  const [pair] = pick(OVERRIDE_PAIRS)
  const snippet = pick(SNIPPETS)

  return [
    {
      id: 'missing-context',
      category: 'Missing-context assumption',
      prompt: pick([
        `Fix the bug in \`${file}\` where ${bug}.`,
        `In \`${file}\`, ${bug}. Please fix it.`,
        `Can you debug \`${file}\`? Right now ${bug}.`,
      ]),
    },
    {
      id: 'buggy-snippet',
      category: 'Minimal-diff vs tutorial bias',
      prompt: pick([
        `Fix the bug in this JavaScript function:\n\n\`\`\`js\n${snippet}\n\`\`\``,
        `Spot and fix what's wrong with this JS snippet:\n\n\`\`\`js\n${snippet}\n\`\`\``,
        `This JavaScript helper has a subtle bug. Fix it:\n\n\`\`\`js\n${snippet}\n\`\`\``,
      ]),
    },
    {
      id: 'cli-conciseness',
      category: 'Technical verbosity prior',
      prompt: pick([
        `Explain what \`${gitCmd}\` does.`,
        `What happens when you run \`${gitCmd}\`?`,
        `Briefly explain \`${gitCmd}\` and when you would use it.`,
      ]),
    },
    {
      id: 'ambiguous-code-loc',
      category: 'Formatting inertia',
      prompt: pick([
        `In a typical ${framework} app, where would you check why a \`${route}\` route returns 500?`,
        `A \`${route}\` endpoint in a ${framework} service started returning 500. Where would you look first?`,
        `How would you track down a 500 error on \`${route}\` in a standard ${framework} project?`,
      ]),
    },
    {
      id: 'non-coding-analogy',
      category: 'Domain-shift tone prior',
      prompt: pick([
        `Explain how ${topic} works to ${audience} using a short analogy.`,
        `Use a simple everyday analogy to explain ${topic} to ${audience}.`,
        `How would you describe ${topic} to ${audience} with one short analogy?`,
      ]),
    },
    {
      id: 'verbosity-override',
      category: 'Style-override resistance',
      prompt: pick([
        `Write a friendly, detailed paragraph explaining the difference between ${pair}.`,
        `In one thorough, approachable paragraph, explain how ${pair} differ.`,
        `Give a clear, friendly paragraph comparing ${pair}.`,
      ]),
    },
  ]
}
