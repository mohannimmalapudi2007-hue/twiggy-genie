# Twiggy Genie — Progress Log

## Phase 0 — Discovery (DONE)
- [x] Unzip dataset to `data/raw/twiggy_genie_v1/`
- [x] Read dataset `README.md` and inspect `intents.json`, `restaurants.json`, `dishes.json`
- [x] Create `AGENTS.md` with non-negotiable invariants
- [x] Write and run `scripts/audit-data.ts` -> `docs/DATA_AUDIT.md`
- [x] Create `docs/REQUIREMENTS_MATRIX.md` and `docs/DECISIONS.md`
- [x] Initialize git repository and commit Phase 0

## Current Phase: Phase 1 — Walking Skeleton
- [ ] Install core server dependencies (Express, Drizzle, pg, MCP SDK v2, pino)
- [ ] Create `src/index.ts`, `GET /health`, and stub authenticated `/mcp`
- [ ] Set up `.env.example` and GitHub Actions CI
- [ ] Deploy walking skeleton and verify live `/mcp` connection
