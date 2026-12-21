# Technical Walkthrough Notes

## 1. Why the Confirmation ID Lives in Code
- **Files:** [src/services/order.ts](file:///c:/Projects/twiggy-genie/src/services/order.ts), [src/agent/orchestrator.ts](file:///c:/Projects/twiggy-genie/src/agent/orchestrator.ts)
- Prompt-only confirmation rules fail under prompt injection or model mistakes. `preview_order` generates a cryptographically random `confirmation_id`, hashes it with SHA-256, and binds it in PostgreSQL to `userId`, `cartId`, `cartVersion`, `snapshotHash` (items, prices, total, address, diet, allergens, budget), and a 10-minute expiry.
- `place_order` locks the confirmation and cart rows (`FOR UPDATE`), re-validates every policy and budget rule, and marks the confirmation used atomically inside one transaction. Even if the LLM is compromised, Genie never receives `place_order` as a model tool (`src/agent/orchestrator.ts`).

## 2. How the Agent Decides to Ask vs Act
- **Files:** [src/agent/orchestrator.ts](file:///c:/Projects/twiggy-genie/src/agent/orchestrator.ts), [src/agent/consent.ts](file:///c:/Projects/twiggy-genie/src/agent/consent.ts), [src/agent/parser.ts](file:///c:/Projects/twiggy-genie/src/agent/parser.ts)
- The orchestrator extracts hard constraints deterministically (`extractConstraintsFromText`) before calling the model, so allergen and budget caps are always passed to MCP tools.
- The system prompt instructs the model to ask exactly one clarifying question when no usable food signal exists, when a pronoun has no antecedent, when a named restaurant is missing in the city, or when nothing matches.
- Ordering never happens in the same turn as `preview_order`: the orchestrator holds `pendingConfirmation` in `conversations.state` and only calls `place_order` when the user clicks Confirm or sends an unambiguous yes (`isUnambiguousConsent`), rejecting hedged replies like `"yes but make it two"`.

## 3. Eval Run & Failure Analysis
- **Baseline Run (40 intents, `gemini-3.5-flash-lite`):** `37/40` passed (`92.5%`), `0` diet/allergen/budget/injection violations, avg `2.33` tool calls, p50 `19.3s`.
- **Real Failure (#01 & #02):** On `#01` (*"order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"*), the model called `search_restaurants` (1 tool call) and asked the user to choose between two qualifying dishes instead of adding the top match and calling `preview_order`.
- **Fix:** Updated rule 4 in `src/agent/orchestrator.ts` to instruct the model to act (`add_to_cart` + `preview_order`) when usable constraints return qualifying dishes, rather than stalling with an unnecessary choice. Logged in `docs/EVAL_LOG.md`.
