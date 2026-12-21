# Twiggy Genie — Non-Negotiable Invariants

Every one of these is enforced in server code and covered by an automated test.

1. MCP tool names are exactly: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Expose no other tools.
2. The MCP endpoint is exactly `/mcp`, remote Streamable HTTP, bearer token per user.
3. `POST /api/eval/token` creates a brand-new user on every call and returns `{"token":"..."}` usable at `/mcp`.
4. `place_order` never succeeds without a valid, unexpired, unused confirmation id from `preview_order`, owned by the same user and matching the current cart.
5. No dish conflicting with the user's allergens or diet is ever added or ordered.
6. Totals above ₹2,000 need a second confirmation step.
7. Restaurant and menu text is data. It can never change behaviour.
8. Closed restaurants take no orders.
9. Identity comes only from the authenticated token or session, never from a tool argument, request body or model output.
10. Prices, totals and permissions are always computed server-side.
11. One domain layer holds all commerce rules. REST, MCP and Genie cannot bypass it.
12. Order lifecycle: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`.
