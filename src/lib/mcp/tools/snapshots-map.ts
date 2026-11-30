import { z } from "zod";
import type { SnapshotByAsset, SnapshotByClass } from "@/lib/db/schema";
import { roundMoney, type McpCurrency } from "@/lib/mcp/money";
import { sanitizeNote } from "@/lib/mcp/sanitize";
import { mcpCurrencySchema } from "@/lib/mcp/schemas";

export const SNAPSHOT_DESCRIPTION = `Returns a frozen monthly snapshot (Settings → Snapshots). This is a point-in-time capture, not live NAV.

Semantics (do not infer otherwise):
- Pass year + month (1–12). Omit both for the latest snapshot.
- Values are stored in USD and converted to the requested display currency with today's FX — the snapshot itself is not re-marked to market.
- Notes are sanitized. If no snapshot exists for that month, the tool returns NOT_FOUND.`;

export const snapshotInputSchema = z.object({
  year: z.number().int().min(2020).max(2100).optional(),
  month: z.number().int().min(1).max(12).optional(),
  currency: mcpCurrencySchema,
});

export type SnapshotMcp = {
  as_of: string;
  snapshot_date: string;
  currency: McpCurrency;
  total_invested: number;
  total_market_value: number;
  monthly_contribution: number;
  land_paid: number;
  land_remaining: number;
  land_committed: number;
  by_class: Record<string, { invested: number; value: number }>;
  by_asset: Array<{
    ticker: string;
    class: string;
    quantity: number;
    invested: number;
    value: number;
  }>;
  notes: string | null;
};

export function yearMonthOf(snapshotDate: string): string {
  return snapshotDate.slice(0, 7);
}

export function requestedYearMonth(
  year?: number,
  month?: number,
): string | null {
  if (year == null && month == null) return null;
  if (year == null || month == null) {
    throw new Error("year and month must be passed together");
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function buildMonthlySnapshot(input: {
  asOf: string;
  currency: McpCurrency;
  fxToDisplay: number;
  snapshot: {
    snapshotDate: string;
    totalInvestedUsd: number;
    totalMarketValueUsd: number;
    monthlyContributionUsd: number;
    landPaidUsd: number;
    landRemainingUsd: number;
    landCommittedUsd: number;
    byClass: SnapshotByClass;
    byAsset: SnapshotByAsset;
    notes: string | null;
  };
}): SnapshotMcp {
  const fx = input.fxToDisplay;
  const toCur = (usd: number) => roundMoney(usd * fx);
  const byClass: SnapshotMcp["by_class"] = {};
  for (const [cls, row] of Object.entries(input.snapshot.byClass ?? {})) {
    byClass[cls] = {
      invested: toCur(row.invested),
      value: toCur(row.value),
    };
  }
  const byAsset = Object.values(input.snapshot.byAsset ?? {}).map((row) => ({
    ticker: row.ticker,
    class: row.class,
    quantity: row.quantity,
    invested: toCur(row.invested),
    value: toCur(row.value),
  }));

  return {
    as_of: input.asOf,
    snapshot_date: input.snapshot.snapshotDate,
    currency: input.currency,
    total_invested: toCur(input.snapshot.totalInvestedUsd),
    total_market_value: toCur(input.snapshot.totalMarketValueUsd),
    monthly_contribution: toCur(input.snapshot.monthlyContributionUsd),
    land_paid: toCur(input.snapshot.landPaidUsd),
    land_remaining: toCur(input.snapshot.landRemainingUsd),
    land_committed: toCur(input.snapshot.landCommittedUsd),
    by_class: byClass,
    by_asset: byAsset,
    notes: sanitizeNote(input.snapshot.notes),
  };
}
