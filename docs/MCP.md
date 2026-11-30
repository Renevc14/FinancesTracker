# Folio MCP (Phase 2)

Read-only Model Context Protocol endpoint so Claude can query the same numbers as Folio.

| | |
|---|---|
| **URL** | `https://finances-tracker-eight.vercel.app/api/mcp` |
| **Transport** | Streamable HTTP (JSON, stateless) |
| **Auth** | `MCP_TOKEN` env var |
| **Tools** | summary, allocation, holdings, transactions, lot status, lot payments, loans |

This is **not** a second ledger. Tools wrap existing services. Writes are out of scope.

## Auth

Prefer **Request headers** in claude.ai:

- URL: `https://finances-tracker-eight.vercel.app/api/mcp` (no query string)
- Authentication: No sign-in
- Header name: `authorization`
- Header value: `Bearer mcp_live_…` (include the word `Bearer` and a space)

The server also accepts `?token=mcp_live_…` as a fallback. **Do not screenshot the URL if it contains the token.** Anyone with it can read the portfolio. Rotate `MCP_TOKEN` in Vercel Production and redeploy if it leaks.

## Tools

| Tool | Use for |
|---|---|
| `get_portfolio_summary` | NAV, invested, P/L, cash, Binance debt. Default USD. |
| `get_allocation` | Split by class / asset / custodyLabel. |
| `get_holdings` | Per-ticker quantity, cost, price, P/L. Land here is equity, not remaining Bs. |
| `get_recent_transactions` | Crypto/stock/stable txs. Not lot payments. Earn hidden by default. |
| `get_lot_status` | Bs totals, cuotas, next payment. `balloon.date` is always null. |
| `get_lot_payments` | Payment log including `late_fee` (mora does not reduce principal). |
| `get_loans` | People (off-balance) + Binance debt (already in NAV). No due date / interest in DB. |

Not in this phase: savings rate, FIRE, monthly snapshots, alerts, token UI.

## Local smoke

```bash
npx tsx scripts/smoke-mcp.ts
npx tsc --noEmit
```
