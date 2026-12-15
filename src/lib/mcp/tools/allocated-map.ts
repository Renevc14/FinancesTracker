import { z } from "zod";
import { roundMoney } from "@/lib/mcp/money";
import type { AllocatedSummary } from "@/lib/services/allocated";

export const ALLOCATED_DESCRIPTION = `Returns where salary cash went: building (markets, lots, debt), lent (personal loans outbound), and spending (explicit uses + late fees + unassigned salary remainder). Same as Home → Where cash went.

Unassigned salary = max(0, salary − building − lent − explicit spending); it is folded into spending_usd (not a DB row). Saved vs salary is unchanged and does not include lent or spending.

Use for: "where did my salary go", allocated, building vs lent vs spending.
Do not use for: current NAV mix (get_allocation), savings rate (get_savings), activity feed.`;

export const allocatedInputSchema = z.object({});

export type AllocatedBucketsMcp = {
  markets_usd: number;
  lots_usd: number;
  debt_usd: number;
  lent_usd: number;
  spending_usd: number;
};

export type AllocatedPeriodMcp = {
  year_month: string;
  salary_usd: number;
  used_usd: number;
  building_usd: number;
  on_books_usd: number;
  lent_usd: number;
  spending_usd: number;
  remainder_usd: number;
  used_pct: number;
  building_pct: number;
  lent_pct: number;
  spending_pct: number;
  buckets: AllocatedBucketsMcp;
};

export type AllocatedResult = {
  as_of: string;
  this_month: AllocatedPeriodMcp;
  all_time: AllocatedPeriodMcp;
  /** Chronological months (portfolio start → today). */
  months: AllocatedPeriodMcp[];
};

function mapBuckets(b: AllocatedSummary["thisMonth"]["buckets"]): AllocatedBucketsMcp {
  return {
    markets_usd: roundMoney(b.marketsUsd),
    lots_usd: roundMoney(b.lotsUsd),
    debt_usd: roundMoney(b.debtUsd),
    lent_usd: roundMoney(b.lentUsd),
    spending_usd: roundMoney(b.spendingUsd),
  };
}

function mapPeriod(row: AllocatedSummary["thisMonth"]): AllocatedPeriodMcp {
  return {
    year_month: row.yearMonth,
    salary_usd: roundMoney(row.salaryUsd),
    used_usd: roundMoney(row.usedUsd),
    building_usd: roundMoney(row.buildingUsd),
    on_books_usd: roundMoney(row.onBooksUsd),
    lent_usd: roundMoney(row.lentUsd),
    spending_usd: roundMoney(row.spendingUsd),
    remainder_usd: roundMoney(row.remainderUsd),
    used_pct: roundMoney(row.usedPct),
    building_pct: roundMoney(row.buildingPct),
    lent_pct: roundMoney(row.lentPct),
    spending_pct: roundMoney(row.spendingPct),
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
    months: input.summary.months.map(mapPeriod),
  };
}
