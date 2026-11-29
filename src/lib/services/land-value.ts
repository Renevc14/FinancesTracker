import type { LandPaymentPlan } from "@/lib/db/schema";

export function contractPricePerM2Local(input: {
  priceLocal: number;
  surfaceM2: number;
}): number {
  return input.surfaceM2 > 0 ? input.priceLocal / input.surfaceM2 : 0;
}

/** USD contract price: pagaré 5/40/55 total when stored, else BOB ÷ FX. */
export function contractPriceUsd(
  input: {
    priceLocal: number;
    priceCurrency: string;
    paymentPlan: LandPaymentPlan;
  },
  bobPerUsd: number,
): number {
  if (input.paymentPlan.totalPriceUsd != null) {
    return input.paymentPlan.totalPriceUsd;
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
