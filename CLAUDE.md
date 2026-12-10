# CLAUDE.md — finance-tracker

Personal finance web app (single-user, Vietnamese UI) built with **React 18 + Vite 5 + Tailwind CSS 3 + Supabase (Auth, PostgreSQL, RLS)** and deployed to **GitHub Pages** (`/finance-tracker/`).

## Commands

```bash
npm run dev        # Vite dev server
npm run build      # Production build (base: /finance-tracker/)
npm run lint       # ESLint 9 flat config (must pass before push)
npm test           # Unit tests for financial math (node --test tests/*.test.mjs)
npm run e2e:login  # One-time manual login -> saves e2e/.auth/state.json (gitignored)
npm run e2e        # Playwright E2E (desktop + mobile)
```

CI (`.github/workflows/deploy.yml`) runs `npm run lint` → `npm test` → `npm run build` → deploys `dist/` to `gh-pages` on every push to `main`. Do not deploy manually from local.

## Directory Map

- `src/App.jsx` — `BrowserRouter` (`basename="/finance-tracker/"`), lazy-loaded routes under `ProtectedRoute` + `Layout`. Default index redirects to `/transactions`.
- `src/pages/` — 1 file per route: `Dashboard`, `Transactions`, `Accounts`, `Debts`, `CreditCards`, `BuyNowPayLater` (`/bnpl`), `Installments`, `RecurringPayments` (`/recurring`), `Savings`, `Budgets`, `Reports`, `Settings`, `Login`.
- `src/components/` — Shared UI (`Layout`, `TransactionForm`, `TransactionTable`, `BnplBills`, `QuickTemplates`, `NotificationBell`, `DateTimePicker`, `StatCard`, `Toast`, `ErrorBoundary`, `Mascot`, `Petals`, `ThemeToggle`, `IosInstallBanner`, `LoadError`, `ProtectedRoute`).
- `src/context/` — `AuthContext.jsx` (Supabase session), `ThemeContext.jsx` (`dark` class toggle).
- `src/lib/`
  - `queries.js` — **Only place that talks to Supabase.** 20s in-memory read cache (`cached()`); every write MUST be wrapped in `mutation()` so `invalidateCache()` runs before & after.
  - `calculations.js` — **Pure money-math functions only** (never touch Supabase). Covered by `tests/finance.test.mjs`.
  - `shopeeBill.js` — Single source of truth for Shopee BNPL billing cycles.
  - `alerts.js` — Aggregates reminders/warnings for `NotificationBell`.
  - `formatters.js` — Currency, date, and Vietnamese label formatting.
  - `useLoader.js` — Shared async data-loading hook.
- `supabase/migrations/` — Sequential SQL migrations `0001_init.sql` → `0008_period_totals.sql` (applied manually in Supabase SQL Editor).
- `public/` — `404.html` (GitHub Pages SPA fallback), `manifest.webmanifest`, `sw.js` (PWA cache).

## Non-Negotiable Domain Invariants

1. **Ledger-only balances (never store balances):**
   No table stores `current_balance`. Account balances, credit card debt, BNPL debt, and remaining debt are computed from `transactions` via PostgreSQL views (`account_balances`, `credit_card_balances`, `debt_balances`, etc.). All views enforce RLS (`0007_security_fixes.sql`).
2. **Transaction types & no double-counting:**
   - Counted as real spending (`EXPENSE_TYPES`): `expense`, `credit_card_charge`, `bnpl_charge`.
   - Counted as real income (`INCOME_TYPES`): `income`.
   - **Never** counted as income or expense: `transfer`, `credit_card_payment`, `bnpl_payment`, `debt_lend`, `debt_borrow`, `debt_collect`, `debt_repay`.
   - `affects_balance = false` excludes a transaction from balance calculations.
   - Financial forecasts exclude "money owed to me" (`debtOwedToMe`) until an actual `debt_collect` transaction occurs.
3. **Shopee BNPL billing rules (`src/lib/shopeeBill.js`):**
   - Statement closes on the **24th**; due date is the **10th of the next month**.
   - Bills are named by **statement month** (e.g., bill `2026-11` closes Nov 24, due Dec 10).
   - Always pass local date strings via `localISO(new Date(t.occurred_at))` — never slice UTC ISO strings (prevents Vietnam UTC+7 date shifts).
4. **Security & Privacy:**
   - Every table/view is scoped to `auth.uid() = user_id` via RLS; frontend queries rely on RLS rather than trusting client filters.
   - `public/sw.js` caches static UI assets only — **never** cache Supabase responses or financial data.
   - Never commit `.env` or `e2e/.auth/`.
5. **Database migrations:**
   - Keep migrations numbered sequentially (`0009_*.sql`, ...).
   - PostgreSQL forbids using newly added enum values in the same transaction/script as `ALTER TYPE ... ADD VALUE` (see `0003` vs `0004`) — split enum additions into their own migration file.

## UI & Styling Rules

- **Pixel-art / kawaii aesthetic** (`tailwind.config.js`):
  - Font: `VT323` (pixel bitmap font with Vietnamese diacritics; sizes scaled ~1.2×).
  - **Square corners everywhere:** all `rounded-*` utilities resolve to `0`. Do not add rounded styles expecting curves.
  - Hard pixel shadows (`shadow-kawaii`, `shadow-glow`), stepped animations (`steps(...)`), `darkMode: 'class'`.
  - Semantic tokens: `brand` (coral red primary), `sakura` (peach pink accents), `mint` (positive / income / paid), warm `slate` (dark surfaces/headers).
- All user-facing copy, labels, and error messages are in **Vietnamese**.

## Code & Testing Conventions

- Keep ESLint clean (`npm run lint`): unused vars/args must be prefixed with `_`; follow `react-hooks/rules-of-hooks`.
- Any change to financial formulas in `src/lib/calculations.js` or `src/lib/shopeeBill.js` MUST include/update unit tests in `tests/finance.test.mjs` and pass `npm test`.
- **E2E warning:** `npm run e2e` runs against the **live Supabase database**. Keep E2E tests read-only; if a test must write, mark the transaction with `affects_balance: false` and prefix `[E2E]` and clean it up immediately.
- If using Spec Kit in this repo, follow `.specify/memory/constitution.md` and the `/speckit-*` workflow commands.
