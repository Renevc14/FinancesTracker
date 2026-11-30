import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, transactions } from "@/lib/db/schema";
import { mcpDisplay } from "@/lib/mcp/context";
import { localISODate } from "@/lib/utils";
import {
  TRANSACTIONS_DESCRIPTION,
  transactionsInputSchema,
  buildRecentTransactions,
} from "@/lib/mcp/tools/transactions-map";

export { TRANSACTIONS_DESCRIPTION, transactionsInputSchema };

export async function getRecentTransactions(input: {
  days?: number;
  asset?: string;
  type?: string;
  include_earn?: boolean;
  limit?: number;
}) {
  const display = await mcpDisplay("USD");
  const type = input.type ?? "all";
  const includeEarn = input.include_earn === true || type === "reward";
  const rows = await db
    .select({
      date: transactions.date,
      type: transactions.type,
      quantity: transactions.quantity,
      unitPrice: transactions.unitPrice,
      priceCurrency: transactions.priceCurrency,
      totalUsd: transactions.totalUsd,
      platform: transactions.platform,
      notes: transactions.notes,
      ticker: assets.ticker,
      class: assets.class,
    })
    .from(transactions)
    .innerJoin(assets, eq(transactions.assetId, assets.id))
    .where(
      and(
        isNull(transactions.deletedAt),
        isNull(assets.deletedAt),
        includeEarn ? undefined : ne(transactions.type, "reward"),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt));

  return buildRecentTransactions({
    asOf: display.asOf,
    asOfDate: localISODate(),
    days: input.days ?? 30,
    asset: input.asset ?? null,
    type,
    includeEarn,
    limit: input.limit ?? 50,
    rows,
  });
}
