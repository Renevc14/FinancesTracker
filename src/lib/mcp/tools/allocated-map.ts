import { z } from "zod";
import { roundMoney, roundPct } from "@/lib/mcp/money";
import type { AllocatedSummary } from "@/lib/services/allocated";

export const ALLOCATED_DESCRIPTION = `Returns where salary cash went: markets, lots, debt paid, education, other, lot late fees. Same buckets as Home → Allocated.

Semantics (do not infer otherwise):
- Debt paid is not a loss — NAV already nets Binance debt. A paydown is a use of cash, not consumption.
- Education and other are spent on purpose. They are NOT savings.
- Lot late fees (mora) are extra Bs cash-out; they do not reduce remaining principal.
- Markets = buy transactions. Lots = land payments that reduce principal.
- Past Binance repayments from before this feature are not reconstructed; only drops seen on later syncs plus manual uses.
- Default window is this calendar month vs all-time.`;

export const allocatedInputSchema = z.object({});

export type AllocatedBucketsMcp = {
  markets_usd: number;
  lots_usd: number;
  debt_usd: number;
  education_usd: number;
  other_usd: number;
  late_fees_usd: number;
};

export type AllocatedPeriodMcp = {
  year_month: string;
  salary_usd: number;
  used_usd: number;
  on_books_usd: number;
  used_pct: number;
  buckets: AllocatedBucketsMcp;
};

export type AllocatedResult = {
  as_of: string;
  this_month: AllocatedPeriodMcp;
  all_time: AllocatedPeriodMcp;
};

function mapBuckets(b: AllocatedSummary["thisMonth"]["buckets"]): AllocatedBucketsMcp {
  return {
    markets_usd: roundMoney(b.marketsUsd),
    lots_usd: roundMoney(b.lotsUsd),
    debt_usd: roundMoney(b.debtUsd),
    education_usd: roundMoney(b.educationUsd),
    other_usd: roundMoney(b.otherUsd),
    late_fees_usd: roundMoney(b.lateFeesUsd),
  };
}

function mapPeriod(row: AllocatedSummary["thisMonth"]): AllocatedPeriodMcp {
  return {
    year_month: row.yearMonth,
    salary_usd: roundMoney(row.salaryUsd),
    used_usd: roundMoney(row.usedUsd),
    on_books_usd: roundMoney(row.onBooksUsd),
    used_pct: roundPct(row.usedPct),
    buckets: mapBuckets(row.buckets),
  };
}

export function buildAllocated(input: {
  asOf: string;
  summary: AllocatedSummary;
}): AllocatedResult {
  return {
    as_of: input.asOf,
    this_month: mapPeriod(input.summary.thisMonth),
    all_time: mapPeriod(input.summary.allTime),
  };
}
