import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, landContracts, type LandContract } from "@/lib/db/schema";
import {
  AUTOFAST_ASSIGNEE,
  KORBAN_SELLER,
  PAGARE_DATES,
  PAGARE_LOTS,
  buildPagarePlan,
  pagareContractClauses,
  roundMoney,
  type PagareLotTicker,
} from "@/lib/land/pagare-terms";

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
        updatedAt: new Date().toISOString(),
      })
      .where(eq(landContracts.id, contract.id));
  }
}
