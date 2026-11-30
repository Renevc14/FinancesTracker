import { db } from "@/lib/db";
import { tokenPrefix } from "@/lib/mcp/auth";
import { addDaysIso } from "@/lib/mcp/money";
import { localISODate } from "@/lib/utils";
import type { NotificationPreferences } from "@/lib/db/schema";

export const MCP_ROTATION_DAYS = 30;

export type McpConnectorStatus = {
  configured: boolean;
  tokenPrefix: string | null;
  endpoint: string;
  rotatedAt: string | null;
  rotateBy: string | null;
  rotationDue: boolean;
  rotationDays: number;
};

export function parseMcpRotatedAt(
  prefs: NotificationPreferences | null | undefined,
): string | null {
  const raw = prefs?.mcpTokenRotatedAt;
  if (typeof raw !== "string") return null;
  const day = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

export function mcpEndpoint(): string {
  const base = (process.env.AUTH_URL ?? "https://finances-tracker-eight.vercel.app").replace(
    /\/$/,
    "",
  );
  return `${base}/api/mcp`;
}

export async function getMcpConnectorStatus(): Promise<McpConnectorStatus> {
  const token = process.env.MCP_TOKEN?.trim() || null;
  const configured = Boolean(token);
  const config = await db.query.userConfig.findFirst();
  const rotatedAt = parseMcpRotatedAt(config?.notificationPreferences);
  const today = localISODate();
  const rotateBy = rotatedAt ? addDaysIso(rotatedAt, MCP_ROTATION_DAYS) : null;
  const overdue = !rotatedAt || (rotateBy != null && rotateBy <= today);
  return {
    configured,
    tokenPrefix: configured ? tokenPrefix(token) : null,
    endpoint: mcpEndpoint(),
    rotatedAt,
    rotateBy,
    rotationDue: configured && overdue,
    rotationDays: MCP_ROTATION_DAYS,
  };
}
