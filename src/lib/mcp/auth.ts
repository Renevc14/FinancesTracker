import { timingSafeEqual } from "node:crypto";
import { MCP_TOKEN_HEADER, MCP_TOKEN_QUERY } from "@/lib/mcp/constants";

export { MCP_TOKEN_HEADER, MCP_TOKEN_QUERY };

export type McpAuthResult =
  | { ok: true; tokenPrefix: string; source: "header" | "query" }
  | { ok: false; tokenPrefix: string | null; reason: "missing" | "mismatch" | "unset" };

function expectedToken(): string | null {
  const value = process.env.MCP_TOKEN?.trim();
  return value ? value : null;
}

export function tokenPrefix(token: string | null | undefined): string | null {
  if (!token) return null;
  const visible = token.slice(0, 8);
  return `${visible}...`;
}

/** Header wins when present; otherwise ?token=. Never read the token from logs. */
export function extractPresentedToken(request: Request): {
  token: string | null;
  source: "header" | "query" | null;
} {
  const header = request.headers.get("authorization");
  if (header) {
    const match = /^\s*Bearer\s+(\S+)/i.exec(header);
    if (match?.[1]) {
      return { token: match[1], source: "header" };
    }
  }

  const rewritten = request.headers.get(MCP_TOKEN_HEADER)?.trim();
  if (rewritten) return { token: rewritten, source: "query" };

  try {
    const url = new URL(request.url);
    const query = url.searchParams.get(MCP_TOKEN_QUERY)?.trim();
    if (query) return { token: query, source: "query" };
  } catch {
    // ignore malformed URL
  }

  return { token: null, source: null };
}

export function tokensEqual(presented: string, expected: string): boolean {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export function authorizeMcpRequest(request: Request): McpAuthResult {
  const expected = expectedToken();
  const { token, source } = extractPresentedToken(request);
  const prefix = tokenPrefix(token);

  if (!expected) {
    return { ok: false, tokenPrefix: prefix, reason: "unset" };
  }
  if (!token || !source) {
    return { ok: false, tokenPrefix: prefix, reason: "missing" };
  }
  if (!tokensEqual(token, expected)) {
    return { ok: false, tokenPrefix: prefix, reason: "mismatch" };
  }
  return { ok: true, tokenPrefix: prefix ?? "unknown...", source };
}

export function redactRequestUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.searchParams.has(MCP_TOKEN_QUERY)) {
      parsed.searchParams.set(MCP_TOKEN_QUERY, "[redacted]");
    }
    return parsed.toString();
  } catch {
    return "[unparseable-url]";
  }
}

export function unauthorizedResponse(): Response {
  return Response.json(
    {
      error: {
        code: "UNAUTHORIZED",
        message: "Valid MCP token required (Authorization Bearer or ?token=).",
      },
    },
    {
      status: 401,
      headers: { "cache-control": "no-store" },
    },
  );
}
