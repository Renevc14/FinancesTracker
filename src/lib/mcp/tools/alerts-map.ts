import { z } from "zod";
import { daysUntil } from "@/lib/services/market";
import type { McpConnectorStatus } from "@/lib/mcp/token-status";
import { roundMoney, roundPct } from "@/lib/mcp/money";

export const ALERTS_DESCRIPTION = `Returns pending operational alerts derived from Folio — not a separate notification system.

Semantics (do not infer otherwise):
- lot_payment: unpaid cuota due within 14 days or overdue. Same window as the Home banner. Balloon / "when the project is finished" is never an alert.
- sync_failure: latest sync job status is failed or partial.
- drift: unresolved reconciliation rows (API vs ledger).
- modelo_720: Spain threshold reaching ≥ 80% of Settings EUR amount (yellow on Compliance; ≥ 100% is red).
- mcp_token: rotation reminder (30 days since last marked in Settings → MCP) or MCP_TOKEN unset.
- Empty alerts array means none of the above.`;

export const alertsInputSchema = z.object({});

export type McpAlert = {
  id: string;
  kind:
    | "lot_payment"
    | "sync_failure"
    | "drift"
    | "modelo_720"
    | "mcp_token";
  severity: "low" | "medium" | "high";
  title: string;
  detail: string;
  href: string | null;
};

export type AlertsResult = {
  as_of: string;
  alerts: McpAlert[];
};

export type LotAlertInput = {
  ticker: string;
  dueDate: string;
  amountLocal: number;
  currency: string;
};

export function lotPaymentAlerts(lots: LotAlertInput[]): McpAlert[] {
  const alerts: McpAlert[] = [];
  for (const lot of lots) {
    const days = daysUntil(lot.dueDate);
    if (days > 14) continue;
    alerts.push({
      id: `lot_payment:${lot.ticker}:${lot.dueDate}`,
      kind: "lot_payment",
      severity: days < 0 ? "high" : "medium",
      title:
        days < 0
          ? `Lot ${lot.ticker} cuota overdue`
          : `Lot ${lot.ticker} cuota in ${days}d`,
      detail: `${lot.dueDate} · ${roundMoney(lot.amountLocal)} ${lot.currency}`,
      href: "/land",
    });
  }
  return alerts;
}

export function modelo720Alert(input: {
  pctOfThreshold: number;
  totalEur: number;
  thresholdEur: number;
}): McpAlert | null {
  if (input.pctOfThreshold < 80) return null;
  const red = input.pctOfThreshold >= 100;
  return {
    id: "modelo_720",
    kind: "modelo_720",
    severity: red ? "high" : "medium",
    title: red
      ? "Modelo 720 at or above threshold"
      : "Modelo 720 reaching 80% of threshold",
    detail: `€${roundMoney(input.totalEur)} / €${roundMoney(input.thresholdEur)} (${roundPct(input.pctOfThreshold)}%)`,
    href: "/compliance",
  };
}

export function mcpTokenAlerts(status: McpConnectorStatus): McpAlert[] {
  if (!status.configured) {
    return [
      {
        id: "mcp_token_unset",
        kind: "mcp_token",
        severity: "high",
        title: "MCP_TOKEN is not set",
        detail: "/api/mcp returns 401 until MCP_TOKEN is set in Vercel Production.",
        href: "/settings/mcp",
      },
    ];
  }
  if (!status.rotationDue) return [];
  return [
    {
      id: "mcp_token_rotation",
      kind: "mcp_token",
      severity: "low",
      title: "MCP token rotation due",
      detail: status.rotatedAt
        ? `Last marked ${status.rotatedAt}. Rotate in Vercel, then stamp Settings → MCP.`
        : "Never marked. Rotate monthly; stamp Settings → MCP after updating Vercel.",
      href: "/settings/mcp",
    },
  ];
}

export function buildPendingAlerts(input: {
  asOf: string;
  lots: LotAlertInput[];
  latestSync: { status: string; finishedAt: string | null } | null;
  openDriftCount: number;
  worstDriftStatus: string | null;
  modelo: { pctOfThreshold: number; totalEur: number; thresholdEur: number };
  mcp: McpConnectorStatus;
}): AlertsResult {
  const alerts: McpAlert[] = [];
  alerts.push(...lotPaymentAlerts(input.lots));

  if (
    input.latestSync &&
    (input.latestSync.status === "failed" || input.latestSync.status === "partial")
  ) {
    alerts.push({
      id: `sync_failure:${input.latestSync.status}`,
      kind: "sync_failure",
      severity: input.latestSync.status === "failed" ? "high" : "medium",
      title: `Sync ${input.latestSync.status}`,
      detail: input.latestSync.finishedAt
        ? `Last job ${input.latestSync.finishedAt}`
        : "Latest sync job did not succeed.",
      href: "/sync",
    });
  }

  if (input.openDriftCount > 0) {
    alerts.push({
      id: "drift",
      kind: "drift",
      severity: input.worstDriftStatus === "critical" ? "high" : "medium",
      title: `${input.openDriftCount} unresolved drift${input.openDriftCount === 1 ? "" : "s"}`,
      detail: "API balance vs ledger. Open Reconciliation to accept, ignore, or investigate.",
      href: "/reconciliation",
    });
  }

  const modelo = modelo720Alert(input.modelo);
  if (modelo) alerts.push(modelo);
  alerts.push(...mcpTokenAlerts(input.mcp));

  return { as_of: input.asOf, alerts };
}
