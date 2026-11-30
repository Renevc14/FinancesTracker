export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** ISO-8601 local timestamp with numeric offset, e.g. 2026-11-29T21:38:00-04:00. */
export function isoNowInTimeZone(timeZone: string): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "longOffset",
  }).formatToParts(now);

  const grab = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";

  const naive = `${grab("year")}-${grab("month")}-${grab("day")}T${grab("hour")}:${grab("minute")}:${grab("second")}`;
  const tzName = grab("timeZoneName");
  const offsetMatch = tzName.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/i);
  if (offsetMatch) {
    const sign = offsetMatch[1] === "-" ? "-" : "+";
    const hours = offsetMatch[2].padStart(2, "0");
    const minutes = (offsetMatch[3] ?? "00").padStart(2, "0");
    return `${naive}${sign}${hours}:${minutes}`;
  }

  const asUtc = Date.parse(`${naive}Z`);
  const offsetMin = Math.round((asUtc - now.getTime()) / 60_000);
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hours = String(Math.floor(abs / 60)).padStart(2, "0");
  const minutes = String(abs % 60).padStart(2, "0");
  return `${naive}${sign}${hours}:${minutes}`;
}

export const MCP_CURRENCIES = ["USD", "BOB", "EUR"] as const;
export type McpCurrency = (typeof MCP_CURRENCIES)[number];
