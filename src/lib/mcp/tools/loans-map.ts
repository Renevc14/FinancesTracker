import { z } from "zod";
import { sanitizeNote } from "@/lib/mcp/sanitize";
import { roundMoney } from "@/lib/mcp/money";
import { mcpCurrencySchema } from "@/lib/mcp/schemas";

export const LOANS_DESCRIPTION = `Returns money lent/borrowed with people PLUS open Binance crypto loans.

Semantics (do not infer otherwise):
- Personal loans (lent to people) are OFF-BALANCE: they are never in net_worth, allocation, history, or savings. Do not add them to NAV.
- Binance crypto-loan debt IS subtracted from net_worth already (see get_portfolio_summary.binance_debt).
- Personal status is only open | repaid. There is no due date, no interest field, and no al-día/vencido/incobrable in the database — due_date, interest_pct, and collection_status are always null. Do not invent them.
- date is the origination date, not a collection date.`;

export const loansInputSchema = z.object({
  currency: mcpCurrencySchema,
});

export type PersonalLoanMcp = {
  counterparty: string;
  direction: "lent" | "borrowed";
  amount: number;
  currency: string;
  amount_usd: number;
  origination_date: string;
  due_date: null;
  interest_pct: null;
  status: "open" | "repaid";
  collection_status: null;
  notes: string | null;
};

export type BinanceLoanMcp = {
  loan_coin: string;
  total_debt: number;
  debt_usd: number;
  collateral_coin: string;
  collateral_amount: number;
  current_ltv: number | null;
};

export type LoansResult = {
  as_of: string;
  personal_in_nav: false;
  personal: PersonalLoanMcp[];
  personal_open_lent_usd: number;
  personal_open_borrowed_usd: number;
  binance: BinanceLoanMcp[];
  binance_debt_usd: number;
};

export function buildLoans(input: {
  asOf: string;
  people: Array<{
    counterparty: string;
    direction: "lent" | "borrowed";
    amount: number;
    currency: string;
    amountUsd: number;
    date: string;
    status: "open" | "repaid";
    notes: string | null;
  }>;
  binance: Array<{
    loanCoin: string;
    totalDebt: number;
    debtUsd: number;
    collateralCoin: string;
    collateralAmount: number;
    currentLtv: number | null;
  }>;
  binanceDebtUsd: number;
}): LoansResult {
  const personal: PersonalLoanMcp[] = input.people.map((p) => ({
    counterparty: p.counterparty,
    direction: p.direction,
    amount: p.amount,
    currency: p.currency,
    amount_usd: roundMoney(p.amountUsd),
    origination_date: p.date,
    due_date: null,
    interest_pct: null,
    status: p.status,
    collection_status: null,
    notes: sanitizeNote(p.notes),
  }));
  const openLent = personal.filter((p) => p.direction === "lent" && p.status === "open");
  const openBorrowed = personal.filter(
    (p) => p.direction === "borrowed" && p.status === "open",
  );

  return {
    as_of: input.asOf,
    personal_in_nav: false,
    personal,
    personal_open_lent_usd: roundMoney(openLent.reduce((s, p) => s + p.amount_usd, 0)),
    personal_open_borrowed_usd: roundMoney(
      openBorrowed.reduce((s, p) => s + p.amount_usd, 0),
    ),
    binance: input.binance.map((l) => ({
      loan_coin: l.loanCoin,
      total_debt: l.totalDebt,
      debt_usd: roundMoney(l.debtUsd),
      collateral_coin: l.collateralCoin,
      collateral_amount: l.collateralAmount,
      current_ltv: l.currentLtv,
    })),
    binance_debt_usd: roundMoney(input.binanceDebtUsd),
  };
}
