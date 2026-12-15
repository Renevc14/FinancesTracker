/**
 * One-off CLI to insert a cash_uses row (local SQLite or Turso).
 *
 *   npx tsx --env-file=.env.local scripts/add-cash-use.ts \
 *     --date 2026-12-04 --category living --label "Contact lenses" \
 *     --amount 2200 --currency BOB --notes "Needed for vision"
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
  const notes = arg("notes");

  if (!date || !category || !label || !Number.isFinite(amount) || amount <= 0) {
    console.error(
      "Usage: --date YYYY-MM-DD --category debt|growth|living --label TEXT --amount N [--currency USD|BOB|EUR] [--notes TEXT]",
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

  await ensureCashUsesTable();
  const row = await createCashUse({
    date,
    category,
    label,
    amount,
    currency,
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
