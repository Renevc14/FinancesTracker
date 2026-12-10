import type { LandPaymentPlan } from "@/lib/db/schema";

export function contractPricePerM2Local(input: {
  priceLocal: number;
  surfaceM2: number;
}): number {
  return input.surfaceM2 > 0 ? input.priceLocal / input.surfaceM2 : 0;
}

/** USD equivalent of the contract total. Frozen USD/m² beats live FX. Late fees are not part of this. */
export function contractPriceUsd(
  input: {
    priceLocal: number;
    priceCurrency: string;
    surfaceM2?: number;
    paymentPlan: LandPaymentPlan;
  },
  bobPerUsd: number,
): number {
  const frozen = input.paymentPlan.frozenUsdPerM2;
  if (frozen != null && (input.surfaceM2 ?? 0) > 0) {
    return Math.round(frozen * (input.surfaceM2 as number) * 100) / 100;
  }
  if (input.priceCurrency === "USD") return input.priceLocal;
  return bobPerUsd > 0 ? input.priceLocal / bobPerUsd : 0;
}

export function paymentToUsd(input: {
  amountLocal: number;
  localCurrency: string;
  fxRate: number;
}): number {
  if (input.localCurrency.toUpperCase() === "USD") return input.amountLocal;
  return input.fxRate > 0 ? input.amountLocal / input.fxRate : 0;
}

export function paymentToBob(input: {
  amountLocal: number;
  localCurrency: string;
  fxRate: number;
  discountLocal?: number | null;
}): number {
  const gross = input.amountLocal + (input.discountLocal ?? 0);
  if (input.localCurrency.toUpperCase() === "BOB") return gross;
  return gross * (input.fxRate > 0 ? input.fxRate : 0);
}

export type PrincipalPayment = {
  amountLocal: number;
  localCurrency: string;
  fxRate: number;
  amountUsd: number;
  discountLocal?: number | null;
};

/** Remaining contract principal. Late fees are not principal. */
export function remainingContract(
  input: {
    priceLocal: number;
    priceCurrency: string;
    principalPayments: PrincipalPayment[];
    frozenUsd?: number;
  },
  bobPerUsd: number,
): {
  paidLocal: number;
  paidUsd: number;
  remainingLocal: number;
  remainingUsd: number;
  paidPct: number;
} {
  const paidLocal = input.principalPayments.reduce(
    (s, p) => s + paymentToBob(p),
    0,
  );
  const paidUsd = input.principalPayments.reduce((s, p) => s + p.amountUsd, 0);
  if (input.priceCurrency === "USD") {
    const remainingUsd = Math.max(0, input.priceLocal - paidUsd);
    return {
      paidLocal,
      paidUsd,
      remainingUsd,
      remainingLocal: remainingUsd * (bobPerUsd > 0 ? bobPerUsd : 0),
      paidPct: input.priceLocal > 0 ? (paidUsd / input.priceLocal) * 100 : 0,
    };
  }
  const remainingLocal = Math.max(0, input.priceLocal - paidLocal);
  const remainingUsd =
    input.frozenUsd != null && input.priceLocal > 0
      ? remainingLocal * (input.frozenUsd / input.priceLocal)
      : bobPerUsd > 0
        ? remainingLocal / bobPerUsd
        : 0;
  return {
    paidLocal,
    paidUsd,
    remainingLocal,
    remainingUsd,
    paidPct: input.priceLocal > 0 ? (paidLocal / input.priceLocal) * 100 : 0,
  };
}

export function isStillFrozenMark(input: {
  estimatedValueUsd: number | null;
  surfaceM2: number;
  paymentPlan?: LandPaymentPlan;
}): boolean {
  const frozen = input.paymentPlan?.frozenUsdPerM2;
  if (
    frozen == null ||
    input.estimatedValueUsd == null ||
    input.surfaceM2 <= 0
  ) {
    return false;
  }
  return Math.abs(input.estimatedValueUsd / input.surfaceM2 - frozen) < 0.02;
}

/** Current Bs/m². If the mark is still the frozen USD/m², use frozen Bs/m² — do not revalue at live FX. */
export function currentPricePerM2Local(
  input: {
    estimatedValueUsd: number | null;
    surfaceM2: number;
    priceLocal?: number;
    paymentPlan?: LandPaymentPlan;
  },
  bobPerUsd: number,
): number | null {
  if (input.surfaceM2 <= 0) return null;
  if (isStillFrozenMark(input) && input.priceLocal != null) {
    return input.priceLocal / input.surfaceM2;
  }
  if (input.estimatedValueUsd == null || bobPerUsd <= 0) {
    return null;
  }
  return (input.estimatedValueUsd * bobPerUsd) / input.surfaceM2;
}

/** NAV land slice: paid cost, or current lot value minus unpaid contract. */
export function landEquityUsd(input: {
  paidUsd: number;
  remainingUsd: number;
  estimatedValueUsd: number | null;
}): number {
  if (input.estimatedValueUsd == null) return input.paidUsd;
  return Math.max(0, input.estimatedValueUsd - input.remainingUsd);
}

/** Principal paid in the frozen USD series (Bs × frozen total / contract Bs). */
export function frozenPrincipalUsd(input: {
  paidLocal: number;
  priceLocal: number;
  frozenUsd: number;
}): number {
  if (input.priceLocal <= 0) return 0;
  return input.paidLocal * (input.frozenUsd / input.priceLocal);
}

/**
 * USD P/L of a lot vs dollars actually spent on principal (not mora).
 *
 * Salary is USD; the debt is frozen Bs at 12 Bs/USD. Paying that Bs at a
 * higher parallel FX (e.g. 12.3) retires more contract-USD than it costs in
 * salary-USD — a gain, not a loss. Late fees are extra Bs and must stay out
 * of `principalPaidUsd`.
 *
 * While the mark is 88 USD/m² this gap is only FX. After a live mark it also
 * includes land appreciation.
 */
export function landUnrealizedPnlUsd(input: {
  equityUsd: number;
  principalPaidUsd: number;
  estimatedValueUsd: number | null;
}): number {
  if (input.estimatedValueUsd == null) return 0;
  return input.equityUsd - input.principalPaidUsd;
}
