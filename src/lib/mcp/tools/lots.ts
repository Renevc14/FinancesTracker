import { listLandLots } from "@/lib/services/land";
import { mcpDisplay } from "@/lib/mcp/context";
import { McpToolError } from "@/lib/mcp/register-tool";
import {
  LOT_STATUS_DESCRIPTION,
  lotStatusInputSchema,
  buildLotStatus,
  matchesLotId,
  type LotStatusResult,
} from "@/lib/mcp/tools/lots-map";

export { LOT_STATUS_DESCRIPTION, lotStatusInputSchema };

export async function getLotStatus(input: {
  lot_id?: string;
}): Promise<LotStatusResult> {
  const display = await mcpDisplay("USD");
  const lots = await listLandLots();
  const filtered = input.lot_id
    ? lots.filter((lot) => matchesLotId(lot, input.lot_id!))
    : lots;
  if (input.lot_id && filtered.length === 0) {
    throw new McpToolError(
      "NOT_FOUND",
      `No lot matches lot_id=${input.lot_id}`,
    );
  }
  return {
    as_of: display.asOf,
    lots: filtered.map((lot) => buildLotStatus(lot)),
  };
}
