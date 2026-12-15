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
import type {
  AllocatedBand,
  AllocatedMovement,
  AllocatedPeriod,
} from "@/lib/services/allocated";
import { cn, formatDate, formatMoney } from "@/lib/utils";

const WINDOW = 6;
const BUILDING_COLOR = "#007AFF";
const LENT_COLOR = "#34C759";
const GROWTH_COLOR = "#AF52DE";
const LIVING_COLOR = "#8E8E93";

type MonthRow = AllocatedPeriod & { tick: string };

const BAND_META: Array<{
  band: AllocatedBand;
  label: string;
  color: string;
}> = [
  { band: "building", label: "Building", color: BUILDING_COLOR },
  { band: "lent", label: "Lent", color: LENT_COLOR },
  { band: "growth", label: "Growth", color: GROWTH_COLOR },
  { band: "living", label: "Living", color: LIVING_COLOR },
];

function ChartTooltip({
  active,
  payload,
  currency,
  fx,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: MonthRow;
  }>;
  currency: string;
  fx: number;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const money = (usd: number) => formatMoney(usd * fx, currency);
  return (
    <div className="pointer-events-none rounded-[10px] bg-[var(--surface)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-[var(--separator)]">
      <p className="text-[11px] font-medium text-[var(--muted)]">{row.label}</p>
      <p className="money mt-0.5 text-[13px]">
        {money(row.usedUsd)} of {money(row.availableUsd)}
      </p>
      <p className="mt-1 text-[12px] text-[var(--muted)]">
        Building {money(row.buildingUsd)} · Lent {money(row.lentUsd)} · Growth{" "}
        {money(row.growthUsd)} · Living {money(row.livingUsd)}
      </p>
    </div>
  );
}

function MonthDetailPanel({
  period,
  currency,
  fx,
  onClose,
}: {
  period: AllocatedPeriod;
  currency: string;
  fx: number;
  onClose: () => void;
}) {
  const money = (usd: number) => formatMoney(usd * fx, currency);
  const byBand = useMemo(() => {
    const map = new Map<AllocatedBand, AllocatedMovement[]>();
    for (const band of BAND_META) map.set(band.band, []);
    for (const move of period.movements) {
      map.get(move.band)?.push(move);
    }
    return map;
  }, [period.movements]);

  return (
    <div className="space-y-3 rounded-[12px] bg-[var(--surface-2)] p-3 ring-1 ring-[var(--separator)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold text-[var(--ink)]">
            {period.label}
          </p>
          <p className="money mt-0.5 text-[13px] text-[var(--muted)]">
            {money(period.usedUsd)} of {money(period.availableUsd)}
          </p>
          {(period.loanProceedsUsd > 0.005 || period.inflows.length > 0) && (
            <p className="mt-0.5 text-[12px] text-[var(--muted)]">
              Available = salary {money(period.salaryUsd)}
              {period.loanProceedsUsd > 0.005
                ? ` + loans ${money(period.loanProceedsUsd)}`
                : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="ios-pressable inline-flex h-8 items-center px-2 text-[15px] text-[var(--accent)]"
        >
          Close
        </button>
      </div>

      {period.inflows.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[13px] font-medium text-[var(--ink-soft)]">
              Loan draws
            </p>
            <p className="money text-[13px] text-[var(--muted)]">
              {money(
                period.inflows.reduce((s, r) => s + r.amountUsd, 0),
              )}
            </p>
          </div>
          <ul className="space-y-1">
            {period.inflows.map((row) => (
              <li
                key={row.id}
                className="flex items-baseline justify-between gap-3 text-[13px]"
              >
                <span className="min-w-0 truncate text-[var(--ink)]">
                  {row.label}
                  <span className="ml-1 text-[var(--muted)]">
                    · {formatDate(row.date)}
                  </span>
                </span>
                <span className="money shrink-0">{money(row.amountUsd)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {BAND_META.map((meta) => {
        const rows = byBand.get(meta.band) ?? [];
        if (rows.length === 0) return null;
        const total = rows.reduce((s, r) => s + r.amountUsd, 0);
        return (
          <div key={meta.band} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--ink-soft)]">
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ background: meta.color }}
                />
                {meta.label}
              </p>
              <p className="money text-[13px] font-semibold">{money(total)}</p>
            </div>
            <ul className="space-y-1">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-baseline justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[var(--ink)]">{row.label}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {formatDate(row.date)}
                      {row.kind === "remainder" ? " · remainder" : ""}
                      {row.kind === "late_fee" ? " · late fee" : ""}
                      {row.kind === "debt" ? " · debt" : ""}
                    </p>
                  </div>
                  <p className="money shrink-0 font-medium">
                    {money(row.amountUsd)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {period.movements.length === 0 && (
        <p className="py-2 text-center text-[13px] text-[var(--muted)]">
          No movements this month
        </p>
      )}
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
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const windowStart = Math.min(Math.max(0, start), maxStart);
  const slice = useMemo(
    () =>
      months.slice(windowStart, windowStart + WINDOW).map((m) => ({
        ...m,
        tick: m.label.slice(0, 3),
      })),
    [months, windowStart],
  );

  const selected = useMemo(
    () => months.find((m) => m.yearMonth === selectedKey) ?? null,
    [months, selectedKey],
  );

  const selectMonth = (yearMonth: string) => {
    setSelectedKey((cur) => (cur === yearMonth ? null : yearMonth));
  };

  const selectFromBar = (
    data: { payload?: MonthRow; originalDataIndex?: number },
    index: number,
  ) => {
    const fromPayload = data?.payload?.yearMonth;
    const fromIndex =
      slice[data?.originalDataIndex ?? index]?.yearMonth ?? undefined;
    const yearMonth = fromPayload ?? fromIndex;
    if (!yearMonth) return;
    selectMonth(yearMonth);
  };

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
        {BAND_META.map((meta) => (
          <span key={meta.band} className="inline-flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ background: meta.color }}
            />
            {meta.label}
          </span>
        ))}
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
                            payload?: MonthRow;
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
                cursor="pointer"
                onClick={selectFromBar}
              />
              <Bar
                dataKey="lentUsd"
                stackId="cash"
                fill={LENT_COLOR}
                maxBarSize={22}
                cursor="pointer"
                onClick={selectFromBar}
              />
              <Bar
                dataKey="growthUsd"
                stackId="cash"
                fill={GROWTH_COLOR}
                maxBarSize={22}
                cursor="pointer"
                onClick={selectFromBar}
              />
              <Bar
                dataKey="livingUsd"
                stackId="cash"
                fill={LIVING_COLOR}
                maxBarSize={22}
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={selectFromBar}
              />
            </BarChart>
          </ResponsiveContainer>
        </ClientOnlyChart>
      </div>

      {/* Reliable hit targets — Recharts chart-level click is flaky on touch. */}
      <div className="grid grid-cols-6 gap-1">
        {slice.map((row) => {
          const active = selectedKey === row.yearMonth;
          return (
            <button
              key={row.yearMonth}
              type="button"
              onClick={() => selectMonth(row.yearMonth)}
              className={cn(
                "ios-pressable min-h-9 rounded-[8px] px-1 text-[12px] font-medium",
                active
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "bg-[var(--surface-2)] text-[var(--ink-soft)]",
              )}
            >
              {row.tick}
            </button>
          );
        })}
      </div>

      {selected && (
        <MonthDetailPanel
          period={selected}
          currency={currency}
          fx={fx}
          onClose={() => setSelectedKey(null)}
        />
      )}
    </div>
  );
}
