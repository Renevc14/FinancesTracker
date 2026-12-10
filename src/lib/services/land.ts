import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  assets,
  landContracts,
  landPayments,
  priceSnapshots,
  type LandContract,
  type LandPayment,
  isLandPrincipalConcept,
} from "@/lib/db/schema";
import {
  ensureBerchattiPagareTerms,
  ensureOverCuotaLateFees,
} from "@/lib/land/ensure-pagare";
import type {
  LandPaymentFormValues,
  LandPaymentUpdateValues,
} from "@/lib/validators";
import { saveReceiptFile, assertReceiptFile } from "@/lib/receipts";
import { getLatestFxRate } from "@/lib/services/fx";
import { buildSchedule, type ScheduleItem } from "@/lib/land/schedule";
import { splitInstallmentAndLateFee } from "@/lib/land/pagare-terms";
import {
  contractPricePerM2Local,
  contractPriceUsd,
  currentPricePerM2Local,
  isStillFrozenMark,
  landEquityUsd,
  paymentToUsd,
  remainingContract,
} from "@/lib/services/land-value";
import { upsertPriceSnapshot } from "@/lib/services/snapshot";
import { localISODate } from "@/lib/utils";

export { buildSchedule, type ScheduleItem };

export type LandLotDetail = {
  asset: typeof assets.$inferSelect;
  contract: LandContract;
  payments: LandPayment[];
  paidLocal: number;
  paidUsd: number;
  remainingLocal: number;
  remainingUsd: number;
  paidPct: number;
  contractPricePerM2Local: number;
  currentPricePerM2Local: number | null;
  equityUsd: number;
  lateFeeLocal: number;
  frozenMark: boolean;
  schedule: ScheduleItem[];
};

export async function listLandLots(): Promise<LandLotDetail[]> {
  await ensureBerchattiPagareTerms();
  await ensureOverCuotaLateFees();
  const contracts = await db
    .select()
    .from(landContracts)
    .where(isNull(landContracts.deletedAt));
  const latestBobPerUsd = (await getLatestFxRate("USD", "BOB")) ?? 12.3;

  const details: LandLotDetail[] = [];
  for (const contract of contracts) {
    const asset = await db.query.assets.findFirst({
      where: and(eq(assets.id, contract.landAssetId), isNull(assets.deletedAt)),
    });
    if (!asset) continue;

    const payments = await db
      .select()
      .from(landPayments)
      .where(
        and(
          eq(landPayments.landAssetId, asset.id),
          isNull(landPayments.deletedAt),
        ),
      )
      .orderBy(desc(landPayments.date));

    const principal = payments.filter((p) => isLandPrincipalConcept(p.concept));
    const bobPerUsd = latestBobPerUsd || (payments[0]?.fxRate ?? 12);
    const {
      paidLocal,
      paidUsd,
      remainingLocal,
      remainingUsd,
      paidPct,
    } = remainingContract(
      {
        priceLocal: contract.priceLocal,
        priceCurrency: contract.priceCurrency,
        principalPayments: principal,
        frozenUsd: contractPriceUsd(contract, bobPerUsd),
      },
      bobPerUsd,
    );
    const latestPrice = await db.query.priceSnapshots.findFirst({
      where: eq(priceSnapshots.assetId, asset.id),
      orderBy: [desc(priceSnapshots.date)],
    });
    const markedValueUsd =
      latestPrice != null
        ? latestPrice.priceUsd * contract.surfaceM2
        : (contract.estimatedValueUsd ??
          contractPriceUsd(contract, bobPerUsd));
    const equityUsd = landEquityUsd({
      paidUsd,
      remainingUsd,
      estimatedValueUsd: markedValueUsd,
    });
    const lateFeeLocal = payments
      .filter((p) => p.concept === "late_fee")
      .reduce((s, p) => s + p.amountLocal, 0);

    details.push({
      asset,
      contract,
      payments,
      paidLocal,
      paidUsd,
      remainingLocal,
      remainingUsd,
      paidPct,
      contractPricePerM2Local: contractPricePerM2Local(contract),
      currentPricePerM2Local: currentPricePerM2Local(
        {
          estimatedValueUsd: markedValueUsd,
          surfaceM2: contract.surfaceM2,
          priceLocal: contract.priceLocal,
          paymentPlan: contract.paymentPlan,
        },
        bobPerUsd,
      ),
      equityUsd,
      lateFeeLocal,
      frozenMark: isStillFrozenMark({
        estimatedValueUsd: markedValueUsd,
        surfaceM2: contract.surfaceM2,
        paymentPlan: contract.paymentPlan,
      }),
      schedule: buildSchedule(contract.paymentPlan, payments),
    });
  }

  return details;
}

export async function getLandLot(assetId: string): Promise<LandLotDetail | null> {
  const lots = await listLandLots();
  return lots.find((l) => l.asset.id === assetId) ?? null;
}

export async function createLandPayment(
  values: LandPaymentFormValues,
  receipt?: File | null,
): Promise<LandPayment> {
  const discountLocal = values.discountLocal ?? 0;
  const amountUsd = paymentToUsd(values);
  const [row] = await db
    .insert(landPayments)
    .values({
      date: values.date,
      landAssetId: values.landAssetId,
      concept: values.concept,
      installmentNumber: values.installmentNumber ?? null,
      amountLocal: values.amountLocal,
      localCurrency: values.localCurrency,
      fxRate: values.fxRate,
      amountUsd,
      paymentMethod: values.paymentMethod,
      discountLocal,
      notes: values.notes || null,
    })
    .returning();

  if (!row) throw new Error("Could not save payment");

  if (receipt && receipt.size > 0) {
    const invalid = assertReceiptFile(receipt);
    if (invalid) throw new Error(invalid);
    const saved = await saveReceiptFile(row.id, receipt);
    const [updated] = await db
      .update(landPayments)
      .set({
        receiptPath: saved.relativePath,
        receiptName: saved.name,
        receiptMime: saved.mime,
      })
      .where(eq(landPayments.id, row.id))
      .returning();
    return (
      updated ?? {
        ...row,
        receiptPath: saved.relativePath,
        receiptName: saved.name,
        receiptMime: saved.mime,
      }
    );
  }

  return row;
}

/** New installment: cash above the fixed cuota is a late fee, not principal. */
export async function createLandPaymentMaybeSplit(
  values: LandPaymentFormValues,
  receipt?: File | null,
): Promise<LandPayment> {
  if (
    values.concept !== "installment" ||
    values.localCurrency.toUpperCase() !== "BOB"
  ) {
    return createLandPayment(values, receipt);
  }

  const contract = await db.query.landContracts.findFirst({
    where: and(
      eq(landContracts.landAssetId, values.landAssetId),
      isNull(landContracts.deletedAt),
    ),
  });
  const cuota = contract?.paymentPlan.installmentAmountLocal;
  if (cuota == null) {
    return createLandPayment(values, receipt);
  }

  const { installment, lateFee } = splitInstallmentAndLateFee(
    values.amountLocal,
    cuota,
  );
  if (lateFee <= 0) {
    return createLandPayment(values, receipt);
  }

  const row = await createLandPayment(
    { ...values, amountLocal: installment },
    receipt,
  );
  const surplusNote = `Surplus over cuota Bs ${cuota.toFixed(2)}`;
  await createLandPayment({
    date: values.date,
    landAssetId: values.landAssetId,
    concept: "late_fee",
    installmentNumber: values.installmentNumber,
    amountLocal: lateFee,
    localCurrency: values.localCurrency,
    fxRate: values.fxRate,
    paymentMethod: values.paymentMethod,
    discountLocal: 0,
    notes: values.notes ? `${values.notes} · ${surplusNote}` : surplusNote,
  });
  return row;
}

export async function getLandPayment(
  id: string,
): Promise<LandPayment | null> {
  const row = await db.query.landPayments.findFirst({
    where: and(eq(landPayments.id, id), isNull(landPayments.deletedAt)),
  });
  return row ?? null;
}

export async function updateLandPayment(
  values: LandPaymentUpdateValues,
  receipt?: File | null,
): Promise<LandPayment> {
  const existing = await getLandPayment(values.id);
  if (!existing) throw new Error("Payment not found");
  if (existing.landAssetId !== values.landAssetId) {
    throw new Error("Payment does not belong to this lot");
  }

  const discountLocal = values.discountLocal ?? 0;
  const amountUsd = paymentToUsd(values);
  const installmentNumber =
    values.concept === "installment" || values.concept === "late_fee"
      ? (values.installmentNumber ?? null)
      : null;

  const [row] = await db
    .update(landPayments)
    .set({
      date: values.date,
      concept: values.concept,
      installmentNumber,
      amountLocal: values.amountLocal,
      localCurrency: values.localCurrency,
      fxRate: values.fxRate,
      amountUsd,
      paymentMethod: values.paymentMethod,
      discountLocal,
      notes: values.notes || null,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(landPayments.id, values.id))
    .returning();

  if (!row) throw new Error("Could not update payment");

  if (receipt && receipt.size > 0) {
    const invalid = assertReceiptFile(receipt);
    if (invalid) throw new Error(invalid);
    const saved = await saveReceiptFile(row.id, receipt);
    const [updated] = await db
      .update(landPayments)
      .set({
        receiptPath: saved.relativePath,
        receiptName: saved.name,
        receiptMime: saved.mime,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(landPayments.id, row.id))
      .returning();
    return updated ?? row;
  }

  return row;
}

export async function deleteLandPayment(id: string): Promise<LandPayment> {
  const existing = await getLandPayment(id);
  if (!existing) throw new Error("Payment not found");
  const now = new Date().toISOString();
  const [row] = await db
    .update(landPayments)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(landPayments.id, id))
    .returning();
  if (!row) throw new Error("Could not delete payment");
  return row;
}

/** Keep one real down payment per lot; soft-delete the extra `initial` rows. */
export async function cleanupExtraDownPayments(): Promise<{
  kept: string[];
  deleted: string[];
}> {
  const lots = await listLandLots();
  const kept: string[] = [];
  const deleted: string[] = [];

  for (const lot of lots) {
    const initials = lot.payments.filter((p) => p.concept === "initial");
    if (initials.length <= 1) {
      if (initials[0]) kept.push(initials[0].id);
      continue;
    }
    const target =
      lot.contract.priceLocal * (lot.contract.paymentPlan.initialPct || 0.05);
    const keep = [...initials].sort((a, b) => {
      const da = Math.abs(a.amountLocal - target);
      const db = Math.abs(b.amountLocal - target);
      if (da !== db) return da - db;
      return a.createdAt.localeCompare(b.createdAt);
    })[0];
    kept.push(keep.id);
    for (const extra of initials) {
      if (extra.id === keep.id) continue;
      await deleteLandPayment(extra.id);
      deleted.push(extra.id);
    }
  }

  return { kept, deleted };
}

export async function updateLandMarketValue(input: {
  landAssetId: string;
  pricePerM2Local: number;
  fxRate: number;
}): Promise<{ estimatedValueUsd: number }> {
  const contract = await db.query.landContracts.findFirst({
    where: and(
      eq(landContracts.landAssetId, input.landAssetId),
      isNull(landContracts.deletedAt),
    ),
  });
  if (!contract) throw new Error("Lot not found");
  if (contract.surfaceM2 <= 0) throw new Error("Lot has no area");
  if (input.fxRate <= 0) throw new Error("FX rate must be positive");

  const estimatedValueUsd =
    (input.pricePerM2Local * contract.surfaceM2) / input.fxRate;
  const priceUsdPerM2 = input.pricePerM2Local / input.fxRate;

  await db
    .update(landContracts)
    .set({
      estimatedValueUsd,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(landContracts.id, contract.id));

  await upsertPriceSnapshot({
    assetId: input.landAssetId,
    date: localISODate(),
    priceUsd: priceUsdPerM2,
    source: "manual",
  });

  return { estimatedValueUsd };
}
