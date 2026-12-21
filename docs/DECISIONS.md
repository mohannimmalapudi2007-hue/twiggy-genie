# Architecture & Product Decisions

## 1. Conflict Resolution: Dataset README vs Actual Data
- **Conflict**: `data/raw/twiggy_genie_v1/README.md` states `spice_level` is `1 to 5`, but `dishes.json` and `dishes.csv` contain `spice_level: 0`.
- **Decision**: Accept `spice_level` in `0..5` in Zod schemas, database check constraints, and search filters.

## 2. Pricing & Charges
- `total = sum(unit_price * quantity)`.
- GST, delivery fee, and packaging fee default to `0` ("No additional charges" in UI). The pricing service supports non-zero charges if configured, and includes them in budget checks.

## 3. Location & ETA
- A user with only a city gets that city's restaurant centroid as their delivery point (labeled "approximate city location" in UI).
- `travel_minutes = (haversine_km / 20) * 60` (20 km/h average speed).
- `eta_minutes = ceil(max(prep_minutes of items) + travel_minutes)`.
- Users are only served by restaurants in their city (`NOT_SERVICEABLE` otherwise). City matching is case-insensitive and normalizes `"Bangalore"` -> `"Bengaluru"`.

## 4. Opening Rules
- Orderable only if `is_open === true` AND current `Asia/Kolkata` time is within `open_hours` (including ranges crossing midnight such as `18:00-02:00`).
- Injectable `Clock` interface for deterministic tests and evals; production uses real system clock. `ENFORCE_OPEN_HOURS` defaults to `true`. `is_open=false` is always enforced.

## 5. Diet, Spice, and Allergens
- Allowed sets: `jain` -> `jain_friendly=true`; `veg` -> `veg_type='veg'`; `eggetarian` -> `veg_type in ('veg','egg')`; `nonveg` -> all.
- Conversational diet statements can only tighten the profile diet for the current cart, never loosen it.
- "Spicy" = `spice_level >= 4`; "mild" / "less spicy" = `spice_level <= 2` (or strictly lower than replaced dish on swap).
- Allergen aliases normalized: `milk`/`lactose`/`paneer` -> `dairy`; `wheat` -> `gluten`; `prawn`/`crab` -> `shellfish`; `nuts` -> `peanut` + `tree_nut`.
- `fish` is checked by dish name; unknown allergens fail closed.
- Empty allergen array means "no listed allergens; kitchen cross-contact data is not available" — never "allergen-free".

## 6. Budgets & High-Value Confirmation
- Request cap (`max_total`) is hard on `add_to_cart` and `preview_order`.
- Profile `default_budget` is soft: exceeding it sets `requires_acknowledgement: ["over_default_budget"]` and requires `acknowledge_over_budget: true` on `place_order`.
- Totals strictly `> 2000` require a two-step confirmation: `preview_order` sets `requires_high_value_confirmation: true`, first `place_order` returns `HIGH_VALUE_CONFIRMATION_REQUIRED` with a single-use `high_value_confirmation_id`, and second `place_order` with both IDs places the order.

## 7. Tech Stack
- TypeScript strict, Node 24 LTS, pnpm, Express, PostgreSQL + Drizzle ORM, MCP TypeScript SDK v2 (`@modelcontextprotocol/server`, `@modelcontextprotocol/node`, `@modelcontextprotocol/client`), Zod v4, Vercel AI SDK, React + Vite + Tailwind, Vitest, Playwright.
- Single Express server serving REST (`/api/*`), Streamable HTTP MCP (`/mcp`), SSE streams, order simulator worker, and built React frontend.
