/**
 * Live Streamable HTTP handshake against a running Folio app.
 *
 *   MCP_TOKEN=mcp_live_dev npm run dev
 *   MCP_TOKEN=mcp_live_dev MCP_SMOKE_URL=http://127.0.0.1:3000/api/mcp npx tsx scripts/smoke-mcp-http.ts
 */
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Set ${name}`);
  }
  return value;
}

const mcpToken = requiredEnv("MCP_TOKEN");
const mcpBase = requiredEnv("MCP_SMOKE_URL");

async function main() {
  const queryUrl = new URL(mcpBase);
  queryUrl.searchParams.set("token", mcpToken);

  const noAuth = await fetch(mcpBase, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "smoke-mcp-http", version: "0" },
      },
    }),
  });
  assert.equal(noAuth.status, 401, "missing token must 401");

  const client = new Client({ name: "smoke-mcp-http", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(queryUrl);
  await client.connect(transport);

  const tools = await client.listTools();
  const names = tools.tools.map((t) => t.name).sort();
  for (const expected of [
    "get_portfolio_summary",
    "get_allocation",
    "get_holdings",
    "get_recent_transactions",
    "get_lot_status",
    "get_lot_payments",
    "get_loans",
    "get_savings_rate",
    "get_allocated",
    "get_fire_projection",
    "get_monthly_snapshot",
    "get_pending_alerts",
  ]) {
    assert.ok(names.includes(expected), `missing ${expected}; have ${names.join(",")}`);
  }

  const result = await client.callTool({
    name: "get_portfolio_summary",
    arguments: { currency: "USD" },
  });
  assert.equal(result.isError ?? false, false);
  const text = (result.content as Array<{ type: string; text?: string }>)
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("");
  const payload = JSON.parse(text) as {
    currency: string;
    net_worth: number;
    total_market_value: number;
  };
  assert.equal(payload.currency, "USD");
  assert.equal(typeof payload.net_worth, "number");
  assert.equal(typeof payload.total_market_value, "number");

  await client.close();

  const headerUrl = new URL(mcpBase);
  const headerClient = new Client({ name: "smoke-mcp-http-header", version: "0.1.0" });
  const headerTransport = new StreamableHTTPClientTransport(headerUrl, {
    requestInit: {
      headers: { authorization: `Bearer ${mcpToken}` },
    },
  });
  await headerClient.connect(headerTransport);
  const listed = await headerClient.listTools();
  assert.ok(listed.tools.some((t) => t.name === "get_portfolio_summary"));
  await headerClient.close();

  console.log("smoke-mcp-http: ok (query token + bearer header)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
