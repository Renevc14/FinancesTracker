import assert from "node:assert/strict";
import { parseLoanRepayment } from "../src/lib/exchanges/binance";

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

console.log("smoke-loan-repay: ok");
