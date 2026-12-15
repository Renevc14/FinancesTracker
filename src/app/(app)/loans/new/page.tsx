import Link from "next/link";
import { PersonalLoanForm } from "@/components/forms/personal-loan-form";
import { listPersonalLoanCounterparties } from "@/lib/services/personal-loans";

export const dynamic = "force-dynamic";

export default async function NewPersonalLoanPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  const { to } = await searchParams;
  const counterparties = await listPersonalLoanCounterparties();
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
        Record one transfer to a person. Multiple draws to the same name stay
        grouped on Loans.
      </p>
      <div className="ios-group p-4">
        <PersonalLoanForm
          counterparties={counterparties}
          defaultCounterparty={defaultCounterparty}
        />
      </div>
    </div>
  );
}
