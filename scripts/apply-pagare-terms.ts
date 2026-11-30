import { config } from "dotenv";

config({ path: ".env.local" });

import { db } from "../src/lib/db";
import { assets, landContracts } from "../src/lib/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import {
  ensureBerchattiPagareTerms,
  ensureOverCuotaLateFees,
} from "../src/lib/land/ensure-pagare";
import { PAGARE_LOTS, type PagareLotTicker } from "../src/lib/land/pagare-terms";

async function main() {
  await ensureBerchattiPagareTerms();
  await ensureOverCuotaLateFees();

  const rows = await db
    .select({
      ticker: assets.ticker,
      seller: landContracts.seller,
      signingDate: landContracts.signingDate,
      plan: landContracts.paymentPlan,
    })
    .from(landContracts)
    .innerJoin(assets, eq(assets.id, landContracts.landAssetId))
    .where(
      and(isNull(landContracts.deletedAt), isNull(assets.deletedAt)),
    );

  const known = rows.filter((row) => row.ticker in PAGARE_LOTS);
  if (known.length === 0) {
    console.log("No Berchatti lots found to update.");
    return;
  }
  console.log("Applied pagaré terms:");
  for (const row of known) {
    const lot = PAGARE_LOTS[row.ticker as PagareLotTicker];
    console.log(
      `  ${row.ticker} · pagaré ${row.plan.pagareNumber ?? lot.pagareNumber} · ${row.seller} · signed ${row.signingDate} · first ${row.plan.firstInstallmentDate} · cuota ${row.plan.amountCurrency} ${row.plan.installmentAmountLocal} · total Bs ${lot.priceLocalBob}`,
    );
  }

  const payments = await db.query.landPayments.findMany();
  const fees = payments.filter((p) => p.concept === "late_fee" && !p.deletedAt);
  if (fees.length > 0) {
    console.log("Late fees:");
    for (const fee of fees) {
      console.log(
        `  ${fee.date} · #${fee.installmentNumber ?? "?"} · Bs ${fee.amountLocal}`,
      );
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
