import { getPortfolioDashboard } from "@/lib/services/portfolio";
import { mcpDisplay } from "@/lib/mcp/context";
import type { McpCurrency } from "@/lib/mcp/money";
import {
  HOLDINGS_DESCRIPTION,
  holdingsInputSchema,
  buildHoldings,
} from "@/lib/mcp/tools/holdings-map";

export { HOLDINGS_DESCRIPTION, holdingsInputSchema };

export async function getHoldings(input: {
  currency?: McpCurrency;
  asset_class?: "crypto" | "stock" | "stable" | "land" | "cash" | "all";
}) {
  const display = await mcpDisplay(input.currency ?? "USD");
  const dash = await getPortfolioDashboard();
  return buildHoldings({
    dash,
    currency: display.currency,
    fxToDisplay: display.fxToDisplay,
    asOf: display.asOf,
    assetClass: input.asset_class ?? "all",
  });
}
