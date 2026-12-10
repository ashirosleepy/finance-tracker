# finance-tracker Constitution

## Core Principles

### I. Ledger-Only Balances (NON-NEGOTIABLE)
No table may store `current_balance` or derived debt totals directly. All account balances, credit card balances, BNPL balances, and remaining debts MUST be computed from `transactions` via PostgreSQL views (`account_balances`, `credit_card_balances`, `debt_balances`, etc.) with Row Level Security enforced.

### II. Accurate Money Math & No Double-Counting (NON-NEGOTIABLE)
Only `expense`, `credit_card_charge`, and `bnpl_charge` count as real spending; only `income` counts as real income. Transfers, card/BNPL payments, and debt lend/borrow/collect/repay flows MUST NOT be counted as income or expense. Forecasts MUST exclude money owed to the user (`debtOwedToMe`) until an actual `debt_collect` transaction occurs. Shopee BNPL cycles close on the 24th, are due on the 10th of the next month, and MUST use local dates (`localISO`) rather than UTC slicing.

### III. Single Data-Access & Pure Calculation Layers
All Supabase queries live exclusively in `src/lib/queries.js`. Reads use the 20s TTL cache (`cached()`); every write MUST be wrapped in `mutation()` to invalidate cache before and after. All financial formulas live as pure, DB-free functions in `src/lib/calculations.js` and `src/lib/shopeeBill.js`.

### IV. Security, RLS, and Safe Testing
Every database table and view MUST enforce `auth.uid() = user_id` RLS. `public/sw.js` MUST cache static UI assets only and never financial responses. Secrets (`.env`, `e2e/.auth/`) MUST never be committed. E2E tests (`npm run e2e`) target the live Supabase DB and MUST remain read-only (or use self-cleaning `[E2E]` records with `affects_balance: false`).

### V. Pixel-Art Kawaii UI & Vietnamese Copy
Preserve the pixel-art design system in `tailwind.config.js`: `VT323` font, square corners (`rounded-*` = `0`), hard pixel shadows (`shadow-kawaii`, `shadow-glow`), stepped animations, `darkMode: 'class'`, and semantic tokens (`brand`, `sakura`, `mint`, warm `slate`). All user-facing UI text and messages MUST be in Vietnamese.

## Technical & Deployment Constraints

- **Stack:** React 18, Vite 5 (`base: '/finance-tracker/'`), Tailwind CSS 3, React Router 6 (`basename="/finance-tracker/"`), Recharts, Supabase JS v2.
- **Migrations:** Sequential SQL files under `supabase/migrations/`; PostgreSQL `ALTER TYPE ... ADD VALUE` statements MUST be isolated in their own migration file before being referenced.
- **Deployment:** Automated via `.github/workflows/deploy.yml` on push to `main` (`npm run lint` → `npm test` → `npm run build` → `gh-pages`). No manual local deploys.

## Quality Gates

- `npm run lint` MUST pass with zero errors.
- `npm test` MUST pass; any formula change in `src/lib/calculations.js` or `src/lib/shopeeBill.js` requires corresponding unit tests in `tests/finance.test.mjs`.
- `npm run build` MUST succeed cleanly.

## Governance

This constitution supersedes ad-hoc changes. Runtime development guidance and codebase conventions live in `CLAUDE.md`. Amendments require updating both `constitution.md` and `CLAUDE.md` when architecture or invariants change.

**Version**: 1.0.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-10
