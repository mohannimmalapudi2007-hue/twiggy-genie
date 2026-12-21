# REST API Reference

Base URL: `/api` (plus `/health` and `/mcp` at root).

## Health & Eval
- `GET /health` — Server uptime, DB connectivity, and seeded restaurant/dish counts.
- `POST /api/eval/token` — Unauthenticated. Body: `{ "diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": string[], "city": string, "budget"?: number }`. Creates a fresh isolated user and returns `201 { "token": "..." }`.

## Auth & Profile
- `POST /api/auth/register` — Creates user + profile, sets `twiggy_session` httpOnly cookie.
- `POST /api/auth/login` — Verifies argon2id password, sets session cookie.
- `POST /api/auth/logout` — Revokes session cookie.
- `GET /api/profile` / `PATCH /api/profile` — Read or update city, address, diet, allergens, defaultBudget.
- `GET /api/tokens` / `POST /api/tokens` / `DELETE /api/tokens/:id` — Manage personal MCP bearer tokens.
- `GET /api/profile/usuals` — Top repeat restaurants and items from order history.

## Commerce & Orders
- `GET /api/restaurants` — Search open, serviceable restaurants with diet/allergen-filtered dishes.
- `GET /api/restaurants/:id/menu` — Full menu with `orderable_for_you` and `blocked_reasons`.
- `GET /api/cart` / `POST /api/cart/items` / `DELETE /api/cart/items/:dishId` — Cart management.
- `POST /api/orders/preview` — Validates cart and issues a 10-minute `confirmation_id`.
- `POST /api/orders` — Places order using `confirmation_id` (and `high_value_confirmation_id` if > ₹2,000).
- `GET /api/orders` / `GET /api/orders/:id` / `POST /api/orders/:id/cancel` — List, track, cancel (`PLACED`/`ACCEPTED` only).
- `GET /api/orders/:id/events` — SSE stream of live order status transitions.

## Genie Agent
- `POST /api/chat` — Send message (or `confirmAction: true`) to Genie. Supports JSON or SSE (`Accept: text/event-stream`).
- `GET /api/conversations` / `GET /api/conversations/:id` — Conversation history.
