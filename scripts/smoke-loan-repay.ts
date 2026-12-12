import assert from "node:assert/strict";
import { parseLoanRepayment } from "../src/lib/exchanges/binance";
import {
  KNOWN_BINANCE_LOAN_REPAYMENTS,
  KNOWN_MANUAL_CASH_USES,
} from "../src/lib/services/cash-uses";

const repaid = parseLoanRepayment({
  loanCoin: "USDT",
  repayAmount: "104.17264",
  collateralCoin: "BTC",
  collateralReturn: "0",
  repayStatus: "REPAID",
  repayTime: 1761847148000,
});
assert.ok(repaid);
assert.equal(repaid.loanCoin, "USDT");
assert.equal(repaid.repayAmount, 104.17264);
assert.equal(repaid.externalRef, "binance-repay:USDT:1761847148000");

assert.equal(
  parseLoanRepayment({
    loanCoin: "USDT",
    repayAmount: "200",
    repayStatus: "FAILED",
    repayTime: 1,
  }),
  null,
);

const total = KNOWN_BINANCE_LOAN_REPAYMENTS.reduce((s, r) => s + r.repayAmount, 0);
assert.ok(Math.abs(total - 445.21416) < 1e-6);
assert.equal(KNOWN_BINANCE_LOAN_REPAYMENTS.length, 3);

const lenses = KNOWN_MANUAL_CASH_USES[0];
assert.equal(lenses?.label, "Contact lenses");
assert.equal(lenses?.amount, 2200);
assert.equal(lenses?.currency, "BOB");
assert.equal(lenses?.date, "2026-12-04");

console.log("smoke-loan-repay: ok");
