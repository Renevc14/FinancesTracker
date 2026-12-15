import Link from "next/link";
import { CashUseActions } from "@/components/forms/cash-use-actions";
import { cashUseCategoryLabel } from "@/lib/labels";
import { getPortfolioDashboard, convertFromUsd } from "@/lib/services/portfolio";
import { listCashUses } from "@/lib/services/cash-uses";
import { formatDate, formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function UsesPage() {
  const [rows, dash] = await Promise.all([listCashUses(), getPortfolioDashboard()]);
  const money = (usd: number) =>
    formatMoney(convertFromUsd(usd, dash.fxToDisplay), dash.displayCurrency);

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-[18rem] text-[15px] leading-snug text-[var(--muted)]">
          Growth (debt, school, gear) vs Living. Markets and lots are Building
          on Home — use the label for the detail.
        </p>
        <Link
          href="/uses/new"
          className="ios-pressable inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--accent)] px-4 text-[15px] font-semibold text-[var(--accent-fg)]"
        >
          New
        </Link>
      </div>

      <ul className="ios-group">
        {rows.length === 0 && (
          <li className="px-4 py-6 text-center text-[15px] text-[var(--muted)]">
            None yet
          </li>
        )}
        {rows.map((row) => (
          <li key={row.id} className="ios-row items-start py-3">
            <div className="min-w-0">
              <p className="ios-headline truncate">{row.label}</p>
              <p className="text-[13px] text-[var(--muted)]">
                {formatDate(row.date)} · {cashUseCategoryLabel(row.category)}
                {row.source === "binance_loan" ? " · Binance" : ""}
                {row.currency !== "USD"
                  ? ` · ${row.currency === "BOB" ? "Bs" : row.currency} ${row.amount.toLocaleString("en-US")} @ ${row.fxRate}`
                  : ""}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <p className="money text-[17px] font-semibold">{money(row.amountUsd)}</p>
              <CashUseActions id={row.id} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
