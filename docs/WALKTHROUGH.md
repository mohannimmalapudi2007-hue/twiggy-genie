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
- To be populated after running `pnpm eval` against a live PostgreSQL database.
