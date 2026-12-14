import { isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  isLandPrincipalConcept,
  landPayments,
  transactions,
} from "@/lib/db/schema";
import { listCashUseRows } from "@/lib/services/cash-uses";
import { getSavingsSummary } from "@/lib/services/savings";
import { formatMonthYear, localISODate } from "@/lib/utils";

/** Home story: where salary cash went this period. */
export type AllocatedBuckets = {
  marketsUsd: number;
  lotsUsd: number;
  debtUsd: number;
  /** Purpose spending + lot late fees (cash that left). */
  spendingUsd: number;
};

export type AllocatedPeriod = {
  yearMonth: string;
  label: string;
  salaryUsd: number;
  buckets: AllocatedBuckets;
  usedUsd: number;
  /** Markets + lots + debt — still wealth / on the books. */
  buildingUsd: number;
  /** Alias of buildingUsd for older callers. */
  onBooksUsd: number;
  spendingUsd: number;
  usedPct: number;
  buildingPct: number;
  spendingPct: number;
};

export type AllocatedSummary = {
  thisMonth: AllocatedPeriod;
  allTime: AllocatedPeriod;
  /** Chronological months from portfolio start through today (same span as Saved). */
  months: AllocatedPeriod[];
};

export function emptyBuckets(): AllocatedBuckets {
  return {
    marketsUsd: 0,
    lotsUsd: 0,
    debtUsd: 0,
    spendingUsd: 0,
  };
}

export function usedUsd(buckets: AllocatedBuckets): number {
  return (
    buckets.marketsUsd +
    buckets.lotsUsd +
    buckets.debtUsd +
    buckets.spendingUsd
  );
}

/** Markets + lots principal + debt paid — still wealth, not consumption. */
export function buildingUsd(buckets: AllocatedBuckets): number {
  return buckets.marketsUsd + buckets.lotsUsd + buckets.debtUsd;
}

/** @deprecated Prefer buildingUsd */
export function onBooksUsd(buckets: AllocatedBuckets): number {
  return buildingUsd(buckets);
}

export function usedPct(used: number, salary: number): number {
  if (salary <= 0) return 0;
  return (used / salary) * 100;
}

function sharePct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return (part / whole) * 100;
}

function add(buckets: AllocatedBuckets, key: keyof AllocatedBuckets, amount: number) {
  buckets[key] += amount;
}

function period(
  yearMonth: string,
  salaryUsd: number,
  buckets: AllocatedBuckets,
): AllocatedPeriod {
  const used = usedUsd(buckets);
  const building = buildingUsd(buckets);
  const spending = buckets.spendingUsd;
  return {
    yearMonth,
    label:
      yearMonth === "all"
        ? "All time"
        : formatMonthYear(`${yearMonth}-01`),
    salaryUsd,
    buckets,
    usedUsd: used,
    buildingUsd: building,
    onBooksUsd: building,
    spendingUsd: spending,
    usedPct: usedPct(used, salaryUsd),
    buildingPct: sharePct(building, used),
    spendingPct: sharePct(spending, used),
  };
}

function isDebtUse(category: string): boolean {
  return category === "debt";
}

export async function getAllocatedSummary(): Promise<AllocatedSummary> {
  const [savings, txs, pays, uses] = await Promise.all([
    getSavingsSummary(),
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    db.select().from(landPayments).where(isNull(landPayments.deletedAt)),
    listCashUseRows(),
  ]);

  const byMonth = new Map<string, AllocatedBuckets>();
  const ensure = (key: string) => {
    let row = byMonth.get(key);
    if (!row) {
      row = emptyBuckets();
      byMonth.set(key, row);
    }
    return row;
  };

  const all = emptyBuckets();

  for (const tx of txs) {
    if (tx.type !== "buy") continue;
    add(all, "marketsUsd", tx.totalUsd);
    add(ensure(tx.date.slice(0, 7)), "marketsUsd", tx.totalUsd);
  }

  for (const pay of pays) {
    const key = isLandPrincipalConcept(pay.concept) ? "lotsUsd" : "spendingUsd";
    add(all, key, pay.amountUsd);
    add(ensure(pay.date.slice(0, 7)), key, pay.amountUsd);
  }

  for (const use of uses) {
    const key = isDebtUse(use.category) ? "debtUsd" : "spendingUsd";
    add(all, key, use.amountUsd);
    add(ensure(use.date.slice(0, 7)), key, use.amountUsd);
  }

  const months = savings.months.map((m) =>
    period(m.yearMonth, m.salaryUsd, byMonth.get(m.yearMonth) ?? emptyBuckets()),
  );

  const thisKey = localISODate().slice(0, 7);
  const thisMonth =
    months.find((m) => m.yearMonth === thisKey) ??
    period(thisKey, savings.current.salaryUsd, emptyBuckets());

  return {
    thisMonth,
    allTime: period("all", savings.totalSalaryUsd, all),
    months,
  };
}
