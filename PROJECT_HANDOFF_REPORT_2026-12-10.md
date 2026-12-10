# LOXADA A.C.M. Project Handoff

**Prepared:** 2026-12-10  
**Workspace:** `C:\Users\HP\Desktop\FILE NI AHRON COLLEGE\vibe`

## Executive summary

LOXADA A.C.M. is a React 19, TypeScript, Vite, Tailwind CSS, and Supabase
storefront. The current local catalog contains 50 anime-inspired product
listings across ten series, with five product types per series. The
development server is running at `http://localhost:8443` and returned HTTP
200 during this handoff.

The analytics and accounting data in Supabase is explicitly simulated. The
accounting schema was applied and verified on 2026-12-09. A newer migration
with product-focused catalog descriptions has been prepared locally but has
not yet been applied to Supabase: the latest dashboard visit opened at the
sign-in page.

The storefront is not ready to accept real paid orders. Checkout saves orders
as pending, payment is not connected or verified, no confirmation email is
sent, and no shipment is created. Product listings are concept designs; final
product details and franchise licensing have not been verified. Keep those
distinctions clear until the relevant services and products are real.

## Current project state

### Storefront and catalog

- Ten series: Pokémon, Dragon Ball / Z, One Piece, Naruto / Shippuden, Attack
  on Titan, Death Note, Demon Slayer, Fullmetal Alchemist: Brotherhood,
  My Hero Academia, and One-Punch Man.
- 50 canonical storefront products, five per series: hoodie, tee, figure, pin
  set, and print set.
- Product descriptions were recently rewritten to describe the item/design
  rather than embed a licensing disclosure. Product/series-level notices still
  identify the listings as unofficial concept merchandise.
- Apparel options and colors, product imagery, and other specs remain proposed
  catalog content until verified against actual products and image rights.
- The database has 150 inventory variants for the 50 catalog listings. Treat
  this as simulated inventory, not proof of available physical stock.

### Checkout and payments

- Checkout records pending orders.
- GCash and cash on delivery are not yet connected to a verified payment flow.
- The QR display is a nonfunctional placeholder.
- No payment is processed or verified, no confirmation email is sent, and no
  shipping booking is created.
- Do not enable live order taking until payment, fulfillment, customer notices,
  and the full order lifecycle have been tested.

### BI and accounting

The BI population report records the historical seed and its assumptions. The
reported seed includes 58,020 simulated sales facts over three years, 540
purchase orders with 16,200 lines, 1,568 returns, 450 inventory balances,
540 expenses, and 5,400 projected monthly rows. Sales targets were left empty
because they were not finalized. Forecasts are separated from historical facts.

Nine staged accounting migrations were applied to the hosted Supabase project
and verified on 2026-12-09:

- 19 chart-of-account entries
- 16,200 procurement decisions
- 540 supplier invoices and 540 simulated supplier payments
- 3,288 sales settlements
- 10,755 journal entries and 33,726 journal lines
- Zero unbalanced entries and zero procurement reconciliation failures
- Trial-balance debits and credits both total PHP 1,386,029,526.17
- Row-level security is enabled on all seven accounting tables, with seven
  manager-read policies

The journal-header migration encountered two errors before its corrected
version succeeded. The failed attempts rolled back; later stages completed
after the corrected stage.

The BI tables/views are not yet surfaced in a dedicated admin analytics
section. The admin dashboard currently has storefront-oriented management
features; an analytics UI remains a separate implementation task.

### Recent catalog-description change

Local source in `src/data/animeCatalog.ts` now generates product-focused
descriptions for all 50 products. A focused test ensures descriptions don't
contain disclosure terms while relevant product-details disclosure remains.
The hosted database equivalent is pending in:

- `supabase/migrations/20261209230500_anime_catalog_product_descriptions.sql`

This migration updates descriptions for product IDs 1–50 and checks that all
50 resulting descriptions are populated and product-focused. It does not
remove licensing notices from product details or series pages.

### Workspace and verification

- `corepack pnpm check` passed on 2026-12-09: TypeScript, 24 tests across
  nine test files, and production build.
- The dedicated product catalog tests and formatting check also passed.
- The SQL migration parsed successfully with `pglast`.
- The workspace does not currently have `.git` metadata. Create/attach a Git
  repository before relying on source control for deployment or rollback.
- The development server is listening on port 8443 (HTTP 200 verified during
  this handoff).
- `.env.example` contains placeholders for the Supabase URL and publishable
  key. Never commit `.env.local` or share its values.

## Important files

- `src/App.tsx` and `src/routes.ts` — app shell and routes.
- `src/data/animeCatalog.ts` — canonical anime catalog and product copy.
- `src/data/products.ts` — product types, catalog hydration, and inventory
  merge logic.
- `src/pages/Checkout.tsx` — pending-order checkout and payment status notices.
- `src/pages/AdminDashboard.tsx` — current admin and storefront operations.
- `supabase/migrations/20261201200000_anime_top_ten_catalog.sql` — original
  50-product hosted catalog migration.
- `supabase/migrations/20261207130000_bi_analytics_seed.sql` and
  `supabase/migrations/20261207150000_analytics_inventory_scenarios.sql` —
  simulated BI seed and inventory scenarios.
- `supabase/migrations/20261207220000_accounting_foundation.sql` through
  `supabase/migrations/20261207224000_accounting_reconcile_inventory.sql` —
  nine-stage accounting deployment, already applied to hosted Supabase.
- `supabase/migrations/20261209230500_anime_catalog_product_descriptions.sql` —
  the one known pending hosted migration.
- `BI_DATABASE_POPULATION_REPORT.txt` — detailed BI/accounting data report and
  hosted accounting verification results.

## Ordered next steps

### 1. Apply the pending product-description migration

1. Sign in to the correct Supabase project (`dpaxjgrdvdgjocavbbnp`).
2. Before running it, inspect `public.products` descriptions for IDs 1–50 and
   check that the migration has not already been applied.
3. Run only
   `20261209230500_anime_catalog_product_descriptions.sql`.
4. Confirm the transaction succeeds. Verify 50 descriptions are populated and
   no longer contain the removed disclosure wording. Do not rerun blindly if
   the execution result is ambiguous; check the rows first.
5. Update the population report with the result and date.

### 2. Establish recoverable source control

1. Create or connect the intended Git repository and remote.
2. Confirm `.gitignore` excludes `.env.local`, `node_modules`, and `dist`.
3. Review the initial changeset and ensure no secrets, customer data, or
   unlicensed third-party artwork have been committed.
4. Save a clean checkpoint before deployment. Do not discard existing files
   just because they look temporary without checking references and history.

### 3. Decide whether this is a showcase or a commerce launch

**For a showcase/staging release:** Deploy the current site with checkout
clearly disabled or limited to pending-order testing, and retain visible
payment/fulfillment and licensing notices.

**Before a real commerce release:** Confirm licensing and product rights; verify
real product specs, price/currency, stock, and image usage rights; connect a
payment provider and shipment/fulfillment flow; configure order emails and
refund/cancellation handling; then test purchase, failed payment, refund,
inventory updates, and manager workflows end-to-end.

### 4. Production readiness and security

- Configure production Supabase URL and publishable key through the hosting
  provider's secret/configuration settings.
- Review RLS for storefront, orders, customer profile, and admin data; confirm
  manager-only access from a non-manager account as well as a manager account.
- Confirm production redirect URLs, authentication emails, domain, HTTPS,
  backups, database migration process, and monitoring.
- Test responsive layouts, accessibility, broken images, and all public
  routes in a production-like deployment.
- Run `corepack pnpm check` against the exact release commit.

## Next-action recommendation

The immediate, bounded task is to apply and verify the pending description
migration after Supabase access is restored. In parallel, prepare source control
and a staging deployment. Treat a live sales launch as blocked until product
rights, payment, and fulfillment are confirmed and tested.
