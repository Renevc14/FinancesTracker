import assert from "node:assert/strict";
import { buildSchedule } from "../src/lib/land/schedule";
import {
  PAGARE_DATES,
  PAGARE_LOTS,
  buildPagarePlan,
  roundMoney,
  totalPriceUsdFromPagare,
} from "../src/lib/land/pagare-terms";

const lot15 = PAGARE_LOTS["M-176-15"];
const lot16 = PAGARE_LOTS["M-176-16"];
const plan15 = buildPagarePlan(lot15);
const plan16 = buildPagarePlan(lot16);

assert.equal(roundMoney(lot15.installmentUsd * 36), lot15.pagareTotalUsd);
assert.equal(roundMoney(lot16.installmentUsd * 36), lot16.pagareTotalUsd);
assert.equal(totalPriceUsdFromPagare(lot15.pagareTotalUsd), 22850.1);
assert.equal(totalPriceUsdFromPagare(lot16.pagareTotalUsd), 22843.8);
assert.equal(plan15.pagareNumber, "50001220");
assert.equal(plan16.pagareNumber, "50001221");
assert.equal(plan15.firstInstallmentDate, "2026-10-18");
assert.equal(plan16.firstInstallmentDate, "2026-10-18");
assert.equal(plan15.amountCurrency, "USD");

const schedule = buildSchedule(plan15, [], "2026-11-29");
const down = schedule.find((s) => s.concept === "initial");
const first = schedule.find((s) => s.installmentNumber === 1);
const last = schedule.find((s) => s.installmentNumber === 36);
const balloon = schedule.find((s) => s.concept === "balloon");

assert.equal(down?.dueDate, PAGARE_DATES.initialDate);
assert.equal(first?.dueDate, "2026-10-18");
assert.equal(first?.amountLocal, 253.89);
assert.equal(first?.currency, "USD");
assert.equal(first?.status, "overdue");
assert.equal(last?.dueDate, "2029-09-18");
assert.equal(balloon?.dueDate, "2029-10-18");
assert.equal(balloon?.amountLocal, 12567.56);

const nov = schedule.find((s) => s.installmentNumber === 2);
assert.equal(nov?.dueDate, "2026-11-18");
assert.equal(nov?.status, "overdue");
const dec = schedule.find((s) => s.installmentNumber === 3);
assert.equal(dec?.dueDate, "2026-12-18");
assert.equal(dec?.status, "upcoming");

console.log("smoke-land-pagare: ok");
