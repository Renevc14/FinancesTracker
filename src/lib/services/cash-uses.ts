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
  /** Override: units of currency per 1 USD (e.g. parallel Bs/USD). */
  fxRate?: number;
  notes?: string;
}): Promise<CashUse> {
  await ensureCashUsesTable();
  let amountUsd: number;
  let fxRate: number;
  if (input.currency === "USD") {
    amountUsd = input.amount;
    fxRate = 1;
  } else if (input.fxRate != null && input.fxRate > 0) {
    fxRate = input.fxRate;
    amountUsd = input.amount / fxRate;
  } else {
    ({ amountUsd, fxRate } = await fiatAmountToUsd(
      input.amount,
      input.currency,
    ));
  }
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
 * Record one Binance Flexible Loan borrow (cash in). Idempotent.
 * Stored as cash_uses.category=loan_in — income for Where cash went, not an outflow.
 */
export async function recordBinanceLoanBorrow(input: {
  externalRef: string;
  loanCoin: string;
  borrowAmount: number;
  date: string;
  notes?: string;
}): Promise<boolean> {
  await ensureCashUsesTable();
  if (input.borrowAmount <= 1e-8) return false;
  if (await cashUseSourceExists(input.externalRef)) return false;
  const { amountUsd, fxRate } = await coinAmountToUsd(
    input.loanCoin,
    input.borrowAmount,
  );
  const coin = input.loanCoin.toUpperCase();
  await db.insert(cashUses).values({
    date: input.date,
    category: "loan_in",
    label: `Binance ${coin} loan draw`,
    amount: input.borrowAmount,
    currency: coin,
    amountUsd,
    fxRate,
    source: "binance_loan_borrow",
    sourceRef: input.externalRef,
    notes: input.notes?.trim() || `Borrowed ${input.borrowAmount} ${coin}`,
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
