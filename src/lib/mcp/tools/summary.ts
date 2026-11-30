import {
  getDisplayFx,
  getPortfolioDashboard,
} from "@/lib/services/portfolio";
import { getLatestFxRate } from "@/lib/services/fx";
import { listSnapshots } from "@/lib/services/snapshot";
import { db } from "@/lib/db";
import { isoNowInTimeZone, type McpCurrency } from "@/lib/mcp/money";
import { localISODate } from "@/lib/utils";
import {
  buildPortfolioSummary,
  changeVsSnapshot,
  type PortfolioSummary,
} from "@/lib/mcp/tools/summary-map";

export {
  PORTFOLIO_SUMMARY_DESCRIPTION,
  portfolioSummaryInputSchema,
  buildPortfolioSummary,
  changeVsSnapshot,
} from "@/lib/mcp/tools/summary-map";
export type {
  PortfolioSummary,
  PortfolioSummaryInput,
} from "@/lib/mcp/tools/summary-map";

export async function getPortfolioSummary(
  currency: McpCurrency = "USD",
): Promise<PortfolioSummary> {
  const dash = await getPortfolioDashboard();
  const fxToDisplay = currency === "USD" ? 1 : await getDisplayFx(currency);
  const [usdBob, usdEur, eurBob] = await Promise.all([
    getLatestFxRate("USD", "BOB"),
    getLatestFxRate("USD", "EUR"),
    getLatestFxRate("EUR", "BOB"),
  ]);
  const snapshots = await listSnapshots();
  const config = await db.query.userConfig.findFirst();
  const timeZone = config?.timezone ?? "America/La_Paz";
  const change = changeVsSnapshot({
    currentUsd: dash.totalMarketValueUsd,
    snapshots,
    asOfDate: localISODate(),
  });

  return buildPortfolioSummary({
    dash,
    currency,
    fxToDisplay,
    fxRates: {
      USD_BOB: usdBob,
      USD_EUR: usdEur,
      EUR_BOB:
        eurBob ??
        (usdBob != null && usdEur != null && usdEur !== 0
          ? usdBob / usdEur
          : null),
    },
    asOf: isoNowInTimeZone(timeZone),
    change30dUsd: change,
  });
}
