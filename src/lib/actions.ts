"use server";

import { cookies } from "next/headers";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  assets,
  transactions,
  userConfig,
  type DisplayCurrency,
} from "@/lib/db/schema";
import {
  assetFormSchema,
  landMarketValueFormSchema,
  landPaymentFormSchema,
  landPaymentUpdateSchema,
  transactionFormSchema,
  personalLoanFormSchema,
  cashUseFormSchema,
  monthlySalaryFormSchema,
} from "@/lib/validators";
import {
  createLandPaymentMaybeSplit,
  deleteLandPayment,
  updateLandMarketValue,
  updateLandPayment,
} from "@/lib/services/land";
import {
  createPersonalLoan,
  deletePersonalLoan,
  setPersonalLoanStatus,
} from "@/lib/services/personal-loans";
import { createCashUse, deleteCashUse } from "@/lib/services/cash-uses";
import {
  captureMonthlySnapshot,
  upsertFxRate,
  upsertPriceSnapshot,
} from "@/lib/services/snapshot";
import { parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme";
import { localISODate } from "@/lib/utils";
import type { NotificationPreferences } from "@/lib/db/schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createTransactionAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = transactionFormSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid data",
      };
    }
    const v = parsed.data;

    if (v.date > new Date().toISOString().slice(0, 10)) {
      return { ok: false, error: "Date cannot be in the future" };
    }
    if (v.fxRate <= 0 || !Number.isFinite(v.fxRate)) {
      return { ok: false, error: "Invalid FX" };
    }
    if (v.quantity <= 0 || v.unitPrice < 0) {
      return { ok: false, error: "Invalid qty/price" };
    }

    const asset = await db.query.assets.findFirst({
      where: and(eq(assets.id, v.assetId), isNull(assets.deletedAt)),
    });
    if (!asset) {
      return { ok: false, error: "Asset not found" };
    }
    if (asset.class === "land") {
      return {
        ok: false,
        error: "Use Lots for land payments",
      };
    }

    const totalUsd =
      v.priceCurrency === "USD"
        ? v.quantity * v.unitPrice
        : (v.quantity * v.unitPrice) / v.fxRate;
    if (!Number.isFinite(totalUsd)) {
      return { ok: false, error: "Cannot compute USD total" };
    }

    const [row] = await db
      .insert(transactions)
      .values({
        date: v.date,
        assetId: v.assetId,
        type: v.type,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        priceCurrency: v.priceCurrency,
        fxRate: v.fxRate,
        totalUsd,
        platform: v.platform,
        notes: v.notes || null,
        importedFrom: "manual",
        importRef: crypto.randomUUID(),
      })
      .returning();

    revalidatePath("/dashboard");
    revalidatePath("/transactions");
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    console.error("[createTransactionAction]", err);
    return { ok: false, error: "Could not save transaction" };
  }
}

export async function deleteTransactionAction(
  id: string,
): Promise<ActionResult> {
  if (!id || typeof id !== "string") {
    return { ok: false, error: "Invalid ID" };
  }
  try {
    await db
      .update(transactions)
      .set({ deletedAt: new Date().toISOString() })
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
    revalidatePath("/dashboard");
    revalidatePath("/transactions");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[deleteTransactionAction]", err);
    return { ok: false, error: "Could not delete" };
  }
}

export async function createLandPaymentAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const parsed = landPaymentFormSchema.safeParse({
    date: formData.get("date"),
    landAssetId: formData.get("landAssetId"),
    concept: formData.get("concept"),
    installmentNumber: formData.get("installmentNumber") || null,
    amountLocal: formData.get("amountLocal"),
    localCurrency: formData.get("localCurrency") || "BOB",
    fxRate: formData.get("fxRate"),
    paymentMethod: formData.get("paymentMethod"),
    discountLocal: formData.get("discountLocal"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  if (parsed.data.date > new Date().toISOString().slice(0, 10)) {
    return { ok: false, error: "Date cannot be in the future" };
  }
  const receiptRaw = formData.get("receipt");
  const receipt =
    receiptRaw instanceof File && receiptRaw.size > 0 ? receiptRaw : null;
  try {
    const row = await createLandPaymentMaybeSplit(parsed.data, receipt);
    revalidatePath("/dashboard");
    revalidatePath("/land");
    revalidatePath("/pagos/nuevo");
    revalidatePath(`/land/${parsed.data.landAssetId}`);
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    console.error("[createLandPaymentAction]", err);
    const message =
      err instanceof Error ? err.message : "Could not save payment";
    return { ok: false, error: message };
  }
}

function parseLandPaymentForm(formData: FormData) {
  return {
    date: formData.get("date"),
    landAssetId: formData.get("landAssetId"),
    concept: formData.get("concept"),
    installmentNumber: formData.get("installmentNumber") || null,
    amountLocal: formData.get("amountLocal"),
    localCurrency: formData.get("localCurrency") || "BOB",
    fxRate: formData.get("fxRate"),
    paymentMethod: formData.get("paymentMethod"),
    discountLocal: formData.get("discountLocal"),
    notes: formData.get("notes") || undefined,
  };
}

function receiptFromForm(formData: FormData): File | null {
  const receiptRaw = formData.get("receipt");
  return receiptRaw instanceof File && receiptRaw.size > 0 ? receiptRaw : null;
}

export async function updateLandPaymentAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const parsed = landPaymentUpdateSchema.safeParse({
    id: formData.get("id"),
    ...parseLandPaymentForm(formData),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  if (parsed.data.date > new Date().toISOString().slice(0, 10)) {
    return { ok: false, error: "Date cannot be in the future" };
  }
  try {
    const row = await updateLandPayment(parsed.data, receiptFromForm(formData));
    revalidatePath("/dashboard");
    revalidatePath("/land");
    revalidatePath("/pagos/nuevo");
    revalidatePath(`/land/${parsed.data.landAssetId}`);
    revalidatePath(
      `/land/${parsed.data.landAssetId}/payments/${parsed.data.id}/edit`,
    );
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    console.error("[updateLandPaymentAction]", err);
    const message =
      err instanceof Error ? err.message : "Could not update payment";
    return { ok: false, error: message };
  }
}

export async function deleteLandPaymentAction(
  id: string,
): Promise<ActionResult<{ landAssetId: string }>> {
  try {
    const row = await deleteLandPayment(id);
    revalidatePath("/dashboard");
    revalidatePath("/land");
    revalidatePath(`/land/${row.landAssetId}`);
    return { ok: true, data: { landAssetId: row.landAssetId } };
  } catch (err) {
    console.error("[deleteLandPaymentAction]", err);
    const message =
      err instanceof Error ? err.message : "Could not delete payment";
    return { ok: false, error: message };
  }
}

export async function updateLandMarketValueAction(
  formData: FormData,
): Promise<ActionResult<{ estimatedValueUsd: number }>> {
  const parsed = landMarketValueFormSchema.safeParse({
    landAssetId: formData.get("landAssetId"),
    pricePerM2Local: formData.get("pricePerM2Local"),
    fxRate: formData.get("fxRate"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  try {
    const data = await updateLandMarketValue(parsed.data);
    revalidatePath("/dashboard");
    revalidatePath("/land");
    revalidatePath(`/land/${parsed.data.landAssetId}`);
    return { ok: true, data };
  } catch (err) {
    console.error("[updateLandMarketValueAction]", err);
    const message =
      err instanceof Error ? err.message : "Could not save lot value";
    return { ok: false, error: message };
  }
}

export async function createAssetAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = assetFormSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  const [row] = await db
    .insert(assets)
    .values({
      ticker: parsed.data.ticker.toUpperCase(),
      name: parsed.data.name,
      class: parsed.data.class,
      currencyBase: parsed.data.currencyBase,
      metadata: {},
    })
    .returning();
  revalidatePath("/settings/assets");
  revalidatePath("/transactions/new");
  return { ok: true, data: { id: row.id } };
}

export async function captureSnapshotAction(
  notes?: string,
): Promise<ActionResult<{ date: string }>> {
  const snap = await captureMonthlySnapshot(notes);
  revalidatePath("/snapshots");
  revalidatePath("/dashboard");
  return { ok: true, data: { date: snap.snapshotDate } };
}

export async function setDisplayCurrencyAction(
  currency: DisplayCurrency,
): Promise<ActionResult> {
  await db
    .update(userConfig)
    .set({
      displayCurrency: currency,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(userConfig.id, "default"));
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { ok: true, data: undefined };
}

export async function setThemeAction(theme: Theme): Promise<ActionResult> {
  const next = parseTheme(theme);
  const jar = await cookies();
  jar.set(THEME_COOKIE, next, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  try {
    await db
      .update(userConfig)
      .set({
        theme: next,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(userConfig.id, "default"));
  } catch (err) {
    console.error("[setThemeAction]", err);
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function saveFxRateAction(raw: {
  date: string;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
}): Promise<ActionResult> {
  await upsertFxRate(raw);
  revalidatePath("/settings/fx");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

export async function savePriceAction(raw: {
  assetId: string;
  date: string;
  priceUsd: number;
}): Promise<ActionResult> {
  await upsertPriceSnapshot(raw);
  revalidatePath("/dashboard");
  revalidatePath("/settings/assets");
  return { ok: true, data: undefined };
}

export async function listTransactionsAction(opts?: { showEarn?: boolean }) {
  return db
    .select({
      id: transactions.id,
      date: transactions.date,
      type: transactions.type,
      quantity: transactions.quantity,
      unitPrice: transactions.unitPrice,
      priceCurrency: transactions.priceCurrency,
      fxRate: transactions.fxRate,
      totalUsd: transactions.totalUsd,
      platform: transactions.platform,
      notes: transactions.notes,
      ticker: assets.ticker,
      assetClass: assets.class,
    })
    .from(transactions)
    .innerJoin(assets, eq(transactions.assetId, assets.id))
    .where(
      and(
        isNull(transactions.deletedAt),
        isNull(assets.deletedAt),
        opts?.showEarn ? undefined : ne(transactions.type, "reward"),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
}

export async function saveApiCredentialAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const provider = String(formData.get("provider") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  const apiSecret = String(formData.get("apiSecret") ?? "").trim();
  const flexQueryId = String(formData.get("flexQueryId") ?? "").trim();
  if (provider !== "binance" && provider !== "ibkr_flex" && provider !== "kraken") {
    return { ok: false, error: "Unsupported provider" };
  }
  if (!label || !apiKey || !apiSecret) {
    return { ok: false, error: "Label, key and secret required" };
  }
  const { encryptSecret } = await import("@/lib/crypto/encryption");
  const { apiCredentials } = await import("@/lib/db/schema");
  const [row] = await db
    .insert(apiCredentials)
    .values({
      provider,
      label,
      apiKeyCipher: encryptSecret(apiKey),
      apiSecretCipher: encryptSecret(apiSecret),
      additionalConfig: flexQueryId ? { flex_query_id: flexQueryId } : {},
    })
    .returning();
  if (!row) return { ok: false, error: "Could not save credential" };
  revalidatePath("/settings/credentials");
  revalidatePath("/sync");
  return { ok: true, data: { id: row.id } };
}

export async function runManualSyncAction(
  credentialId: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const { runSync } = await import("@/lib/exchanges/sync-manager");
    const id = await runSync(credentialId, "manual");
    const { syncJobs } = await import("@/lib/db/schema");
    const [job] = await db
      .select()
      .from(syncJobs)
      .where(eq(syncJobs.id, id))
      .limit(1);
    revalidatePath("/sync");
    revalidatePath("/reconciliation");
    revalidatePath("/dashboard");
    revalidatePath("/transactions");
    if (job?.status === "failed") {
      return {
        ok: false,
        error: job.errors?.[0] ?? "Binance connection failed",
      };
    }
    return { ok: true, data: { id } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sync failed",
    };
  }
}

export async function resolveDriftAction(
  logId: string,
  action: "ignored" | "investigated" | "accepted_api",
): Promise<ActionResult> {
  try {
    if (action === "accepted_api") {
      const { acceptApiAsTruth } = await import("@/lib/exchanges/sync-manager");
      await acceptApiAsTruth(logId);
      revalidatePath("/reconciliation");
      revalidatePath("/dashboard");
      revalidatePath("/transactions");
      return { ok: true, data: undefined };
    }
    const { reconciliationLogs } = await import("@/lib/db/schema");
    await db
      .update(reconciliationLogs)
      .set({
        resolved: true,
        resolutionAction: action,
        resolvedAt: new Date().toISOString(),
      })
      .where(eq(reconciliationLogs.id, logId));
    revalidatePath("/reconciliation");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not resolve",
    };
  }
}

export async function refreshMarketsAction(): Promise<
  ActionResult<{ prices: number; fx: number }>
> {
  try {
    const { refreshLiveMarkets } = await import("@/lib/services/market");
    const result = await refreshLiveMarkets();
    revalidatePath("/dashboard");
    revalidatePath("/settings/fx");
    revalidatePath("/settings/assets");
    if (result.errors.length && result.prices === 0 && result.fx === 0) {
      return { ok: false, error: result.errors[0] ?? "Refresh failed" };
    }
    return { ok: true, data: { prices: result.prices, fx: result.fx } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Refresh failed",
    };
  }
}

export async function createBankAccountAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const name = String(formData.get("name") ?? "").trim();
  const bank = String(formData.get("bank") ?? "").trim();
  const currency = String(formData.get("currency") ?? "BOB").trim() || "BOB";
  const accountType =
    formData.get("accountType") === "savings" ? "savings" : "checking";
  if (!name || !bank) return { ok: false, error: "Nombre y banco son obligatorios" };
  try {
    const { createBankAccount } = await import("@/lib/services/banks");
    const row = await createBankAccount({ name, bank, currency, accountType });
    revalidatePath("/settings/banks");
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not create account",
    };
  }
}

export async function addBankBalanceAction(formData: FormData): Promise<ActionResult> {
  const accountId = String(formData.get("accountId") ?? "");
  const balanceLocal = Number(formData.get("balanceLocal"));
  if (!accountId || !Number.isFinite(balanceLocal)) {
    return { ok: false, error: "Invalid balance" };
  }
  try {
    const { addBankBalance } = await import("@/lib/services/banks");
    await addBankBalance({ accountId, balanceLocal });
    revalidatePath("/settings/banks");
    revalidatePath("/dashboard");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not save balance",
    };
  }
}

export async function saveFireConfigAction(formData: FormData): Promise<ActionResult> {
  const target = Number(formData.get("fireTargetAmount"));
  const monthly = Number(formData.get("fireExpectedContribution"));
  const ret = Number(formData.get("fireExpectedReturn"));
  const date = String(formData.get("fireTargetDate") ?? "").trim() || null;
  if (!Number.isFinite(target) || target <= 0) {
    return { ok: false, error: "Invalid target" };
  }
  await db
    .update(userConfig)
    .set({
      fireTargetAmount: target,
      fireExpectedContribution: Number.isFinite(monthly) ? monthly : 2000,
      fireExpectedReturn: Number.isFinite(ret) ? ret : 0.07,
      fireTargetDate: date,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(userConfig.id, "default"));
  revalidatePath("/fire");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

export async function saveMonthlySalaryAction(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = monthlySalaryFormSchema.safeParse({
    monthlySalaryUsd: formData.get("monthlySalaryUsd"),
    fromMonth: formData.get("fromMonth"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid salary" };
  }
  try {
    const { applySalaryFromMonth } = await import("@/lib/services/savings");
    await applySalaryFromMonth(
      parsed.data.monthlySalaryUsd,
      parsed.data.fromMonth,
    );
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not save salary",
    };
  }
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  revalidatePath("/settings/income");
  return { ok: true, data: undefined };
}

export async function createPersonalLoanAction(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = personalLoanFormSchema.safeParse({
    counterparty: formData.get("counterparty"),
    amount: formData.get("amount"),
    currency: formData.get("currency"),
    fxRate: formData.get("fxRate"),
    date: formData.get("date"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  await createPersonalLoan(parsed.data);
  revalidatePath("/loans");
  return { ok: true, data: undefined };
}

export async function markPersonalLoanRepaidAction(id: string): Promise<ActionResult> {
  await setPersonalLoanStatus(id, "repaid");
  revalidatePath("/loans");
  return { ok: true, data: undefined };
}

export async function reopenPersonalLoanAction(id: string): Promise<ActionResult> {
  await setPersonalLoanStatus(id, "open");
  revalidatePath("/loans");
  return { ok: true, data: undefined };
}

export async function deletePersonalLoanAction(id: string): Promise<ActionResult> {
  await deletePersonalLoan(id);
  revalidatePath("/loans");
  return { ok: true, data: undefined };
}

export async function createCashUseAction(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = cashUseFormSchema.safeParse({
    category: formData.get("category"),
    label: formData.get("label"),
    amount: formData.get("amount"),
    currency: formData.get("currency"),
    fxRate: formData.get("fxRate"),
    date: formData.get("date"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  await createCashUse(parsed.data);
  revalidatePath("/dashboard");
  revalidatePath("/uses");
  return { ok: true, data: undefined };
}

export async function deleteCashUseAction(id: string): Promise<ActionResult> {
  await deleteCashUse(id);
  revalidatePath("/dashboard");
  revalidatePath("/uses");
  return { ok: true, data: undefined };
}

export async function markMcpTokenRotatedAction(): Promise<ActionResult> {
  const config = await db.query.userConfig.findFirst();
  const prefs: NotificationPreferences = {
    ...(config?.notificationPreferences ?? {}),
    mcpTokenRotatedAt: localISODate(),
  };
  await db
    .update(userConfig)
    .set({
      notificationPreferences: prefs,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(userConfig.id, "default"));
  revalidatePath("/settings");
  revalidatePath("/settings/mcp");
  return { ok: true, data: undefined };
}
