"use client";

import type { AllocatedBuckets, AllocatedPeriod } from "@/lib/services/allocated";
import { formatMoney } from "@/lib/utils";

const SEGMENTS: Array<{
  key: keyof AllocatedBuckets;
  label: string;
  color: string;
}> = [
  { key: "marketsUsd", label: "Markets", color: "#007AFF" },
  { key: "lotsUsd", label: "Lots", color: "#FF9500" },
  { key: "lentUsd", label: "Lent", color: "#34C759" },
  { key: "debtUsd", label: "Debt", color: "#5856D6" },
  { key: "growthUsd", label: "Growth", color: "#AF52DE" },
  { key: "livingUsd", label: "Living", color: "#8E8E93" },
];

export function AllocatedChart({
  period,
  currency = "USD",
  fx = 1,
}: {
  period: AllocatedPeriod;
  currency?: string;
  fx?: number;
}) {
  const money = (usd: number) => formatMoney(usd * fx, currency);
  const chartData = SEGMENTS.map((seg) => ({
    ...seg,
    amount: period.buckets[seg.key],
  })).filter((d) => d.amount >= 0.005);

  if (chartData.length === 0) {
    return (
      <p className="py-6 text-center text-[15px] text-[var(--muted)]">
        Nothing allocated this month yet
      </p>
    );
  }

  const total = chartData.reduce((s, d) => s + d.amount, 0);
  const gradient = chartData
    .reduce<{ parts: string[]; at: number }>(
      (acc, d) => {
        const pct = total > 0 ? (d.amount / total) * 100 : 0;
        return {
          at: acc.at + pct,
          parts: [
            ...acc.parts,
            `${d.color} ${acc.at}% ${acc.at + pct}%`,
          ],
        };
      },
      { parts: [], at: 0 },
    )
    .parts.join(", ");

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4">
        <div>
          <p className="text-[13px] text-[var(--muted)]">Building</p>
          <p className="money mt-0.5 text-[17px] font-semibold tracking-tight">
            {money(period.buildingUsd)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {period.buildingPct.toFixed(0)}% · portfolio
          </p>
        </div>
        <div>
          <p className="text-[13px] text-[var(--muted)]">Lent</p>
          <p className="money mt-0.5 text-[17px] font-semibold tracking-tight">
            {money(period.lentUsd)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {period.lentPct.toFixed(0)}% · receivable
          </p>
        </div>
        <div>
          <p className="text-[13px] text-[var(--muted)]">Growth</p>
          <p className="money mt-0.5 text-[17px] font-semibold tracking-tight">
            {money(period.growthUsd)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {period.growthPct.toFixed(0)}% · with intent
          </p>
        </div>
        <div>
          <p className="text-[13px] text-[var(--muted)]">Living</p>
          <p className="money mt-0.5 text-[17px] font-semibold tracking-tight">
            {money(period.livingUsd)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {period.livingPct.toFixed(0)}% · out
          </p>
        </div>
      </div>

      <div
        className="relative mx-auto size-[132px] rounded-full"
        style={{ background: `conic-gradient(${gradient})` }}
        aria-hidden
      >
        <div className="absolute inset-[28px] flex flex-col items-center justify-center rounded-full bg-[var(--surface)]">
          <p className="text-[11px] uppercase tracking-wide text-[var(--muted)]">
            Of salary
          </p>
          <p className="money text-[13px] font-semibold leading-tight">
            {period.usedPct.toFixed(0)}%
          </p>
        </div>
      </div>

      <ul className="space-y-1">
        {chartData.map((d) => {
          const pct = total > 0 ? (d.amount / total) * 100 : 0;
          return (
            <li
              key={d.key}
              className="flex min-h-11 items-center justify-between gap-3"
            >
              <span className="flex min-w-0 items-center gap-2.5 text-[15px]">
                <span
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ background: d.color }}
                />
                {d.label}
              </span>
              <span className="money shrink-0 text-[15px] text-[var(--muted)]">
                {pct.toFixed(0)}% · {money(d.amount)}
              </span>
            </li>
          );
        })}
      </ul>
      {period.remainderUsd >= 0.005 && (
        <p className="text-[12px] leading-snug text-[var(--muted)]">
          Living includes {money(period.remainderUsd)} unassigned salary.
        </p>
      )}
    </div>
  );
}
