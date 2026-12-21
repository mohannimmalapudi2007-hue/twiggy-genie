# Twiggy Genie — Progress Log

## Phase 0 — Discovery (DONE)
- [x] Unzip dataset to `data/raw/twiggy_genie_v1/`
- [x] Read dataset `README.md` and inspect `intents.json`, `restaurants.json`, `dishes.json`
- [x] Create `AGENTS.md` with non-negotiable invariants
- [x] Write and run `scripts/audit-data.ts` -> `docs/DATA_AUDIT.md`
- [x] Create `docs/REQUIREMENTS_MATRIX.md` and `docs/DECISIONS.md`
- [x] Initialize git repository and commit Phase 0

## Phase 1 — Walking Skeleton (DONE locally; live deploy pending DB & host)
- [x] Install core server dependencies (Express, Drizzle, pg, MCP SDK v2, pino, Vitest)
- [x] Create `src/app.ts`, `src/index.ts`, `GET /health`, and stub authenticated `/mcp`
- [x] Set up `.env.example` and `.github/workflows/ci.yml`
- [x] Verify real `@modelcontextprotocol/client` connection to `/mcp` in `tests/integration/skeleton.test.ts`

## Current Phase: Phase 2 & 3 — Domain Layer, Safety Core, DB Schema & Commerce API
- [ ] Pure domain modules (`src/domain/`: types, policy, pricing, eta, opening, sanitize, confirmation, order)
- [ ] Unit & adversarial tests for domain & policy
- [ ] Drizzle PostgreSQL schema & migrations (`src/db/`)
- [ ] Idempotent Zod-validated seed script (`scripts/seed.ts`)
- [ ] Auth, profile, token, eval-token, commerce REST API & order simulator
