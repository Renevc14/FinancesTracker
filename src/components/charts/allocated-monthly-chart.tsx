"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ClientOnlyChart } from "@/components/charts/client-only-chart";
import type { AllocatedPeriod } from "@/lib/services/allocated";
import { formatMoney } from "@/lib/utils";

const WINDOW = 6;
const BUILDING_COLOR = "#007AFF";
const LENT_COLOR = "#34C759";
const GROWTH_COLOR = "#AF52DE";
const LIVING_COLOR = "#8E8E93";

function ChartTooltip({
  active,
  payload,
  currency,
  fx,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: AllocatedPeriod & { tick: string };
  }>;
  currency: string;
  fx: number;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const money = (usd: number) => formatMoney(usd * fx, currency);
  return (
    <div className="rounded-[10px] bg-[var(--surface)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-[var(--separator)]">
      <p className="text-[11px] font-medium text-[var(--muted)]">{row.label}</p>
      <p className="money mt-0.5 text-[13px]">
        {money(row.usedUsd)} of {money(row.salaryUsd)}
      </p>
      <p className="mt-1 text-[12px] text-[var(--muted)]">
        Building {money(row.buildingUsd)} · Lent {money(row.lentUsd)} · Growth{" "}
        {money(row.growthUsd)} · Living {money(row.livingUsd)}
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--muted)]">
        Markets {money(row.buckets.marketsUsd)} · Lots{" "}
        {money(row.buckets.lotsUsd)} · Debt {money(row.buckets.debtUsd)}
        {row.remainderUsd >= 0.005
          ? ` · Unassigned ${money(row.remainderUsd)}`
          : ""}
      </p>
    </div>
  );
}

export function AllocatedMonthlyChart({
  months,
  currency,
  fx,
}: {
  months: AllocatedPeriod[];
  currency: string;
  fx: number;
}) {
  const maxStart = Math.max(0, months.length - WINDOW);
  const [start, setStart] = useState(maxStart);

  const windowStart = Math.min(Math.max(0, start), maxStart);
  const slice = useMemo(
    () =>
      months.slice(windowStart, windowStart + WINDOW).map((m) => ({
        ...m,
        tick: m.label.slice(0, 3),
      })),
    [months, windowStart],
  );

  if (months.length === 0) return null;

  const rangeLabel =
    slice.length === 0
      ? ""
      : slice.length === 1
        ? slice[0].label
        : `${slice[0].label} – ${slice[slice.length - 1].label}`;

  const canPrev = windowStart > 0;
  const canNext = windowStart < maxStart;

  return (
    <div className="space-y-3 border-t border-[var(--separator)] pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--muted)]">By month</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Earlier months"
            disabled={!canPrev}
            onClick={() => setStart((s) => Math.max(0, s - 1))}
            className="ios-pressable inline-flex h-8 min-w-8 items-center justify-center rounded-full text-[17px] text-[var(--accent)] disabled:opacity-30"
          >
            ‹
          </button>
          <p className="min-w-[7.5rem] text-center text-[12px] text-[var(--muted)]">
            {rangeLabel}
          </p>
          <button
            type="button"
            aria-label="Later months"
            disabled={!canNext}
            onClick={() => setStart((s) => Math.min(maxStart, s + 1))}
            className="ios-pressable inline-flex h-8 min-w-8 items-center justify-center rounded-full text-[17px] text-[var(--accent)] disabled:opacity-30"
          >
            ›
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ background: BUILDING_COLOR }}
          />
          Building
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ background: LENT_COLOR }}
          />
          Lent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ background: GROWTH_COLOR }}
          />
          Growth
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ background: LIVING_COLOR }}
          />
          Living
        </span>
      </div>

      <div className="-mx-1 h-[148px]">
        <ClientOnlyChart className="h-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={slice}
              margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
            >
              <XAxis
                dataKey="tick"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--muted-2)", fontSize: 11 }}
              />
              <YAxis hide />
              <Tooltip
                cursor={{ fill: "var(--surface-3)" }}
                content={(props) => (
                  <ChartTooltip
                    active={props.active}
                    payload={
                      props.payload as unknown as
                        | Array<{
                            payload?: AllocatedPeriod & { tick: string };
                          }>
                        | undefined
                    }
                    currency={currency}
                    fx={fx}
                  />
                )}
              />
              <Bar
                dataKey="buildingUsd"
                stackId="cash"
                fill={BUILDING_COLOR}
                maxBarSize={22}
              />
              <Bar
                dataKey="lentUsd"
                stackId="cash"
                fill={LENT_COLOR}
                maxBarSize={22}
              />
              <Bar
                dataKey="growthUsd"
                stackId="cash"
                fill={GROWTH_COLOR}
                maxBarSize={22}
              />
              <Bar
                dataKey="livingUsd"
                stackId="cash"
                fill={LIVING_COLOR}
                maxBarSize={22}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ClientOnlyChart>
      </div>
    </div>
  );
}
