import { z } from "zod";
import type { DashboardKpis } from "@/lib/services/portfolio";
import {
  addDaysIso,
  roundMoney,
  roundPct,
  type McpCurrency,
} from "@/lib/mcp/money";

function convertFromUsd(amountUsd: number, fxToDisplay: number): number {
  return amountUsd * fxToDisplay;
}

export const PORTFOLIO_SUMMARY_DESCRIPTION = `Returns the overall portfolio state: net worth, invested, gain/loss, cost vs value. Use this as the first query when the user asks about their general financial situation.

Semantics (do not infer otherwise):
- Default currency is USD, the same as the Folio dashboard. Pass currency=BOB or EUR explicitly if needed.
- net_worth = market value minus Binance crypto-loan debts (margin if present). Does not include loans granted to people — call get_loans separately. Personal loans stay off-balance and are never in net_worth.
- total_market_value is gross (before Binance debt). net_worth is after that debt.
- cash_available = bank cash balances + stablecoins (USDC/USDT wallets), matching Home.
- Numbers come from getPortfolioDashboard(); they match what the owner sees on Home, they are not a second ledger.`;

export const portfolioSummaryInputSchema = z.object({
  currency: z
    .enum(["USD", "BOB", "EUR"])
    .optional()
    .describe("Display currency. Default USD, same as the dashboard."),
});

export type PortfolioSummaryInput = z.infer<typeof portfolioSummaryInputSchema>;

export type NetWorthChange30d = {
  absolute: number;
  pct: number;
  compared_to: string;
};

export type PortfolioSummary = {
  as_of: string;
  currency: McpCurrency;
  fx_rates_used: {
    USD_BOB: number | null;
    EUR_BOB: number | null;
    USD_EUR: number | null;
  };
  net_worth: number;
  total_invested: number;
  total_market_value: number;
  binance_debt: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  net_worth_change_30d: NetWorthChange30d | null;
  cash_available: number;
};

export function changeVsSnapshot(input: {
  currentUsd: number;
  snapshots: Array<{ snapshotDate: string; totalMarketValueUsd: number }>;
  asOfDate: string;
}): { absoluteUsd: number; pct: number; comparedTo: string } | null {
  const target = addDaysIso(input.asOfDate, -30);
  const prior = input.snapshots
    .filter((row) => row.snapshotDate <= target)
    .sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate))[0];
  if (!prior) return null;
  const absoluteUsd = input.currentUsd - prior.totalMarketValueUsd;
  const pct =
    prior.totalMarketValueUsd !== 0
      ? (absoluteUsd / prior.totalMarketValueUsd) * 100
      : 0;
  return {
    absoluteUsd,
    pct,
    comparedTo: prior.snapshotDate,
  };
}

export function buildPortfolioSummary(input: {
  dash: Pick<
    DashboardKpis,
    | "totalMarketValueUsd"
    | "totalInvestedUsd"
    | "grossMarketValueUsd"
    | "debtUsd"
    | "pnlUsd"
    | "pnlPct"
    | "holdings"
  >;
  currency: McpCurrency;
  fxToDisplay: number;
  fxRates: PortfolioSummary["fx_rates_used"];
  asOf: string;
  change30dUsd: { absoluteUsd: number; pct: number; comparedTo: string } | null;
}): PortfolioSummary {
  const fx = input.fxToDisplay;
  const toCur = (usd: number) => roundMoney(convertFromUsd(usd, fx));
  const cashUsd = input.dash.holdings
    .filter((h) => h.class === "cash" || h.class === "stable")
    .reduce((sum, h) => sum + h.marketValueUsd, 0);

  return {
    as_of: input.asOf,
    currency: input.currency,
    fx_rates_used: input.fxRates,
    net_worth: toCur(input.dash.totalMarketValueUsd),
    total_invested: toCur(input.dash.totalInvestedUsd),
    total_market_value: toCur(input.dash.grossMarketValueUsd),
    binance_debt: toCur(input.dash.debtUsd),
    unrealized_pnl: toCur(input.dash.pnlUsd),
    unrealized_pnl_pct: roundPct(input.dash.pnlPct),
    net_worth_change_30d: input.change30dUsd
      ? {
          absolute: toCur(input.change30dUsd.absoluteUsd),
          pct: roundPct(input.change30dUsd.pct),
          compared_to: input.change30dUsd.comparedTo,
        }
      : null,
    cash_available: toCur(cashUsd),
  };
}
