import Link from "next/link";
import { AllocationChart } from "@/components/charts/allocation-chart";
import { CostValueChart } from "@/components/charts/cost-value-chart";
import { NavHistoryChart } from "@/components/charts/nav-history-chart";
import { SavingsRateChart } from "@/components/charts/savings-rate-chart";
import { RefreshMarketsButton } from "@/components/forms/refresh-markets-button";
import { Progress } from "@/components/ui/progress";
import { HoldingsList } from "@/components/holdings/holdings-list";
import { daysUntil } from "@/lib/services/market";
import {
  getAllocatedSummary,
  type AllocatedBuckets,
  type AllocatedPeriod,
} from "@/lib/services/allocated";
import { getPortfolioHistory } from "@/lib/services/history";
import { getSavingsSummary } from "@/lib/services/savings";
import {
  convertFromUsd,
  getPortfolioDashboard,
} from "@/lib/services/portfolio";
import { formatDate, formatMoney, formatPct, serializeForClient } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const dash = serializeForClient(await getPortfolioDashboard());
  const history = serializeForClient(
    await getPortfolioHistory({
      valueUsd: dash.totalMarketValueUsd,
      investedUsd: dash.totalInvestedUsd,
    }),
  );
  const savings = serializeForClient(await getSavingsSummary());
  const allocated = serializeForClient(await getAllocatedSummary());
  const fx = dash.fxToDisplay;
  const cur = dash.displayCurrency;
  const money = (usd: number) => formatMoney(convertFromUsd(usd, fx), cur);
  const pnlPositive = dash.pnlUsd >= 0;
  const landPct =
    dash.landCommittedUsd > 0
      ? (dash.landPaidUsd / dash.landCommittedUsd) * 100
      : 0;

  const landDueDays = dash.nextLandPayment
    ? daysUntil(dash.nextLandPayment.dueDate)
    : null;

  return (
    <div className="space-y-8">
      {dash.nextLandPayment && landDueDays != null && landDueDays <= 14 && (
        <section className="ios-group p-4">
          <p className="text-[15px] font-semibold text-[var(--warn)]">
            Lot due {landDueDays < 0 ? "overdue" : `in ${landDueDays}d`}
          </p>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            {formatDate(dash.nextLandPayment.dueDate)} ·{" "}
            {formatMoney(
              dash.nextLandPayment.amountLocal,
              dash.nextLandPayment.currency,
            )}{" "}
            · {dash.nextLandPayment.landTicker}
          </p>
        </section>
      )}

      <section className="space-y-3">
        <NavHistoryChart
          points={history}
          currentUsd={dash.totalMarketValueUsd}
          currency={cur}
          fx={fx}
        />
        <RefreshMarketsButton />
      </section>

      <CostValueChart points={history} currency={cur} fx={fx} />

      <SavingsRateChart summary={savings} currency={cur} fx={fx} />

      <AllocatedCard
        thisMonth={allocated.thisMonth}
        allTime={allocated.allTime}
        money={money}
      />

      <section className="ios-group">
        <div className="grid grid-cols-2">
          <Kpi label="Cost" value={money(dash.totalInvestedUsd)} />
          <Kpi label="Value" value={money(dash.totalMarketValueUsd)} border />
          <Kpi
            label="P/L"
            value={money(dash.pnlUsd)}
            tone={pnlPositive ? "pos" : "neg"}
            top
          />
          <Kpi
            label="Return"
            value={formatPct(dash.pnlPct)}
            tone={pnlPositive ? "pos" : "neg"}
            border
            top
          />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="ios-title">Lots</h2>
          <Link
            href="/land"
            className="ios-pressable inline-flex min-h-11 items-center text-[17px] font-normal text-[var(--accent)]"
          >
            All
          </Link>
        </div>
        <div className="ios-group space-y-3 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] text-[var(--ink-soft)]">Paid</p>
            <p className="money text-[15px] font-semibold">
              {money(dash.landPaidUsd)}
              <span className="ml-1 font-normal text-[var(--muted)]">
                of {money(dash.landCommittedUsd)}
              </span>
            </p>
          </div>
          <Progress value={landPct} />
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] text-[var(--ink-soft)]">Now</p>
            <p className="money text-[15px] font-semibold">
              {money(dash.landEquityUsd)}
            </p>
          </div>
          {dash.landLateFeeLocal >= 0.01 && (
            <p className="text-[13px] text-[var(--muted)]">
              {formatMoney(dash.landLateFeeLocal, "BOB")} late fees (not principal)
            </p>
          )}
          {Math.abs(dash.landEquityUsd - dash.landSpentUsd) >= 0.5 && (
            <p
              className={`text-[13px] ${
                dash.landEquityUsd >= dash.landSpentUsd
                  ? "text-[var(--positive)]"
                  : "text-[var(--negative)]"
              }`}
            >
              {dash.landEquityUsd >= dash.landSpentUsd ? "+" : "−"}
              {money(Math.abs(dash.landEquityUsd - dash.landSpentUsd))}
              {dash.landFrozenMark ? " FX vs contract" : " vs paid"}
            </p>
          )}
          {dash.nextLandPayment && (
            <p className="text-[13px] leading-snug text-[var(--warn)]">
              Due {formatDate(dash.nextLandPayment.dueDate)} ·{" "}
              {formatMoney(
                dash.nextLandPayment.amountLocal,
                dash.nextLandPayment.currency,
              )}{" "}
              · {dash.nextLandPayment.landTicker}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="ios-title px-0.5">Allocation</h2>
        <div className="ios-group p-4">
          <AllocationChart data={dash.byClass} currency={cur} fx={fx} />
        </div>
      </section>

      {dash.holdings.length > 0 && (
        <section className="space-y-3">
          <h2 className="ios-title px-0.5">Holdings</h2>
          <HoldingsList
            holdings={dash.holdings}
            currency={cur}
            fx={fx}
          />
        </section>
      )}

    </div>
  );
}

const ALLOCATED_ROWS: Array<{
  key: keyof AllocatedBuckets;
  label: string;
  always?: boolean;
  muted?: boolean;
}> = [
  { key: "marketsUsd", label: "Markets", always: true },
  { key: "lotsUsd", label: "Lots", always: true },
  { key: "debtUsd", label: "Debt paid", always: true },
  { key: "educationUsd", label: "Education", always: true },
  { key: "otherUsd", label: "Other" },
  { key: "lateFeesUsd", label: "Lot late fees", muted: true },
];

function AllocatedCard({
  thisMonth,
  allTime,
  money,
}: {
  thisMonth: AllocatedPeriod;
  allTime: AllocatedPeriod;
  money: (usd: number) => string;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="ios-title">Allocated</h2>
        <div className="flex items-center gap-3">
          <Link
            href="/uses"
            className="ios-pressable inline-flex min-h-11 items-center text-[17px] font-normal text-[var(--accent)]"
          >
            All
          </Link>
          <Link
            href="/uses/new"
            className="ios-pressable inline-flex min-h-11 items-center text-[17px] font-normal text-[var(--accent)]"
          >
            Add
          </Link>
        </div>
      </div>
      <div className="ios-group space-y-4 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[15px] text-[var(--ink-soft)]">This month</p>
          <p className="money text-[15px] font-semibold">
            {money(thisMonth.usedUsd)}
            <span className="ml-1 font-normal text-[var(--muted)]">
              of {money(thisMonth.salaryUsd)}
            </span>
          </p>
        </div>
        <Progress value={thisMonth.usedPct} />
        <AllocatedRows buckets={thisMonth.buckets} money={money} />
        <p className="text-[13px] leading-snug text-[var(--muted)]">
          Debt paid is not a loss — the loan is smaller. Education is spent on
          purpose.
        </p>
        <div className="border-t border-[var(--separator)] pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] text-[var(--ink-soft)]">All time</p>
            <p className="money text-[15px] font-semibold">
              {money(allTime.usedUsd)}
            </p>
          </div>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            {money(allTime.onBooksUsd)} still on the books (markets, lots, debt
            paid)
          </p>
        </div>
      </div>
    </section>
  );
}

function AllocatedRows({
  buckets,
  money,
}: {
  buckets: AllocatedBuckets;
  money: (usd: number) => string;
}) {
  return (
    <ul className="space-y-2">
      {ALLOCATED_ROWS.filter(
        (row) => row.always || buckets[row.key] >= 0.005,
      ).map((row) => (
        <li key={row.key} className="flex items-baseline justify-between gap-3">
          <p
            className={`text-[15px] ${row.muted ? "text-[var(--muted)]" : "text-[var(--ink-soft)]"}`}
          >
            {row.label}
          </p>
          <p
            className={`money text-[15px] font-semibold ${row.muted ? "text-[var(--muted)]" : ""}`}
          >
            {money(buckets[row.key])}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Kpi({
  label,
  value,
  tone,
  border,
  top,
}: {
  label: string;
  value: string;
  tone?: "pos" | "neg";
  border?: boolean;
  top?: boolean;
}) {
  return (
    <div
      className={`px-4 py-3.5 ${border ? "border-l border-[var(--separator)]" : ""} ${top ? "border-t border-[var(--separator)]" : ""}`}
    >
      <p className="text-[13px] font-medium text-[var(--muted)]">{label}</p>
      <p
        className={`money mt-1 text-[22px] font-semibold leading-tight ${
          tone === "pos"
            ? "text-[var(--positive)]"
            : tone === "neg"
              ? "text-[var(--negative)]"
              : "text-[var(--ink)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
