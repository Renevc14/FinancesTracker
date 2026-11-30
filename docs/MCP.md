# Folio MCP (Phase 1)

Read-only Model Context Protocol endpoint so Claude can query the same numbers as Home.

| | |
|---|---|
| **URL** | `https://finances-tracker-eight.vercel.app/api/mcp` |
| **Transport** | Streamable HTTP (JSON, stateless) |
| **Auth** | `MCP_TOKEN` env var |
| **Tools (v1)** | `get_portfolio_summary` only |

This is **not** a second ledger. Tools wrap `getPortfolioDashboard()` and related services. Writes are out of scope.

## Warning — token in the connector URL

claude.ai’s custom connector UI currently has **no Request headers** on this account, so v1 accepts the token as a query parameter:

```
https://finances-tracker-eight.vercel.app/api/mcp?token=mcp_live_YOUR_SECRET
```

**Do not screenshot or paste that URL** (chat, email, GitHub, Slack). Anyone with it can read the portfolio.

If it leaks: rotate immediately — new `MCP_TOKEN` in Vercel Production env, redeploy, update the connector URL. Settings → MCP (token UI + monthly rotation reminder) is Phase 4.

The server also accepts `Authorization: Bearer mcp_live_…` and **prefers the header** when both are present.

## Set the token (Vercel)

1. Generate: `openssl rand -hex 32`
2. Value: `mcp_live_<that hex>`
3. Vercel → Project → Settings → Environment Variables → Production:
   - Name: `MCP_TOKEN`
   - Value: the string from step 2
4. Redeploy Production so the function sees it.
5. Local (optional): same name in `.env.local`. Never commit it.

If `MCP_TOKEN` is unset, every `/api/mcp` request returns `401`.

## Connect from claude.ai

1. Customize → Connectors → Add custom connector
2. Name: `Folio`
3. MCP server URL: `https://finances-tracker-eight.vercel.app/api/mcp?token=mcp_live_…`
4. Authentication: none / no sign-in (the token is already in the URL)
5. Enable the connector on the chat that should see Folio tools

## Local smoke

```bash
npx tsx scripts/smoke-mcp.ts
npx tsc --noEmit
```

Handshake against a running app (uses query-string token, same as claude.ai):

```bash
MCP_TOKEN=mcp_live_dev npm run dev
# other terminal:
MCP_TOKEN=mcp_live_dev MCP_SMOKE_URL=http://127.0.0.1:3000/api/mcp npx tsx scripts/smoke-mcp-http.ts
```

## Tool: `get_portfolio_summary`

Optional input: `{ currency?: "USD" | "BOB" | "EUR" }`. Default **USD**.

- `net_worth` = Home Value (market minus Binance crypto-loan debt). **Does not** include money lent to people.
- `total_market_value` = gross before Binance debt
- `binance_debt` = subtracted Binance debt
- `cash_available` = banks + stables
- `net_worth_change_30d` = vs the latest monthly snapshot on or before 30 days ago, or `null`

Phase 2 will add allocation, holdings, lots, savings, FIRE, loans, snapshots. Do not start Phase 2 until the owner confirms this handshake from claude.ai.

## Logs

JSON lines: `{ ts, src: "mcp", method, url, token_prefix, tool, duration_ms, status }`.

`url` has `?token=[redacted]`. Middleware strips `?token=` and forwards it as an internal header so the Next access log should show `/api/mcp` without the secret. Full token and portfolio amounts are not logged. If a proxy in front of Vercel still records the inbound URL, rotate the token.
