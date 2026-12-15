import { z } from "zod";
import type { SavingsSummary } from "@/lib/services/savings";
import { roundMoney, roundPct } from "@/lib/mcp/money";

export const SAVINGS_DESCRIPTION = `Returns the savings rate: invested this window vs salary. Same definition as Home.

Semantics (do not infer otherwise):
- Default currency is USD (salary and invested are stored in USD).
- invested = buys (crypto/stocks) + lot payments when include_lots_as_savings=true (default) + debt paydowns (Binance loan drops and manual debt uses). Lot payments include mora/late_fee, matching Home today — mora is cash out even though it does not reduce remaining principal.
- Growth (non-debt) and Living cash uses are NOT savings. Debt paydowns still are.
- Personal loans (lent to people) are never savings.
- months_back default 12, max 60, slices the Home monthly series (from portfolio start). all_time is the Home headline across every tracked month.
- Do not recompute from salary trailing average.`;

export const savingsInputSchema = z.object({
  months_back: z
    .number()
    .int()
    .min(1)
    .max(60)
    .optional()
    .describe("Default 12."),
  include_lots_as_savings: z
    .boolean()
    .optional()
    .describe("Default true, matching Home."),
});

export type SavingsMonthMcp = {
  year_month: string;
  salary_usd: number;
  invested_usd: number;
  ratio_pct: number;
  source: "invoice" | "salary";
};

export type SavingsRateResult = {
  as_of: string;
  months_back: number;
  include_lots_as_savings: boolean;
  current_month: SavingsMonthMcp;
  window: {
    salary_usd: number;
    invested_usd: number;
    ratio_pct: number;
    months: SavingsMonthMcp[];
  };
  all_time: {
    salary_usd: number;
    invested_usd: number;
    ratio_pct: number;
  };
};

function ratio(invested: number, salary: number): number {
  if (salary <= 0) return 0;
  return roundPct((invested / salary) * 100);
}

function mapMonth(
  row: SavingsSummary["months"][number],
  landUsd: number,
  includeLots: boolean,
): SavingsMonthMcp {
  const invested = includeLots
    ? row.investedUsd
    : Math.max(0, row.investedUsd - landUsd);
  return {
    year_month: row.yearMonth,
    salary_usd: roundMoney(row.salaryUsd),
    invested_usd: roundMoney(invested),
    ratio_pct: ratio(invested, row.salaryUsd),
    source: row.source,
  };
}

export function buildSavingsRate(input: {
  asOf: string;
  monthsBack: number;
  includeLots: boolean;
  summary: SavingsSummary;
  landUsdByMonth: Map<string, number>;
}): SavingsRateResult {
  const includeLots = input.includeLots;
  const mapped = input.summary.months.map((row) =>
    mapMonth(row, input.landUsdByMonth.get(row.yearMonth) ?? 0, includeLots),
  );
  const windowMonths = mapped.slice(-input.monthsBack);
  const windowSalary = windowMonths.reduce((s, m) => s + m.salary_usd, 0);
  const windowInvested = windowMonths.reduce((s, m) => s + m.invested_usd, 0);
  const allSalary = mapped.reduce((s, m) => s + m.salary_usd, 0);
  const allInvested = mapped.reduce((s, m) => s + m.invested_usd, 0);
  const current =
    mapped[mapped.length - 1] ??
    mapMonth(input.summary.current, 0, includeLots);

  return {
    as_of: input.asOf,
    months_back: input.monthsBack,
    include_lots_as_savings: includeLots,
    current_month: current,
    window: {
      salary_usd: roundMoney(windowSalary),
      invested_usd: roundMoney(windowInvested),
      ratio_pct: ratio(windowInvested, windowSalary),
      months: windowMonths,
    },
    all_time: {
      salary_usd: roundMoney(allSalary),
      invested_usd: roundMoney(allInvested),
      ratio_pct: ratio(allInvested, allSalary),
    },
  };
}
