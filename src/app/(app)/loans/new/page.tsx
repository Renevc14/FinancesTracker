import Link from "next/link";
import { PersonalLoanForm } from "@/components/forms/personal-loan-form";
import { getLatestFxRate } from "@/lib/services/fx";
import { listPersonalLoanCounterparties } from "@/lib/services/personal-loans";

export const dynamic = "force-dynamic";

export default async function NewPersonalLoanPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  const { to } = await searchParams;
  const [counterparties, bob, eur] = await Promise.all([
    listPersonalLoanCounterparties(),
    getLatestFxRate("USD", "BOB"),
    getLatestFxRate("USD", "EUR"),
  ]);
  const defaultCounterparty = to?.trim() || "";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/loans" className="ios-back">
          ‹ Loans
        </Link>
        <h1 className="mt-2 ios-large-title">New draw</h1>
      </div>
      <p className="text-[15px] leading-snug text-[var(--muted)]">
        Record one transfer to a person. For Bs draws, set the parallel rate so
        salary dollars match what you actually lent.
      </p>
      <div className="ios-group p-4">
        <PersonalLoanForm
          counterparties={counterparties}
          defaultCounterparty={defaultCounterparty}
          defaultBobPerUsd={bob ?? 12}
          defaultEurPerUsd={eur ?? 0.92}
        />
      </div>
    </div>
  );
}
