import assert from "node:assert/strict";
import { buildSchedule } from "../src/lib/land/schedule";
import {
  FROZEN_BOB_PER_M2,
  FROZEN_USD_PER_M2,
  PAGARE_DATES,
  PAGARE_LOTS,
  buildPagarePlan,
  frozenContractUsd,
  roundMoney,
  existingInstallmentsToSplit,
  splitInstallmentAndLateFee,
  surplusOverCuota,
} from "../src/lib/land/pagare-terms";
import { isLandPrincipalConcept } from "../src/lib/db/schema";
import {
  contractPriceUsd,
  currentPricePerM2Local,
  frozenPrincipalUsd,
  landUnrealizedPnlUsd,
  remainingContract,
} from "../src/lib/services/land-value";

const lot15 = PAGARE_LOTS["M-176-15"];
const lot16 = PAGARE_LOTS["M-176-16"];
const plan15 = buildPagarePlan(lot15);
const plan16 = buildPagarePlan(lot16);

assert.equal(roundMoney(lot15.installmentUsd * 36), lot15.pagareTotalUsd);
assert.equal(roundMoney(lot16.installmentUsd * 36), lot16.pagareTotalUsd);
assert.equal(lot15.installmentBob, 2793.79);
assert.equal(lot16.installmentBob, 2792.02);
assert.equal(roundMoney(lot16.installmentUsd * 11), lot16.installmentBob);
assert.equal(lot15.priceLocalBob, 251349.12);
assert.equal(lot16.priceLocalBob, 251275.2);
assert.equal(roundMoney(1056 * lot15.surfaceM2), lot15.priceLocalBob);
assert.equal(roundMoney(1056 * lot16.surfaceM2), lot16.priceLocalBob);
assert.equal(FROZEN_USD_PER_M2, 88);
assert.equal(FROZEN_BOB_PER_M2, 1056);
assert.equal(plan15.frozenUsdPerM2, 88);
assert.equal(plan16.frozenUsdPerM2, 88);
assert.equal(frozenContractUsd(lot15.surfaceM2), 20945.76);
assert.equal(frozenContractUsd(lot16.surfaceM2), 20939.6);
assert.equal(
  contractPriceUsd(
    {
      priceLocal: lot15.priceLocalBob,
      priceCurrency: "BOB",
      surfaceM2: lot15.surfaceM2,
      paymentPlan: plan15,
    },
    12.3,
  ),
  20945.76,
);
assert.equal(plan15.pagareNumber, "50001220");
assert.equal(plan16.pagareNumber, "50001221");
assert.equal(plan15.firstInstallmentDate, "2026-10-18");
assert.equal(plan16.firstInstallmentDate, "2026-10-18");
assert.equal(plan15.amountCurrency, "BOB");
assert.equal(plan15.installmentAmountLocal, 2793.79);
assert.equal(plan16.installmentAmountLocal, 2792.02);
assert.equal(plan15.balloonOnCompletion, true);
assert.equal(plan16.balloonOnCompletion, true);
assert.equal(plan15.initialAmount, 12567.46);
assert.equal(plan16.initialAmount, 12563.76);
assert.equal(plan15.balloonAmountLocal, 138205.22);
assert.equal(plan16.balloonAmountLocal, 138198.72);
assert.equal(
  roundMoney(
    (plan15.initialAmount ?? 0) +
      plan15.installmentAmountLocal * 36 +
      plan15.balloonAmountLocal,
  ),
  lot15.priceLocalBob,
);
assert.equal(
  roundMoney(
    (plan16.initialAmount ?? 0) +
      plan16.installmentAmountLocal * 36 +
      plan16.balloonAmountLocal,
  ),
  lot16.priceLocalBob,
);

const schedule = buildSchedule(plan15, [], "2026-11-29");
const down = schedule.find((s) => s.concept === "initial");
const first = schedule.find((s) => s.installmentNumber === 1);
const last = schedule.find((s) => s.installmentNumber === 36);
const balloon = schedule.find((s) => s.concept === "balloon");

assert.equal(down?.dueDate, PAGARE_DATES.initialDate);
assert.equal(first?.dueDate, "2026-10-18");
assert.equal(first?.amountLocal, 2793.79);
assert.equal(first?.currency, "BOB");
assert.equal(first?.status, "overdue");
assert.equal(last?.dueDate, "2029-09-18");
assert.equal(balloon?.dueDate, "");
assert.equal(balloon?.dueLabel, "When the project is finished");
assert.equal(balloon?.currency, "BOB");
assert.equal(balloon?.amountLocal, 138205.22);
assert.equal(balloon?.status, "upcoming");

const nov = schedule.find((s) => s.installmentNumber === 2);
assert.equal(nov?.dueDate, "2026-11-18");
assert.equal(nov?.status, "overdue");
const dec = schedule.find((s) => s.installmentNumber === 3);
assert.equal(dec?.dueDate, "2026-12-18");
assert.equal(dec?.status, "upcoming");

assert.equal(surplusOverCuota(2793.79, 2793.79), 0);
assert.equal(surplusOverCuota(2798.79, 2793.79), 5);
assert.deepEqual(splitInstallmentAndLateFee(2793.79, 2793.79), {
  installment: 2793.79,
  lateFee: 0,
});
assert.deepEqual(splitInstallmentAndLateFee(2800, 2793.79), {
  installment: 2793.79,
  lateFee: 6.21,
});
assert.deepEqual(splitInstallmentAndLateFee(2000, 2793.79), {
  installment: 2000,
  lateFee: 0,
});
assert.deepEqual(
  existingInstallmentsToSplit(
    [
      {
        id: "a",
        concept: "installment",
        installmentNumber: 1,
        amountLocal: 2800,
        localCurrency: "BOB",
      },
    ],
    2793.79,
  ),
  [
    {
      id: "a",
      installment: 2793.79,
      lateFee: 6.21,
      installmentNumber: 1,
      recastFromInitial: false,
    },
  ],
);
assert.equal(
  existingInstallmentsToSplit(
    [
      {
        id: "a",
        concept: "installment",
        installmentNumber: 1,
        amountLocal: 2793.79,
        localCurrency: "BOB",
      },
      {
        id: "b",
        concept: "late_fee",
        installmentNumber: 1,
        amountLocal: 6.21,
        localCurrency: "BOB",
      },
    ],
    2793.79,
  ).length,
  0,
);
assert.deepEqual(
  existingInstallmentsToSplit(
    [
      {
        id: "c",
        concept: "initial",
        installmentNumber: null,
        amountLocal: 2800,
        localCurrency: "BOB",
      },
    ],
    2793.79,
  ),
  [
    {
      id: "c",
      installment: 2793.79,
      lateFee: 6.21,
      installmentNumber: 1,
      recastFromInitial: true,
    },
  ],
);

assert.equal(isLandPrincipalConcept("installment"), true);
assert.equal(isLandPrincipalConcept("late_fee"), false);

const leftover = remainingContract(
  {
    priceLocal: lot15.priceLocalBob,
    priceCurrency: "BOB",
    principalPayments: [
      {
        amountLocal: 12567.46,
        localCurrency: "BOB",
        fxRate: 12.3,
        amountUsd: 12567.46 / 12.3,
        discountLocal: 0,
      },
      {
        amountLocal: 2793.79,
        localCurrency: "BOB",
        fxRate: 12.3,
        amountUsd: 2793.79 / 12.3,
        discountLocal: 0,
      },
    ],
  },
  12.3,
);
assert.equal(
  leftover.remainingLocal,
  roundMoney(lot15.priceLocalBob - 12567.46 - 2793.79),
);

const fullFrozen = remainingContract(
  {
    priceLocal: lot15.priceLocalBob,
    priceCurrency: "BOB",
    principalPayments: [],
    frozenUsd: frozenContractUsd(lot15.surfaceM2),
  },
  12.3,
);
assert.equal(fullFrozen.remainingUsd, 20945.76);

assert.equal(
  roundMoney(
    currentPricePerM2Local(
      {
        estimatedValueUsd: frozenContractUsd(lot15.surfaceM2),
        surfaceM2: lot15.surfaceM2,
        priceLocal: lot15.priceLocalBob,
        paymentPlan: plan15,
      },
      12.3,
    ) ?? 0,
  ),
  1056,
);
assert.equal(
  roundMoney(
    currentPricePerM2Local(
      {
        estimatedValueUsd: frozenContractUsd(lot15.surfaceM2) * 1.1,
        surfaceM2: lot15.surfaceM2,
        priceLocal: lot15.priceLocalBob,
        paymentPlan: plan15,
      },
      12.3,
    ) ?? 0,
  ),
  roundMoney(((frozenContractUsd(lot15.surfaceM2) * 1.1) * 12.3) / lot15.surfaceM2),
);

const frozenPaid = frozenPrincipalUsd({
  paidLocal: 12567.46 + 2793.79,
  priceLocal: lot15.priceLocalBob,
  frozenUsd: frozenContractUsd(lot15.surfaceM2),
});
assert.equal(
  roundMoney(frozenPaid),
  roundMoney((12567.46 + 2793.79) / 12),
);
const frozenEquity = frozenPaid;
const fxGainUsd = landUnrealizedPnlUsd({
  equityUsd: frozenEquity,
  principalPaidUsd: leftover.paidUsd,
  estimatedValueUsd: frozenContractUsd(lot15.surfaceM2),
});
assert.equal(roundMoney(fxGainUsd), roundMoney(frozenPaid - leftover.paidUsd));
assert.ok(fxGainUsd > 0);
assert.ok(
  landUnrealizedPnlUsd({
    equityUsd: frozenEquity,
    principalPaidUsd: leftover.paidUsd + 56.04 / 12.3,
    estimatedValueUsd: frozenContractUsd(lot15.surfaceM2),
  }) < fxGainUsd,
);
assert.ok(
  landUnrealizedPnlUsd({
    equityUsd: frozenEquity * 1.1,
    principalPaidUsd: leftover.paidUsd,
    estimatedValueUsd: frozenContractUsd(lot15.surfaceM2) * 1.1,
  }) !== 0,
);

console.log("smoke-land-pagare: ok");
