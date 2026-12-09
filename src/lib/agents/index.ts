/**
 * Agent dispatcher — maps agent ids to implementations, normalizes results.
 * Server-only module (imports Prisma via ../db).
 */

import { AGENT_IDS } from "../agent-catalog";
import { runDemandForecast } from "./demand-forecast";
import { runPricingSuggest } from "./pricing-suggest";
import { runInventoryReorder } from "./inventory-reorder";
import { runReviewResponse } from "./review-response";
import { runTableOptimizer } from "./table-optimizer";

export interface AgentResult {
  summary: string;
  data: Record<string, unknown>;
}

export async function runAgent(agent: string): Promise<AgentResult> {
  switch (agent) {
    case "demand-forecast":
      return runDemandForecast();
    case "pricing-suggest":
      return runPricingSuggest();
    case "inventory-reorder":
      return runInventoryReorder();
    case "review-response":
      return runReviewResponse();
    case "table-optimizer":
      return runTableOptimizer();
    default:
      throw new Error(
        `Unknown agent "${agent}". Valid agents: ${AGENT_IDS.join(", ")}`,
      );
  }
}
