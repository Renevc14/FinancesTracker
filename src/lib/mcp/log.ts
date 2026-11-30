import { redactRequestUrl } from "@/lib/mcp/auth";

type McpLogStatus = "ok" | "unauthorized" | "error" | "invalid_input";

export function logMcp(event: {
  tool?: string;
  tokenPrefix?: string | null;
  status: McpLogStatus;
  durationMs?: number;
  reason?: string;
  method?: string;
  url?: string;
}): void {
  const line = {
    ts: new Date().toISOString(),
    src: "mcp",
    method: event.method,
    url: event.url ? redactRequestUrl(event.url) : undefined,
    token_prefix: event.tokenPrefix ?? null,
    tool: event.tool,
    duration_ms: event.durationMs,
    status: event.status,
    reason: event.reason,
  };
  console.info(JSON.stringify(line));
}
