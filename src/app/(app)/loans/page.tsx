import Link from "next/link";
import { PersonalLoanActions } from "@/components/forms/personal-loan-actions";
import {
  getLoansOverview,
  type PersonalLoanPersonGroup,
} from "@/lib/services/personal-loans";
import { convertFromUsd } from "@/lib/services/portfolio";
import { formatDate, formatMoney, formatQuantity } from "@/lib/utils";
import type { PersonalLoan } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export default async function LoansPage() {
  const data = await getLoansOverview();
  const money = (usd: number) =>
    formatMoney(convertFromUsd(usd, data.fx), data.displayCurrency);

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-[18rem] text-[15px] leading-snug text-[var(--muted)]">
          People you lend to, grouped by name. Each line is one draw.
        </p>
        <Link
          href="/loans/new"
          className="ios-pressable inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--accent)] px-4 text-[15px] font-semibold text-[var(--accent-fg)]"
        >
          New
        </Link>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="ios-title">Lent</h2>
          {data.lentUsd > 0 && (
            <p className="money text-[15px] font-semibold">{money(data.lentUsd)}</p>
          )}
        </div>
        {data.lentGroups.length === 0 ? (
          <ul className="ios-group">
            <li className="px-4 py-6 text-center text-[15px] text-[var(--muted)]">
              None
            </li>
          </ul>
        ) : (
          <div className="space-y-3">
            {data.lentGroups.map((group) => (
              <PersonLoanGroup
                key={group.counterparty}
                group={group}
                money={money}
                showAdd
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="ios-title">Borrowed</h2>
          {data.owedCryptoUsd + data.borrowedPersonalUsd > 0 && (
            <p className="money text-[15px] font-semibold text-[var(--negative)]">
              −{money(data.owedCryptoUsd + data.borrowedPersonalUsd)}
            </p>
          )}
        </div>
        <ul className="ios-group">
          {data.owedCrypto.length === 0 &&
            data.borrowedPersonalGroups.length === 0 && (
              <li className="px-4 py-6 text-center text-[15px] text-[var(--muted)]">
                None
              </li>
            )}
          {data.owedCrypto.map((loan) => (
            <li
              key={`${loan.loanCoin}-${loan.collateralCoin}`}
              className="ios-row"
            >
              <div className="min-w-0">
                <p className="ios-headline">
                  Binance · {formatQuantity(loan.totalDebt)} {loan.loanCoin}
                </p>
                <p className="text-[13px] text-[var(--muted)]">
                  Collateral {formatQuantity(loan.collateralAmount)}{" "}
                  {loan.collateralCoin}
                  {loan.currentLtv != null
                    ? ` · LTV ${(loan.currentLtv * 100).toFixed(1)}%`
                    : ""}
                </p>
              </div>
              <p className="money text-[17px] font-semibold text-[var(--negative)]">
                −{money(loan.debtUsd)}
              </p>
            </li>
          ))}
        </ul>
        {data.borrowedPersonalGroups.length > 0 && (
          <div className="space-y-3">
            {data.borrowedPersonalGroups.map((group) => (
              <PersonLoanGroup
                key={group.counterparty}
                group={group}
                money={money}
              />
            ))}
          </div>
        )}
      </section>

      {data.lentRepaidGroups.length > 0 && (
        <section className="space-y-3">
          <h2 className="ios-title px-0.5">Repaid</h2>
          <div className="space-y-3 opacity-70">
            {data.lentRepaidGroups.map((group) => (
              <PersonLoanGroup
                key={group.counterparty}
                group={group}
                money={money}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PersonLoanGroup({
  group,
  money,
  showAdd = false,
}: {
  group: PersonalLoanPersonGroup;
  money: (usd: number) => string;
  showAdd?: boolean;
}) {
  const drawCount = group.loans.length;
  return (
    <div className="ios-group overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--separator)] px-4 py-3">
        <div className="min-w-0">
          <p className="ios-headline">{group.counterparty}</p>
          <p className="text-[13px] text-[var(--muted)]">
            {drawCount} {drawCount === 1 ? "draw" : "draws"}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p className="money text-[17px] font-semibold">
            {money(group.totalUsd)}
          </p>
          {showAdd && (
            <Link
              href={`/loans/new?to=${encodeURIComponent(group.counterparty)}`}
              className="ios-pressable text-[13px] font-medium text-[var(--accent)]"
            >
              Add draw
            </Link>
          )}
        </div>
      </div>
      <ul>
        {group.loans.map((loan) => (
          <PersonalLoanDrawRow key={loan.id} loan={loan} money={money} />
        ))}
      </ul>
    </div>
  );
}

function PersonalLoanDrawRow({
  loan,
  money,
}: {
  loan: PersonalLoan;
  money: (usd: number) => string;
}) {
  return (
    <li className="space-y-1 border-b border-[var(--separator)] px-4 py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] text-[var(--ink)]">
            {formatMoney(loan.amount, loan.currency)}
            {loan.notes ? (
              <span className="text-[var(--muted)]"> · {loan.notes}</span>
            ) : null}
          </p>
          <p className="text-[13px] text-[var(--muted)]">
            {formatDate(loan.date)}
            {loan.currency !== "USD"
              ? ` · ${loan.currency === "BOB" ? "Bs" : loan.currency} @ ${loan.fxRate}`
              : ""}
          </p>
        </div>
        <p className="money shrink-0 text-[15px] font-semibold">
          {money(loan.amountUsd)}
        </p>
      </div>
      <PersonalLoanActions id={loan.id} status={loan.status} />
    </li>
  );
}
