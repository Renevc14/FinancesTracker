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
} as const;

export const PAGARE_SPLIT = {
  initialPct: 0.05,
  installmentsCount: 36,
} as const;

export type PagareLotTicker = "M-176-15" | "M-176-16";

export type PagareLotTerms = {
  ticker: PagareLotTicker;
  name: string;
  pagareNumber: string;
  surfaceM2: number;
  /** Total to pay in Bs. Late fees are extra and do not count. */
  priceLocalBob: number;
  installmentUsd: number;
  installmentBob: number;
  pagareTotalUsd: number;
};

export const PAGARE_LOTS: Record<PagareLotTicker, PagareLotTerms> = {
  "M-176-15": {
    ticker: "M-176-15",
    name: "Lote M-176 · 15",
    pagareNumber: "50001220",
    surfaceM2: 238.02,
    priceLocalBob: 251349.12,
    installmentUsd: 253.89,
    installmentBob: 2793.79,
    pagareTotalUsd: 9140.04,
  },
  "M-176-16": {
    ticker: "M-176-16",
    name: "Lote M-176 · 16",
    pagareNumber: "50001221",
    surfaceM2: 237.95,
    priceLocalBob: 251275.2,
    installmentUsd: 253.82,
    installmentBob: 2792.02,
    pagareTotalUsd: 9137.52,
  },
};

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function surplusOverCuota(paidBob: number, cuotaBob: number): number {
  if (!Number.isFinite(paidBob) || !Number.isFinite(cuotaBob)) return 0;
  return roundMoney(Math.max(0, paidBob - cuotaBob));
}

/** Amount paid above the fixed cuota is a late fee, not principal. */
export function splitInstallmentAndLateFee(
  paidBob: number,
  cuotaBob: number,
): { installment: number; lateFee: number } {
  const lateFee = surplusOverCuota(paidBob, cuotaBob);
  if (lateFee <= 0) {
    return { installment: roundMoney(paidBob), lateFee: 0 };
  }
  return { installment: roundMoney(cuotaBob), lateFee };
}

export function buildPagarePlan(lot: PagareLotTerms): LandPaymentPlan {
  const initialAmount = roundMoney(lot.priceLocalBob * PAGARE_SPLIT.initialPct);
  const installmentsTotal = roundMoney(
    lot.installmentBob * PAGARE_SPLIT.installmentsCount,
  );
  const balloonAmountLocal = roundMoney(
    lot.priceLocalBob - initialAmount - installmentsTotal,
  );
  return {
    code: `PAGARE-${lot.pagareNumber}-36-PLUS-COMPLETION`,
    pagareNumber: lot.pagareNumber,
    amountCurrency: "BOB",
    interestAnnualPct: 0,
    assignee: AUTOFAST_ASSIGNEE,
    initialPct: PAGARE_SPLIT.initialPct,
    initialDate: PAGARE_DATES.initialDate,
    initialAmount,
    installmentsCount: PAGARE_SPLIT.installmentsCount,
    installmentAmountLocal: lot.installmentBob,
    installmentFrequency: "monthly",
    firstInstallmentDate: PAGARE_DATES.firstInstallmentDate,
    balloonPct:
      lot.priceLocalBob > 0 ? balloonAmountLocal / lot.priceLocalBob : 0,
    balloonAmountLocal,
    balloonOnCompletion: true,
  };
}

export function pagareContractClauses(
  lot: PagareLotTerms,
  extra: Record<string, string> = {},
): Record<string, string> {
  const plan = buildPagarePlan(lot);
  return {
    ...extra,
    pagare: `Nº ${lot.pagareNumber} · 36 × Bs ${lot.installmentBob.toFixed(2)} due the 18th · total Bs ${lot.priceLocalBob.toFixed(2)}`,
    acreedor: `${KORBAN_SELLER} · NIT ${KORBAN_NIT}`,
    endoso: `Endorsed with liability to ${AUTOFAST_ASSIGNEE} on 23 Sep 2026`,
    total: `Contract total Bs ${lot.priceLocalBob.toFixed(2)}. Late fees are extra and do not count toward this total.`,
    mora: "Any amount paid above the fixed cuota is recorded as a late fee and does not reduce the remaining balance.",
    globo: `Balance at completion Bs ${plan.balloonAmountLocal.toFixed(2)} (total − down payment − 36 cuotas), due when the project is finished.`,
    aceleracion:
      "Missing any installment makes the whole pagaré due immediately",
  };
}

export function planCurrency(plan: LandPaymentPlan, fallback = "BOB"): string {
  return plan.amountCurrency ?? fallback;
}
