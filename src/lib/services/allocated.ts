import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  isLandPrincipalConcept,
  landPayments,
  personalLoans,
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
  /** Money lent to people (outbound personal loans). */
  lentUsd: number;
  /**
   * Explicit spending + lot late fees + salary remainder
   * (salary − building − lent − explicit), floored at 0.
   */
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
  lentUsd: number;
  spendingUsd: number;
  /** Salary left after building + lent + explicit spending (folded into spendingUsd). */
  remainderUsd: number;
  usedPct: number;
  buildingPct: number;
  lentPct: number;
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
    lentUsd: 0,
    spendingUsd: 0,
  };
}

export function cloneBuckets(buckets: AllocatedBuckets): AllocatedBuckets {
  return { ...buckets };
}

/** Explicit outflows before salary remainder is applied. */
export function accountedBeforeRemainder(buckets: AllocatedBuckets): number {
  return (
    buckets.marketsUsd +
    buckets.lotsUsd +
    buckets.debtUsd +
    buckets.lentUsd +
    buckets.spendingUsd
  );
}

/** Fold unassigned salary into spending so the month closes to 100% when under-allocated. */
export function applySalaryRemainder(
  salaryUsd: number,
  raw: AllocatedBuckets,
): { buckets: AllocatedBuckets; remainderUsd: number } {
  const buckets = cloneBuckets(raw);
  const remainderUsd = Math.max(0, salaryUsd - accountedBeforeRemainder(buckets));
  buckets.spendingUsd += remainderUsd;
  return { buckets, remainderUsd };
}

export function usedUsd(buckets: AllocatedBuckets): number {
  return (
    buckets.marketsUsd +
    buckets.lotsUsd +
    buckets.debtUsd +
    buckets.lentUsd +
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
  raw: AllocatedBuckets,
): AllocatedPeriod {
  const { buckets, remainderUsd } = applySalaryRemainder(salaryUsd, raw);
  const used = usedUsd(buckets);
  const building = buildingUsd(buckets);
  const lent = buckets.lentUsd;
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
    lentUsd: lent,
    spendingUsd: spending,
    remainderUsd,
    usedPct: usedPct(used, salaryUsd),
    buildingPct: sharePct(building, used),
    lentPct: sharePct(lent, used),
    spendingPct: sharePct(spending, used),
  };
}

function isDebtUse(category: string): boolean {
  return category === "debt";
}

export async function getAllocatedSummary(): Promise<AllocatedSummary> {
  const [savings, txs, pays, uses, loans] = await Promise.all([
    getSavingsSummary(),
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    db.select().from(landPayments).where(isNull(landPayments.deletedAt)),
    listCashUseRows(),
    db
      .select()
      .from(personalLoans)
      .where(
        and(
          isNull(personalLoans.deletedAt),
          eq(personalLoans.direction, "lent"),
        ),
      ),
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

  for (const loan of loans) {
    add(all, "lentUsd", loan.amountUsd);
    add(ensure(loan.date.slice(0, 7)), "lentUsd", loan.amountUsd);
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
