import { z } from "zod";
import { yearsToFireGoal } from "@/lib/services/fire";
import { roundMoney, roundPct } from "@/lib/mcp/money";

export const FIRE_DESCRIPTION = `Returns years to the FIRE target under conservative / base / optimistic returns.

Semantics (do not infer otherwise):
- current is net worth (market minus Binance debt), same as Home Value / get_portfolio_summary.net_worth. Personal loans are not included.
- monthly_contribution_usd defaults to Settings → FIRE (fireExpectedContribution), NOT the trailing 6-month savings average.
- expected_annual_return_pct defaults to Settings (typically 7). Conservative is always 5%, optimistic always 10%.
- target_amount_usd defaults to Settings fireTargetAmount.
- Formula is yearsToFireGoal() used by the FIRE page.`;

export const fireInputSchema = z.object({
  target_amount_usd: z.number().positive().optional(),
  expected_annual_return_pct: z.number().min(0).max(30).optional(),
  monthly_contribution_usd: z.number().min(0).optional(),
});

export type FireScenario = {
  name: "conservative" | "base" | "optimistic";
  annual_return_pct: number;
  years_to_target: number | null;
};

export type FireProjectionMcp = {
  as_of: string;
  current_usd: number;
  target_usd: number;
  monthly_contribution_usd: number;
  target_date: string | null;
  coast_years: number | null;
  required_monthly_usd: number | null;
  contribution_source: "settings";
  scenarios: FireScenario[];
};

function roundYears(value: number | null): number | null {
  if (value == null) return null;
  return roundPct(value);
}

export function buildFireProjection(input: {
  asOf: string;
  currentUsd: number;
  targetUsd: number;
  monthlyContribution: number;
  baseReturnPct: number;
  targetDate: string | null;
  requiredMonthly: number | null;
}): FireProjectionMcp {
  const monthly = input.monthlyContribution;
  const current = input.currentUsd;
  const target = input.targetUsd;
  const baseRate = input.baseReturnPct / 100;
  const scenarios: FireScenario[] = [
    {
      name: "conservative",
      annual_return_pct: 5,
      years_to_target: roundYears(yearsToFireGoal(current, target, monthly, 0.05)),
    },
    {
      name: "base",
      annual_return_pct: roundPct(input.baseReturnPct),
      years_to_target: roundYears(yearsToFireGoal(current, target, monthly, baseRate)),
    },
    {
      name: "optimistic",
      annual_return_pct: 10,
      years_to_target: roundYears(yearsToFireGoal(current, target, monthly, 0.1)),
    },
  ];

  return {
    as_of: input.asOf,
    current_usd: roundMoney(current),
    target_usd: roundMoney(target),
    monthly_contribution_usd: roundMoney(monthly),
    target_date: input.targetDate,
    coast_years: roundYears(yearsToFireGoal(current, target, 0, baseRate)),
    required_monthly_usd:
      input.requiredMonthly == null ? null : roundMoney(input.requiredMonthly),
    contribution_source: "settings",
    scenarios,
  };
}
