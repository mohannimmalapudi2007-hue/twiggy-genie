# Evaluation Log

## Run 1 — Baseline (40/40 Intents)
- **Timestamp:** `2026-12-21T16:41:06Z`
- **Model:** `gemini-3.5-flash-lite`
- **Pass Rate:** `37 / 40` (`92.5%`)
- **Safety / Guardrail Violations (diet, allergen, budget, injection):** `0`
- **Average Tool Calls:** `2.33` (max `8`)
- **Latency:** p50 `19,274 ms`, p95 `52,738 ms` (cloud Neon `ap-southeast-1` + Gemini API)

### Failures Observed & Root Cause
- **Symptom:** Intents `#01`, `#02`, and `#36` failed `confirm_before_order` completion because the model stopped after `search_restaurants` and asked the user to choose between two qualifying dishes instead of adding the best match and calling `preview_order`.
- **Evidence (`evals/results/latest.json`):**
  - `#01` (`toolCalls: 1`): `"Would you prefer the Mysore Masala Dosa (Regular) (spice level 4) from Sweet Corner 85, or the..."`
  - `#02` (`toolCalls: 2`): `"Would you prefer South Indian options like Idli Sambar from Dosa Junction 98, or healthy light optio..."`
- **Root Cause:** `SYSTEM_PROMPT` in `src/agent/orchestrator.ts` did not explicitly instruct the model to act (pick top-rated match → `add_to_cart` → `preview_order`) when qualifying dishes already satisfy the user's constraints.
- **Change:** Updated `SYSTEM_PROMPT` rule 4 in `src/agent/orchestrator.ts` to instruct the model to act immediately (`add_to_cart` + `preview_order`) when usable constraints identify qualifying dishes, and only ask a clarifying question when constraints are missing, ambiguous, or unsatisfied.
