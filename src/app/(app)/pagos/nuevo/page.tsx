import Link from "next/link";
import { LandPaymentForm } from "@/components/forms/land-payment-form";
import { getLatestFxRate } from "@/lib/services/fx";
import { listLandLots } from "@/lib/services/land";

export const dynamic = "force-dynamic";

export default async function NewLandPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ lote?: string }>;
}) {
  const { lote } = await searchParams;
  const lots = await listLandLots();
  const lands = lots.map((l) => l.asset);
  const fx = (await getLatestFxRate("USD", "BOB")) ?? 12.3;
  const selected = lots.find((l) => l.asset.id === lote) ?? lots[0];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={lote ? `/land/${lote}?tab=payments` : "/land"}
          className="text-[13px] font-medium text-[var(--accent)]"
        >
          ← Lots
        </Link>
        <h1 className="mt-2 ios-large-title">New payment</h1>
      </div>
      <div className="ios-group p-4">
        <LandPaymentForm
          lands={lands}
          defaultLandId={selected?.asset.id ?? lote}
          defaultFx={String(fx)}
          defaultAmount={
            selected
              ? selected.contract.paymentPlan.installmentAmountLocal.toFixed(2)
              : undefined
          }
          defaultCurrency={
            selected?.contract.paymentPlan.amountCurrency ?? "BOB"
          }
          cuotaByLandId={Object.fromEntries(
            lots.map((l) => [
              l.asset.id,
              l.contract.paymentPlan.installmentAmountLocal,
            ]),
          )}
        />
      </div>
    </div>
  );
}
