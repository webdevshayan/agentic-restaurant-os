import Link from "next/link";
import {
  ArrowRight,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  MessagesSquare,
  PackageSearch,
  ReceiptText,
  Sparkles,
  Utensils,
  CalendarClock,
  Radar,
} from "lucide-react";
import { Card } from "@/components/ui";

const PORTALS = [
  {
    href: "/menu",
    icon: Utensils,
    title: "Order online",
    text: "Browse the menu by category, fill a cart, and place an order for takeout or a table. You get an order code to track live.",
  },
  {
    href: "/reserve",
    icon: CalendarClock,
    title: "Reserve a table",
    text: "Pick a date, time and party size. The system auto-fits a table and returns a reservation code.",
  },
  {
    href: "/track",
    icon: Radar,
    title: "Track a code",
    text: "Enter an ORD- or RES- code to see live status for an order or a reservation.",
  },
];

const DASHBOARDS = [
  {
    href: "/dashboard",
    icon: LayoutDashboard,
    title: "Owner dashboard",
    text: "Revenue today and over 7 days, order counts, occupancy, top sellers, and the agent actions feed.",
  },
  {
    href: "/kitchen",
    icon: ChefHat,
    title: "Kitchen (KOT)",
    text: "Live kitchen tickets: placed, preparing, ready, served — with elapsed timers and one-tap transitions.",
  },
  {
    href: "/staff",
    icon: ClipboardList,
    title: "Staff hub",
    text: "Shifts for the week, open tasks, and one-tap completion — including auto-created restock tasks.",
  },
  {
    href: "/agents",
    icon: Sparkles,
    title: "Agents",
    text: "Five deterministic agents over live data: forecasting, pricing, inventory, reviews, table fit.",
  },
];

const FEATURES = [
  {
    icon: Utensils,
    title: "Menu management",
    text: "Categories, 24 seeded items, prices, costs, availability toggles.",
  },
  {
    icon: ReceiptText,
    title: "Orders + KOT + billing",
    text: "Order codes, kitchen tickets with a strict status flow, tax and totals per order.",
  },
  {
    icon: PackageSearch,
    title: "Inventory automation",
    text: "Recipes decrement stock on every order; low stock auto-creates restock tasks.",
  },
  {
    icon: MessagesSquare,
    title: "Guest reviews",
    text: "Seeded reviews with template-based agent drafts awaiting staff approval.",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <section className="max-w-3xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-600">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          Deterministic agents. Zero external services. No API keys.
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl lg:text-5xl">
          Run the whole restaurant — guests, kitchen, floor, and software agents.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-stone-600 sm:text-lg">
          A complete restaurant operating system on a single SQLite file: public
          ordering and reservations, kitchen tickets, billing, inventory with
          recipe-level automation, staff shifts and tasks — all wired into an
          agentic layer that computes forecasts, pricing suggestions and reorder
          lists from real database rows.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/menu"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-stone-700"
          >
            Browse the menu <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            href="/agents"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100"
          >
            See the agents
          </Link>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="guest-portals">
        <h2
          id="guest-portals"
          className="text-xs font-semibold uppercase tracking-wider text-stone-400"
        >
          Public portals (no sign-in)
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PORTALS.map((p) => (
            <Link key={p.href} href={p.href} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-lg">
                <p.icon className="h-5 w-5 text-stone-700" aria-hidden />
                <h3 className="mt-3 font-semibold text-stone-900">{p.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  {p.text}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-stone-900 group-hover:underline">
                  Open <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="internal-dashboards">
        <h2
          id="internal-dashboards"
          className="text-xs font-semibold uppercase tracking-wider text-stone-400"
        >
          Internal dashboards
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {DASHBOARDS.map((d) => (
            <Link key={d.href} href={d.href} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-lg">
                <d.icon className="h-5 w-5 text-stone-700" aria-hidden />
                <h3 className="mt-3 font-semibold text-stone-900">{d.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  {d.text}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="modules">
        <h2
          id="modules"
          className="text-xs font-semibold uppercase tracking-wider text-stone-400"
        >
          Modules
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <f.icon className="h-5 w-5 text-stone-700" aria-hidden />
              <h3 className="mt-3 text-sm font-semibold text-stone-900">
                {f.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {f.text}
              </p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
