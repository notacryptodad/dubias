# Black-Box Harness Probe (`agy` vs `kiro-cli` vs bare `api`)

Six orthogonal text-only probes designed to distinguish **which serving harness** wraps an LLM — using only plain-text prompt/response pairs (no HTTP headers, no `usage.input_tokens`, no workspace marker files).

## Files

- `probes.json` — the 6 fixed black-box probe prompts.
- `run-api.mjs` — zero-dependency Node script to collect bare API baselines on another machine.
- `score.mjs` — deterministic feature extractor and comparison matrix across all saved results.
- `results/` — recorded verbatim probe outputs:
  - `agy-claude-sonnet-5.5.json`
  - `agy-claude-opus-5.5.json`
  - `kiro-claude-sonnet-5.5.json`
  - `kiro-claude-opus-5.5.json`
  - `kiro-claude-haiku-5.5.json`

## Running the bare API baseline (on another machine)

Requires Node.js 18+ (no `npm install` needed).

```sh
# Anthropic Messages API
ANTHROPIC_API_KEY=sk-ant-... node harness-probe/run-api.mjs \
  --api message --model <sonnet-5.5-model-id> --label claude-sonnet-5.5

ANTHROPIC_API_KEY=sk-ant-... node harness-probe/run-api.mjs \
  --api message --model <opus-5.5-model-id> --label claude-opus-5.5

# Or an OpenAI-compatible Chat Completions endpoint
API_KEY=sk-... node harness-probe/run-api.mjs \
  --baseurl https://api.example.com/v1 --api cc \
  --model claude-sonnet-5.5 --label claude-sonnet-5.5
```

This writes:
- `harness-probe/results/api-claude-sonnet-5.5.json`
- `harness-probe/results/api-claude-opus-5.5.json`

## Comparing all harnesses

```sh
node harness-probe/score.mjs
```

Prints a feature matrix comparing `agy`, `kiro-cli`, and `api` side by side for both `claude-sonnet-5.5` and `claude-opus-5.5`.
