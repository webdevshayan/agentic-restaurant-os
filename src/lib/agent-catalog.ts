/**
 * Agent catalog — pure data, safe to import from client components.
 * The actual agent implementations live in src/lib/agents/*.ts (server-only).
 */

export interface AgentDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  computes: string[];
}

export const AGENTS: AgentDef[] = [
  {
    id: "demand-forecast",
    name: "Demand Forecaster",
    tagline: "Weekday moving-average forecast for the next 7 days",
    description:
      "Replays the trailing 14 days of orders from the database, averages order count and revenue per weekday, and projects the next 7 days. Used to plan staffing and prep volume.",
    computes: [
      "Daily order counts + revenue for the last 14 days",
      "Per-weekday averages across the trailing window",
      "Expected orders + revenue for each of the next 7 days",
    ],
  },
  {
    id: "pricing-suggest",
    name: "Pricing Advisor",
    tagline: "Margin and popularity rules per menu item",
    description:
      "Combines per-item food-cost percentage with 14-day sales volume to flag price increases, feature-worthy stars, and underperformers to bundle or discount.",
    computes: [
      "Units sold and revenue per item (last 14 days)",
      "Food-cost % and margin % per item",
      "Raise / feature / bundle-or-discount / keep recommendation",
    ],
  },
  {
    id: "inventory-reorder",
    name: "Inventory Reorderer",
    tagline: "Par-level reorder quantities with lead-time buffer",
    description:
      "Scans stock levels against par levels and reorder points, then computes reorder quantities (par minus stock plus a lead-time consumption buffer) with estimated spend.",
    computes: [
      "Items at or below par / below reorder point",
      "Reorder qty = par - stock + (par / 7) x lead days",
      "Estimated reorder spend per ingredient",
    ],
  },
  {
    id: "review-response",
    name: "Review Responder",
    tagline: "Template-based response drafts for guest reviews",
    description:
      "Generates on-brand response drafts for unanswered reviews, keyed by rating and shaped by keywords in the guest comment. Drafts are returned for staff approval, never auto-posted.",
    computes: [
      "Draft response per unanswered review",
      "Keyword-driven service / kitchen follow-up lines",
      "Average rating of the reviewed set",
    ],
  },
  {
    id: "table-optimizer",
    name: "Table Optimizer",
    tagline: "Party-size vs table-fit for upcoming reservations",
    description:
      "Looks at confirmed reservations for the next 7 days and suggests the tightest single-table fit (or a two-table combination), plus flags time slots where the right table sizes are scarce.",
    computes: [
      "Best-fit table per upcoming reservation",
      "Combination suggestions when no single table fits",
      "Tight-slot warnings per day",
    ],
  },
];

export const AGENT_IDS = AGENTS.map((a) => a.id);

export function getAgentDef(id: string): AgentDef | undefined {
  return AGENTS.find((a) => a.id === id);
}
