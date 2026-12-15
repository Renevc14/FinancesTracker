import Link from "next/link";
import { CashUseForm } from "@/components/forms/cash-use-form";
import { getLatestFxRate } from "@/lib/services/fx";

export const dynamic = "force-dynamic";

export default async function NewCashUsePage() {
  const [bob, eur] = await Promise.all([
    getLatestFxRate("USD", "BOB"),
    getLatestFxRate("USD", "EUR"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/uses" className="ios-back">
          ‹ Uses
        </Link>
        <h1 className="mt-2 ios-large-title">New use</h1>
      </div>
      <p className="text-[15px] leading-snug text-[var(--muted)]">
        Record Growth or Living cash outs. For Bs purchases, set the parallel
        rate so salary dollars match what you actually spent.
      </p>
      <div className="ios-group p-4">
        <CashUseForm
          defaultBobPerUsd={bob ?? 12.3}
          defaultEurPerUsd={eur ?? 0.92}
        />
      </div>
    </div>
  );
}
