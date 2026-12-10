import { z } from "zod";
import type { DashboardKpis, HoldingRow } from "@/lib/services/portfolio";
import { roundMoney, roundPct, type McpCurrency } from "@/lib/mcp/money";
import { mcpCurrencySchema } from "@/lib/mcp/schemas";

export const HOLDINGS_DESCRIPTION = `Returns each holding with quantity, average cost, current price, value and performance.

Semantics (do not infer otherwise):
- Default currency is USD.
- asset_class default all. Land rows are equity (mark-to-market minus unpaid remainder), not the remaining contract in Bs — use get_lot_status for cuotas, mora, and balloon. invested is salary-USD actually spent on principal (payment FX). While the mark is frozen at 88 USD/m², unrealized_pnl is the FX gain vs contract 12 Bs/USD (parallel > 12 is positive). Mora is extra Bs, not in that P/L.
- avg_cost = invested / quantity in the requested currency.
- Stables (USDC/USDT) quantity comes from the Binance wallet snapshot, matching Home.
- pct_of_portfolio is of gross market value (before Binance debt).
- Personal loans never appear here.`;

export const holdingsInputSchema = z.object({
  currency: mcpCurrencySchema,
  asset_class: z
    .enum(["crypto", "stock", "stable", "land", "cash", "all"])
    .optional()
    .describe("Default all."),
});

export type HoldingMcpRow = {
  ticker: string;
  name: string;
  class: string;
  quantity: number;
  avg_cost: number;
  current_price: number | null;
  invested: number;
  market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  pct_of_portfolio: number;
  custody: string | null;
  last_price_update: string | null;
};

export type HoldingsResult = {
  as_of: string;
  currency: McpCurrency;
  asset_class: string;
  holdings: HoldingMcpRow[];
};

export function buildHoldings(input: {
  dash: Pick<DashboardKpis, "grossMarketValueUsd" | "holdings">;
  currency: McpCurrency;
  fxToDisplay: number;
  asOf: string;
  assetClass: "crypto" | "stock" | "stable" | "land" | "cash" | "all";
}): HoldingsResult {
  const fx = input.fxToDisplay;
  const gross = input.dash.grossMarketValueUsd;
  const rows = input.dash.holdings.filter((h) =>
    input.assetClass === "all" ? true : h.class === input.assetClass,
  );

  return {
    as_of: input.asOf,
    currency: input.currency,
    asset_class: input.assetClass,
    holdings: rows.map((h) => mapHolding(h, fx, gross)),
  };
}

function mapHolding(
  h: HoldingRow,
  fx: number,
  gross: number,
): HoldingMcpRow {
  const invested = roundMoney(h.investedUsd * fx);
  const qty = h.displayQuantity || h.quantity;
  return {
    ticker: h.ticker,
    name: h.name,
    class: h.class,
    quantity: qty,
    avg_cost: qty !== 0 ? roundMoney(invested / qty) : 0,
    current_price:
      h.priceUsd == null ? null : roundMoney(h.priceUsd * fx),
    invested,
    market_value: roundMoney(h.marketValueUsd * fx),
    unrealized_pnl: roundMoney(h.pnlUsd * fx),
    unrealized_pnl_pct: roundPct(h.pnlPct),
    pct_of_portfolio: gross > 0 ? roundPct((h.marketValueUsd / gross) * 100) : 0,
    custody: h.custodyLabel,
    last_price_update: h.priceDate,
  };
}
