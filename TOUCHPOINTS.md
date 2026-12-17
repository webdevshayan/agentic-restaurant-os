# agentic-restaurant-os touchpoint map

Standing-law 8 file (feature -> exact files that must change). Read before
touching anything; update with every merged feature.

| Feature area | Files that must change |
| --- | --- |
| Data model / migration | `prisma/schema.prisma` + `prisma/seed.ts` (fixture rows) + `src/lib/db.ts` (client) |
| Reservations flow | `src/lib/reservations.ts` (overlap guard rides PR #4) + `src/app/api/reservations/*` + `src/app/reserve/*` (public portal) |
| Orders + KOT transitions | `src/lib/orders.ts` + `src/lib/ids.ts` (code generation, CSPRNG suffix per issue #3, tx-client aware per PR #4) + `src/app/api/orders/*` + `src/app/api/kot/*` + `src/app/kitchen/*` (KOT board) |
| Agent layer (forecast/pricing/inventory/review/tables) | `src/lib/agents/*` + `src/lib/agent-catalog.ts` + `src/app/api/agent/*` + `src/app/api/agents/*` + `src/app/agents/*` (dashboard) |
| API surface auth gate (rides PR #11 until merged) | the shared gate helper introduced by PR #11 + every `src/app/api/**` route it wraps + owner-dashboard pages in `src/app/dashboard/` |
| Menu browsing + management | `src/app/api/menu/*` + `src/app/api/menu-items/*` + `src/app/menu/*` (public) + `src/app/manage/*` (owner) |
| Inventory / staff / tables / tasks / shifts | matching `src/lib/*.ts` domain helpers + `src/app/api/<domain>/*` + the `src/app/dashboard/`, `src/app/staff/` pages that render them |
| Reviews + track portal | `src/app/api/reviews/*` + `src/app/api/track/*` + `src/app/track/*` |
| Shared API client + status mapping | `src/lib/api.ts` + `src/lib/status.ts` + `src/lib/format.ts` |
| Public write rate limits (issue #3) | `src/lib/rate-limit.ts` (limiter primitives) + `src/app/api/orders/route.ts` + `src/app/api/reservations/route.ts` (independent per-route buckets, env-tunable) |
| AI brief layer (BYOK) | `src/lib/ai.ts` (gateway helpers, free-only stance) + `src/app/api/ai/assist/route.ts` + `src/app/api/ai/models/route.ts` (owner-gate re-check per issue #3: credential layer answers before BYOK/catalog) |
| Concurrency / write serialisation | `src/lib/reservations.ts` (tx + process mutex per PR #4) + `src/lib/db.ts` + every caller that inserts rows |
| Styling / layout shell | `src/app/layout.tsx` + `src/app/globals.css` + `tailwind.config.ts` + `src/components/*` |

Never modify: `.github/workflows`, CODEOWNERS, `.env`, Dockerfiles,
dependency declarations or lockfiles (builder law). Dependency bumps are
their own security-lane PRs (see PR #10), never side effects of feature work.
