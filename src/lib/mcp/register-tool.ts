import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ZodType } from "zod";
import { logMcp } from "@/lib/mcp/log";

export class McpToolError extends Error {
  constructor(
    readonly code: "NOT_FOUND" | "INVALID_INPUT" | "INTERNAL_ERROR",
    message: string,
  ) {
    super(message);
    this.name = "McpToolError";
  }
}

const READONLY = {
  readOnlyHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export function registerJsonTool<S extends ZodType>(
  server: McpServer,
  tokenPrefix: string,
  spec: {
    name: string;
    title: string;
    description: string;
    inputSchema: S;
  },
  handler: (args: S["_output"]) => Promise<unknown>,
): void {
  server.registerTool(
    spec.name,
    {
      title: spec.title,
      description: spec.description,
      inputSchema: spec.inputSchema,
      annotations: READONLY,
    },
    (async (args: S["_output"]) => {
      const started = Date.now();
      try {
        const payload = await handler(args);
        logMcp({
          tool: spec.name,
          tokenPrefix,
          status: "ok",
          durationMs: Date.now() - started,
        });
        return {
          content: [{ type: "text" as const, text: JSON.stringify(payload) }],
        };
      } catch (err) {
        const code =
          err instanceof McpToolError ? err.code : "INTERNAL_ERROR";
        const message =
          err instanceof McpToolError
            ? err.message
            : `Failed to run ${spec.name}.`;
        logMcp({
          tool: spec.name,
          tokenPrefix,
          status: code === "NOT_FOUND" || code === "INVALID_INPUT" ? "invalid_input" : "error",
          durationMs: Date.now() - started,
          reason: code,
        });
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ error: { code, message } }),
            },
          ],
        };
      }
    }) as never,
  );
}
