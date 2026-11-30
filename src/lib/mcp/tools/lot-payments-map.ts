import { z } from "zod";
import { isLandPrincipalConcept } from "@/lib/db/schema";
import { addDaysIso, roundMoney } from "@/lib/mcp/money";
import { sanitizeNote } from "@/lib/mcp/sanitize";

export const LOT_PAYMENTS_DESCRIPTION = `Returns lot payment history: date, lote, concept, Bs, FX stored on the row, and USD equivalent.

Semantics (do not infer otherwise):
- concept late_fee is mora (surplus over the fixed cuota). It is cash out and does NOT reduce remaining principal.
- amount_usd and fx_rate are the values stored when the payment was recorded, not live FX.
- Default months_back=12. Does not include financial (crypto/stock) transactions — those are get_recent_transactions.`;

export const lotPaymentsInputSchema = z.object({
  lot_id: z
    .string()
    .optional()
    .describe("Ticker like M-176-15 or asset UUID."),
  months_back: z
    .number()
    .int()
    .min(1)
    .max(60)
    .optional()
    .describe("Default 12."),
});

export type LotPaymentRow = {
  date: string;
  lot_id: string;
  concept: string;
  amount_bs: number;
  fx_rate: number;
  amount_usd: number;
  method: string;
  notes: string | null;
  counts_toward_principal: boolean;
};

export type LotPaymentsResult = {
  as_of: string;
  filters_applied: { lot_id: string | null; months_back: number };
  payments: LotPaymentRow[];
  summary: {
    count: number;
    principal_bs: number;
    late_fee_bs: number;
    total_cash_bs: number;
    total_cash_usd: number;
  };
};

export type PaymentForMap = {
  date: string;
  concept: string;
  amountLocal: number;
  fxRate: number;
  amountUsd: number;
  paymentMethod: string;
  notes: string | null;
  ticker: string;
};

export function buildLotPayments(input: {
  asOf: string;
  asOfDate: string;
  monthsBack: number;
  lotId: string | null;
  rows: PaymentForMap[];
}): LotPaymentsResult {
  const cutoff = addDaysIso(input.asOfDate, -(input.monthsBack * 31));
  const payments = input.rows
    .filter((p) => p.date >= cutoff)
    .map((p) => ({
      date: p.date,
      lot_id: p.ticker,
      concept: p.concept,
      amount_bs: roundMoney(p.amountLocal),
      fx_rate: p.fxRate,
      amount_usd: roundMoney(p.amountUsd),
      method: p.paymentMethod,
      notes: sanitizeNote(p.notes),
      counts_toward_principal: isLandPrincipalConcept(p.concept),
    }));

  const principal = payments.filter((p) => p.counts_toward_principal);
  const mora = payments.filter((p) => p.concept === "late_fee");

  return {
    as_of: input.asOf,
    filters_applied: {
      lot_id: input.lotId,
      months_back: input.monthsBack,
    },
    payments,
    summary: {
      count: payments.length,
      principal_bs: roundMoney(principal.reduce((s, p) => s + p.amount_bs, 0)),
      late_fee_bs: roundMoney(mora.reduce((s, p) => s + p.amount_bs, 0)),
      total_cash_bs: roundMoney(payments.reduce((s, p) => s + p.amount_bs, 0)),
      total_cash_usd: roundMoney(payments.reduce((s, p) => s + p.amount_usd, 0)),
    },
  };
}
