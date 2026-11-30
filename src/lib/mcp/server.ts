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

export const MCP_SERVER_NAME = "folio";
export const MCP_SERVER_VERSION = "0.2.0";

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

  return server;
}
