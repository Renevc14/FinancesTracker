import { z } from "zod";
import {
  assetClasses,
  displayCurrencies,
  landConcepts,
  transactionTypes,
} from "@/lib/db/schema";

export const transactionFormSchema = z.object({
  date: z.string().min(1),
  assetId: z.string().uuid(),
  type: z.enum(transactionTypes),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().nonnegative(),
  priceCurrency: z.string().min(1).default("USD"),
  fxRate: z.coerce.number().positive().default(1),
  platform: z.string().min(1),
  notes: z.string().optional(),
});

export type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export const landPaymentFormSchema = z.object({
  date: z.string().min(1),
  landAssetId: z.string().uuid(),
  concept: z.enum(landConcepts),
  installmentNumber: z.coerce.number().int().positive().optional().nullable(),
  amountLocal: z.coerce.number().positive(),
  localCurrency: z.string().min(1).default("BOB"),
  fxRate: z.coerce.number().positive(),
  paymentMethod: z.string().min(1),
  discountLocal: z.preprocess(
    (v) => (v === "" || v == null ? 0 : v),
    z.coerce.number().nonnegative(),
  ),
  notes: z.string().optional(),
});

export type LandPaymentFormValues = z.infer<typeof landPaymentFormSchema>;

export const landPaymentUpdateSchema = landPaymentFormSchema.extend({
  id: z.string().uuid(),
});

export type LandPaymentUpdateValues = z.infer<typeof landPaymentUpdateSchema>;

export const landMarketValueFormSchema = z.object({
  landAssetId: z.string().uuid(),
  pricePerM2Local: z.coerce.number().positive(),
  fxRate: z.coerce.number().positive(),
});

export type LandMarketValueFormValues = z.infer<
  typeof landMarketValueFormSchema
>;

export const assetFormSchema = z.object({
  ticker: z.string().min(1).max(32),
  name: z.string().min(1),
  class: z.enum(assetClasses),
  currencyBase: z.string().min(1).default("USD"),
});

export type AssetFormValues = z.infer<typeof assetFormSchema>;

export const monthlySalaryFormSchema = z.object({
  monthlySalaryUsd: z.coerce.number().positive(),
  fromMonth: z.string().regex(/^\d{4}-\d{2}$/, "Pick a month"),
});

export type MonthlySalaryFormValues = z.infer<typeof monthlySalaryFormSchema>;

export const displayCurrencySchema = z.enum(displayCurrencies);

export const priceSnapshotFormSchema = z.object({
  assetId: z.string().uuid(),
  date: z.string().min(1),
  priceUsd: z.coerce.number().positive(),
});

export const fxRateFormSchema = z.object({
  date: z.string().min(1),
  fromCurrency: z.string().min(1),
  toCurrency: z.string().min(1),
  rate: z.coerce.number().positive(),
  source: z.enum(["manual", "api_exchangerate", "paralelo_manual"]).default("manual"),
});

export const personalLoanFormSchema = z.object({
  counterparty: z.string().min(1).max(80),
  amount: z.coerce.number().positive(),
  currency: z.enum(["USD", "BOB", "EUR"]),
  /** Units of currency per 1 USD (Bs/USD or EUR/USD). Optional — defaults from market FX. */
  fxRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().positive().optional(),
  ),
  date: z.string().min(1),
  notes: z.string().optional(),
});

export const cashUseFormSchema = z.object({
  category: z.enum([
    "debt",
    "growth",
    "living",
    "spending",
    "education",
    "other",
  ]),
  label: z.string().min(1).max(80),
  amount: z.coerce.number().positive(),
  currency: z.enum(["USD", "BOB", "EUR"]),
  /** Units of currency per 1 USD (Bs/USD or EUR/USD). Optional — defaults from market FX. */
  fxRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().positive().optional(),
  ),
  date: z.string().min(1),
  notes: z.string().optional(),
});
