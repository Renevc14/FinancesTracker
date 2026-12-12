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
  const [existing] = await db
    .select({ id: cashUses.id })
    .from(cashUses)
    .where(eq(cashUses.sourceRef, sourceRef))
    .limit(1);
  if (existing) return;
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
