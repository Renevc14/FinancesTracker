"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  createLandPaymentAction,
  updateLandPaymentAction,
} from "@/lib/actions";
import type { Asset, LandConcept, LandPayment } from "@/lib/db/schema";
import { landConcepts } from "@/lib/db/schema";
import { LATE_FEE_BOB_PER_DAY, lateFeeBob } from "@/lib/land/pagare-terms";
import { formatMoney, localISODate } from "@/lib/utils";

const CONCEPT_LABELS: Record<string, string> = {
  reservation: "Reservation",
  initial: "Down payment",
  installment: "Installment",
  balloon: "Balloon",
  late_fee: "Late fee",
  tax: "IT",
  notary: "Notary",
  other: "Other",
};

export function LandPaymentForm({
  lands,
  defaultLandId,
  defaultFx = "12.3",
  defaultAmount,
  defaultCurrency = "BOB",
  payment,
}: {
  lands: Asset[];
  defaultLandId?: string;
  defaultFx?: string;
  defaultAmount?: string;
  defaultCurrency?: string;
  payment?: LandPayment;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [concept, setConcept] = useState<LandConcept>(
    payment?.concept ?? "installment",
  );
  const [amount, setAmount] = useState(
    payment ? String(payment.amountLocal) : (defaultAmount ?? ""),
  );
  const [currency, setCurrency] = useState(
    payment?.localCurrency ?? defaultCurrency,
  );
  const [fx, setFx] = useState(
    payment ? String(payment.fxRate) : defaultFx,
  );
  const [withDiscount, setWithDiscount] = useState(
    (payment?.discountLocal ?? 0) > 0,
  );
  const [discount, setDiscount] = useState(
    (payment?.discountLocal ?? 0) > 0 ? String(payment?.discountLocal) : "",
  );
  const [fileName, setFileName] = useState<string | null>(
    payment?.receiptName ?? null,
  );
  const [date, setDate] = useState(payment?.date ?? localISODate);
  const [lateDays, setLateDays] = useState("");

  const amountLocal = Number(amount) || 0;
  const discountLocal = withDiscount ? Number(discount) || 0 : 0;
  const fxRate = Number(fx) || 1;
  const amountUsd =
    currency.toUpperCase() === "USD"
      ? amountLocal
      : fxRate > 0
        ? amountLocal / fxRate
        : 0;
  const credited = amountLocal + discountLocal;
  const daysLate = Number(lateDays) || 0;
  const lateFeeLocal = lateFeeBob(daysLate);
  const lateFeeUsd =
    lateFeeLocal > 0 && fxRate > 0 ? lateFeeLocal / fxRate : 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        if (!withDiscount) fd.set("discountLocal", "0");
        const landAssetId = String(fd.get("landAssetId"));
        start(async () => {
          const result = payment
            ? await updateLandPaymentAction(fd)
            : await createLandPaymentAction(fd);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          if (!payment) {
            form.reset();
            setAmount("");
            setWithDiscount(false);
            setDiscount("");
            setFileName(null);
            setConcept("installment");
            setDate(localISODate());
            setLateDays("");
          }
          setError(null);
          router.push(`/land/${landAssetId}?tab=payments`);
          router.refresh();
        });
      }}
    >
      {payment ? (
        <>
          <input type="hidden" name="id" value={payment.id} />
          <input type="hidden" name="landAssetId" value={payment.landAssetId} />
        </>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="landAssetId">Lot</Label>
        <Select
          id="landAssetId"
          name="landAssetId"
          required
          disabled={!!payment}
          defaultValue={payment?.landAssetId ?? defaultLandId ?? ""}
        >
          <option value="" disabled>
            Choose…
          </option>
          {lands.map((l) => (
            <option key={l.id} value={l.id}>
              {l.ticker} — {l.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="concept">Type</Label>
          <Select
            id="concept"
            name="concept"
            value={concept}
            onChange={(e) => setConcept(e.target.value as LandConcept)}
          >
            {landConcepts.map((c) => (
              <option key={c} value={c}>
                {CONCEPT_LABELS[c] ?? c}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="date">Date</Label>
          <Input
            id="date"
            name="date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      {(concept === "installment" || concept === "late_fee") && (
        <div className="space-y-2">
          <Label htmlFor="installmentNumber">#</Label>
          <Input
            id="installmentNumber"
            name="installmentNumber"
            type="number"
            min={1}
            required={concept === "installment"}
            defaultValue={payment?.installmentNumber ?? ""}
          />
        </div>
      )}

      {concept === "installment" && !payment && (
        <div className="space-y-2">
          <Label htmlFor="lateDays">Days late</Label>
          <Input
            id="lateDays"
            name="lateDays"
            type="number"
            min={0}
            step={1}
            value={lateDays}
            onChange={(e) => setLateDays(e.target.value)}
            placeholder="0"
          />
          <p className="text-[13px] text-[var(--muted)]">
            Mora is {LATE_FEE_BOB_PER_DAY} Bs per day. Saved as a separate Late
            fee, not mixed into the installment.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="amountLocal">Amount</Label>
          <Input
            id="amountLocal"
            name="amountLocal"
            type="number"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="localCurrency">Currency</Label>
          <Select
            id="localCurrency"
            name="localCurrency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            <option value="BOB">BOB</option>
            <option value="USD">USD</option>
          </Select>
        </div>
      </div>

      <label className="flex items-center gap-2 text-[15px] text-[var(--ink-soft)]">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--accent)]"
          checked={withDiscount}
          onChange={(e) => {
            setWithDiscount(e.target.checked);
            if (!e.target.checked) setDiscount("");
          }}
        />
        Discount
      </label>

      {withDiscount && (
        <div className="space-y-2">
          <Label htmlFor="discountLocal">Discount (Bs)</Label>
          <Input
            id="discountLocal"
            name="discountLocal"
            type="number"
            step="any"
            min={0}
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            placeholder="0"
          />
          <p className="text-[13px] text-[var(--muted)]">
            Credited to the lot. Not cash out.
          </p>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="fxRate">Bs / USD</Label>
        <Input
          id="fxRate"
          name="fxRate"
          type="number"
          step="any"
          required
          value={fx}
          onChange={(e) => setFx(e.target.value)}
        />
      </div>

      <div className="rounded-[var(--radius)] bg-[var(--surface-2)] px-3 py-2 text-[15px]">
        <p>
          Cash out:{" "}
          <span className="money font-semibold">
            {formatMoney(amountUsd + lateFeeUsd, "USD")}
          </span>
        </p>
        {lateFeeLocal > 0 && (
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Includes mora {formatMoney(lateFeeLocal, "BOB")} ({daysLate}d)
          </p>
        )}
        {discountLocal > 0 && (
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Lot credit: {formatMoney(credited, currency)}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="paymentMethod">Method</Label>
        <Select
          id="paymentMethod"
          name="paymentMethod"
          defaultValue={payment?.paymentMethod ?? "Transferencia BNB"}
        >
          {payment?.paymentMethod &&
          !["Efectivo", "Transferencia BNB", "USDT/P2P", "Cheque", "Otro"].includes(
            payment.paymentMethod,
          ) ? (
            <option>{payment.paymentMethod}</option>
          ) : null}
          <option>Efectivo</option>
          <option>Transferencia BNB</option>
          <option>USDT/P2P</option>
          <option>Cheque</option>
          <option>Otro</option>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="receipt">Receipt</Label>
        <input
          id="receipt"
          name="receipt"
          type="file"
          accept="image/*,.pdf,application/pdf"
          className="block w-full text-[15px] text-[var(--ink-soft)] file:mr-3 file:rounded-full file:border-0 file:bg-[var(--accent-soft)] file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-[var(--accent)]"
          onChange={(e) =>
            setFileName(e.target.files?.[0]?.name ?? null)
          }
        />
        <p className="text-[13px] text-[var(--muted)]">
          Image or PDF, 12 MB max.
          {fileName ? ` · ${fileName}` : ""}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          name="notes"
          rows={2}
          defaultValue={payment?.notes ?? ""}
        />
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : payment ? "Save changes" : "Save"}
      </Button>
    </form>
  );
}
