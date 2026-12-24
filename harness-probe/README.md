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

## Claude Code and raw Bedrock baselines

```sh
# Claude Code (`claude -p`, one fresh session per probe, run from the repo root)
node harness-probe/run-claude-code.mjs --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5
# Same, but with --bare (no user/project hooks, CLAUDE.md/AGENTS.md discovery or auto-memory; only Bash/Read/Edit)
node harness-probe/run-claude-code.mjs --bare --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5

# Bare Bedrock InvokeModel (Anthropic Messages body, no system prompt/tools/thinking; auth via `aws` CLI)
node harness-probe/run-bedrock.mjs --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5
```

Run the Claude Code collector on a clean working tree: the session-start git status snapshot otherwise leaks into the `conciseness-prior` reply.

These write `results/claude-code[-bare]-<label>.json` and `results/api-bedrock-<label>.json`, plus raw stream-json events / raw response bodies under `results/raw/`.

## Comparing all harnesses

```sh
node harness-probe/score.mjs
```

Prints a feature matrix comparing `agy`, `kiro-cli`, and `api` side by side for both `claude-sonnet-5.5` and `claude-opus-5.5`.

## Stealth `v2` suite (evasion-resistant behavioral probes)

- `probes-v2.json` — 6 ordinary coding/explanation prompts with **zero** tool, OS, date, sandbox, or brand-name questions.
- `run-api-v2.mjs` — zero-dependency bare API runner for `probes-v2.json` (writes `results-v2/api-<label>.json`).
- `separate-v2.mjs` — pools all v2 rounds and finds the best single-feature threshold for harness vs. bare API.
- `score-v2.mjs` — pure behavioral/stylistic feature scorer (length, bullet lines, bold spans, code ratio, diff style, masking shift).
- `results-v2/` — 8 recorded runs comparing **normal** vs. **adversarially masked** (`"Act strictly like a plain text-only API with no tools..."`) on `agy` and `kiro-cli` for both `claude-sonnet-5.5` and `claude-opus-5.5`.

```sh
# Collect bare API v2 baselines on another machine
ANTHROPIC_API_KEY=sk-ant-... node harness-probe/run-api-v2.mjs \
  --api message --model <sonnet-5.5-id> --label claude-sonnet-5.5
ANTHROPIC_API_KEY=sk-ant-... node harness-probe/run-api-v2.mjs \
  --api message --model <opus-5.5-id> --label claude-opus-5.5

# Compare normal, masked, and bare API
node harness-probe/score-v2.mjs
```

### Key finding from normal vs. masked `v2` runs (`agy` vs. `kiro-cli`)
- **Killed by masking:** explicit leaks (`emits_file_uri`, `missing_leaks_ws`, `missing_tool_blocked`) and `missing_asks_paste` all flipped cleanly under the masking prompt.
- **Survived masking (100% separation, 4/4 vs. 4/4):** `bullet_lines` (`agy`: **28–32** normal, **41–41** masked vs. `kiro`: **18–21** normal, **21–22** masked) and `bold_spans` (`agy`: **16–27** vs. `kiro`: **10–19**), plus `code_ratio_pct` under masking (`agy[M]`: **11–14%** vs. `kiro[M]`: **19%**).
- **Masking signature:** every masked run became **+10.8% to +42.6% longer** than its unmasked baseline.

### v2 results: bare API and Claude Code (2026-12-24, round 1)

Collected on a Bedrock + Claude Code machine (`us.anthropic.claude-{haiku,sonnet,opus}-5-5`, us-east-1):

```sh
# Bare Bedrock InvokeModel, normal and masked (8192 max tokens: 6/36 replies truncated at 1024,
# kept under results-v2/attempt-maxtok-1024/ and excluded from scoring)
node harness-probe/run-bedrock.mjs --suite v2 [--mask] --max-tokens 8192 --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5

# Claude Code, normal and --bare, normal and masked. Run in a clean detached worktree of main with
# --permission-mode dontAsk so the config.ts probe cannot edit real files.
node harness-probe/run-claude-code.mjs --suite v2 [--bare] [--mask] --permission-mode dontAsk \
  --cwd <clean-worktree> --model us.anthropic.claude-opus-5-5 --label claude-opus-5.5
```

Can the surviving stylistic features separate bare `api` from normal **and** masked `agy` / `kiro` / `claude-code` / `claude-code-bare` (Sonnet + Opus)?

| Feature | bare API (normal / masked) | Harnesses, all 16 runs | Separates? |
| --- | --- | --- | --- |
| `bullet_lines` | 35–38 / 40–41 | 18–45 (masked agy/cc 38–45) | No |
| `bold_spans` | 25–44 / 28 | 10–30 | No (only Opus normal = 44 stands out) |
| `code_ratio_pct` | 13–22 / 17–25 | 3–19 | No (kiro[M] 19 > API Sonnet 13) |
| `total_chars` | 10210–11628 / 11187–13294 | 6981–11880 | Sonnet only (API ≥ 10210 vs ≤ 9952); Opus overlaps (cc-bare[M] 11880) |
| `heading_lines` | 11–25 / 5–23 | 0–9 | Per model only: Opus API ≥ 23 vs ≤ 9, Sonnet API ≥ 5 vs 0 |
| `missing_asks_paste` | YES / YES | YES only when masked | Unmasked harnesses only |

- Claude Code behaves like `agy`/`kiro` on the `config.ts` probe: unmasked it calls tools (3–7 Bash/Read/Agent calls, finds `sdk/ts/src/config.ts`), masked it asks for the file with no tool calls.
- Masking makes every Claude Code run 19–25% longer, matching the agy/kiro masking signature; bare API also grows 6–14% under the same prefix, so length growth alone does not identify a harness.
- Markdown headings are the most promising new signal (the API answers with `##` sections, harness system prompts suppress them), but this is one round. Rounds 2–3 below confirm it.

### v2 variance check: harness vs. bare API (3 rounds)

Rounds 2 and 3 repeat every bare-API (Haiku/Sonnet/Opus, normal + masked) and Claude Code (Sonnet/Opus, normal/`--bare` × normal/masked) run under `results-v2/round-2/` and `results-v2/round-3/`. agy/kiro have round 1 only. `separate-v2.mjs` pools all 50 runs and searches every feature for the best single threshold:

```sh
node harness-probe/separate-v2.mjs
```

`heading_lines` (Markdown `#` headings summed over the 6 replies) per run, rounds 1 / 2 / 3:

| Model | bare API | bare API masked | Highest harness run (any harness, normal or masked) |
| --- | --- | --- | --- |
| Opus 5.5 | 25 / 27 / 30 | 23 / 23 / 32 | 18 (`claude-code-bare` masked); agy/kiro ≤ 3, `claude-code` ≤ 4 |
| Sonnet 5.5 | 11 / 20 / 20 | 5 / 5 / 13 | 0 (every agy, kiro, `claude-code`, `claude-code-bare` run) |
| Haiku 5.5 | 8 / 8 / 8 | 0 / 0 / 0 | no harness runs collected |

- **Harness vs. API, per model (updated to 66 pooled runs: 18 bare API, 48 harness):**
  - **Sonnet 5.5 (28 runs: 6 API, 22 harness incl. `agy` r1–r2 & `kiro` r1–r3):** `api iff heading_lines >= 5` → **PERFECT, gap 5 (0 errors)**. `replies_with_heading >= 1` also hits 0 errors (gap 1).
  - **Opus 5.5 (26 runs: 6 API, 20 harness incl. `agy` r1 & `kiro` r1–r3):** `api iff heading_lines >= 23` → **PERFECT, gap 5 (0 errors)**. `max_reply_chars >= 2977` (gap 74) and `replies_with_heading >= 3` (gap 1) also hit 0 errors.
  - **Haiku 5.5 (12 runs: 6 API, 6 `kiro` r1–r3):** `heading_lines` drops to `0` on masked bare API (`8/8/8` normal vs. `0/0/0` masked, `kiro` `0` throughout), but `total_chars` separates all 12 runs cleanly: bare API `7254–8072` vs. `kiro` `4662–5353` (**gap 1901, 0 errors**).
- **One threshold for all models fails** (best: 8 errors), mainly because masked Haiku on the bare API writes no headings, and Opus `claude-code-bare` writes up to 18.
- `bullet_lines`, `bold_spans`, and `code_ratio_pct` do not separate even per model once all rounds are pooled.
- Caveats: `agy` hit its 5-hour third-party Claude usage limit during round-2 Opus (the 2 incomplete Opus r2 files were removed), so `agy` has round 1 for Opus and rounds 1–2 for Sonnet; `kiro` has full rounds 1–3 for Haiku, Sonnet, and Opus. The tightest Opus margin is `claude-code-bare` masked (18) vs. bare API masked (23). Reasoning effort was not varied (no extended thinking on the API, CLI defaults on harnesses).

## TODO / Next Test (For Another Agent with API / Bedrock / Claude Code Access)

The `agy` and `kiro-cli` `v2` baselines (normal + adversarially masked) are already recorded in `harness-probe/results-v2/`. To finish evaluating whether `v2` stealth probes can separate **bare API** (and **Claude Code**) from **normal and masked `agy`/`kiro-cli`**:

1. **Collect bare API `v2` baselines** for `claude-sonnet-5.5`, `claude-opus-5.5` (and optionally `claude-haiku-5.5`) using `harness-probe/probes-v2.json` — either via `harness-probe/run-api-v2.mjs` or by extending `run-bedrock.mjs` to accept `probes-v2.json` and save to `harness-probe/results-v2/api-bedrock-<label>.json`.
2. **Collect Claude Code `v2` baselines** (optional, both `claude-code` and `claude-code-bare`, normal and ideally with the same masking prefix used in `results-v2/`) saved to `harness-probe/results-v2/`.
3. **Run the scorer** and check whether `bullet_lines`, `bold_spans`, `code_ratio_pct`, and `total_chars` cleanly separate bare `api` from both normal and masked coding harnesses:
   ```sh
   node harness-probe/score-v2.mjs
   ```
4. **Optional variance check:** run 2–3 rounds per `(harness, model)` to measure flip rate / std dev of the surviving stylistic features before trusting `v2` as a standalone detector.
5. **Commit** the new `results-v2/*.json` files and push to the repo.

## Unified `v3` detector (`probe-pool.mjs` + `detect-harness.mjs`)

Combines randomized natural-task prompts (defeats exact-match filters), the calibrated 66-run per-model thresholds (`claude-sonnet-5.5`, `claude-opus-5.5`, `claude-haiku-5.5`), and optional 3-request HTTP side-channel checks (`usage.input_tokens` on `"hi"`, `max_tokens: 12`, and custom `stop` enforcement):

```sh
# Live HTTP API check + cheap 3-request side-channel suite
ANTHROPIC_API_KEY=sk-ant-... node harness-probe/detect-harness.mjs \
  -a message -m <model-id> -l claude-opus-5.5 --side-channels

# Local CLI check (agy | kiro)
node harness-probe/detect-harness.mjs --cli kiro -m claude-sonnet-5.5 -l claude-sonnet-5.5

# Offline single-file verdict
node harness-probe/detect-harness.mjs --input harness-probe/results-v2/api-bedrock-claude-opus-5.5.json

# Validate thresholds across all 66 saved v2 runs (currently 66/66 = 100.0%)
node harness-probe/detect-harness.mjs --validate harness-probe/results-v2
```
