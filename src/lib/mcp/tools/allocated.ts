import { mcpDisplay } from "@/lib/mcp/context";
import { getAllocatedSummary } from "@/lib/services/allocated";
import {
  ALLOCATED_DESCRIPTION,
  allocatedInputSchema,
  buildAllocated,
} from "@/lib/mcp/tools/allocated-map";

export { ALLOCATED_DESCRIPTION, allocatedInputSchema };

export async function getAllocated() {
  const display = await mcpDisplay("USD");
  const summary = await getAllocatedSummary();
  return buildAllocated({ asOf: display.asOf, summary });
}
