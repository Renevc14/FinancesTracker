import type { LandPayment, LandPaymentPlan } from "@/lib/db/schema";
import { planCurrency } from "@/lib/land/pagare-terms";

export type ScheduleItem = {
  label: string;
  concept: string;
  dueDate: string;
  dueLabel?: string;
  amountLocal: number;
  currency: string;
  status: "paid" | "due" | "upcoming" | "overdue";
  installmentNumber?: number;
};

export function addMonths(isoDate: string, months: number): string {
  const d = new Date(isoDate + "T12:00:00");
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function buildSchedule(
  plan: LandPaymentPlan,
  payments: Array<
    Pick<LandPayment, "concept" | "installmentNumber" | "amountLocal">
  >,
  today = new Date().toISOString().slice(0, 10),
): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  const installmentCurrency = planCurrency(plan);
  const paidInstallments = new Set(
    payments
      .filter((p) => p.concept === "installment" && p.installmentNumber != null)
      .map((p) => p.installmentNumber as number),
  );
  const hasInitial = payments.some((p) => p.concept === "initial");
  const hasBalloon = payments.some((p) => p.concept === "balloon");

  if (plan.initialDate) {
    const paidInitial = payments
      .filter((p) => p.concept === "initial")
      .reduce((s, p) => s + p.amountLocal, 0);
    const scheduledInitial = plan.initialAmount ?? paidInitial;
    items.push({
      label: "Down payment",
      concept: "initial",
      dueDate: plan.initialDate,
      amountLocal: hasInitial ? paidInitial : scheduledInitial,
      currency: installmentCurrency,
      status: hasInitial
        ? "paid"
        : plan.initialDate < today
          ? "overdue"
          : plan.initialDate === today
            ? "due"
            : "upcoming",
    });
  }

  const first =
    plan.firstInstallmentDate ??
    (plan.initialDate ? addMonths(plan.initialDate, 1) : undefined);

  if (first) {
    for (let i = 1; i <= plan.installmentsCount; i++) {
      const dueDate = addMonths(first, i - 1);
      const paid = paidInstallments.has(i);
      items.push({
        label: `Installment ${i}`,
        concept: "installment",
        dueDate,
        amountLocal: plan.installmentAmountLocal,
        currency: installmentCurrency,
        installmentNumber: i,
        status: paid
          ? "paid"
          : dueDate < today
            ? "overdue"
            : dueDate === today
              ? "due"
              : "upcoming",
      });
    }
  }

  if (
    plan.balloonOnCompletion ||
    plan.balloonDate ||
    plan.balloonMonthOffset ||
    plan.balloonAmountLocal > 0
  ) {
    const balloonDate = plan.balloonOnCompletion
      ? ""
      : (plan.balloonDate ??
        (first && plan.balloonMonthOffset
          ? addMonths(first, plan.balloonMonthOffset - 1)
          : first
            ? addMonths(first, plan.installmentsCount)
            : today));
    items.push({
      label: "Balance at completion",
      concept: "balloon",
      dueDate: balloonDate,
      dueLabel: plan.balloonOnCompletion
        ? "When the project is finished"
        : undefined,
      amountLocal: plan.balloonAmountLocal,
      currency: installmentCurrency,
      status: hasBalloon
        ? "paid"
        : plan.balloonOnCompletion
          ? "upcoming"
          : balloonDate < today
            ? "overdue"
            : balloonDate === today
              ? "due"
              : "upcoming",
    });
  }

  return items;
}
