import { isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { landPayments } from "@/lib/db/schema";
import { getSavingsSummary } from "@/lib/services/savings";
import { mcpDisplay } from "@/lib/mcp/context";
import {
  SAVINGS_DESCRIPTION,
  savingsInputSchema,
  buildSavingsRate,
} from "@/lib/mcp/tools/savings-map";

export { SAVINGS_DESCRIPTION, savingsInputSchema };

export async function getSavingsRate(input: {
  months_back?: number;
  include_lots_as_savings?: boolean;
}) {
  const display = await mcpDisplay("USD");
  const [summary, pays] = await Promise.all([
    getSavingsSummary(),
    db
      .select({
        date: landPayments.date,
        amountUsd: landPayments.amountUsd,
      })
      .from(landPayments)
      .where(isNull(landPayments.deletedAt)),
  ]);
  const landUsdByMonth = new Map<string, number>();
  for (const pay of pays) {
    const key = pay.date.slice(0, 7);
    landUsdByMonth.set(key, (landUsdByMonth.get(key) ?? 0) + pay.amountUsd);
  }
  return buildSavingsRate({
    asOf: display.asOf,
    monthsBack: input.months_back ?? 12,
    includeLots: input.include_lots_as_savings ?? true,
    summary,
    landUsdByMonth,
  });
}
