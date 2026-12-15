import assert from "node:assert/strict";
import {
  parseLoanBorrow,
  parseLoanRepayment,
} from "../src/lib/exchanges/binance";
import {
  applySalaryRemainder,
  emptyBuckets,
} from "../src/lib/services/allocated";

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

const borrowed = parseLoanBorrow({
  loanCoin: "USDT",
  initialLoanAmount: "1627.76667221",
  collateralCoin: "BTC",
  initialCollateralAmount: "0.02",
  borrowTime: 1757132599000,
  status: "SUCCESS",
});
assert.ok(borrowed);
assert.equal(borrowed.loanCoin, "USDT");
assert.equal(borrowed.borrowAmount, 1627.76667221);
assert.equal(borrowed.externalRef, "binance-borrow:USDT:1757132599000");

assert.equal(
  parseLoanBorrow({
    loanCoin: "USDT",
    initialLoanAmount: "100",
    borrowTime: 1,
    status: "FAILED",
  }),
  null,
);

// Loan draw expands available → more Living remainder when unused
const raw = emptyBuckets();
raw.marketsUsd = 500;
const { remainderUsd, buckets } = applySalaryRemainder(1000 + 400, raw);
assert.equal(remainderUsd, 900);
assert.equal(buckets.livingUsd, 900);

console.log("smoke-loan-repay: ok");
