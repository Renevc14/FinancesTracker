import { listPersonalLoans } from "@/lib/services/personal-loans";
import { getPortfolioDashboard } from "@/lib/services/portfolio";
import { mcpDisplay } from "@/lib/mcp/context";
import {
  LOANS_DESCRIPTION,
  loansInputSchema,
  buildLoans,
} from "@/lib/mcp/tools/loans-map";

export { LOANS_DESCRIPTION, loansInputSchema };

export async function getLoans() {
  const display = await mcpDisplay("USD");
  const [people, dash] = await Promise.all([
    listPersonalLoans(),
    getPortfolioDashboard(),
  ]);
  return buildLoans({
    asOf: display.asOf,
    people: people.map((p) => ({
      counterparty: p.counterparty,
      direction: p.direction,
      amount: p.amount,
      currency: p.currency,
      amountUsd: p.amountUsd,
      date: p.date,
      status: p.status,
      notes: p.notes,
    })),
    binance: dash.loans,
    binanceDebtUsd: dash.debtUsd,
  });
}
