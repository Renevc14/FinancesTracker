import { getFireProjection } from "@/lib/services/fire";
import { mcpDisplay } from "@/lib/mcp/context";
import {
  FIRE_DESCRIPTION,
  fireInputSchema,
  buildFireProjection,
} from "@/lib/mcp/tools/fire-map";

export { FIRE_DESCRIPTION, fireInputSchema };

export async function getFireProjectionMcp(input: {
  target_amount_usd?: number;
  expected_annual_return_pct?: number;
  monthly_contribution_usd?: number;
}) {
  const display = await mcpDisplay("USD");
  const fire = await getFireProjection();
  return buildFireProjection({
    asOf: display.asOf,
    currentUsd: fire.currentUsd,
    targetUsd: input.target_amount_usd ?? fire.targetUsd,
    monthlyContribution:
      input.monthly_contribution_usd ?? fire.monthlyContribution,
    baseReturnPct:
      input.expected_annual_return_pct ?? fire.expectedReturn * 100,
    targetDate: fire.targetDate,
    requiredMonthly: fire.requiredMonthly,
  });
}
