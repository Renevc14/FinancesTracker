import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authorizeMcpRequest, unauthorizedResponse } from "@/lib/mcp/auth";
import { logMcp } from "@/lib/mcp/log";
import { createFolioMcpServer } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  headers.set("cache-control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleMcp(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const auth = authorizeMcpRequest(request);
  if (!auth.ok) {
    logMcp({
      method: request.method,
      url: request.url,
      tokenPrefix: auth.tokenPrefix,
      status: "unauthorized",
      reason: auth.reason,
    });
    return withCors(unauthorizedResponse());
  }

  const started = Date.now();
  const server = createFolioMcpServer(auth.tokenPrefix);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    logMcp({
      method: request.method,
      url: request.url,
      tokenPrefix: auth.tokenPrefix,
      status: "ok",
      durationMs: Date.now() - started,
    });
    return withCors(response);
  } catch (err) {
    logMcp({
      method: request.method,
      url: request.url,
      tokenPrefix: auth.tokenPrefix,
      status: "error",
      durationMs: Date.now() - started,
      reason: err instanceof Error ? err.name : "unknown",
    });
    return withCors(
      Response.json(
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "MCP request failed.",
          },
        },
        { status: 500 },
      ),
    );
  } finally {
    await server.close().catch(() => undefined);
  }
}

export const GET = handleMcp;
export const POST = handleMcp;
export const DELETE = handleMcp;
export const OPTIONS = handleMcp;
