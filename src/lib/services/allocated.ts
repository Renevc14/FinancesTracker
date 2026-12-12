import { isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  isLandPrincipalConcept,
  landPayments,
  transactions,
} from "@/lib/db/schema";
import { listCashUseRows } from "@/lib/services/cash-uses";
import { getSavingsSummary } from "@/lib/services/savings";
import { localISODate } from "@/lib/utils";

export type AllocatedBuckets = {
  marketsUsd: number;
  lotsUsd: number;
  debtUsd: number;
  educationUsd: number;
  otherUsd: number;
  lateFeesUsd: number;
};

export type AllocatedPeriod = {
  yearMonth: string;
  salaryUsd: number;
  buckets: AllocatedBuckets;
  usedUsd: number;
  onBooksUsd: number;
  usedPct: number;
};

export type AllocatedSummary = {
  thisMonth: AllocatedPeriod;
  allTime: AllocatedPeriod;
};

export function emptyBuckets(): AllocatedBuckets {
  return {
    marketsUsd: 0,
    lotsUsd: 0,
    debtUsd: 0,
    educationUsd: 0,
    otherUsd: 0,
    lateFeesUsd: 0,
  };
}

export function usedUsd(buckets: AllocatedBuckets): number {
  return (
    buckets.marketsUsd +
    buckets.lotsUsd +
    buckets.debtUsd +
    buckets.educationUsd +
    buckets.otherUsd +
    buckets.lateFeesUsd
  );
}

/** Markets + lots principal + debt paid — still wealth, not consumption. */
export function onBooksUsd(buckets: AllocatedBuckets): number {
  return buckets.marketsUsd + buckets.lotsUsd + buckets.debtUsd;
}

export function usedPct(used: number, salary: number): number {
  if (salary <= 0) return 0;
  return (used / salary) * 100;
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
  return {
    yearMonth,
    salaryUsd,
    buckets,
    usedUsd: used,
    onBooksUsd: onBooksUsd(buckets),
    usedPct: usedPct(used, salaryUsd),
  };
}

export async function getAllocatedSummary(): Promise<AllocatedSummary> {
  const [savings, txs, pays, uses] = await Promise.all([
    getSavingsSummary(),
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    db.select().from(landPayments).where(isNull(landPayments.deletedAt)),
    listCashUseRows(),
  ]);

  const thisKey = localISODate().slice(0, 7);
  const month = emptyBuckets();
  const all = emptyBuckets();

  for (const tx of txs) {
    if (tx.type !== "buy") continue;
    add(all, "marketsUsd", tx.totalUsd);
    if (tx.date.slice(0, 7) === thisKey) add(month, "marketsUsd", tx.totalUsd);
  }

  for (const pay of pays) {
    const key = isLandPrincipalConcept(pay.concept) ? "lotsUsd" : "lateFeesUsd";
    add(all, key, pay.amountUsd);
    if (pay.date.slice(0, 7) === thisKey) add(month, key, pay.amountUsd);
  }

  for (const use of uses) {
    const key =
      use.category === "debt"
        ? "debtUsd"
        : use.category === "education"
          ? "educationUsd"
          : "otherUsd";
    add(all, key, use.amountUsd);
    if (use.date.slice(0, 7) === thisKey) add(month, key, use.amountUsd);
  }

  return {
    thisMonth: period(thisKey, savings.current.salaryUsd, month),
    allTime: period("all", savings.totalSalaryUsd, all),
  };
}
