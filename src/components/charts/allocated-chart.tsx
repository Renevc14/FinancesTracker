"use client";

import type { AllocatedBuckets, AllocatedPeriod } from "@/lib/services/allocated";
import { formatMoney } from "@/lib/utils";

const SEGMENTS: Array<{
  key: keyof AllocatedBuckets;
  label: string;
  color: string;
  group: "building" | "spending";
}> = [
  { key: "marketsUsd", label: "Markets", color: "#007AFF", group: "building" },
  { key: "lotsUsd", label: "Lots", color: "#FF9500", group: "building" },
  { key: "debtUsd", label: "Debt", color: "#5856D6", group: "building" },
  { key: "spendingUsd", label: "Spending", color: "#8E8E93", group: "spending" },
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
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-[13px] text-[var(--muted)]">Building</p>
          <p className="money mt-0.5 text-[20px] font-semibold tracking-tight">
            {money(period.buildingUsd)}
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--muted)]">
            {period.buildingPct.toFixed(0)}% of allocated · still yours
          </p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-[var(--muted)]">Spending</p>
          <p className="money mt-0.5 text-[20px] font-semibold tracking-tight">
            {money(period.spendingUsd)}
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--muted)]">
            {period.spendingPct.toFixed(0)}% of allocated · out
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
            Used
          </p>
          <p className="money text-[13px] font-semibold leading-tight">
            {money(period.usedUsd)}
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
    </div>
  );
}
