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

/**
 * Home → Where cash went (macro salary story).
 * Building = markets + lots (already on other charts).
 * Lent = personal loans outbound.
 * Growth = debt paydowns + education / gear / etc. (cash with intent).
 * Living = lifestyle uses + late fees + unassigned salary remainder.
 */
export type AllocatedBuckets = {
  marketsUsd: number;
  lotsUsd: number;
  /** Binance / manual debt paydowns — counted in Growth, still savings. */
  debtUsd: number;
  lentUsd: number;
  /** Non-debt growth uses (education, gear, …). */
  growthUsd: number;
  /**
   * Lifestyle + late fees + salary remainder
   * (salary − building − lent − growthBand), floored at 0.
   */
  livingUsd: number;
};

export type AllocatedPeriod = {
  yearMonth: string;
  label: string;
  salaryUsd: number;
  buckets: AllocatedBuckets;
  usedUsd: number;
  /** Markets + lots only. */
  buildingUsd: number;
  /** @deprecated Same as buildingUsd (markets + lots). */
  onBooksUsd: number;
  lentUsd: number;
  /** Debt paydowns + other growth uses. */
  growthUsd: number;
  livingUsd: number;
  remainderUsd: number;
  usedPct: number;
  buildingPct: number;
  lentPct: number;
  growthPct: number;
  livingPct: number;
};

export type AllocatedSummary = {
  thisMonth: AllocatedPeriod;
  allTime: AllocatedPeriod;
  months: AllocatedPeriod[];
};

export function emptyBuckets(): AllocatedBuckets {
  return {
    marketsUsd: 0,
    lotsUsd: 0,
    debtUsd: 0,
    lentUsd: 0,
    growthUsd: 0,
    livingUsd: 0,
  };
}

export function cloneBuckets(buckets: AllocatedBuckets): AllocatedBuckets {
  return { ...buckets };
}

export function growthBandUsd(buckets: AllocatedBuckets): number {
  return buckets.debtUsd + buckets.growthUsd;
}

export function accountedBeforeRemainder(buckets: AllocatedBuckets): number {
  return (
    buckets.marketsUsd +
    buckets.lotsUsd +
    buckets.debtUsd +
    buckets.lentUsd +
    buckets.growthUsd +
    buckets.livingUsd
  );
}

/** Fold unassigned salary into Living so under-allocated months close to 100%. */
export function applySalaryRemainder(
  salaryUsd: number,
  raw: AllocatedBuckets,
): { buckets: AllocatedBuckets; remainderUsd: number } {
  const buckets = cloneBuckets(raw);
  const remainderUsd = Math.max(0, salaryUsd - accountedBeforeRemainder(buckets));
  buckets.livingUsd += remainderUsd;
  return { buckets, remainderUsd };
}

export function usedUsd(buckets: AllocatedBuckets): number {
  return accountedBeforeRemainder(buckets);
}

/** Markets + lots — portfolio building already tracked elsewhere. */
export function buildingUsd(buckets: AllocatedBuckets): number {
  return buckets.marketsUsd + buckets.lotsUsd;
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

/** Map cash_uses.category → bucket (debt stays its own for savings + Growth total). */
export function cashUseBucket(
  category: string,
): "debtUsd" | "growthUsd" | "livingUsd" {
  if (category === "debt") return "debtUsd";
  if (category === "education" || category === "growth") return "growthUsd";
  return "livingUsd";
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
  const growth = growthBandUsd(buckets);
  const living = buckets.livingUsd;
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
    growthUsd: growth,
    livingUsd: living,
    remainderUsd,
    usedPct: usedPct(used, salaryUsd),
    buildingPct: sharePct(building, used),
    lentPct: sharePct(lent, used),
    growthPct: sharePct(growth, used),
    livingPct: sharePct(living, used),
  };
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
    const key = isLandPrincipalConcept(pay.concept) ? "lotsUsd" : "livingUsd";
    add(all, key, pay.amountUsd);
    add(ensure(pay.date.slice(0, 7)), key, pay.amountUsd);
  }

  for (const use of uses) {
    const key = cashUseBucket(use.category);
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
