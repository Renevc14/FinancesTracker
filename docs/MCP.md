# Folio MCP

Read-only Model Context Protocol endpoint so Claude can query the same numbers as Folio.

| | |
|---|---|
| **URL** | `https://finances-tracker-eight.vercel.app/api/mcp` |
| **Transport** | Streamable HTTP (JSON, stateless) |
| **Auth** | `MCP_TOKEN` env var |
| **In-app** | Settings → MCP (status, prefix, rotation stamp — never the secret) |

This is **not** a second ledger. Tools wrap existing services. Writes are out of scope.

## Auth

Prefer **Request headers** in claude.ai:

- URL: `https://finances-tracker-eight.vercel.app/api/mcp` (no query string)
- Authentication: No sign-in
- Header name: `authorization`
- Header value: `Bearer mcp_live_…` (include the word `Bearer` and a space)

The server also accepts `?token=mcp_live_…` as a fallback. **Do not screenshot the URL if it contains the token.** Rotate `MCP_TOKEN` in Vercel Production, redeploy, update the connector header, then stamp Settings → MCP.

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
| `get_savings_rate` | Same invested/salary as Home. Lots+mora and debt paydowns included by default. Education is not savings. |
| `get_allocated` | Home Where cash went: building / lent / spending (remainder folded into spending) + monthly series. |
| `get_fire_projection` | Settings monthly contribution, not trailing 6 months. 5 / 7 / 10 %. |
| `get_monthly_snapshot` | Frozen month from Settings → Snapshots. |
| `get_pending_alerts` | Cuota ≤14d, sync/drift, Modelo 720 ≥80%, MCP token rotation. |

## Local smoke

```bash
npx tsx scripts/smoke-mcp.ts
npx tsc --noEmit
```
