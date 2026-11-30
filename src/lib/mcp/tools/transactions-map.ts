import { z } from "zod";
import { addDaysIso, roundMoney } from "@/lib/mcp/money";
import { sanitizeNote } from "@/lib/mcp/sanitize";
import { mcpCurrencySchema } from "@/lib/mcp/schemas";

export const TRANSACTIONS_DESCRIPTION = `Returns recent financial transactions (crypto, stocks, stables). Does not include lot payments — use get_lot_payments.

Semantics (do not infer otherwise):
- Default window 30 days, max 365. Default limit 50, max 200.
- Earn/reward rows are omitted by default, matching Activity. Pass type=reward or include_earn=true to see them.
- type default all (except rewards). Other stored types: transfer_in, transfer_out, dividend, adjustment, fee, tax.
- notes are sanitized (truncated, injection markers stripped).
- total_usd is the stored USD amount, not live FX.`;

export const transactionsInputSchema = z.object({
  days: z.number().int().min(1).max(365).optional().describe("Default 30."),
  asset: z.string().optional().describe("Filter by ticker, e.g. BTC."),
  type: z
    .enum([
      "buy",
      "sell",
      "reward",
      "transfer_in",
      "transfer_out",
      "dividend",
      "adjustment",
      "fee",
      "tax",
      "all",
    ])
    .optional(),
  include_earn: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).optional().describe("Default 50."),
  currency: mcpCurrencySchema,
});

export type TxForMap = {
  date: string;
  ticker: string;
  class: string;
  type: string;
  quantity: number;
  unitPrice: number;
  priceCurrency: string;
  totalUsd: number;
  platform: string;
  notes: string | null;
};

export type TransactionMcpRow = {
  date: string;
  asset: string;
  class: string;
  type: string;
  quantity: number;
  unit_price: number;
  price_currency: string;
  total_usd: number;
  platform: string;
  notes: string | null;
};

export type TransactionsResult = {
  as_of: string;
  filters_applied: {
    days: number;
    asset: string | null;
    type: string;
    include_earn: boolean;
    limit: number;
  };
  transactions: TransactionMcpRow[];
  summary: {
    count: number;
    buy_total_usd: number;
  };
};

export function buildRecentTransactions(input: {
  asOf: string;
  asOfDate: string;
  days: number;
  asset: string | null;
  type: string;
  includeEarn: boolean;
  limit: number;
  rows: TxForMap[];
}): TransactionsResult {
  const cutoff = addDaysIso(input.asOfDate, -input.days);
  const assetFilter = input.asset?.trim().toUpperCase() ?? null;
  let rows = input.rows.filter((tx) => tx.date >= cutoff);
  if (assetFilter) {
    rows = rows.filter((tx) => tx.ticker.toUpperCase() === assetFilter);
  }
  if (input.type !== "all") {
    rows = rows.filter((tx) => tx.type === input.type);
  } else if (!input.includeEarn) {
    rows = rows.filter((tx) => tx.type !== "reward");
  }
  rows = rows.slice(0, input.limit);

  const mapped: TransactionMcpRow[] = rows.map((tx) => ({
    date: tx.date,
    asset: tx.ticker,
    class: tx.class,
    type: tx.type,
    quantity: tx.quantity,
    unit_price: roundMoney(tx.unitPrice),
    price_currency: tx.priceCurrency,
    total_usd: roundMoney(tx.totalUsd),
    platform: tx.platform,
    notes: sanitizeNote(tx.notes),
  }));

  return {
    as_of: input.asOf,
    filters_applied: {
      days: input.days,
      asset: assetFilter,
      type: input.type,
      include_earn: input.includeEarn,
      limit: input.limit,
    },
    transactions: mapped,
    summary: {
      count: mapped.length,
      buy_total_usd: roundMoney(
        mapped.filter((t) => t.type === "buy").reduce((s, t) => s + t.total_usd, 0),
      ),
    },
  };
}
