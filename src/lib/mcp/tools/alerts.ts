import { listLandLots } from "@/lib/services/land";
import { getSpain720Status } from "@/lib/services/compliance";
import { listOpenDrifts, listSyncJobs } from "@/lib/exchanges/sync-manager";
import { mcpDisplay } from "@/lib/mcp/context";
import { getMcpConnectorStatus } from "@/lib/mcp/token-status";
import {
  ALERTS_DESCRIPTION,
  alertsInputSchema,
  buildPendingAlerts,
  type LotAlertInput,
} from "@/lib/mcp/tools/alerts-map";

export { ALERTS_DESCRIPTION, alertsInputSchema };

function nextCuota(lot: Awaited<ReturnType<typeof listLandLots>>[number]): LotAlertInput | null {
  const open = lot.schedule.filter(
    (s) =>
      s.concept === "installment" &&
      (s.status === "due" || s.status === "overdue" || s.status === "upcoming"),
  );
  open.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const next = open[0];
  if (!next || !next.dueDate) return null;
  return {
    ticker: lot.asset.ticker,
    dueDate: next.dueDate,
    amountLocal: next.amountLocal,
    currency: next.currency,
  };
}

export async function getPendingAlerts() {
  const display = await mcpDisplay("USD");
  const [lots, modelo, drifts, jobs, mcp] = await Promise.all([
    listLandLots(),
    getSpain720Status(),
    listOpenDrifts(),
    listSyncJobs(1),
    getMcpConnectorStatus(),
  ]);
  const latest = jobs[0] ?? null;
  const worst =
    drifts.reduce<string | null>((acc, row) => {
      if (row.status === "critical") return "critical";
      if (acc === "critical") return acc;
      return row.status;
    }, null);

  return buildPendingAlerts({
    asOf: display.asOf,
    lots: lots.map(nextCuota).filter((row): row is LotAlertInput => row != null),
    latestSync: latest
      ? { status: latest.status, finishedAt: latest.finishedAt }
      : null,
    openDriftCount: drifts.length,
    worstDriftStatus: worst,
    modelo: {
      pctOfThreshold: modelo.pctOfThreshold,
      totalEur: modelo.totalEur,
      thresholdEur: modelo.thresholdEur,
    },
    mcp,
  });
}
