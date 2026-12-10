import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  assets,
  bankAccounts,
  bankBalanceSnapshots,
  cryptoLoans,
  fxRates,
  landContracts,
  landPayments,
  priceSnapshots,
  transactions,
  walletSnapshots,
  type AssetClass,
  type DisplayCurrency,
  isLandPrincipalConcept,
} from "@/lib/db/schema";
import {
  ensureBerchattiPagareTerms,
  ensureOverCuotaLateFees,
} from "@/lib/land/ensure-pagare";
import { planCurrency } from "@/lib/land/pagare-terms";
import {
  contractPriceUsd,
  frozenPrincipalUsd,
  isStillFrozenMark,
  landEquityUsd,
  landUnrealizedPnlUsd,
  remainingContract,
} from "@/lib/services/land-value";

export type WalletSlice = {
  key: "spot" | "earn" | "funding" | "collateral";
  label: string;
  quantity: number;
  kind: "balance" | "pledge";
  hint?: string;
};

export type HoldingRow = {
  assetId: string;
  ticker: string;
  name: string;
  class: AssetClass;
  quantity: number;
  investedUsd: number;
  priceUsd: number | null;
  priceDate: string | null;
  marketValueUsd: number;
  pnlUsd: number;
  pnlPct: number;
  custodyLabel: string | null;
  wallets: WalletSlice[];
  displayQuantity: number;
  /** Mora in Bs. Not a holdings P/L. */
  lateFeeLocal?: number;
  frozenMark?: boolean;
};

export type ClassBreakdown = {
  class: AssetClass;
  investedUsd: number;
  marketValueUsd: number;
  weightPct: number;
};

export type DashboardKpis = {
  totalInvestedUsd: number;
  totalMarketValueUsd: number;
  pnlUsd: number;
  pnlPct: number;
  landPaidUsd: number;
  landCommittedUsd: number;
  landRemainingUsd: number;
  landEstimatedValueUsd: number;
  landEquityUsd: number;
  landLateFeeLocal: number;
  landFrozenMark: boolean;
  /** Principal actually spent in payment-FX USD (salary dollars). */
  landSpentUsd: number;
  lastUpdated: string | null;
  holdings: HoldingRow[];
  byClass: ClassBreakdown[];
  recentTransactions: Array<{
    id: string;
    date: string;
    ticker: string;
    type: string;
    totalUsd: number;
  }>;
  nextLandPayment: {
    landTicker: string;
    dueDate: string;
    amountLocal: number;
    currency: string;
  } | null;
  displayCurrency: DisplayCurrency;
  fxToDisplay: number;
  debtUsd: number;
  grossMarketValueUsd: number;
  loans: Array<{
    loanCoin: string;
    totalDebt: number;
    debtUsd: number;
    collateralCoin: string;
    collateralAmount: number;
    currentLtv: number | null;
  }>;
};

async function getLatestFx(
  from: string,
  to: string,
): Promise<number> {
  if (from === to) return 1;
  const row = await db.query.fxRates.findFirst({
    where: and(eq(fxRates.fromCurrency, from), eq(fxRates.toCurrency, to)),
    orderBy: [desc(fxRates.date)],
  });
  if (row) return row.rate;

  const inverse = await db.query.fxRates.findFirst({
    where: and(eq(fxRates.fromCurrency, to), eq(fxRates.toCurrency, from)),
    orderBy: [desc(fxRates.date)],
  });
  if (inverse && inverse.rate !== 0) return 1 / inverse.rate;
  return 1;
}

export async function getDisplayFx(currency: DisplayCurrency): Promise<number> {
  if (currency === "USD") return 1;
  return getLatestFx("USD", currency);
}

export async function getPortfolioDashboard(): Promise<DashboardKpis> {
  await ensureBerchattiPagareTerms();
  await ensureOverCuotaLateFees();
  const config = await db.query.userConfig.findFirst();
  const displayCurrency = config?.displayCurrency ?? "USD";
  const fxToDisplay = await getDisplayFx(displayCurrency);

  const allAssets = await db
    .select()
    .from(assets)
    .where(isNull(assets.deletedAt));

  const financialAssets = allAssets.filter((a) => a.class !== "land");
  const landAssets = allAssets.filter((a) => a.class === "land");

  const wallets = await db.select().from(walletSnapshots);
  const walletByAsset = new Map(wallets.map((w) => [w.asset.toUpperCase(), w]));

  const holdings: HoldingRow[] = [];

  for (const asset of financialAssets) {
    const txs = await db
      .select()
      .from(transactions)
      .where(
        and(eq(transactions.assetId, asset.id), isNull(transactions.deletedAt)),
      );

    let quantity = 0;
    let investedUsd = 0;

    for (const tx of txs) {
      if (
        tx.type === "buy" ||
        tx.type === "transfer_in" ||
        tx.type === "reward" ||
        tx.type === "dividend" ||
        tx.type === "adjustment"
      ) {
        quantity += tx.quantity;
        if (tx.type === "buy") investedUsd += tx.totalUsd;
      } else if (tx.type === "sell" || tx.type === "transfer_out") {
        const costBasisPerUnit = quantity > 0 ? investedUsd / quantity : 0;
        quantity -= tx.quantity;
        if (tx.type === "sell") {
          investedUsd -= costBasisPerUnit * tx.quantity;
        }
      }
    }

    const wallet = walletByAsset.get(asset.ticker.toUpperCase());
    const apiQty = walletTotal(wallet);
    if (asset.class === "stable" && apiQty > 1e-12) {
      quantity = apiQty;
      if (investedUsd <= 1e-12) investedUsd = apiQty;
    }

    if (Math.abs(quantity) < 1e-12 && investedUsd === 0) continue;

    const latestPrice = await db.query.priceSnapshots.findFirst({
      where: eq(priceSnapshots.assetId, asset.id),
      orderBy: [desc(priceSnapshots.date)],
    });

    const priceUsd =
      latestPrice?.priceUsd ??
      (asset.class === "stable" ? 1 : null);
    const marketValueUsd = priceUsd !== null ? quantity * priceUsd : investedUsd;
    const pnlUsd = marketValueUsd - investedUsd;
    const pnlPct = investedUsd !== 0 ? (pnlUsd / investedUsd) * 100 : 0;
    holdings.push({
      assetId: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      class: asset.class,
      quantity,
      investedUsd,
      priceUsd,
      priceDate: latestPrice?.date ?? null,
      marketValueUsd,
      pnlUsd,
      pnlPct,
      custodyLabel: custodyLabelFor(wallet),
      wallets: walletSlices(wallet),
      displayQuantity: displayQty(wallet, quantity),
    });
  }

  const financialInvested = holdings.reduce((s, h) => s + h.investedUsd, 0);
  const financialValue = holdings.reduce((s, h) => s + h.marketValueUsd, 0);

  const contracts = await db
    .select()
    .from(landContracts)
    .where(isNull(landContracts.deletedAt));

  const payments = await db
    .select()
    .from(landPayments)
    .where(isNull(landPayments.deletedAt));

  const landLateFeeLocal = payments
    .filter((p) => p.concept === "late_fee")
    .reduce((s, p) => s + p.amountLocal, 0);

  const bobPerUsd = await getLatestFx("USD", "BOB");
  const landCommittedUsdConverted = contracts.reduce(
    (s, c) => s + contractPriceUsd(c, bobPerUsd),
    0,
  );

  const landEstimatedValueUsd = contracts.reduce(
    (s, c) => s + (c.estimatedValueUsd ?? contractPriceUsd(c, bobPerUsd)),
    0,
  );
  let landRemainingUsd = 0;
  let landEquityUsdTotal = 0;
  let landPaidUsd = 0;
  let landSpentUsd = 0;
  let landFrozenMark = true;
  for (const asset of landAssets) {
    const lotPays = payments.filter((p) => p.landAssetId === asset.id);
    const principal = lotPays.filter((p) =>
      isLandPrincipalConcept(p.concept),
    );
    const spentUsd = principal.reduce((s, p) => s + p.amountUsd, 0);
    const contract = contracts.find((c) => c.landAssetId === asset.id);
    const latestPrice = await db.query.priceSnapshots.findFirst({
      where: eq(priceSnapshots.assetId, asset.id),
      orderBy: [desc(priceSnapshots.date)],
    });
    const remaining = contract
      ? remainingContract(
          {
            priceLocal: contract.priceLocal,
            priceCurrency: contract.priceCurrency,
            principalPayments: principal,
            frozenUsd: contractPriceUsd(contract, bobPerUsd),
          },
          bobPerUsd,
        )
      : null;
    const remainingUsd = remaining?.remainingUsd ?? 0;
    landRemainingUsd += remainingUsd;
    const frozenUsd = contract
      ? contractPriceUsd(contract, bobPerUsd)
      : 0;
    const estimatedValueUsd =
      latestPrice != null && contract
        ? latestPrice.priceUsd * contract.surfaceM2
        : (contract?.estimatedValueUsd ?? (frozenUsd > 0 ? frozenUsd : null));
    const frozen = Boolean(
      contract &&
        isStillFrozenMark({
          estimatedValueUsd,
          surfaceM2: contract.surfaceM2,
          paymentPlan: contract.paymentPlan,
        }),
    );
    if (contract && estimatedValueUsd != null && !frozen) {
      landFrozenMark = false;
    }
    const contractPaidUsd =
      frozen && contract && remaining
        ? frozenPrincipalUsd({
            paidLocal: remaining.paidLocal,
            priceLocal: contract.priceLocal,
            frozenUsd,
          })
        : spentUsd;
    const equityUsd = landEquityUsd({
      paidUsd: contractPaidUsd,
      remainingUsd,
      estimatedValueUsd,
    });
    landEquityUsdTotal += equityUsd;
    landPaidUsd += contractPaidUsd;
    landSpentUsd += spentUsd;
    if (spentUsd <= 0 && equityUsd <= 0) continue;
    const surface = contract?.surfaceM2 ?? 1;
    const priceUsd = latestPrice?.priceUsd ?? null;
    const pnlUsd = landUnrealizedPnlUsd({
      equityUsd,
      principalPaidUsd: spentUsd,
      estimatedValueUsd,
    });
    const lateFeeLocal = lotPays
      .filter((p) => p.concept === "late_fee")
      .reduce((s, p) => s + p.amountLocal, 0);
    holdings.push({
      assetId: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      class: "land",
      quantity: surface,
      investedUsd: spentUsd,
      priceUsd,
      priceDate: lotPays[0]?.date ?? null,
      marketValueUsd: equityUsd,
      pnlUsd,
      pnlPct: spentUsd !== 0 ? (pnlUsd / spentUsd) * 100 : 0,
      custodyLabel: null,
      wallets: [],
      displayQuantity: surface,
      lateFeeLocal,
      frozenMark: frozen,
    });
  }
  if (landAssets.length === 0) landFrozenMark = false;

  const accounts = await db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.active, true));
  for (const account of accounts) {
    const latest = await db.query.bankBalanceSnapshots.findFirst({
      where: eq(bankBalanceSnapshots.accountId, account.id),
      orderBy: [desc(bankBalanceSnapshots.date)],
    });
    if (!latest || latest.balanceUsd <= 0) continue;
    holdings.push({
      assetId: account.id,
      ticker: account.name,
      name: account.bank,
      class: "cash",
      quantity: latest.balanceLocal,
      investedUsd: latest.balanceUsd,
      priceUsd: null,
      priceDate: latest.date,
      marketValueUsd: latest.balanceUsd,
      pnlUsd: 0,
      pnlPct: 0,
      custodyLabel: null,
      wallets: [],
      displayQuantity: latest.balanceLocal,
    });
  }

  const cashUsd = holdings
    .filter((h) => h.class === "cash")
    .reduce((s, h) => s + h.marketValueUsd, 0);

  const openLoans = await db
    .select()
    .from(cryptoLoans)
    .where(
      and(eq(cryptoLoans.status, "ongoing"), isNull(cryptoLoans.deletedAt)),
    );
  const loans = openLoans.map((loan) => {
    const debtUsd = debtToUsd(
      loan.loanCoin,
      loan.totalDebt,
      holdings,
    );
    return {
      loanCoin: loan.loanCoin,
      totalDebt: loan.totalDebt,
      debtUsd,
      collateralCoin: loan.collateralCoin,
      collateralAmount: loan.collateralAmount,
      currentLtv: loan.currentLtv,
    };
  });
  const debtUsd = loans.reduce((s, l) => s + l.debtUsd, 0);

  const grossMarketValueUsd = financialValue + landEquityUsdTotal + cashUsd;
  const totalInvestedUsd = financialInvested + landSpentUsd + cashUsd;
  // Personal loans (money lent to others) stay off-balance and never enter NAV.
  const totalMarketValueUsd = grossMarketValueUsd - debtUsd;
  const pnlUsd = totalMarketValueUsd - totalInvestedUsd;
  const pnlPct =
    totalInvestedUsd !== 0 ? (pnlUsd / totalInvestedUsd) * 100 : 0;

  const classMap = new Map<AssetClass, { invested: number; value: number }>();
  for (const h of holdings) {
    const cur = classMap.get(h.class) ?? { invested: 0, value: 0 };
    cur.invested += h.investedUsd;
    cur.value += h.marketValueUsd;
    classMap.set(h.class, cur);
  }

  const byClass: ClassBreakdown[] = [...classMap.entries()].map(
    ([cls, v]) => ({
      class: cls,
      investedUsd: v.invested,
      marketValueUsd: v.value,
      weightPct:
        grossMarketValueUsd > 0
          ? (v.value / grossMarketValueUsd) * 100
          : 0,
    }),
  );

  const recent = await db
    .select({
      id: transactions.id,
      date: transactions.date,
      type: transactions.type,
      totalUsd: transactions.totalUsd,
      ticker: assets.ticker,
    })
    .from(transactions)
    .innerJoin(assets, eq(transactions.assetId, assets.id))
    .where(
      and(isNull(transactions.deletedAt), ne(transactions.type, "reward")),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(8);

  // Next installment heuristic from contracts
  let nextLandPayment: DashboardKpis["nextLandPayment"] = null;
  for (const contract of contracts) {
    const asset = landAssets.find((a) => a.id === contract.landAssetId);
    const plan = contract.paymentPlan;
    if (!asset || !plan?.firstInstallmentDate) continue;
    const paidInstallments = payments.filter(
      (p) =>
        p.landAssetId === contract.landAssetId &&
        p.concept === "installment",
    ).length;
    if (paidInstallments >= contract.paymentPlan.installmentsCount) continue;

    const start = new Date(
      contract.paymentPlan.firstInstallmentDate + "T12:00:00",
    );
    const due = new Date(start);
    due.setMonth(due.getMonth() + paidInstallments);
    const dueDate = due.toISOString().slice(0, 10);

    if (
      !nextLandPayment ||
      dueDate < nextLandPayment.dueDate
    ) {
      nextLandPayment = {
        landTicker: asset.ticker,
        dueDate,
        amountLocal: contract.paymentPlan.installmentAmountLocal,
        currency: planCurrency(contract.paymentPlan, contract.priceCurrency),
      };
    }
  }

  const lastTx = recent[0]?.date ?? null;
  const lastPay = payments.sort((a, b) => b.date.localeCompare(a.date))[0]
    ?.date;
  const lastUpdated =
    [lastTx, lastPay].filter(Boolean).sort().reverse()[0] ?? null;

  return {
    totalInvestedUsd,
    totalMarketValueUsd,
    pnlUsd,
    pnlPct,
    landPaidUsd,
    landCommittedUsd: landCommittedUsdConverted,
    landRemainingUsd,
    landEstimatedValueUsd,
    landEquityUsd: landEquityUsdTotal,
    landLateFeeLocal,
    landFrozenMark,
    landSpentUsd,
    lastUpdated,
    holdings,
    byClass,
    recentTransactions: recent,
    nextLandPayment,
    displayCurrency,
    fxToDisplay,
    debtUsd,
    grossMarketValueUsd,
    loans,
  };
}

export function convertFromUsd(amountUsd: number, fxToDisplay: number): number {
  return amountUsd * fxToDisplay;
}

const WALLET_LABEL: Record<WalletSlice["key"], string> = {
  spot: "Spot",
  earn: "Earn",
  funding: "Funding",
  collateral: "Collateral",
};

function walletSlices(
  wallet:
    | {
        spot: number;
        earn: number;
        funding: number;
        collateral: number;
      }
    | undefined,
): WalletSlice[] {
  if (!wallet) return [];
  // Binance's asset row keeps pledged Flexible Earn under Earn, not a
  // separate wallet. The loan card still shows the pledged amount.
  const earnQty = wallet.earn + wallet.collateral;
  const out: WalletSlice[] = [];
  if (earnQty > 1e-12) {
    out.push({
      key: "earn",
      label: WALLET_LABEL.earn,
      quantity: earnQty,
      kind: wallet.collateral > 1e-12 ? "pledge" : "balance",
      hint:
        wallet.collateral > 1e-12
          ? "Includes loan collateral"
          : undefined,
    });
  }
  for (const key of ["spot", "funding"] as const) {
    if (wallet[key] > 1e-12) {
      out.push({
        key,
        label: WALLET_LABEL[key],
        quantity: wallet[key],
        kind: "balance",
      });
    }
  }
  return out;
}

function walletTotal(
  wallet:
    | {
        spot: number;
        earn: number;
        funding: number;
        collateral: number;
      }
    | undefined,
): number {
  if (!wallet) return 0;
  return wallet.spot + wallet.earn + wallet.funding + wallet.collateral;
}

function displayQty(
  wallet:
    | {
        spot: number;
        earn: number;
        funding: number;
        collateral: number;
      }
    | undefined,
  ledgerQty: number,
): number {
  const api = walletTotal(wallet);
  return api > 1e-12 ? api : ledgerQty;
}

function custodyLabelFor(
  wallet:
    | {
        spot: number;
        earn: number;
        funding: number;
        collateral: number;
      }
    | undefined,
): string | null {
  if (!wallet) return null;
  const parts: string[] = [];
  if (wallet.earn + wallet.collateral > 1e-12) parts.push("Earn");
  if (wallet.funding > 1e-12) parts.push("Funding");
  if (wallet.spot > 1e-12) parts.push("Spot");
  return parts.length > 0 ? parts.join(" · ") : null;
}

function debtToUsd(
  loanCoin: string,
  totalDebt: number,
  holdings: HoldingRow[],
): number {
  const ticker = loanCoin.toUpperCase();
  if (["USDT", "USDC", "BUSD", "FDUSD", "USD"].includes(ticker)) {
    return totalDebt;
  }
  const holding = holdings.find((h) => h.ticker.toUpperCase() === ticker);
  if (holding?.priceUsd) return totalDebt * holding.priceUsd;
  return totalDebt;
}
