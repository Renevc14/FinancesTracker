import { z } from "zod";
import { roundMoney } from "@/lib/mcp/money";
import type { AllocatedSummary } from "@/lib/services/allocated";

export const ALLOCATED_DESCRIPTION = `Returns where available cash went: building (markets, lots), lent (personal loans out), growth (debt paydowns, education, gear), living (lifestyle + unassigned remainder). Same as Home → Where cash went.

Available = salary + loan proceeds (Binance Flexible Loan draws + personal borrowed). Unassigned = max(0, available − building − lent − growth − explicit living); folded into living_usd (not a DB row). Saved vs salary is unchanged and still counts debt paydowns as invested.

Use for: "where did my salary go", allocated, building vs growth vs living, loan draws as income.
Do not use for: current NAV mix (get_allocation), savings rate (get_savings), activity feed.`;

export const allocatedInputSchema = z.object({});

export type AllocatedBucketsMcp = {
  markets_usd: number;
  lots_usd: number;
  debt_usd: number;
  lent_usd: number;
  growth_usd: number;
  living_usd: number;
};

export type AllocatedPeriodMcp = {
  year_month: string;
  salary_usd: number;
  loan_proceeds_usd: number;
  available_usd: number;
  used_usd: number;
  building_usd: number;
  on_books_usd: number;
  lent_usd: number;
  growth_usd: number;
  living_usd: number;
  remainder_usd: number;
  used_pct: number;
  building_pct: number;
  lent_pct: number;
  growth_pct: number;
  living_pct: number;
  buckets: AllocatedBucketsMcp;
};

export type AllocatedResult = {
  as_of: string;
  this_month: AllocatedPeriodMcp;
  all_time: AllocatedPeriodMcp;
  months: AllocatedPeriodMcp[];
};

function mapBuckets(b: AllocatedSummary["thisMonth"]["buckets"]): AllocatedBucketsMcp {
  return {
    markets_usd: roundMoney(b.marketsUsd),
    lots_usd: roundMoney(b.lotsUsd),
    debt_usd: roundMoney(b.debtUsd),
    lent_usd: roundMoney(b.lentUsd),
    growth_usd: roundMoney(b.growthUsd),
    living_usd: roundMoney(b.livingUsd),
  };
}

function mapPeriod(row: AllocatedSummary["thisMonth"]): AllocatedPeriodMcp {
  return {
    year_month: row.yearMonth,
    salary_usd: roundMoney(row.salaryUsd),
    loan_proceeds_usd: roundMoney(row.loanProceedsUsd),
    available_usd: roundMoney(row.availableUsd),
    used_usd: roundMoney(row.usedUsd),
    building_usd: roundMoney(row.buildingUsd),
    on_books_usd: roundMoney(row.onBooksUsd),
    lent_usd: roundMoney(row.lentUsd),
    growth_usd: roundMoney(row.growthUsd),
    living_usd: roundMoney(row.livingUsd),
    remainder_usd: roundMoney(row.remainderUsd),
    used_pct: roundMoney(row.usedPct),
    building_pct: roundMoney(row.buildingPct),
    lent_pct: roundMoney(row.lentPct),
    growth_pct: roundMoney(row.growthPct),
    living_pct: roundMoney(row.livingPct),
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
