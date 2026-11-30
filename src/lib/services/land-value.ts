import type { LandPaymentPlan } from "@/lib/db/schema";

export function contractPricePerM2Local(input: {
  priceLocal: number;
  surfaceM2: number;
}): number {
  return input.surfaceM2 > 0 ? input.priceLocal / input.surfaceM2 : 0;
}

/** USD equivalent of the Bs (or USD) contract total. Late fees are not part of this. */
export function contractPriceUsd(
  input: {
    priceLocal: number;
    priceCurrency: string;
    paymentPlan: LandPaymentPlan;
  },
  bobPerUsd: number,
): number {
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
  return {
    paidLocal,
    paidUsd,
    remainingLocal,
    remainingUsd: bobPerUsd > 0 ? remainingLocal / bobPerUsd : 0,
    paidPct: input.priceLocal > 0 ? (paidLocal / input.priceLocal) * 100 : 0,
  };
}

export function currentPricePerM2Local(
  input: { estimatedValueUsd: number | null; surfaceM2: number },
  bobPerUsd: number,
): number | null {
  if (input.estimatedValueUsd == null || input.surfaceM2 <= 0 || bobPerUsd <= 0) {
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
