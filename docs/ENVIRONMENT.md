# Environment variables

## Setup

```bash
cp .env.example .env.local
```

`.env.local` is gitignored. Never commit it.

## Reference

| Name | Required | Example | Notes |
|------|----------|---------|-------|
| `DATABASE_URL` | yes | `file:./data/portfolio.db` | Local SQLite via LibSQL |
| `DATABASE_URL` | prod | `libsql://xxx.turso.io` | Turso |
| `DATABASE_AUTH_TOKEN` | Turso only | `eyJ…` | Required for remote LibSQL |
| `TURSO_DATABASE_URL` | prod alias | `libsql://xxx.turso.io` | Used if `DATABASE_URL` is unset (Vercel/Turso integration) |
| `TURSO_AUTH_TOKEN` | prod alias | `eyJ…` | Used if `DATABASE_AUTH_TOKEN` is unset |
| `AUTH_SECRET` | yes | random 32+ bytes | `openssl rand -base64 32`. **Same value encrypts Binance API keys.** Must match the DB you point at. Do not leave the `.env.example` placeholder. |
| `AUTH_USERNAME` | yes | `rene` | Single user |
| `AUTH_PASSWORD` | yes | strong password | Change from example defaults |
| `AUTH_TRUST_HOST` | prod | `true` | Required on Vercel |
| `AUTH_URL` | prod | `https://….vercel.app` | Canonical origin |
| `CRON_SECRET` | prod | random 32+ bytes | Vercel Cron sends `Authorization: Bearer …` |
| `MCP_TOKEN` | prod (MCP) | `mcp_live_` + 64 hex chars | Bearer or `?token=` for `/api/mcp`. Settings → MCP shows prefix + rotation stamp, never the secret. See [MCP.md](./MCP.md). |
| `NEXT_PUBLIC_APP_NAME` | no | `Folio` | Exposed to browser |

## Generating AUTH_SECRET

```bash
openssl rand -base64 32
```

## Vercel

Set Production (not Preview) in Project → Settings → Environment Variables. Preview deploys from non-`main` branches are skipped in `vercel.json`.

`vercel env pull` often writes `[SENSITIVE]` placeholders for Turso tokens. Copy real values from the Vercel dashboard or Turso CLI. See [NEW_MACHINE.md](./NEW_MACHINE.md).

## Cloud Agent secrets

Prefer dashboard secrets over chat:

- `AUTH_SECRET`, `AUTH_USERNAME`, `AUTH_PASSWORD` for runtime
- `GH_TOKEN` only if the agent must push (fine-grained: Contents R/W on this repo)

Revoke any token that appeared in a chat transcript.
