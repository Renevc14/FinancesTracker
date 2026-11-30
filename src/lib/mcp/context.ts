import { db } from "@/lib/db";
import { getDisplayFx } from "@/lib/services/portfolio";
import { isoNowInTimeZone, roundMoney, type McpCurrency } from "@/lib/mcp/money";

export async function mcpDisplay(currency: McpCurrency = "USD"): Promise<{
  currency: McpCurrency;
  fxToDisplay: number;
  asOf: string;
  toCur: (usd: number) => number;
}> {
  const fxToDisplay = currency === "USD" ? 1 : await getDisplayFx(currency);
  const config = await db.query.userConfig.findFirst();
  const asOf = isoNowInTimeZone(config?.timezone ?? "America/La_Paz");
  return {
    currency,
    fxToDisplay,
    asOf,
    toCur: (usd: number) => roundMoney(usd * fxToDisplay),
  };
}
