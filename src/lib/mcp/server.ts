import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerJsonTool } from "@/lib/mcp/register-tool";
import { getPortfolioSummary } from "@/lib/mcp/tools/summary";
import {
  PORTFOLIO_SUMMARY_DESCRIPTION,
  portfolioSummaryInputSchema,
} from "@/lib/mcp/tools/summary-map";
import { getAllocation } from "@/lib/mcp/tools/allocation";
import {
  ALLOCATION_DESCRIPTION,
  allocationInputSchema,
} from "@/lib/mcp/tools/allocation-map";
import { getHoldings } from "@/lib/mcp/tools/holdings";
import {
  HOLDINGS_DESCRIPTION,
  holdingsInputSchema,
} from "@/lib/mcp/tools/holdings-map";
import { getRecentTransactions } from "@/lib/mcp/tools/transactions";
import {
  TRANSACTIONS_DESCRIPTION,
  transactionsInputSchema,
} from "@/lib/mcp/tools/transactions-map";
import { getLotStatus } from "@/lib/mcp/tools/lots";
import {
  LOT_STATUS_DESCRIPTION,
  lotStatusInputSchema,
} from "@/lib/mcp/tools/lots-map";
import { getLotPayments } from "@/lib/mcp/tools/lot-payments";
import {
  LOT_PAYMENTS_DESCRIPTION,
  lotPaymentsInputSchema,
} from "@/lib/mcp/tools/lot-payments-map";
import { getLoans } from "@/lib/mcp/tools/loans";
import {
  LOANS_DESCRIPTION,
  loansInputSchema,
} from "@/lib/mcp/tools/loans-map";
import { getSavingsRate } from "@/lib/mcp/tools/savings";
import {
  SAVINGS_DESCRIPTION,
  savingsInputSchema,
} from "@/lib/mcp/tools/savings-map";
import { getAllocated } from "@/lib/mcp/tools/allocated";
import {
  ALLOCATED_DESCRIPTION,
  allocatedInputSchema,
} from "@/lib/mcp/tools/allocated-map";
import { getFireProjectionMcp } from "@/lib/mcp/tools/fire";
import {
  FIRE_DESCRIPTION,
  fireInputSchema,
} from "@/lib/mcp/tools/fire-map";
import { getMonthlySnapshot } from "@/lib/mcp/tools/snapshots";
import {
  SNAPSHOT_DESCRIPTION,
  snapshotInputSchema,
} from "@/lib/mcp/tools/snapshots-map";
import { getPendingAlerts } from "@/lib/mcp/tools/alerts";
import {
  ALERTS_DESCRIPTION,
  alertsInputSchema,
} from "@/lib/mcp/tools/alerts-map";

export const MCP_SERVER_NAME = "folio";
export const MCP_SERVER_VERSION = "0.4.0";

export function createFolioMcpServer(tokenPrefix: string): McpServer {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_portfolio_summary",
      title: "Portfolio summary",
      description: PORTFOLIO_SUMMARY_DESCRIPTION,
      inputSchema: portfolioSummaryInputSchema,
    },
    (args) => getPortfolioSummary(args.currency ?? "USD"),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_allocation",
      title: "Allocation",
      description: ALLOCATION_DESCRIPTION,
      inputSchema: allocationInputSchema,
    },
    (args) => getAllocation(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_holdings",
      title: "Holdings",
      description: HOLDINGS_DESCRIPTION,
      inputSchema: holdingsInputSchema,
    },
    (args) => getHoldings(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_recent_transactions",
      title: "Recent transactions",
      description: TRANSACTIONS_DESCRIPTION,
      inputSchema: transactionsInputSchema,
    },
    (args) => getRecentTransactions(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_lot_status",
      title: "Lot status",
      description: LOT_STATUS_DESCRIPTION,
      inputSchema: lotStatusInputSchema,
    },
    (args) => getLotStatus(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_lot_payments",
      title: "Lot payments",
      description: LOT_PAYMENTS_DESCRIPTION,
      inputSchema: lotPaymentsInputSchema,
    },
    (args) => getLotPayments(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_loans",
      title: "Loans",
      description: LOANS_DESCRIPTION,
      inputSchema: loansInputSchema,
    },
    () => getLoans(),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_savings_rate",
      title: "Savings rate",
      description: SAVINGS_DESCRIPTION,
      inputSchema: savingsInputSchema,
    },
    (args) => getSavingsRate(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_allocated",
      title: "Allocated cash",
      description: ALLOCATED_DESCRIPTION,
      inputSchema: allocatedInputSchema,
    },
    () => getAllocated(),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_fire_projection",
      title: "FIRE projection",
      description: FIRE_DESCRIPTION,
      inputSchema: fireInputSchema,
    },
    (args) => getFireProjectionMcp(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_monthly_snapshot",
      title: "Monthly snapshot",
      description: SNAPSHOT_DESCRIPTION,
      inputSchema: snapshotInputSchema,
    },
    (args) => getMonthlySnapshot(args),
  );

  registerJsonTool(
    server,
    tokenPrefix,
    {
      name: "get_pending_alerts",
      title: "Pending alerts",
      description: ALERTS_DESCRIPTION,
      inputSchema: alertsInputSchema,
    },
    () => getPendingAlerts(),
  );

  return server;
}
