/**
 * One-off CLI to insert a cash_uses row (local SQLite or Turso).
 *
 *   npx tsx --env-file=.env.local scripts/add-cash-use.ts \
 *     --date 2026-12-04 --category living --label "Contact lenses" \
 *     --amount 2200 --currency BOB --fx 12 --notes "Needed for vision"
 *
 * --fx is units of currency per 1 USD (parallel Bs/USD). Omit to use latest market FX.
 */
import { createCashUse } from "../src/lib/services/cash-uses";
import { ensureCashUsesTable } from "../src/lib/db/ensure-cash-uses";
import type { CashUseCategory } from "../src/lib/db/schema";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  return process.argv[i + 1];
}

async function main() {
  const date = arg("date");
  const category = arg("category") as CashUseCategory | undefined;
  const label = arg("label");
  const amount = Number(arg("amount"));
  const currency = (arg("currency") ?? "USD").toUpperCase() as
    | "USD"
    | "BOB"
    | "EUR";
  const fxRaw = arg("fx");
  const fxRate = fxRaw != null ? Number(fxRaw) : undefined;
  const notes = arg("notes");

  if (!date || !category || !label || !Number.isFinite(amount) || amount <= 0) {
    console.error(
      "Usage: --date YYYY-MM-DD --category debt|growth|living --label TEXT --amount N [--currency USD|BOB|EUR] [--fx RATE] [--notes TEXT]",
    );
    process.exit(1);
  }
  if (
    !["debt", "growth", "living", "spending", "education", "other"].includes(
      category,
    )
  ) {
    console.error(
      "category must be debt | growth | living (spending|education|other accepted as legacy)",
    );
    process.exit(1);
  }
  if (!["USD", "BOB", "EUR"].includes(currency)) {
    console.error("currency must be USD | BOB | EUR");
    process.exit(1);
  }
  if (fxRate != null && (!Number.isFinite(fxRate) || fxRate <= 0)) {
    console.error("--fx must be a positive number (units of currency per 1 USD)");
    process.exit(1);
  }

  await ensureCashUsesTable();
  const row = await createCashUse({
    date,
    category,
    label,
    amount,
    currency,
    fxRate,
    notes,
  });
  console.log(
    JSON.stringify(
      {
        id: row.id,
        date: row.date,
        category: row.category,
        label: row.label,
        amount: row.amount,
        currency: row.currency,
        fxRate: row.fxRate,
        amountUsd: row.amountUsd,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
