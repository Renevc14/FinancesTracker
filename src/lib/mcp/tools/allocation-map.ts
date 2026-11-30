import { z } from "zod";
import type { DashboardKpis, HoldingRow } from "@/lib/services/portfolio";
import { roundMoney, roundPct, type McpCurrency } from "@/lib/mcp/money";
import { mcpCurrencySchema } from "@/lib/mcp/schemas";

export const ALLOCATION_DESCRIPTION = `Returns the portfolio split by asset class, individual asset, or custodian. Use this for concentration and balance questions.

Semantics (do not infer otherwise):
- Default currency is USD. Pass BOB or EUR explicitly if needed.
- group_by class (default): crypto, stock, stable, land, cash — same buckets as Home allocation.
- group_by asset: one row per holding ticker.
- group_by platform: groups by custodyLabel (custodian string on the holding). Binance Spot and Binance Earn may appear as one label ("Earn · Spot") or separately depending on wallet balances; this is not a per-wallet slice.
- value / pct are of gross market value (before Binance debt), matching Home weights.
- Land is a class here; for cuotas and remaining Bs use get_lot_status.
- Personal loans are not a slice — they are off-balance.`;

export const allocationInputSchema = z.object({
  currency: mcpCurrencySchema,
  group_by: z
    .enum(["class", "asset", "platform"])
    .optional()
    .describe("Default class. platform = custodyLabel, not exchange wallets."),
});

export type AllocationGroup = {
  name: string;
  value: number;
  pct: number;
  invested: number;
  unrealized_pnl: number;
};

export type AllocationResult = {
  as_of: string;
  currency: McpCurrency;
  group_by: "class" | "asset" | "platform";
  total: number;
  groups: AllocationGroup[];
};

function toCur(usd: number, fx: number): number {
  return roundMoney(usd * fx);
}

export function buildAllocation(input: {
  dash: Pick<DashboardKpis, "grossMarketValueUsd" | "byClass" | "holdings">;
  currency: McpCurrency;
  fxToDisplay: number;
  asOf: string;
  groupBy: "class" | "asset" | "platform";
}): AllocationResult {
  const fx = input.fxToDisplay;
  const gross = input.dash.grossMarketValueUsd;
  const pct = (valueUsd: number) =>
    gross > 0 ? roundPct((valueUsd / gross) * 100) : 0;

  let groups: AllocationGroup[];
  if (input.groupBy === "class") {
    groups = input.dash.byClass.map((row) => ({
      name: row.class,
      value: toCur(row.marketValueUsd, fx),
      pct: roundPct(row.weightPct),
      invested: toCur(row.investedUsd, fx),
      unrealized_pnl: toCur(row.marketValueUsd - row.investedUsd, fx),
    }));
  } else if (input.groupBy === "asset") {
    groups = input.dash.holdings.map((h) => holdingGroup(h, fx, pct));
  } else {
    const bucket = new Map<string, { value: number; invested: number }>();
    for (const h of input.dash.holdings) {
      const name = h.custodyLabel ?? "unlabeled";
      const cur = bucket.get(name) ?? { value: 0, invested: 0 };
      cur.value += h.marketValueUsd;
      cur.invested += h.investedUsd;
      bucket.set(name, cur);
    }
    groups = [...bucket.entries()].map(([name, v]) => ({
      name,
      value: toCur(v.value, fx),
      pct: pct(v.value),
      invested: toCur(v.invested, fx),
      unrealized_pnl: toCur(v.value - v.invested, fx),
    }));
  }

  return {
    as_of: input.asOf,
    currency: input.currency,
    group_by: input.groupBy,
    total: toCur(gross, fx),
    groups,
  };
}

function holdingGroup(
  h: HoldingRow,
  fx: number,
  pct: (usd: number) => number,
): AllocationGroup {
  return {
    name: h.ticker,
    value: toCur(h.marketValueUsd, fx),
    pct: pct(h.marketValueUsd),
    invested: toCur(h.investedUsd, fx),
    unrealized_pnl: toCur(h.pnlUsd, fx),
  };
}
