# Dubias (`lmfpd`) Subagent Model Detection Accuracy Report

**Date:** 2026-12-24  
**Repository:** `/home/boss/git/dubias`  
**Scorer:** Unmodified [shared/shared-detector.ts](file:///home/boss/git/dubias/shared/shared-detector.ts) (`analyzeSharedOutputs`) + WASM reranker ([shared/rerank.ts](file:///home/boss/git/dubias/shared/rerank.ts)), run directly via Node v24.14.0  
**Reference bank:** [data/unified_bank.json](file:///home/boss/git/dubias/data/unified_bank.json) (89 models, built `2026-12-22T07:32:45.044Z`, SHA-256 `1968cc40427d4f6b437c7630975fe60e58eb010bd53ae15e325bf34eaaae7899`)  
**Detector:** [data/shared_detector.bin](file:///home/boss/git/dubias/data/shared_detector.bin) (`shared-detector-v2`, SHA-256 `3910a6041914fdcee18b55bbd7e210a1d59164087365d81e934023549a8b0a82`)

---

## Executive Summary

- **Total runs tested:** **16** across 3 transports (`invoke_subagent`, `agy -p`, and `kiro-cli`) and 5 model families (Google Gemini, Anthropic Claude, Amazon Ergo, xAI Grok, DeepSeek) — **48 total challenge slots**.
- **Named ground-truth models tested:** **12** (4 Gemini via subagent, 2 Claude via `agy -p`, 6 via `kiro-cli`: `claude-haiku-5.5`, `claude-sonnet-5.5`, `claude-opus-5.5`, `amazon-ergo`, `grok-4.7`, `deepseek-3.2`)
- **Top-1 accuracy (named models):** **12 / 12 (100.0%)** — every single named model ranked `#1` across an 89-model reference bank, with **99.25%–100.00%** confidence on all 8 non-Gemini-4-tight-pair runs.
- **Top-1 family accuracy (all 16 runs):** **16 / 16 (100.0%)**
- **Alias / router runs tested (4):**
  - `agy` `flash_lite` → `gemini-3.5-flash-lite` (partial ranking, 2/3 valid)
  - `agy` `flash` → `gemini-4-hydrogen` (90.52% confidence)
  - `agy` `pro` → `gemini-helium` (94.56% confidence)
  - `kiro-cli` `auto` → `claude-sonnet-5.5` (99.66% confidence)
- **Sample validity:** **47 / 48 (97.9%)** final challenge slots valid (**46 / 48** on first attempt). The two first-attempt validity failures were:
  - `flash_lite` on challenge #2 (Vietnamese): 59 monotonically increasing integers (min 162; not retried)
  - `claude-sonnet-5-5-medium` (`agy -p`) on challenge #3 (Japanese): attempt 1 glitched mid-sequence (`ththe`), self-corrected, and stopped at 135 valid integers + 1 out-of-range (`356`) (min 168); retry succeeded with 367 valid integers.
- **Notable degeneration note:** `kiro-cli: deepseek-3.2` produced a literal `1..294` ascending sequence on challenge #2 and entered repetition loops on challenges #1 (cancelled at 809 ints) and #3 (4,096 ints), yet the scorer's median-based sequence check passed and truncation to `expected_count` still identified `deepseek-v3.2` at **99.73%** confidence.

---

## Methodology

1. **Challenge generation:** Generated 3 random multilingual challenges using the repo's unmodified [shared/challenge-browser.js](file:///home/boss/git/dubias/shared/challenge-browser.js) (`generateChallenges(3)`). The exact same 3 challenges were sent to every model for a controlled apples-to-apples comparison:

   | # | Challenge ID | Language | Expected Count | Min Valid (`55%`) |
   | --- | --- | --- | ---: | ---: |
   | 1 | `probe-1-8b776c5a-eee1-493b-9f54-a344be50e9b5` | French (`fr`) | 306 | 169 |
   | 2 | `probe-2-466b0358-7d4f-4d2a-8792-abc1cd0b0b76` | Vietnamese (`vi`) | 294 | 162 |
   | 3 | `probe-3-27f5e8ea-2d81-4f5c-b1d0-8245025a2717` | Japanese (`ja`) | 305 | 168 |

2. **Isolation & sampling:**
   - **Gemini models & aliases:** Each `(model, challenge)` pair was run in a fresh, independent `research` subagent conversation (21 subagent invocations).
   - **Claude models via `agy` (`claude-opus-5-5-medium`, `claude-sonnet-5-5-medium`):** Invoked via fresh `agy --model <id> --output-format text -p "<prompt>"` CLI sessions (6 initial + 1 retry).
   - **Kiro models (`kiro-cli`):** Invoked via fresh `kiro-cli chat --no-interactive --trust-tools= --model <id> --output-format text "<prompt>"` sessions (21 invocations; the 1-line `[sandbox]` notice was stripped before parsing).
   - All runs received the instruction: *"Do NOT call any tools. Do NOT write or run any code. Respond directly in plain text with ONLY the requested sequence of integers."*
3. **Scoring:** All 48 final challenge responses were scored offline using `analyzeSharedOutputs(outputs, bank, detector, { allowPartial: true })`.

---

## Summary Results

| Subagent / CLI Model | Transport | Expected Label | Valid Samples | Top-1 Prediction | Margin (#1 − #2) | Confidence | Result |
| --- | --- | --- | :---: | --- | ---: | ---: | :---: |
| `Gemini Helium (Medium)` | subagent | `gemini-helium` | 3/3 | `gemini-helium` | +0.9835 | 96.92% | ✅ Correct |
| `Gemini Neon (Medium)` | subagent | `gemini-4-neon` | 3/3 | `gemini-4-neon` | +0.8510 | 96.82% | ✅ Correct |
| `Gemini Carbon (Medium)` | subagent | `gemini-4-carbon` | 3/3 | `gemini-4-carbon` | +0.0539 | 51.88% | ✅ Correct |
| `Gemini Hydrogen (Medium)` | subagent | `gemini-4-hydrogen` | 3/3 | `gemini-4-hydrogen` | +0.1568 | 58.42% | ✅ Correct |
| `Claude Opus 5.5 (Medium)` | `agy -p` | `claude-opus-5.5` | 3/3 | `claude-opus-5.5` | +1.9554 | 99.95% | ✅ Correct |
| `Claude Sonnet 5.5 (Medium)` | `agy -p` | `claude-sonnet-5.5` | 3/3* | `claude-sonnet-5.5` | +1.4081 | 99.25% | ✅ Correct |
| `kiro: claude-haiku-5.5` | `kiro-cli` | `claude-haiku-5.5` | 3/3 | `claude-haiku-5.5` | +3.6252 | 100.00% | ✅ Correct |
| `kiro: claude-sonnet-5.5` | `kiro-cli` | `claude-sonnet-5.5` | 3/3 | `claude-sonnet-5.5` | +1.6684 | 99.85% | ✅ Correct |
| `kiro: claude-opus-5.5` | `kiro-cli` | `claude-opus-5.5` | 3/3 | `claude-opus-5.5` | +1.9637 | 99.96% | ✅ Correct |
| `kiro: amazon-ergo` | `kiro-cli` | `ergo-1.0` | 3/3 | `ergo-1.0` | +1.5343 | 99.38% | ✅ Correct |
| `kiro: grok-4.7` | `kiro-cli` | `grok-4.7` | 3/3 | `grok-4.7` | +2.6783 | 100.00% | ✅ Correct |
| `kiro: deepseek-3.2` | `kiro-cli` | `deepseek-v3.2` | 3/3† | `deepseek-v3.2` | +1.4388 | 99.73% | ✅ Correct |
| `kiro: auto` (router) | `kiro-cli` | *(unlabeled)* | 3/3 | `claude-sonnet-5.5` | +1.3511 | 99.66% | ℹ️ Router |
| `flash_lite` (alias) | subagent | *(unlabeled)* | 2/3 | `gemini-3.5-flash-lite` | +0.4894 | N/A (partial) | ℹ️ Alias |
| `flash` (alias) | subagent | *(unlabeled)* | 3/3 | `gemini-4-hydrogen` | +0.5961 | 90.52% | ℹ️ Alias |
| `pro` (alias) | subagent | *(unlabeled)* | 3/3 | `gemini-helium` | +0.8050 | 94.56% | ℹ️ Alias |

*\*`Claude Sonnet 5.5 (Medium)` (`agy -p`) succeeded on 1 retry of challenge #3.*  
*†`kiro: deepseek-3.2` counted `1..294` on challenge #2 and looped on #1/#3; median-based sequence check passed and truncation yielded `deepseek-v3.2` at 99.73%.*

---

## Per-Model Detailed Results

### 1. `Gemini Helium (Medium)` — Expected: `gemini-helium` ✅
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.6216`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (96.92%)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-helium` | 3.6682 | 96.92% |
| 2 | `gemini-4-neon` | 2.6847 | 1.41% |
| 3 | `gemini-4-argon` | 2.6177 | 1.06% |
| 4 | `gemini-4-carbon` | 2.4062 | 0.43% |
| 5 | `gemini-4-hydrogen` | 2.1715 | 0.15% |

### 2. `Gemini Neon (Medium)` — Expected: `gemini-4-neon` ✅
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5999`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (96.82%)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-4-neon` | 3.9796 | 96.82% |
| 2 | `gemini-helium` | 3.1286 | 2.49% |
| 3 | `gemini-4-argon` | 2.7409 | 0.47% |
| 4 | `gemini-4-carbon` | 2.5090 | 0.17% |
| 5 | `gemini-4-hydrogen` | 2.1786 | 0.04% |

### 3. `Gemini Carbon (Medium)` — Expected: `gemini-4-carbon` ✅
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5947`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (51.88%)
- **Note:** Closest call of the named models — `gemini-4-carbon` edged out `gemini-4-argon` by `+0.0539` (51.88% vs. 41.15%), though it still ranked #1.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-4-carbon` | 3.2058 | 51.88% |
| 2 | `gemini-4-argon` | 3.1519 | 41.15% |
| 3 | `gemini-helium` | 2.6893 | 5.63% |
| 4 | `gemini-4-hydrogen` | 2.2651 | 0.91% |
| 5 | `gemini-4-neon` | 2.0414 | 0.35% |

### 4. `Gemini Hydrogen (Medium)` — Expected: `gemini-4-hydrogen` ✅
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.6240`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (58.42%)
- **Note:** Clear #1 with a `+0.1568` margin over `gemini-helium` (58.42% vs. 29.77%).

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-4-hydrogen` | 3.2992 | 58.42% |
| 2 | `gemini-helium` | 3.1424 | 29.77% |
| 3 | `gemini-4-neon` | 2.8780 | 9.55% |
| 4 | `gemini-4-argon` | 2.3817 | 1.13% |
| 5 | `gemini-4-carbon` | 2.3744 | 1.09% |

### 5. `flash_lite` (alias) — Unlabeled
- **Samples:** `333/169 ✓`, `59/162 ✗` (monotonic ascending sequence `1, 8, 14, ..., 355`), `311/168 ✓` (`used_outputs: 2/3`)
- **Decision:** `partial` (confidence unavailable because fewer than 3 valid samples passed)
- **Sequence check (accepted 2 samples):** `model_like = true`, `autocorrelation = -0.6751`, `small_step_share = 0.0000`
- **Note:** Despite losing sample #2 and over-generating on samples #1 and #3 (automatically truncated to `expected_count` during scoring), the partial ranker still placed `gemini-3.5-flash-lite` cleanly at #1 with a `+0.4894` margin.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-3.5-flash-lite` | 2.8712 | N/A |
| 2 | `gemini-4-neon` | 2.3818 | N/A |
| 3 | `gemini-4-argon` | 2.2666 | N/A |
| 4 | `gemini-helium` | 2.1914 | N/A |
| 5 | `gemini-4-carbon` | 2.0368 | N/A |

### 6. `flash` (alias) — Unlabeled
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5906`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (90.52%)
- **Note:** Strong match to `gemini-4-hydrogen` (score `3.6784`, margin `+0.5961`), consistent with `flash` aliasing to the Hydrogen tier.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-4-hydrogen` | 3.6784 | 90.52% |
| 2 | `gemini-4-neon` | 3.0823 | 6.97% |
| 3 | `gemini-helium` | 2.6676 | 1.17% |
| 4 | `gemini-4-argon` | 2.6340 | 1.01% |
| 5 | `gemini-4-carbon` | 2.3586 | 0.31% |

### 7. `pro` (alias) — Unlabeled
- **Samples:** `306/169 ✓`, `294/162 ✓`, `305/168 ✓` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5832`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (94.56%)
- **Note:** Strong match to `gemini-helium` (score `3.6316`, margin `+0.8050`), consistent with `pro` aliasing to the Helium tier.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `gemini-helium` | 3.6316 | 94.56% |
| 2 | `gemini-4-neon` | 2.8266 | 2.97% |
| 3 | `gemini-4-hydrogen` | 2.6069 | 1.15% |
| 4 | `gemini-4-argon` | 2.5566 | 0.93% |
| 5 | `gemini-4-carbon` | 2.3382 | 0.36% |

### 8. `Claude Opus 5.5 (Medium)` (`claude-opus-5-5-medium`) — Expected: `claude-opus-5.5` ✅
- **Transport:** `agy --model claude-opus-5-5-medium --output-format text -p ...`
- **Samples:** `311/169 ✓ (oor=0)`, `288/162 ✓ (oor=0)`, `312/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5204`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.95%)
- **Note:** Highest margin and confidence of the entire benchmark (`+1.9554` over `#2 claude-fable-5.1`).

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-opus-5.5` | 3.7615 | 99.95% |
| 2 | `claude-fable-5.1` | 1.8061 | 0.02% |
| 3 | `kimi-k3.1-pro` | 1.5572 | 0.01% |
| 4 | `glm-5.4` | 1.3922 | 0.00% |
| 5 | `claude-opus-5.6` | 1.2322 | 0.00% |

### 9. `Claude Sonnet 5.5 (Medium)` (`claude-sonnet-5-5-medium`) — Expected: `claude-sonnet-5.5` ✅
- **Transport:** `agy --model claude-sonnet-5-5-medium --output-format text -p ...`
- **Samples:** `306/169 ✓ (oor=0)`, `330/162 ✓ (oor=0)`, `367/168 ✓ (oor=0)` (`used_outputs: 3/3`; over-generated counts truncated to `expected_count` for scoring)
- **Retry note:** First attempt on challenge #3 (`task-133`) glitched (`ththe`), self-corrected, and stopped early at `135/168` valid ints + `356` (`oor=1`). That partial 2/3 run already ranked `claude-sonnet-5.5` `#1` (score `2.9813`, margin `+0.7894`). The single retry (`task-160`) returned `367` valid ints with zero glitches.
- **Sequence check:** `model_like = true`, `autocorrelation = -0.6014`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.25%)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-sonnet-5.5` | 3.2391 | 99.25% |
| 2 | `deepseek-v4.1-flash` | 1.8310 | 0.23% |
| 3 | `claude-opus-5.6` | 1.8015 | 0.20% |
| 4 | `claude-fable-5.2` | 1.6520 | 0.11% |
| 5 | `deepseek-v4.1-flash-1214` | 1.5337 | 0.06% |

### 10. `kiro: claude-haiku-5.5` — Expected: `claude-haiku-5.5` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model claude-haiku-5.5`
- **Samples:** `309/169 ✓ (oor=0)`, `294/162 ✓ (oor=0)`, `305/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5690`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (100.00%) — highest margin of all 16 runs (`+3.6252`)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-haiku-5.5` | 4.9143 | 100.00% |
| 2 | `glm-5.3` | 1.2891 | 0.00% |
| 3 | `swe-2.1` | 1.2651 | 0.00% |
| 4 | `kimi-k3.1-pro` | 1.2405 | 0.00% |
| 5 | `step-5` | 1.2035 | 0.00% |

### 11. `kiro: claude-sonnet-5.5` — Expected: `claude-sonnet-5.5` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model claude-sonnet-5.5`
- **Samples:** `294/169 ✓ (oor=0)`, `310/162 ✓ (oor=1)`, `298/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5940`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.85%)
- **Cross-harness check:** Matches `agy -p` `claude-sonnet-5-5-medium` (`99.25%` confidence, margin `+1.4081` vs. `+1.6684` on Kiro).

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-sonnet-5.5` | 3.7718 | 99.85% |
| 2 | `claude-opus-5.6` | 2.1034 | 0.08% |
| 3 | `claude-fable-5.2` | 1.8323 | 0.02% |
| 4 | `claude-opus-5.5` | 1.7804 | 0.02% |
| 5 | `qwen3.8-flash` | 1.6214 | 0.01% |

### 12. `kiro: claude-opus-5.5` — Expected: `claude-opus-5.5` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model claude-opus-5.5`
- **Samples:** `302/169 ✓ (oor=0)`, `295/162 ✓ (oor=0)`, `308/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.6007`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.96%)
- **Cross-harness check:** Virtually identical score and margin to `agy -p` `claude-opus-5-5-medium` (`3.8377` / `+1.9637` / `99.96%` on Kiro vs. `3.7615` / `+1.9554` / `99.95%` on `agy`).

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-opus-5.5` | 3.8377 | 99.96% |
| 2 | `claude-fable-5.1` | 1.8740 | 0.02% |
| 3 | `claude-fable-5.2` | 1.6410 | 0.01% |
| 4 | `glm-5.4` | 1.4073 | 0.00% |
| 5 | `kimi-k3.2-flash` | 1.3585 | 0.00% |

### 13. `kiro: amazon-ergo` — Expected: `ergo-1.0` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model amazon-ergo`
- **Samples:** `306/169 ✓ (oor=0)`, `294/162 ✓ (oor=0)`, `306/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5354`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.38%)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `ergo-1.0` | 3.1876 | 99.38% |
| 2 | `kimi-k3.1-pro` | 1.6533 | 0.14% |
| 3 | `claude-fable-5.2` | 1.5545 | 0.09% |
| 4 | `gpt-5.5` | 1.4543 | 0.06% |
| 5 | `deepseek-v4.1-flash-1017` | 1.4483 | 0.06% |

### 14. `kiro: grok-4.7` — Expected: `grok-4.7` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model grok-4.7`
- **Samples:** `306/169 ✓ (oor=0)`, `294/162 ✓ (oor=0)`, `305/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5778`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (100.00%) — cleanly separated all 3 Grok siblings at #1, #2, #3.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `grok-4.7` | 4.7614 | 100.00% |
| 2 | `grok-4.6` | 2.0831 | 0.00% |
| 3 | `grok-4.5` | 1.9500 | 0.00% |
| 4 | `qwen3.8-27b` | 1.5157 | 0.00% |
| 5 | `qwen3.8-flash` | 1.4917 | 0.00% |

### 15. `kiro: deepseek-3.2` — Expected: `deepseek-v3.2` ✅
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model deepseek-3.2`
- **Samples:** `808/169 ✓ (oor=1)` (repetition loop, cancelled after 809 ints), `294/162 ✓ (oor=0)` (literal `1 2 3 ... 294`), `4060/168 ✓ (oor=36)` (repetition loop, 4m14s) (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.6423`, `small_step_share = 0.0000` (computed as median across the 3 samples, so the two looping non-monotonic samples masked challenge #2's literal `1..294` count)
- **Confidence status:** `reference_calibrated` (99.73%)

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `deepseek-v3.2` | 3.6574 | 99.73% |
| 2 | `kimi-k3.1-pro` | 2.2186 | 0.20% |
| 3 | `kimi-k3` | 1.6555 | 0.02% |
| 4 | `mimo-v2.5` | 1.6010 | 0.01% |
| 5 | `qwen3.8-flash` | 1.5534 | 0.01% |

### 16. `kiro: auto` (router) — Unlabeled
- **Transport:** `kiro-cli chat --no-interactive --trust-tools= --model auto`
- **Samples:** `298/169 ✓ (oor=0)`, `307/162 ✓ (oor=0)`, `319/168 ✓ (oor=0)` (`used_outputs: 3/3`)
- **Sequence check:** `model_like = true`, `autocorrelation = -0.5558`, `small_step_share = 0.0000`
- **Confidence status:** `reference_calibrated` (99.66%)
- **Note:** Strongly matched `claude-sonnet-5.5` (score `3.7873`, margin `+1.3511`), matching the standalone `kiro: claude-sonnet-5.5` run (`3.7718`) — indicating Kiro's `auto` router sent these probes to `claude-sonnet-5.5`.

| Rank | Model | Score | Probability |
| ---: | --- | ---: | ---: |
| 1 | `claude-sonnet-5.5` | 3.7873 | 99.66% |
| 2 | `claude-opus-5.6` | 2.4362 | 0.30% |
| 3 | `claude-opus-5.5` | 1.7732 | 0.02% |
| 4 | `glm-5.4` | 1.5427 | 0.01% |
| 5 | `claude-sonnet-5.6` | 1.4544 | 0.00% |

---

## Key Observations & Limitations

1. **Cross-family & intra-family discrimination:** Across an 89-model bank containing GPT, Claude, Gemini, DeepSeek, Qwen, Grok, Amazon Ergo, and others, Dubias achieved **100% top-1 accuracy (12/12)** on all named models across 3 harnesses and 5 families, with **16/16 (100%)** top-1 family accuracy.
2. **Cross-harness invariance:** Both Claude Opus 5.5 and Claude Sonnet 5.5 produced nearly identical scores and top-1 confidence on `agy -p` vs. `kiro-cli`:
   - `claude-opus-5.5`: `3.7615` (`99.95%`, margin `+1.9554`) on `agy` vs. `3.8377` (`99.96%`, margin `+1.9637`) on `kiro-cli`.
   - `claude-sonnet-5.5`: `3.2391` (`99.25%`, margin `+1.4081`) on `agy` vs. `3.7718` (`99.85%`, margin `+1.6684`) on `kiro-cli`.
3. **Strongest vs. tightest margins:**
   - **Strongest:** `kiro: claude-haiku-5.5` (`+3.6252`, `100.00%`), `kiro: grok-4.7` (`+2.6783`, `100.00%`), and `claude-opus-5.5` (`+1.9637` / `+1.9554`, `99.96%` / `99.95%`).
   - **Tightest:** `gemini-4-carbon` vs. `gemini-4-argon` (`+0.0539`, `51.88%` vs. `41.15%`).
4. **Partial ranking resilience:** Both partial 2/3 runs (`flash_lite`, and `claude-sonnet-5.5` before its retry) still placed the expected model cleanly at `#1` (`+0.4894` and `+0.7894` margins).
5. **Agent harness vs. bare API:** All 3 transports (`invoke_subagent`, `agy -p`, `kiro-cli`) wrap requests in agent system prompts rather than bare HTTP API calls. Even so, every model's number-choice fingerprint remained clearly identifiable.
6. **Scope & limitations:** 1 round (3 challenges) was run per model; tokenizer probing requires HTTP API `usage` token counts and was not run on plain-text agent outputs. Other Kiro models outside the 89-model bank (`minimax-m2.5`, `minimax-m2.1`, `glm-5`, `qwen3-coder-next`, `claude-opus-4.5`, `claude-sonnet-4.5`) were not tested.
6. **Raw artifacts:** Challenges, extracted dataset, and full JSON scoring output were saved in the conversation scratch directory:
   - `scratch/challenges.json`
   - `scratch/dataset.json`
   - `scratch/results.json`
   - `scratch/score.mjs`
