# Changelog

All notable changes to this project are documented in this file.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/) where practical.

## [Unreleased]

### Added

- Personal loan draws: optional parallel FX (Bs/USD) when lending in BOB/EUR so salary dollars match the rate of that draw
- Loans: personal draws grouped by person (Padre, Hermana, …) with “Add draw”; still one DB row per transfer
- Where cash went: loan draws (Binance Flexible Loan borrow history + personal borrowed) count as available cash for that month; unused remainder still folds into Living
- Cash uses (`/uses/new`): optional parallel FX (Bs/USD or EUR/USD) when recording a purchase so salary dollars match the rate you actually paid
- Where cash went: tap a month bar (or the month chip under the chart) to expand movement details grouped by Building / Lent / Growth / Living

### Fixed

- Home React #441: Allocated donut was passed a Server→Client `money()` callback (not serializable). Charts take `currency`/`fx` instead; 6-month Building/Spending bars restored.

### Changed

- Where cash went: four bands — **Building** (markets, lots), **Lent**, **Growth** (debt, school, gear), **Living** (lifestyle + unassigned salary). Debt paydowns leave Building but still count in Saved.
- Home “Where cash went”: Building / Lent / Growth / Living donut; labels stay on `/uses`
- Where cash went: stacked 4-band bars for a 6-month window with ‹ › to browse earlier months

### Added

- Binance Flexible Loan repayment history synced into Allocated (Debt) via Sync; `scripts/add-cash-use.ts` for one-off manual uses
- Home creates the `cash_uses` table on first load if Turso is missing it (fixes production crash after Allocated)
- Home Allocated card (markets, lots, debt paid, education) instead of a duplicate Activity list; manual uses at `/uses`; Binance loan paydowns recorded when debt drops
- Loading skeletons on Home, Activity, Lots, Loans, Settings, login, and forms; page enter motion; a thin nav progress bar; softer press states
- Lot installments: cash above the fixed cuota is recorded as a late fee (not days late); already-saved cuotas are split the same way on load
- Lot remaining balance is Bs contract total minus principal; late fees do not count; remainder is due when the project is finished
- Lot contracts are frozen at USD 88/m² (Bs 1,056/m²); “vs contract” does not revalue that mark at live FX
- Lot contracts match signed pagarés 50001220 / 50001221 (Korban → Autofast, USD notes due the 18th)
- Salary changes apply from a chosen month; earlier uninvoiced months keep the previous rate
- USDC/USDT wallet balances counted in NAV (Spot + Earn + Funding + collateral)
- Docs for changing computers (`docs/NEW_MACHINE.md`) and a complete agent handoff (no chat history)
- GitHub Actions CI (lint, build) and Vercel production config (Turso, daily cron, main-only deploys)
- Vercel build uses Turso env aliases and does not run `drizzle-kit push`
- Home no longer backfills CoinGecko/Yahoo history on every load (avoids Vercel timeouts)
- Home serializes Turso numbers for the client and surfaces the real error message
- Cost vs value chart on Home (capital deployed vs current net worth)
- Lot Status: update current Bs/m² and compare it to the frozen contract price
- Edit and delete saved lot payments (soft-delete, lot locked on edit)

- Pagos de terreno: adjunto de comprobante (imagen/PDF) y descuento opcional
- Docker Compose para desarrollo local
- Credenciales API cifradas, sync Binance, reconciliación, FIRE y umbral 720/721
- Precios CoinGecko/Yahoo y FX USD/EUR en vivo (BOB paralelo sigue manual)
- Cuentas bancarias en patrimonio, backup JSON, PWA, TOTP opcional
- Sync: trades Binance, cliente IBKR Flex XML, Kraken, aceptar API como verdad
- Alerta de cuota de lote (14 días), FIRE editable, imprimir 720
- Interés diario de Binance Simple Earn como movimientos Earn
- Ratio ahorro vs salario en Inicio; salario editable en Ajustes
- Menú Préstamos: lo prestado (fuera de patrimonio) y deudas Binance; Fotos pasa a Ajustes
- Earn filter on Activity (off by default); UI in English; product name Folio
- Project documentation set: Architecture, Agent handoff, Environment, Deployment, Contributing, Security

### Fixed

- Frozen lots: USD P/L is salary dollars spent vs contract USD retired (12 Bs/USD). Paying Bs at a higher parallel FX is a gain, not a loss. Mora stays a separate Bs cash-out and is not mixed into that number.

### Changed

- Lot contract totals are Bs 251,349.12 (M-176-15) and Bs 251,275.20 (M-176-16); cuotas stay Bs 2,793.79 / 2,792.02
- Vercel functions run in Frankfurt (`fra1`) so Binance is not geo-blocked; sync uses Binance server time
- Binance Spot (`myTrades` USDT/USDC) es la fuente de verdad de compras y ventas de criptos del catálogo; el sync sustituye el libro local de esos activos
- El libro Spot empieza el 1 feb 2026; fills anteriores de Binance se ignoran y se archivan
- Binance Earn, Funding y préstamos: el patrimonio descuenta la deuda; la reconcilación mira Spot+Earn+colateral
- Patrimonio total incluye lo pagado en lotes al costo; el valor actual usa Bs/m² actualizado (equity = valor del lote − saldo pendiente)
- UI más fina: tipografía tabular, toggle de moneda, cards y distribución sin recorte
- Formulario de nueva transacción alineado al resto de la app (card, tipos en español)

## [0.1.0] — 2026-09-05

### Added

- Next.js App Router portfolio tracker (TypeScript end-to-end)
- Auth.js credentials (single-user) with server-action login
- Drizzle + LibSQL/SQLite schema (assets, transactions, land, FX, snapshots)
- Seed: BTC/ETH/SOL/USDC/VUAA, FX, Berchatti lots M-176-15 / M-176-16
- Dashboard KPIs, allocation chart, currency toggle (USD/EUR/BOB)
- Transactions CRUD
- Land detail tabs: Estado / Contrato / Pagos / Cronograma
- Manual monthly snapshots
- Settings: assets catalog + FX viewer
- Apple HIG–inspired mobile UI (app shell, grouped lists, blur tab bar)
- Defensive import layer: typed contracts, dedupe, Binance Spot parser + stubs (Auto-Invest, IBKR Flex)
- `vercel.json` for Vercel deployment
- Smoke script for Binance Spot parser

### Notes

- Default branch for handoff: `main`
- Remote: https://github.com/Renevc14/FinancesTracker
