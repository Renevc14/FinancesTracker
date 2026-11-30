import { listSnapshots } from "@/lib/services/snapshot";
import { mcpDisplay } from "@/lib/mcp/context";
import { McpToolError } from "@/lib/mcp/register-tool";
import type { McpCurrency } from "@/lib/mcp/money";
import {
  SNAPSHOT_DESCRIPTION,
  snapshotInputSchema,
  buildMonthlySnapshot,
  requestedYearMonth,
  yearMonthOf,
} from "@/lib/mcp/tools/snapshots-map";

export { SNAPSHOT_DESCRIPTION, snapshotInputSchema };

export async function getMonthlySnapshot(input: {
  year?: number;
  month?: number;
  currency?: McpCurrency;
}) {
  const display = await mcpDisplay(input.currency ?? "USD");
  let yearMonth: string | null;
  try {
    yearMonth = requestedYearMonth(input.year, input.month);
  } catch {
    throw new McpToolError(
      "INVALID_INPUT",
      "Pass both year and month, or omit both for the latest snapshot.",
    );
  }
  const snaps = await listSnapshots();
  const snap = yearMonth
    ? snaps.find((row) => yearMonthOf(row.snapshotDate) === yearMonth)
    : snaps[0];
  if (!snap) {
    throw new McpToolError(
      "NOT_FOUND",
      yearMonth
        ? `No monthly snapshot for ${yearMonth}`
        : "No monthly snapshots yet.",
    );
  }
  return buildMonthlySnapshot({
    asOf: display.asOf,
    currency: display.currency,
    fxToDisplay: display.fxToDisplay,
    snapshot: snap,
  });
}
