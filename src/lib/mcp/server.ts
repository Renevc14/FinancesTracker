import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { logMcp } from "@/lib/mcp/log";
import { getPortfolioSummary } from "@/lib/mcp/tools/summary";
import {
  PORTFOLIO_SUMMARY_DESCRIPTION,
  portfolioSummaryInputSchema,
} from "@/lib/mcp/tools/summary-map";

export const MCP_SERVER_NAME = "folio";
export const MCP_SERVER_VERSION = "0.1.0";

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

  server.registerTool(
    "get_portfolio_summary",
    {
      title: "Portfolio summary",
      description: PORTFOLIO_SUMMARY_DESCRIPTION,
      inputSchema: portfolioSummaryInputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const started = Date.now();
      try {
        const currency = args.currency ?? "USD";
        const payload = await getPortfolioSummary(currency);
        logMcp({
          tool: "get_portfolio_summary",
          tokenPrefix,
          status: "ok",
          durationMs: Date.now() - started,
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(payload),
            },
          ],
        };
      } catch (err) {
        logMcp({
          tool: "get_portfolio_summary",
          tokenPrefix,
          status: "error",
          durationMs: Date.now() - started,
          reason: err instanceof Error ? err.name : "unknown",
        });
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: {
                  code: "INTERNAL_ERROR",
                  message: "Failed to load portfolio summary.",
                },
              }),
            },
          ],
        };
      }
    },
  );

  return server;
}
