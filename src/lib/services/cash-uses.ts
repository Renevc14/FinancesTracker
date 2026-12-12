import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  ensureCashUsesTable,
  isMissingCashUsesTable,
} from "@/lib/db/ensure-cash-uses";
import {
  assets,
  cashUses,
  priceSnapshots,
  type CashUse,
  type CashUseCategory,
} from "@/lib/db/schema";
import { getLatestFxRate } from "@/lib/services/fx";

const STABLE_TICKERS = new Set(["USDT", "USDC", "BUSD", "FDUSD", "USD", "DAI"]);

export async function fiatAmountToUsd(
  amount: number,
  currency: string,
): Promise<{ amountUsd: number; fxRate: number }> {
  const cur = currency.toUpperCase();
  if (cur === "USD") return { amountUsd: amount, fxRate: 1 };
  if (cur === "BOB") {
    const bobPerUsd = (await getLatestFxRate("USD", "BOB")) ?? 12.3;
    return { amountUsd: amount / bobPerUsd, fxRate: bobPerUsd };
  }
  if (cur === "EUR") {
    const eurPerUsd = (await getLatestFxRate("USD", "EUR")) ?? 0.92;
    return { amountUsd: amount / eurPerUsd, fxRate: eurPerUsd };
  }
  return { amountUsd: amount, fxRate: 1 };
}

export async function coinAmountToUsd(
  coin: string,
  amount: number,
): Promise<{ amountUsd: number; fxRate: number }> {
  const ticker = coin.toUpperCase();
  if (STABLE_TICKERS.has(ticker)) return { amountUsd: amount, fxRate: 1 };
  const asset = await db.query.assets.findFirst({
    where: eq(assets.ticker, ticker),
  });
  if (!asset) return { amountUsd: amount, fxRate: 1 };
  const [price] = await db
    .select()
    .from(priceSnapshots)
    .where(eq(priceSnapshots.assetId, asset.id))
    .orderBy(desc(priceSnapshots.date))
    .limit(1);
  const priceUsd = price?.priceUsd ?? 1;
  return { amountUsd: amount * priceUsd, fxRate: priceUsd };
}

export async function listCashUses(): Promise<CashUse[]> {
  return listCashUseRows({ order: true });
}

export async function listCashUseRows(opts?: {
  order?: boolean;
}): Promise<CashUse[]> {
  try {
    await ensureCashUsesTable();
    const q = db.select().from(cashUses).where(isNull(cashUses.deletedAt));
    if (opts?.order) {
      return q.orderBy(desc(cashUses.date), desc(cashUses.createdAt));
    }
    return q;
  } catch (err) {
    if (isMissingCashUsesTable(err)) return [];
    throw err;
  }
}

export async function createCashUse(input: {
  date: string;
  category: CashUseCategory;
  label: string;
  amount: number;
  currency: "USD" | "BOB" | "EUR";
  notes?: string;
}): Promise<CashUse> {
  await ensureCashUsesTable();
  const { amountUsd, fxRate } = await fiatAmountToUsd(input.amount, input.currency);
  const [row] = await db
    .insert(cashUses)
    .values({
      date: input.date,
      category: input.category,
      label: input.label.trim(),
      amount: input.amount,
      currency: input.currency,
      amountUsd,
      fxRate,
      source: "manual",
      notes: input.notes?.trim() || null,
    })
    .returning();
  return row;
}

export async function deleteCashUse(id: string) {
  await ensureCashUsesTable();
  await db
    .update(cashUses)
    .set({ deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
    .where(and(eq(cashUses.id, id), isNull(cashUses.deletedAt)));
}

/** Record a Binance crypto-loan balance drop as a debt use. Idempotent on sourceRef. */
export async function recordCryptoLoanPaydown(input: {
  cryptoLoanId: string;
  loanCoin: string;
  previousDebt: number;
  newDebt: number;
  date: string;
}): Promise<void> {
  await ensureCashUsesTable();
  const delta = input.previousDebt - input.newDebt;
  if (delta <= 1e-8) return;
  const sourceRef = `binance:${input.cryptoLoanId}:${input.previousDebt.toFixed(8)}`;
  if (await cashUseSourceExists(sourceRef)) return;
  if (await debtUseAmountExists(input.date, input.loanCoin, delta)) return;
  const { amountUsd, fxRate } = await coinAmountToUsd(input.loanCoin, delta);
  const coin = input.loanCoin.toUpperCase();
  await db.insert(cashUses).values({
    date: input.date,
    category: "debt",
    label: `Binance ${coin} loan`,
    amount: delta,
    currency: coin,
    amountUsd,
    fxRate,
    source: "binance_loan",
    sourceRef,
    notes: `Paid down ${delta} ${coin}`,
  });
}

/** Record one Binance Flexible Loan repayment from repay/history. Idempotent. */
export async function recordBinanceLoanRepayment(input: {
  externalRef: string;
  loanCoin: string;
  repayAmount: number;
  date: string;
  notes?: string;
}): Promise<boolean> {
  await ensureCashUsesTable();
  if (input.repayAmount <= 1e-8) return false;
  if (await cashUseSourceExists(input.externalRef)) return false;
  if (await debtUseAmountExists(input.date, input.loanCoin, input.repayAmount)) {
    return false;
  }
  const { amountUsd, fxRate } = await coinAmountToUsd(
    input.loanCoin,
    input.repayAmount,
  );
  const coin = input.loanCoin.toUpperCase();
  await db.insert(cashUses).values({
    date: input.date,
    category: "debt",
    label: `Binance ${coin} loan`,
    amount: input.repayAmount,
    currency: coin,
    amountUsd,
    fxRate,
    source: "binance_loan",
    sourceRef: input.externalRef,
    notes: input.notes?.trim() || `Repaid ${input.repayAmount} ${coin}`,
  });
  return true;
}

/**
 * Screenshot / known repayments before API sync. Safe to call on every ensure —
 * unique source_ref + amount/date dedupe.
 */
export const KNOWN_BINANCE_LOAN_REPAYMENTS = [
  {
    externalRef: "binance-repay:screenshot:2026-10-30:104.17264",
    loanCoin: "USDT",
    repayAmount: 104.17264,
    date: "2026-10-30",
    notes: "Flexible Regular Repayment (Binance history)",
  },
  {
    externalRef: "binance-repay:screenshot:2026-12-03:141.04152",
    loanCoin: "USDT",
    repayAmount: 141.04152,
    date: "2026-12-03",
    notes: "Flexible Regular Repayment (Binance history)",
  },
  {
    externalRef: "binance-repay:screenshot:2026-12-04:200",
    loanCoin: "USDT",
    repayAmount: 200,
    date: "2026-12-04",
    notes: "Flexible Regular Repayment (Binance history)",
  },
] as const;

export async function seedKnownBinanceLoanRepayments(): Promise<number> {
  let inserted = 0;
  for (const row of KNOWN_BINANCE_LOAN_REPAYMENTS) {
    const ok = await recordBinanceLoanRepayment({ ...row });
    if (ok) inserted += 1;
  }
  return inserted;
}

/** One-off purpose spends the owner already told Folio about. Idempotent. */
export const KNOWN_MANUAL_CASH_USES = [
  {
    externalRef: "manual:2026-12-04:contact-lenses:2200-bob",
    date: "2026-12-04",
    category: "other" as const,
    label: "Contact lenses",
    amount: 2200,
    currency: "BOB" as const,
    notes: "Needed for vision",
  },
] as const;

export async function seedKnownManualCashUses(): Promise<number> {
  let inserted = 0;
  for (const row of KNOWN_MANUAL_CASH_USES) {
    const ok = await recordSeededCashUse(row);
    if (ok) inserted += 1;
  }
  return inserted;
}

export async function seedKnownCashUses(): Promise<number> {
  const debt = await seedKnownBinanceLoanRepayments();
  const manual = await seedKnownManualCashUses();
  return debt + manual;
}

async function recordSeededCashUse(input: {
  externalRef: string;
  date: string;
  category: CashUseCategory;
  label: string;
  amount: number;
  currency: "USD" | "BOB" | "EUR";
  notes?: string;
}): Promise<boolean> {
  await ensureCashUsesTable();
  if (input.amount <= 1e-8) return false;
  if (await cashUseSourceExists(input.externalRef)) return false;
  const { amountUsd, fxRate } = await fiatAmountToUsd(
    input.amount,
    input.currency,
  );
  await db.insert(cashUses).values({
    date: input.date,
    category: input.category,
    label: input.label,
    amount: input.amount,
    currency: input.currency,
    amountUsd,
    fxRate,
    source: "manual",
    sourceRef: input.externalRef,
    notes: input.notes?.trim() || null,
  });
  return true;
}

async function cashUseSourceExists(sourceRef: string): Promise<boolean> {
  const [existing] = await db
    .select({ id: cashUses.id })
    .from(cashUses)
    .where(eq(cashUses.sourceRef, sourceRef))
    .limit(1);
  return Boolean(existing);
}

async function debtUseAmountExists(
  date: string,
  currency: string,
  amount: number,
): Promise<boolean> {
  const rows = await db
    .select({
      amount: cashUses.amount,
      currency: cashUses.currency,
    })
    .from(cashUses)
    .where(
      and(
        isNull(cashUses.deletedAt),
        eq(cashUses.category, "debt"),
        eq(cashUses.date, date),
        eq(cashUses.currency, currency.toUpperCase()),
      ),
    );
  return rows.some((row) => Math.abs(row.amount - amount) < 1e-6);
}
