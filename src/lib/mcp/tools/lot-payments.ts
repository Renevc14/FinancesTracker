import { listLandLots } from "@/lib/services/land";
import { mcpDisplay } from "@/lib/mcp/context";
import { localISODate } from "@/lib/utils";
import { McpToolError } from "@/lib/mcp/register-tool";
import {
  LOT_PAYMENTS_DESCRIPTION,
  lotPaymentsInputSchema,
  buildLotPayments,
} from "@/lib/mcp/tools/lot-payments-map";
import { matchesLotId } from "@/lib/mcp/tools/lots-map";

export { LOT_PAYMENTS_DESCRIPTION, lotPaymentsInputSchema };

export async function getLotPayments(input: {
  lot_id?: string;
  months_back?: number;
}) {
  const display = await mcpDisplay("USD");
  const lots = await listLandLots();
  const selected = input.lot_id
    ? lots.filter((lot) => matchesLotId(lot, input.lot_id!))
    : lots;
  if (input.lot_id && selected.length === 0) {
    throw new McpToolError(
      "NOT_FOUND",
      `No lot matches lot_id=${input.lot_id}`,
    );
  }
  const rows = selected.flatMap((lot) =>
    lot.payments.map((p) => ({
      date: p.date,
      concept: p.concept,
      amountLocal: p.amountLocal,
      fxRate: p.fxRate,
      amountUsd: p.amountUsd,
      paymentMethod: p.paymentMethod,
      notes: p.notes,
      ticker: lot.asset.ticker,
    })),
  );
  rows.sort((a, b) => b.date.localeCompare(a.date));
  return buildLotPayments({
    asOf: display.asOf,
    asOfDate: localISODate(),
    monthsBack: input.months_back ?? 12,
    lotId: input.lot_id ?? null,
    rows,
  });
}
