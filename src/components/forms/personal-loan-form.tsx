"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { createPersonalLoanAction } from "@/lib/actions";
import { formatMoney, localISODate } from "@/lib/utils";

export function PersonalLoanForm({
  counterparties = [],
  defaultCounterparty = "",
  defaultBobPerUsd = 12,
  defaultEurPerUsd = 0.92,
}: {
  counterparties?: string[];
  defaultCounterparty?: string;
  defaultBobPerUsd?: number;
  defaultEurPerUsd?: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(localISODate);
  const [counterparty, setCounterparty] = useState(defaultCounterparty);
  const [currency, setCurrency] = useState<"USD" | "BOB" | "EUR">("BOB");
  const [amount, setAmount] = useState("");
  const [fx, setFx] = useState(String(defaultBobPerUsd));

  const amountN = Number(amount) || 0;
  const fxN = Number(fx) || 0;
  const amountUsd =
    currency === "USD" ? amountN : fxN > 0 ? amountN / fxN : 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const result = await createPersonalLoanAction(fd);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          router.push("/loans");
          router.refresh();
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="counterparty">To</Label>
        <Input
          id="counterparty"
          name="counterparty"
          list="loan-counterparties"
          required
          placeholder="Name"
          maxLength={80}
          value={counterparty}
          onChange={(e) => setCounterparty(e.target.value)}
        />
        {counterparties.length > 0 && (
          <datalist id="loan-counterparties">
            {counterparties.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
        <p className="text-[13px] text-[var(--muted)]">
          Use the same name for each person so draws stay grouped.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            name="amount"
            type="number"
            step="any"
            min="0"
            required
            inputMode="decimal"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="currency">Currency</Label>
          <Select
            id="currency"
            name="currency"
            value={currency}
            onChange={(e) => {
              const next = e.target.value as "USD" | "BOB" | "EUR";
              setCurrency(next);
              if (next === "BOB") setFx(String(defaultBobPerUsd));
              else if (next === "EUR") setFx(String(defaultEurPerUsd));
              else setFx("1");
            }}
          >
            <option value="BOB">BOB</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
          </Select>
        </div>
      </div>

      {currency !== "USD" ? (
        <div className="space-y-2">
          <Label htmlFor="fxRate">
            {currency === "BOB" ? "Bs / USD" : "EUR / USD"}
          </Label>
          <Input
            id="fxRate"
            name="fxRate"
            type="number"
            step="any"
            min="0"
            required
            inputMode="decimal"
            value={fx}
            onChange={(e) => setFx(e.target.value)}
          />
          <p className="text-[13px] text-[var(--muted)]">
            Parallel rate for this draw. Example: Bs 12 means Bs 12 = $1 of
            salary.
          </p>
        </div>
      ) : (
        <input type="hidden" name="fxRate" value="1" />
      )}

      <div className="rounded-[var(--radius)] bg-[var(--surface-2)] px-3 py-2 text-[15px]">
        Salary dollars:{" "}
        <span className="money font-semibold">
          {formatMoney(amountUsd, "USD")}
        </span>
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

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          name="notes"
          placeholder="Optional — e.g. phone, rent"
        />
      </div>

      {error && <p className="text-[15px] text-[var(--danger)]">{error}</p>}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
