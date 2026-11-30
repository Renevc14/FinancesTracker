import { z } from "zod";
import type { LandLotDetail } from "@/lib/services/land";
import type { ScheduleItem } from "@/lib/land/schedule";
import { FROZEN_USD_PER_M2 } from "@/lib/land/pagare-terms";
import { roundMoney, roundPct } from "@/lib/mcp/money";
import { daysUntil } from "@/lib/services/market";

export const LOT_STATUS_DESCRIPTION = `Returns Berchatti lot status: contract total, paid, remaining, cuotas, next payment, balloon. One item per lot.

Semantics (do not infer otherwise):
- Contract totals and remaining are in Bs. USD fields use the frozen contract mark (USD 88/m² = 1,056 Bs/m² at Bs 12/USD), not the live parallel FX.
- paid_bs / remaining_bs count principal only (reservation, initial, installment, balloon). late_fee (mora) is cash out and does NOT reduce remaining — use get_lot_payments for mora rows.
- balloon.date is always null: the contract vests the remainder "when the project is finished", not on a calendar date. Do not treat it as overdue or as a deadline. balloon.due_label is "When the project is finished".
- next_payment is the next billed cuota (18th of the month), never the balloon.
- lot_id is the ticker (M-176-15 / M-176-16) or the asset UUID.`;

export const lotStatusInputSchema = z.object({
  lot_id: z
    .string()
    .optional()
    .describe("Ticker like M-176-15 or asset UUID. Omit for both lots."),
});

export type LotStatusRow = {
  id: string;
  name: string;
  pagare_number: string | null;
  status: string;
  surface_m2: number;
  frozen_usd_per_m2: number;
  total_bs: number;
  total_usd_frozen: number;
  paid_bs: number;
  paid_usd: number;
  remaining_bs: number;
  remaining_usd: number;
  pct_paid: number;
  installments: {
    total: number;
    paid: number;
    remaining: number;
    monthly_amount_bs: number;
  };
  next_payment: {
    date: string;
    amount_bs: number;
    days_until: number;
  } | null;
  balloon: {
    date: null;
    due_label: string;
    amount_bs: number;
    amount_usd_frozen: number;
  };
};

export type LotStatusResult = {
  as_of: string;
  lots: LotStatusRow[];
};

export function matchesLotId(lot: LandLotDetail, lotId: string): boolean {
  const q = lotId.trim().toUpperCase();
  return (
    lot.asset.ticker.toUpperCase() === q ||
    lot.asset.id.toUpperCase() === q ||
    lot.asset.id === lotId.trim()
  );
}

export function buildLotStatus(lot: LandLotDetail): LotStatusRow {
  const plan = lot.contract.paymentPlan;
  const installments = lot.schedule.filter((s) => s.concept === "installment");
  const paidInstallments = installments.filter((s) => s.status === "paid").length;
  const balloonItem = lot.schedule.find((s) => s.concept === "balloon");
  const next = nextCuota(lot.schedule);
  const frozenUsd =
    plan.frozenUsdPerM2 ?? FROZEN_USD_PER_M2;
  const totalUsdFrozen = roundMoney(frozenUsd * lot.contract.surfaceM2);
  const balloonBs = balloonItem?.amountLocal ?? plan.balloonAmountLocal;

  return {
    id: lot.asset.ticker,
    name: lot.asset.name,
    pagare_number: plan.pagareNumber ?? null,
    status: lot.contract.status,
    surface_m2: lot.contract.surfaceM2,
    frozen_usd_per_m2: frozenUsd,
    total_bs: roundMoney(lot.contract.priceLocal),
    total_usd_frozen: totalUsdFrozen,
    paid_bs: roundMoney(lot.paidLocal),
    paid_usd: roundMoney(lot.paidUsd),
    remaining_bs: roundMoney(lot.remainingLocal),
    remaining_usd: roundMoney(lot.remainingUsd),
    pct_paid: roundPct(lot.paidPct),
    installments: {
      total: plan.installmentsCount,
      paid: paidInstallments,
      remaining: Math.max(0, plan.installmentsCount - paidInstallments),
      monthly_amount_bs: roundMoney(plan.installmentAmountLocal),
    },
    next_payment: next
      ? {
          date: next.dueDate,
          amount_bs: roundMoney(next.amountLocal),
          days_until: daysUntil(next.dueDate),
        }
      : null,
    balloon: {
      date: null,
      due_label:
        balloonItem?.dueLabel ?? "When the project is finished",
      amount_bs: roundMoney(balloonBs),
      amount_usd_frozen: roundMoney(
        lot.contract.priceLocal > 0
          ? balloonBs * (totalUsdFrozen / lot.contract.priceLocal)
          : 0,
      ),
    },
  };
}

function nextCuota(schedule: ScheduleItem[]): ScheduleItem | null {
  const open = schedule.filter(
    (s) =>
      s.concept === "installment" &&
      (s.status === "due" || s.status === "overdue" || s.status === "upcoming"),
  );
  open.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return open[0] ?? null;
}

export { LOT_STATUS_DESCRIPTION as LOT_PAYMENTS_CROSS_REF };
