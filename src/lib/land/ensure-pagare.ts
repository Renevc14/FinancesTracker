import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  assets,
  landContracts,
  landPayments,
  priceSnapshots,
  type LandContract,
} from "@/lib/db/schema";
import {
  AUTOFAST_ASSIGNEE,
  FROZEN_USD_PER_M2,
  KORBAN_SELLER,
  PAGARE_DATES,
  PAGARE_LOTS,
  buildPagarePlan,
  existingInstallmentsToSplit,
  frozenContractUsd,
  pagareContractClauses,
  roundMoney,
  type PagareLotTicker,
} from "@/lib/land/pagare-terms";
import { paymentToUsd } from "@/lib/services/land-value";
import { localISODate } from "@/lib/utils";

function isPagareTicker(ticker: string): ticker is PagareLotTicker {
  return ticker in PAGARE_LOTS;
}

function pagareAlreadyApplied(
  contract: LandContract,
  ticker: PagareLotTicker,
): boolean {
  const lot = PAGARE_LOTS[ticker];
  const plan = contract.paymentPlan;
  const expected = buildPagarePlan(lot);
  return (
    plan.pagareNumber === lot.pagareNumber &&
    contract.seller === KORBAN_SELLER &&
    roundMoney(contract.priceLocal) === lot.priceLocalBob &&
    plan.firstInstallmentDate === PAGARE_DATES.firstInstallmentDate &&
    plan.installmentAmountLocal === lot.installmentBob &&
    plan.amountCurrency === "BOB" &&
    plan.balloonOnCompletion === true &&
    plan.balloonAmountLocal === expected.balloonAmountLocal &&
    plan.frozenUsdPerM2 === FROZEN_USD_PER_M2 &&
    (contract.contractClauses?.pagare ?? "").includes(
      lot.installmentBob.toFixed(2),
    ) &&
    (contract.contractClauses?.total ?? "").includes(
      lot.priceLocalBob.toFixed(2),
    )
  );
}

/** Align stored Berchatti contracts with the signed pagarés. Idempotent. */
export async function ensureBerchattiPagareTerms(): Promise<void> {
  const contracts = await db
    .select()
    .from(landContracts)
    .where(isNull(landContracts.deletedAt));

  for (const contract of contracts) {
    const asset = await db.query.assets.findFirst({
      where: and(eq(assets.id, contract.landAssetId), isNull(assets.deletedAt)),
    });
    if (!asset || !isPagareTicker(asset.ticker)) continue;
    if (pagareAlreadyApplied(contract, asset.ticker)) continue;

    const lot = PAGARE_LOTS[asset.ticker];
    const plan = buildPagarePlan(lot);
    const frozenUsd = frozenContractUsd(lot.surfaceM2);
    const status =
      contract.status === "reserved" || contract.status === "signed"
        ? "paying"
        : contract.status;
    await db
      .update(landContracts)
      .set({
        seller: KORBAN_SELLER,
        developer: "Korban S.R.L.",
        signingDate: PAGARE_DATES.signingDate,
        priceLocal: lot.priceLocalBob,
        priceCurrency: "BOB",
        paymentPlan: plan,
        contractClauses: pagareContractClauses(lot, {
          ...(contract.contractClauses ?? {}),
          endosatario: AUTOFAST_ASSIGNEE,
        }),
        status,
        estimatedValueUsd: frozenUsd,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(landContracts.id, contract.id));

    const today = localISODate();
    const snap = await db.query.priceSnapshots.findFirst({
      where: and(
        eq(priceSnapshots.assetId, asset.id),
        eq(priceSnapshots.date, today),
      ),
    });
    if (snap) {
      await db
        .update(priceSnapshots)
        .set({ priceUsd: FROZEN_USD_PER_M2, source: "manual" })
        .where(eq(priceSnapshots.id, snap.id));
    } else {
      await db.insert(priceSnapshots).values({
        assetId: asset.id,
        date: today,
        priceUsd: FROZEN_USD_PER_M2,
        source: "manual",
      });
    }
  }
}

/** Split already-saved cuotas that include mora. Idempotent. */
export async function ensureOverCuotaLateFees(): Promise<void> {
  const contracts = await db
    .select()
    .from(landContracts)
    .where(isNull(landContracts.deletedAt));

  for (const contract of contracts) {
    const cuota = contract.paymentPlan.installmentAmountLocal;
    if (!(cuota > 0) || contract.paymentPlan.amountCurrency !== "BOB") continue;

    const payments = await db
      .select()
      .from(landPayments)
      .where(
        and(
          eq(landPayments.landAssetId, contract.landAssetId),
          isNull(landPayments.deletedAt),
        ),
      );

    const splits = existingInstallmentsToSplit(payments, cuota);
    for (const split of splits) {
      const original = payments.find((p) => p.id === split.id);
      if (!original) continue;
      await db
        .update(landPayments)
        .set({
          concept: "installment",
          installmentNumber: split.installmentNumber,
          amountLocal: split.installment,
          amountUsd: paymentToUsd({
            amountLocal: split.installment,
            localCurrency: original.localCurrency,
            fxRate: original.fxRate,
          }),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(landPayments.id, split.id));

      const surplusNote = `Surplus over cuota Bs ${cuota.toFixed(2)}`;
      await db.insert(landPayments).values({
        date: original.date,
        landAssetId: original.landAssetId,
        concept: "late_fee",
        installmentNumber: split.installmentNumber,
        amountLocal: split.lateFee,
        localCurrency: original.localCurrency,
        fxRate: original.fxRate,
        amountUsd: paymentToUsd({
          amountLocal: split.lateFee,
          localCurrency: original.localCurrency,
          fxRate: original.fxRate,
        }),
        paymentMethod: original.paymentMethod,
        discountLocal: 0,
        notes: original.notes
          ? `${original.notes} · ${surplusNote}`
          : surplusNote,
      });
    }
  }
}
