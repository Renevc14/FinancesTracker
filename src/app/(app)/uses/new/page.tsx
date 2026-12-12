import Link from "next/link";
import { CashUseForm } from "@/components/forms/cash-use-form";

export const dynamic = "force-dynamic";

export default function NewCashUsePage() {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/uses" className="ios-back">
          ‹ Uses
        </Link>
        <h1 className="mt-2 ios-large-title">New use</h1>
      </div>
      <p className="text-[15px] leading-snug text-[var(--muted)]">
        Record money that went to a purpose — university, a loan payment, or
        anything else that is not a market buy or a lot cuota.
      </p>
      <div className="ios-group p-4">
        <CashUseForm />
      </div>
    </div>
  );
}
