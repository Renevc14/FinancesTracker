import type { LandPaymentPlan } from "@/lib/db/schema";

/** Official creditor on the signed pagarés (not Menorah). */
export const KORBAN_SELLER =
  "Empresa de Desarrollos Inmobiliarios Korban S.R.L.";
export const KORBAN_NIT = "280022021";
export const AUTOFAST_ASSIGNEE = "Empresa Administradora Autofast S.A.";

export const PAGARE_DATES = {
  /** Printed date on both pagarés (handwritten 30/09/26 on the cover). */
  signingDate: "2026-09-23",
  initialDate: "2026-09-23",
  firstInstallmentDate: "2026-10-18",
  lastInstallmentDate: "2029-09-18",
  balloonDate: "2029-10-18",
} as const;

export const PAGARE_SPLIT = {
  initialPct: 0.05,
  installmentPct: 0.4,
  balloonPct: 0.55,
  installmentsCount: 36,
} as const;

export type PagareLotTicker = "M-176-15" | "M-176-16";

export type PagareLotTerms = {
  ticker: PagareLotTicker;
  name: string;
  pagareNumber: string;
  surfaceM2: number;
  priceLocalBob: number;
  installmentUsd: number;
  pagareTotalUsd: number;
};

/**
 * Signed pagarés 50001220 (lot 15) and 50001221 (lot 16).
 * 36 equal USD notes = 40% of the AutoFast 5/40/55 plan; balloon is the 55%.
 */
export const PAGARE_LOTS: Record<PagareLotTicker, PagareLotTerms> = {
  "M-176-15": {
    ticker: "M-176-15",
    name: "Lote M-176 · 15",
    pagareNumber: "50001220",
    surfaceM2: 238.02,
    priceLocalBob: 314186.4,
    installmentUsd: 253.89,
    pagareTotalUsd: 9140.04,
  },
  "M-176-16": {
    ticker: "M-176-16",
    name: "Lote M-176 · 16",
    pagareNumber: "50001221",
    surfaceM2: 237.95,
    priceLocalBob: 314094,
    installmentUsd: 253.82,
    pagareTotalUsd: 9137.52,
  },
};

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function totalPriceUsdFromPagare(pagareTotalUsd: number): number {
  return roundMoney(pagareTotalUsd / PAGARE_SPLIT.installmentPct);
}

export function buildPagarePlan(lot: PagareLotTerms): LandPaymentPlan {
  const totalPriceUsd = totalPriceUsdFromPagare(lot.pagareTotalUsd);
  return {
    code: `PAGARE-${lot.pagareNumber}-36-5-40-55`,
    pagareNumber: lot.pagareNumber,
    amountCurrency: "USD",
    interestAnnualPct: 0,
    lateInterestAnnualPct: 0.1,
    assignee: AUTOFAST_ASSIGNEE,
    totalPriceUsd,
    initialPct: PAGARE_SPLIT.initialPct,
    initialDate: PAGARE_DATES.initialDate,
    initialAmount: roundMoney(totalPriceUsd * PAGARE_SPLIT.initialPct),
    installmentsCount: PAGARE_SPLIT.installmentsCount,
    installmentAmountLocal: lot.installmentUsd,
    installmentFrequency: "monthly",
    firstInstallmentDate: PAGARE_DATES.firstInstallmentDate,
    balloonPct: PAGARE_SPLIT.balloonPct,
    balloonAmountLocal: roundMoney(totalPriceUsd * PAGARE_SPLIT.balloonPct),
    balloonDate: PAGARE_DATES.balloonDate,
    balloonMonthOffset: 37,
  };
}

export function pagareContractClauses(
  lot: PagareLotTerms,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    pagare: `Nº ${lot.pagareNumber} · 36 × USD ${lot.installmentUsd.toFixed(2)} due the 18th · total USD ${lot.pagareTotalUsd.toFixed(2)}`,
    acreedor: `${KORBAN_SELLER} · NIT ${KORBAN_NIT}`,
    endoso: `Endorsed with liability to ${AUTOFAST_ASSIGNEE} on 23 Sep 2026`,
    interes: "0% annual; late interest 10% a year on the outstanding balance",
    aceleracion:
      "Missing any installment makes the whole pagaré due immediately",
    ...extra,
  };
}

export function planCurrency(plan: LandPaymentPlan, fallback = "BOB"): string {
  return plan.amountCurrency ?? fallback;
}
