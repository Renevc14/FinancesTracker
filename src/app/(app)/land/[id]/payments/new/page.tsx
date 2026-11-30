import Link from "next/link";
import { notFound } from "next/navigation";
import { LandPaymentForm } from "@/components/forms/land-payment-form";
import { getLatestFxRate } from "@/lib/services/fx";
import { getLandLot } from "@/lib/services/land";

export const dynamic = "force-dynamic";

export default async function NewLandPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lot = await getLandLot(id);
  if (!lot) notFound();
  const fx = (await getLatestFxRate("USD", "BOB")) ?? 12.3;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <Link
          href={`/land/${id}`}
          className="text-xs text-[var(--accent)] hover:underline"
        >
          ← Lot
        </Link>
        <h1 className="mt-2 font-display text-3xl tracking-tight">
          New payment
        </h1>
      </div>
      <LandPaymentForm
        lands={[lot.asset]}
        defaultLandId={lot.asset.id}
        defaultFx={String(fx)}
        defaultAmount={lot.contract.paymentPlan.installmentAmountLocal.toFixed(2)}
        defaultCurrency={lot.contract.paymentPlan.amountCurrency ?? "BOB"}
        cuotaByLandId={{
          [lot.asset.id]: lot.contract.paymentPlan.installmentAmountLocal,
        }}
      />
    </div>
  );
}
