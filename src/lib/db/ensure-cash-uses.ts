import { getLibsqlClient } from "@/lib/db";

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS cash_uses (
  id text PRIMARY KEY NOT NULL,
  date text NOT NULL,
  category text NOT NULL,
  label text NOT NULL,
  amount real NOT NULL,
  currency text NOT NULL,
  amount_usd real NOT NULL,
  fx_rate real DEFAULT 1 NOT NULL,
  source text DEFAULT 'manual' NOT NULL,
  source_ref text,
  notes text,
  deleted_at text,
  created_at text DEFAULT (datetime('now')) NOT NULL,
  updated_at text DEFAULT (datetime('now')) NOT NULL
)`;

let pending: Promise<void> | null = null;
let seeded = false;

export function isMissingCashUsesTable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /no such table/i.test(msg) && /cash_uses/i.test(msg);
}

export async function ensureCashUsesTable(): Promise<void> {
  if (!pending) {
    pending = apply().catch((err) => {
      pending = null;
      throw err;
    });
  }
  await pending;
  if (!seeded) {
    seeded = true;
    const { seedKnownBinanceLoanRepayments } = await import(
      "@/lib/services/cash-uses"
    );
    await seedKnownBinanceLoanRepayments();
  }
}

async function apply(): Promise<void> {
  const client = getLibsqlClient();
  await client.execute(CREATE_TABLE);
  await client.execute(
    "CREATE INDEX IF NOT EXISTS cash_uses_date_idx ON cash_uses (date)",
  );
  await client.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS cash_uses_source_ref_uidx ON cash_uses (source_ref)",
  );
}
