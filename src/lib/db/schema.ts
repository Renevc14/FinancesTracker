import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const assetClasses = [
  "crypto",
  "stock",
  "stable",
  "land",
  "cash",
] as const;
export type AssetClass = (typeof assetClasses)[number];

export const transactionTypes = [
  "buy",
  "sell",
  "transfer_in",
  "transfer_out",
  "reward",
  "dividend",
  "fee",
  "tax",
  "adjustment",
] as const;
export type TransactionType = (typeof transactionTypes)[number];

export const landConcepts = [
  "reservation",
  "initial",
  "installment",
  "balloon",
  "late_fee",
  "tax",
  "notary",
  "other",
] as const;
export type LandConcept = (typeof landConcepts)[number];

/** Payments that reduce remaining contract principal. Late fees do not. */
export const landPrincipalConcepts = [
  "reservation",
  "initial",
  "installment",
  "balloon",
] as const;

export function isLandPrincipalConcept(concept: string): boolean {
  return (landPrincipalConcepts as readonly string[]).includes(concept);
}

export const landStatuses = [
  "reserved",
  "signed",
  "paying",
  "delivered",
  "cancelled",
] as const;
export type LandStatus = (typeof landStatuses)[number];

export const priceSources = [
  "manual",
  "api_coingecko",
  "api_yahoo",
  "api_bcb",
] as const;
export type PriceSource = (typeof priceSources)[number];

export const fxSources = [
  "manual",
  "api_exchangerate",
  "paralelo_manual",
] as const;
export type FxSource = (typeof fxSources)[number];

export const displayCurrencies = ["USD", "EUR", "BOB"] as const;
export type DisplayCurrency = (typeof displayCurrencies)[number];

/** JSON blob on user_config. Dates are ISO `YYYY-MM-DD`. */
export type NotificationPreferences = {
  mcpTokenRotatedAt?: string;
};

const timestamps = {
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
};

export const assets = sqliteTable(
  "assets",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ticker: text("ticker").notNull(),
    name: text("name").notNull(),
    class: text("class").$type<AssetClass>().notNull(),
    currencyBase: text("currency_base").notNull().default("USD"),
    metadata: text("metadata", { mode: "json" })
      .$type<Record<string, unknown>>()
      .default({}),
    deletedAt: text("deleted_at"),
    ...timestamps,
  },
  (t) => [uniqueIndex("assets_ticker_uidx").on(t.ticker)],
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    date: text("date").notNull(),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    type: text("type").$type<TransactionType>().notNull(),
    quantity: real("quantity").notNull(),
    unitPrice: real("unit_price").notNull(),
    priceCurrency: text("price_currency").notNull().default("USD"),
    fxRate: real("fx_rate").notNull().default(1),
    totalUsd: real("total_usd").notNull(),
    platform: text("platform").notNull().default("manual"),
    transactionHash: text("transaction_hash"),
    notes: text("notes"),
    importedFrom: text("imported_from"),
    importRef: text("import_ref"),
    deletedAt: text("deleted_at"),
    ...timestamps,
  },
  (t) => [
    index("transactions_asset_date_idx").on(t.assetId, t.date),
    uniqueIndex("transactions_import_uidx").on(t.importedFrom, t.importRef),
  ],
);

export const landContracts = sqliteTable("land_contracts", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  landAssetId: text("land_asset_id")
    .notNull()
    .references(() => assets.id),
  seller: text("seller").notNull(),
  developer: text("developer"),
  location: text("location").notNull(),
  matricula: text("matricula").notNull(),
  surfaceM2: real("surface_m2").notNull(),
  priceLocal: real("price_local").notNull(),
  priceCurrency: text("price_currency").notNull().default("BOB"),
  signingDate: text("signing_date").notNull(),
  paymentPlan: text("payment_plan", { mode: "json" })
    .$type<LandPaymentPlan>()
    .notNull(),
  contractClauses: text("contract_clauses", { mode: "json" })
    .$type<Record<string, string>>()
    .default({}),
  estimatedValueUsd: real("estimated_value_usd"),
  status: text("status").$type<LandStatus>().notNull().default("reserved"),
  deletedAt: text("deleted_at"),
  ...timestamps,
});

export type LandPaymentPlan = {
  code?: string;
  pagareNumber?: string;
  amountCurrency?: "USD" | "BOB";
  interestAnnualPct?: number;
  lateInterestAnnualPct?: number;
  assignee?: string;
  totalPriceUsd?: number;
  initialPct: number;
  initialDate?: string;
  initialAmount?: number;
  installmentsCount: number;
  installmentAmountLocal: number;
  installmentFrequency: "monthly";
  firstInstallmentDate?: string;
  balloonPct: number;
  balloonAmountLocal: number;
  balloonDate?: string;
  balloonMonthOffset?: number;
  /** Remainder of the Bs total, due when the project is finished — not on a calendar date. */
  balloonOnCompletion?: boolean;
  /** Frozen contract USD per m² (Berchatti: 88). Independent of live FX. */
  frozenUsdPerM2?: number;
};

export const landPayments = sqliteTable(
  "land_payments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    date: text("date").notNull(),
    landAssetId: text("land_asset_id")
      .notNull()
      .references(() => assets.id),
    concept: text("concept").$type<LandConcept>().notNull(),
    installmentNumber: integer("installment_number"),
    amountLocal: real("amount_local").notNull(),
    localCurrency: text("local_currency").notNull().default("BOB"),
    fxRate: real("fx_rate").notNull(),
    amountUsd: real("amount_usd").notNull(),
    paymentMethod: text("payment_method").notNull(),
    receiptNumber: text("receipt_number"),
    notes: text("notes"),
    deletedAt: text("deleted_at"),
    ...timestamps,
    receiptPath: text("receipt_path"),
    receiptName: text("receipt_name"),
    receiptMime: text("receipt_mime"),
    discountLocal: real("discount_local")
      .notNull()
      .default(sql`0`),
  },
  (t) => [index("land_payments_asset_date_idx").on(t.landAssetId, t.date)],
);

export const priceSnapshots = sqliteTable(
  "price_snapshots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    date: text("date").notNull(),
    priceUsd: real("price_usd").notNull(),
    source: text("source").$type<PriceSource>().notNull().default("manual"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("price_snapshots_asset_date_idx").on(t.assetId, t.date),
    uniqueIndex("price_snapshots_asset_date_uidx").on(t.assetId, t.date),
  ],
);

export const fxRates = sqliteTable(
  "fx_rates",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    date: text("date").notNull(),
    fromCurrency: text("from_currency").notNull(),
    toCurrency: text("to_currency").notNull(),
    rate: real("rate").notNull(),
    source: text("source").$type<FxSource>().notNull().default("manual"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("fx_rates_pair_date_idx").on(t.fromCurrency, t.toCurrency, t.date),
    uniqueIndex("fx_rates_pair_date_uidx").on(
      t.fromCurrency,
      t.toCurrency,
      t.date,
    ),
  ],
);

export type SnapshotByClass = Record<
  string,
  { invested: number; value: number }
>;

export type SnapshotByAsset = Record<
  string,
  {
    ticker: string;
    class: AssetClass;
    quantity: number;
    invested: number;
    value: number;
  }
>;

export const monthlySnapshots = sqliteTable(
  "monthly_snapshots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    snapshotDate: text("snapshot_date").notNull(),
    totalInvestedUsd: real("total_invested_usd").notNull(),
    totalMarketValueUsd: real("total_market_value_usd").notNull(),
    byClass: text("by_class", { mode: "json" })
      .$type<SnapshotByClass>()
      .notNull(),
    byAsset: text("by_asset", { mode: "json" })
      .$type<SnapshotByAsset>()
      .notNull(),
    landCommittedUsd: real("land_committed_usd").notNull().default(0),
    landPaidUsd: real("land_paid_usd").notNull().default(0),
    landRemainingUsd: real("land_remaining_usd").notNull().default(0),
    monthlyContributionUsd: real("monthly_contribution_usd")
      .notNull()
      .default(0),
    notes: text("notes"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    uniqueIndex("monthly_snapshots_date_uidx").on(t.snapshotDate),
  ],
);

export const userConfig = sqliteTable("user_config", {
  id: text("id").primaryKey().default("default"),
  displayCurrency: text("display_currency")
    .$type<DisplayCurrency>()
    .notNull()
    .default("USD"),
  fireTargetAmount: real("fire_target_amount").default(1_000_000),
  fireTargetDate: text("fire_target_date"),
  fireExpectedReturn: real("fire_expected_return").default(0.07),
  fireExpectedContribution: real("fire_expected_contribution").default(2000),
  eurUsdThreshold: real("eur_usd_threshold").default(50_000),
  timezone: text("timezone").notNull().default("America/La_Paz"),
  reconciliationDriftThreshold: real("reconciliation_drift_threshold")
    .notNull()
    .default(0.005),
  syncSchedule: text("sync_schedule").notNull().default("0 6 * * *"),
  theme: text("theme").$type<"light" | "dark">().notNull().default("light"),
  monthlySalaryUsd: real("monthly_salary_usd").notNull().default(2060),
  notificationPreferences: text("notification_preferences", { mode: "json" })
    .$type<NotificationPreferences>()
    .default({}),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const incomeMonths = sqliteTable(
  "income_months",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    yearMonth: text("year_month").notNull(),
    amountUsd: real("amount_usd").notNull(),
    source: text("source").$type<"invoice" | "salary">().notNull().default("invoice"),
    notes: text("notes"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [uniqueIndex("income_months_ym_uidx").on(t.yearMonth)],
);

export const apiProviders = ["binance", "ibkr_flex", "kraken"] as const;
export type ApiProvider = (typeof apiProviders)[number];

export const apiCredentials = sqliteTable("api_credentials", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  provider: text("provider").$type<ApiProvider>().notNull(),
  label: text("label").notNull(),
  apiKeyCipher: text("api_key_cipher").notNull(),
  apiSecretCipher: text("api_secret_cipher").notNull(),
  additionalConfig: text("additional_config", { mode: "json" })
    .$type<Record<string, string>>()
    .default({}),
  lastVerifiedAt: text("last_verified_at"),
  lastVerificationStatus: text("last_verification_status")
    .$type<"ok" | "expired" | "invalid" | "insufficient_scopes">()
    .default("ok"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  revokedAt: text("revoked_at"),
  ...timestamps,
});

export const syncJobs = sqliteTable(
  "sync_jobs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    credentialId: text("credential_id")
      .notNull()
      .references(() => apiCredentials.id),
    triggeredBy: text("triggered_by")
      .$type<"cron" | "manual" | "onboarding">()
      .notNull(),
    startedAt: text("started_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    finishedAt: text("finished_at"),
    status: text("status")
      .$type<"running" | "success" | "partial" | "failed">()
      .notNull()
      .default("running"),
    recordsFetched: integer("records_fetched").notNull().default(0),
    recordsNew: integer("records_new").notNull().default(0),
    recordsDuplicate: integer("records_duplicate").notNull().default(0),
    recordsUpdated: integer("records_updated").notNull().default(0),
    errors: text("errors", { mode: "json" }).$type<string[]>().default([]),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index("sync_jobs_cred_started_idx").on(t.credentialId, t.startedAt)],
);

export const syncLogs = sqliteTable("sync_logs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  syncJobId: text("sync_job_id")
    .notNull()
    .references(() => syncJobs.id),
  level: text("level").$type<"info" | "warn" | "error">().notNull(),
  message: text("message").notNull(),
  context: text("context", { mode: "json" }).$type<Record<string, unknown>>(),
  timestamp: text("timestamp")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const reconciliationLogs = sqliteTable("reconciliation_logs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  syncJobId: text("sync_job_id")
    .notNull()
    .references(() => syncJobs.id),
  assetId: text("asset_id")
    .notNull()
    .references(() => assets.id),
  apiBalance: real("api_balance").notNull(),
  dbBalance: real("db_balance").notNull(),
  driftAbsolute: real("drift_absolute").notNull(),
  driftPct: real("drift_pct").notNull(),
  status: text("status").$type<"ok" | "warning" | "critical">().notNull(),
  resolved: integer("resolved", { mode: "boolean" }).notNull().default(false),
  resolutionAction: text("resolution_action").$type<
    "accepted_api" | "accepted_db" | "ignored" | "investigated"
  >(),
  resolutionNotes: text("resolution_notes"),
  resolvedAt: text("resolved_at"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const bankAccounts = sqliteTable("bank_accounts", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  bank: text("bank").notNull(),
  accountNumber: text("account_number"),
  currency: text("currency").notNull().default("BOB"),
  accountType: text("account_type")
    .$type<"checking" | "savings">()
    .notNull()
    .default("checking"),
  country: text("country").notNull().default("BO"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

export const bankBalanceSnapshots = sqliteTable("bank_balance_snapshots", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  accountId: text("account_id")
    .notNull()
    .references(() => bankAccounts.id),
  date: text("date").notNull(),
  balanceLocal: real("balance_local").notNull(),
  fxRate: real("fx_rate").notNull(),
  balanceUsd: real("balance_usd").notNull(),
  notes: text("notes"),
  source: text("source")
    .$type<"manual" | "csv_import" | "api_future">()
    .notNull()
    .default("manual"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const cryptoLoans = sqliteTable(
  "crypto_loans",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    provider: text("provider").notNull().default("binance"),
    externalRef: text("external_ref").notNull(),
    product: text("product").$type<"flexible" | "stable">().notNull(),
    loanCoin: text("loan_coin").notNull(),
    totalDebt: real("total_debt").notNull(),
    collateralCoin: text("collateral_coin").notNull(),
    collateralAmount: real("collateral_amount").notNull(),
    currentLtv: real("current_ltv"),
    status: text("status")
      .$type<"ongoing" | "repaid">()
      .notNull()
      .default("ongoing"),
    deletedAt: text("deleted_at"),
    ...timestamps,
  },
  (t) => [uniqueIndex("crypto_loans_provider_ref_uidx").on(t.provider, t.externalRef)],
);

export const walletSnapshots = sqliteTable(
  "wallet_snapshots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    provider: text("provider").notNull().default("binance"),
    asset: text("asset").notNull(),
    spot: real("spot").notNull().default(0),
    earn: real("earn").notNull().default(0),
    funding: real("funding").notNull().default(0),
    collateral: real("collateral").notNull().default(0),
    total: real("total").notNull(),
    capturedAt: text("captured_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [uniqueIndex("wallet_snapshots_provider_asset_uidx").on(t.provider, t.asset)],
);

export const personalLoanDirections = ["lent", "borrowed"] as const;
export type PersonalLoanDirection = (typeof personalLoanDirections)[number];

export const personalLoanStatuses = ["open", "repaid"] as const;
export type PersonalLoanStatus = (typeof personalLoanStatuses)[number];

export const personalLoans = sqliteTable("personal_loans", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  counterparty: text("counterparty").notNull(),
  direction: text("direction")
    .$type<PersonalLoanDirection>()
    .notNull()
    .default("lent"),
  amount: real("amount").notNull(),
  currency: text("currency").$type<"USD" | "BOB" | "EUR">().notNull(),
  amountUsd: real("amount_usd").notNull(),
  fxRate: real("fx_rate").notNull().default(1),
  date: text("date").notNull(),
  notes: text("notes"),
  status: text("status")
    .$type<PersonalLoanStatus>()
    .notNull()
    .default("open"),
  deletedAt: text("deleted_at"),
  ...timestamps,
});

/**
 * debt = loan paydowns (Growth band; still counts in Saved).
 * growth = education, gear, etc. living = lifestyle.
 * loan_in = borrowed proceeds (income for Where cash went; not an outflow).
 * spending/education/other kept for legacy rows.
 */
export const cashUseCategories = [
  "debt",
  "growth",
  "living",
  "loan_in",
  "spending",
  "education",
  "other",
] as const;
export type CashUseCategory = (typeof cashUseCategories)[number];

export const cashUseSources = [
  "manual",
  "binance_loan",
  "binance_loan_borrow",
] as const;
export type CashUseSource = (typeof cashUseSources)[number];

/** Cash spent on purpose that is not a market buy or lot payment (those already have tables). */
export const cashUses = sqliteTable(
  "cash_uses",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    date: text("date").notNull(),
    category: text("category").$type<CashUseCategory>().notNull(),
    label: text("label").notNull(),
    amount: real("amount").notNull(),
    currency: text("currency").notNull(),
    amountUsd: real("amount_usd").notNull(),
    fxRate: real("fx_rate").notNull().default(1),
    source: text("source").$type<CashUseSource>().notNull().default("manual"),
    sourceRef: text("source_ref"),
    notes: text("notes"),
    deletedAt: text("deleted_at"),
    ...timestamps,
  },
  (t) => [
    index("cash_uses_date_idx").on(t.date),
    uniqueIndex("cash_uses_source_ref_uidx").on(t.sourceRef),
  ],
);

export type Asset = typeof assets.$inferSelect;
export type NewAsset = typeof assets.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type LandContract = typeof landContracts.$inferSelect;
export type NewLandContract = typeof landContracts.$inferInsert;
export type LandPayment = typeof landPayments.$inferSelect;
export type NewLandPayment = typeof landPayments.$inferInsert;
export type PriceSnapshot = typeof priceSnapshots.$inferSelect;
export type FxRate = typeof fxRates.$inferSelect;
export type MonthlySnapshot = typeof monthlySnapshots.$inferSelect;
export type UserConfig = typeof userConfig.$inferSelect;
export type ApiCredential = typeof apiCredentials.$inferSelect;
export type SyncJob = typeof syncJobs.$inferSelect;
export type ReconciliationLog = typeof reconciliationLogs.$inferSelect;
export type BankAccount = typeof bankAccounts.$inferSelect;
export type CryptoLoan = typeof cryptoLoans.$inferSelect;
export type WalletSnapshot = typeof walletSnapshots.$inferSelect;
export type IncomeMonth = typeof incomeMonths.$inferSelect;
export type PersonalLoan = typeof personalLoans.$inferSelect;
export type CashUse = typeof cashUses.$inferSelect;
export type NewCashUse = typeof cashUses.$inferInsert;
