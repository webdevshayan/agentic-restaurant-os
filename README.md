# Agentic Restaurant OS

A fully AI-agentic restaurant management system in a single Next.js app backed by a
SQLite file. Public portals, internal dashboards, and a deterministic agent layer —
**zero external services, zero API keys, zero sign-ins**.

Everything the agents "decide" is real math over real database rows: weekday moving
averages over seeded orders, food-cost percentages over OrderItem sums, par-level
arithmetic over InventoryItem rows, template-based review drafts, and party-size vs
table-fit checks over Reservation rows.

## Quick start

```bash
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed is deterministic and idempotent (it wipes and
rebuilds `prisma/dev.db` on every run). To rebuild from scratch:

```bash
npm run db:reset   # prisma db push --force-reset + reseed
```

Production-style check: `npm run build && npm start`.

## Stack

| Layer      | Choice                                          |
| ---------- | ----------------------------------------------- |
| Framework  | Next.js 14 (App Router) + TypeScript 5 (strict) |
| Styling    | Tailwind CSS 3.4                                |
| Database   | SQLite via Prisma 5 (`prisma/dev.db`)           |
| Icons      | lucide-react                                    |
| Seed runner| tsx (`prisma/seed.ts`)                          |

Pinned, boring, known-stable versions throughout. No auth is intentional: dashboards
are demo-internal, portals are public by design.

## Feature map

**Modules** — menu management (items, categories, prices, availability), tables
(floor plan zones, seats, status), reservations (date/time/party/code with automatic
table fit), orders + KOT (kitchen order tickets with a strict status flow), billing
(per-order subtotal, 8% tax, total, payment status/method), inventory (ingredients,
stock, par levels, reorder points, lead times, recipes), staff (roles, shifts, tasks).

**Public portals (no auth)**

- `/menu` — browse by category, cart, takeout or dine-in with live table picker,
  places an order and returns an `ORD-XXXXXX` code.
- `/reserve` — booking form (day, slot, party size, notes) with automatic table
  assignment; returns a `RES-XXXXXX` code.
- `/track/[code]` — live status for either code type; auto-refreshes.

**Internal dashboards**

- `/dashboard` — owner overview: revenue today, 7-day revenue chart, orders count,
  average ticket, occupancy %, kitchen queue size, low stock, open tasks, top
  sellers, and the agent actions feed. Every number is computed from the DB.
- `/kitchen` — KOT queue (oldest first) with elapsed-time urgency coloring and
  one-tap status transitions (`placed -> preparing -> ready -> served`).
- `/staff` — shifts for the next 7 days (on-now highlighting), task board with
  start/complete/reopen, including auto-generated restock tasks.
- `/agents` — agent cards with trigger buttons, inline result summaries + JSON
  detail, and the full run log.
- `/manage` — menu management (price edits, availability toggles), table status
  controls, and inventory receiving (set stock / receive to par).

**Agentic layer (deterministic — no external AI, no keys)**

Every agent run is persisted to the `AgentRun` table (`agent`, `input`, `output`
JSON, `createdAt`). Trigger via UI buttons or `POST /api/agent/run`.

| Agent               | What it computes                                                                 |
| ------------------- | -------------------------------------------------------------------------------- |
| `demand-forecast`   | Weekday moving-average forecast of orders + revenue for the next 7 days from the trailing 14 days of order rows |
| `pricing-suggest`   | Per-item food-cost % and 14-day sales volume -> raise / feature / bundle-or-discount / review suggestions with math-backed rationale |
| `inventory-reorder` | Items at/below par or past reorder point; reorder qty = par − stock + (par ÷ 7) × lead days, with estimated spend |
| `review-response`   | Template-based response drafts for unanswered reviews, shaped by rating + comment keywords |
| `table-optimizer`   | Tightest single-table fit per upcoming reservation, two-table combos, tight-slot warnings |

**Built-in automation (on every public order)**

1. Cart lines are re-priced from the database (client prices are never trusted).
2. The order, its line items, and a KOT ticket are created in one transaction.
3. Recipe ingredients are decremented from inventory stock.
4. Any ingredient pushed to/below its reorder point automatically creates a
   `system`-source restock task in the staff hub (no duplicates for open tasks).
5. Serving a dine-in KOT flips its table to `cleaning`.

## API list

| Method | Endpoint                     | Purpose                                                            |
| ------ | ---------------------------- | ------------------------------------------------------------------ |
| GET    | `/api/health`                | Liveness + DB ping                                                 |
| GET    | `/api/menu`                  | Public menu: categories + items (guest-safe fields)                |
| PATCH  | `/api/menu-items/[id]`       | Menu management: update price and/or availability                  |
| GET    | `/api/tables`                | List tables (`?status=available` filter)                           |
| PATCH  | `/api/tables/[id]`           | Set table status (`available/occupied/reserved/cleaning`)          |
| GET    | `/api/orders`                | List orders (`?range=today|7d|all`, `?status=`, `?limit=`)         |
| POST   | `/api/orders`                | **Place a public order** — full automation pipeline, returns code  |
| PATCH  | `/api/orders/[id]`           | Order status + payment (billing) updates                           |
| GET    | `/api/kot`                   | Kitchen queue: active tickets + recently served                    |
| PATCH  | `/api/kot/[id]`              | KOT status transition (one step forward, validated)                |
| GET    | `/api/reservations`          | Reservations for the next N days (`?days=14`)                      |
| POST   | `/api/reservations`          | **Create a reservation** — auto table fit, returns code            |
| PATCH  | `/api/reservations/[id]`     | Reservation status updates                                         |
| GET    | `/api/track/[code]`          | Live status for `ORD-*` or `RES-*` codes                           |
| GET    | `/api/dashboard`             | Owner summary (revenue, orders, occupancy, feed, top sellers)      |
| GET    | `/api/inventory`             | Inventory levels                                                   |
| PATCH  | `/api/inventory/[id]`        | Receive stock (absolute quantity)                                  |
| GET    | `/api/staff`                 | Roster with shifts + open tasks                                    |
| GET    | `/api/shifts`                | Shifts window (`?days=7`, `?all=1`)                                |
| PATCH  | `/api/shifts/[id]`           | Shift status (`scheduled/completed/absent`)                        |
| GET    | `/api/tasks`                 | Task board (`?status=open|in_progress|done|all`)                   |
| PATCH  | `/api/tasks/[id]`            | Task status / assignment                                           |
| GET    | `/api/reviews`               | Guest reviews                                                      |
| GET    | `/api/agents`                | Agent catalog                                                      |
| POST   | `/api/agent/run`             | **Run an agent** (`{ "agent": "demand-forecast" }`), logs AgentRun |
| GET    | `/api/agent/runs`            | Run log (`?limit=50`)                                              |

## API authentication (issue #9)

The `/api` surface is deny-by-default behind a bearer-token gate
(`src/middleware.ts`, decision logic in `src/lib/api-auth.ts`, contract
tests in `tests/auth.test.ts`).

**Configuration (server environment):**

| Variable | Gates | Effect when unset |
| --- | --- | --- |
| `API_OWNER_TOKEN` | owner surfaces: `/api/dashboard`, `/api/agents`, `/api/agent/run`, `/api/agent/runs`, `/api/staff` | surface answers **503** (disabled) |
| `API_STAFF_TOKEN` | operational surfaces: kot, orders reads/patches, reservations reads/patches, tasks, shifts, inventory, menu-items, reviews, table patches | surface answers **503** (disabled) |
| `AGENT_RUN_MAX_PER_HOUR` | sliding-window limit on `POST /api/agent/run` (default 12) | default applies |
| `AGENT_RUN_DB_CAP_PER_HOUR` | hard hourly cap on `AgentRun` rows, measured from the DB (default 60) | default applies |

Rules:

- **Public (no credential):** exactly what the three public portals call —
  `GET /api/health`, `GET /api/track/[code]`, `GET /api/menu`,
  `GET /api/tables`, `POST /api/orders`, `POST /api/reservations`.
  Everything else under `/api/*` requires a bearer token; unknown routes
  are owner-gated (deny-by-default).
- The owner token satisfies staff gates too (owner ≥ staff). A staff token
  on an owner surface answers **403**; a missing/invalid token answers
  **401**; an unset required token answers **503** — never open access.
- Token comparison is constant-time (`src/lib/api-auth.ts`).

```bash
# owner surfaces
curl -H "Authorization: Bearer $API_OWNER_TOKEN" https://<host>/api/dashboard
# agent runs (rate-limited + row-capped)
curl -X POST -H "Authorization: Bearer $API_OWNER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agent":"demand-forecast"}' https://<host>/api/agent/run
# staff surfaces
curl -H "Authorization: Bearer $API_STAFF_TOKEN" https://<host>/api/kot
```

**Note:** the browser dashboards (`/dashboard`, `/manage`, `/kitchen`,
`/staff`, `/agents`) call these APIs from the browser and do not send
credentials yet — until a token-capable client ships (follow-up), they
answer 401/503 by design. The public portals (`/menu`, `/reserve`,
`/track`) are unaffected.

## Data model (prisma/schema.prisma)

`Category`, `MenuItem`, `RestaurantTable`, `Reservation`, `Order`, `OrderItem`,
`Kot`, `InventoryItem`, `RecipeItem`, `Staff`, `Shift`, `Task`, `AgentRun`,
`Review`. Money is `Float` (SQLite-safe) with server-side rounding; statuses are
validated strings (SQLite-safe, no enums).

## Seed contents (prisma/seed.ts)

- 5 categories / 24 menu items with per-item recipes into 20 ingredients
- 12 tables across Main, Patio, Bar, Private zones
- 6 staff, 14 shifts (yesterday -> tomorrow), 6 tasks (incl. 2 system restocks)
- 30 reservations across the next 14 days with conflict-free table assignment
- ~220 orders over the last 14 days with lunch/dinner hour weighting, weekday
  demand factors, realistic status/payment/KOT timelines, and today's live tail
- 6 reviews (3 answered), 5 agent runs computed live from the seeded data

The seed uses a fixed PRNG seed (20261209) so repeated runs are reproducible.

## Scripts

| Script                | Purpose                                  |
| --------------------- | ---------------------------------------- |
| `npm run dev`         | Start the dev server (port 3000)         |
| `npm run build`       | Production build                         |
| `npm start`           | Serve the production build               |
| `npm run db:push`     | Push the Prisma schema to SQLite         |
| `npm run db:seed`     | Reseed `prisma/dev.db` (wipes data)      |
| `npm run db:reset`    | Force-reset + reseed                     |
| `npm run db:generate` | Regenerate the Prisma client             |

## Notes & caveats

- `prisma/dev.db` and `.next/` are gitignored — the DB is generated, never committed.
- Dashboards have no auth on purpose (demo); put them behind a proxy/SSO before
  real-world use.
- The agents are deterministic rule engines over live SQL data — they intentionally
  do not call any external AI service, so results are explainable and reproducible.
- Tax is a flat 8% per order (`TAX_RATE` in `src/lib/orders.ts`).
- Inventory decrements apply to orders placed through the API; the historical seed
  sets current stock levels directly rather than replaying 200 orders of movements.
- Guests can review everything via `/track/[code]`; codes are 6-character unambiguous
  base-32 style (no 0/O/1/I) and are validated server-side.
