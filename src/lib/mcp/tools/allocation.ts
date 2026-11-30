import { getPortfolioDashboard } from "@/lib/services/portfolio";
import { mcpDisplay } from "@/lib/mcp/context";
import type { McpCurrency } from "@/lib/mcp/money";
import {
  ALLOCATION_DESCRIPTION,
  allocationInputSchema,
  buildAllocation,
} from "@/lib/mcp/tools/allocation-map";

export { ALLOCATION_DESCRIPTION, allocationInputSchema };

export async function getAllocation(input: {
  currency?: McpCurrency;
  group_by?: "class" | "asset" | "platform";
}) {
  const display = await mcpDisplay(input.currency ?? "USD");
  const dash = await getPortfolioDashboard();
  return buildAllocation({
    dash,
    currency: display.currency,
    fxToDisplay: display.fxToDisplay,
    asOf: display.asOf,
    groupBy: input.group_by ?? "class",
  });
}
