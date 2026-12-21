# Architecture — Twiggy Genie

## System Overview

```mermaid
flowchart LR
  Ext["External MCP Client (Cursor / Claude / Inspector)"] -->|Bearer Token| MCP["/mcp (Streamable HTTP, MCP SDK v2)"]
  Web["React + Vite + Tailwind UI"] -->|Cookie Session| REST["/api/* (REST + SSE)"]
  Web -->|/api/chat| Agent["Genie Orchestrator (Vercel AI SDK)"]
  Agent -->|Ephemeral Bearer Token| MCP
  MCP --> Services["Single Domain & Service Layer"]
  REST --> Services
  Services --> PG["PostgreSQL (Drizzle ORM)"]
  Sim["Order Simulator Worker"] -->|CAS Updates + SSE| PG
```

## Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--|| profiles : has
  users ||--o{ sessions : has
  users ||--o{ api_tokens : owns
  users ||--o| carts : owns
  users ||--o{ orders : places
  users ||--o{ conversations : has
  restaurants ||--o{ dishes : serves
  carts ||--o{ cart_items : contains
  carts ||--o{ confirmations : snapshots
  orders ||--o{ order_items : contains
  orders ||--o{ order_events : logs
  conversations ||--o{ messages : stores
```

## Confirmation Sequence (> ₹2,000 Two-Step Flow)

```mermaid
sequenceDiagram
  participant U as User / Client
  participant O as Genie / MCP
  participant D as Domain + PostgreSQL
  U->>O: preview_order
  O->>D: Validate policy, compute total, hash snapshot
  D-->>O: confirmation_id (TTL 10m, requires_high_value_confirmation=true)
  U->>O: Confirm (step 1)
  O->>D: place_order(confirmation_id)
  D-->>O: HIGH_VALUE_CONFIRMATION_REQUIRED + high_value_confirmation_id
  O->>U: Ask second confirmation stating ₹ total
  U->>O: Confirm (step 2)
  O->>D: place_order(confirmation_id, high_value_confirmation_id)
  D-->>O: Order PLACED (atomic TX, cart cleared, confirmation consumed)
```

## Honest Limits & Trade-Offs
- **Raw MCP vs Genie for > ₹2,000:** Over raw MCP, the server enforces two distinct `place_order` calls with two distinct single-use tokens, but cannot cryptographically prove a human read the second prompt in an external client. In Genie, the orchestrator enforces a separate user turn with explicit consent.
- **Restaurant-declared labels:** Allergen and Jain flags come directly from the dataset (`dishes.json`). Kitchen cross-contact data is unavailable, so every preview and cart response explicitly discloses this rather than claiming "allergen-free".
