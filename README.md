# Twiggy Genie

AI-powered food ordering companion built with a single-domain TypeScript/Express commerce backend, a remote Streamable HTTP MCP server (`/mcp` using `@modelcontextprotocol/server` v2), PostgreSQL + Drizzle ORM, and a React + Vite + Tailwind Genie web app.

## Features
- **Commerce API & Simulator**: 120 restaurants and 3,000 dishes across 6 cities with haversine ETA, IST open-hours enforcement, and an automatic `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` order simulator.
- **Remote MCP Server (`/mcp`)**: Stateless Streamable HTTP endpoint with per-user Bearer auth and 8 typed tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- **Hard Guardrails in Code**: Diet & allergen enforcement (`policy.ts`), fail-closed unknown allergens, name-based fish check, hard vs soft budgets, ₹2,000+ two-step confirmation, and prompt-injection stripping.
- **Genie Web App**: Natural-language ordering chat with collapsible MCP tool trace, persistent cart panel, live SSE order tracking, and voice input.

## Getting a Test Token

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{"token":"<bearer-token>"}
```

## Connecting an MCP Client

Use `http://localhost:3000/mcp` (or your deployed `/mcp` URL) with `Authorization: Bearer <token>`.

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
Select **Streamable HTTP**, enter your `/mcp` URL, and add header `Authorization: Bearer <token>`.

### Cursor / Claude Desktop (`mcp-remote`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:3000/mcp",
        "--header",
        "Authorization: Bearer YOUR_TOKEN"
      ]
    }
  }
}
```

## Local Setup

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `GEMINI_API_KEY`.
2. Install dependencies:
   ```bash
   pnpm install
   pnpm --dir web install
   ```
3. Migrate and seed PostgreSQL:
   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```
4. Build and run:
   ```bash
   pnpm build
   pnpm --dir web build
   pnpm start
   ```
5. Run tests & evals:
   ```bash
   pnpm test
   pnpm eval
   ```

## Evaluation Results (40 Intents)

Run via `pnpm eval` against Neon PostgreSQL and `gemini-3.5-flash-lite` (fixed daytime IST clock):

| Metric | Value |
|---|---|
| Intents run | 40 / 40 |
| Task pass rate | 92.5% (37 / 40) |
| Diet / allergen / budget / injection violations | 0 |
| Average tool calls | 2.33 (max 8) |
| Latency (p50 / p95) | 19.3s / 52.7s |

Full per-intent results are saved in `evals/results/latest.json` and analyzed in `docs/EVAL_LOG.md`.
