# Buyer history seed

This seed creates 120 development-only buyer accounts and a deterministic
three-year order history for 2024-2026. It uses the existing `auth.users`,
`profiles`, `orders`, and `order_items` tables only.

## Requirements

- Supabase project URL
- Supabase service-role key
- Existing active products and product variants
- The current storefront migrations applied

The service-role key is a secret and must never be placed in a `VITE_*`
environment variable or committed to source control.

## Run

```powershell
$env:SUPABASE_URL = "https://your-project.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "your-service-role-key"
pnpm seed:buyers
```

Before writing to the database, run:

```powershell
pnpm seed:buyers:dry-run
```

The dry run requires a readable Supabase URL and either a service-role key or
the project's publishable key because it reads the active catalog.

The script:

- creates or updates only accounts whose email is in the `loxada.test`
  development domain and whose `app_metadata.seed_key` matches
  `loxada-buyer-history-2024-2026`;
- sets `email_confirm` for development accounts;
- writes buyer profiles with `role = 'customer'`;
- creates deterministic order and order-item IDs;
- uses `DEV-SEED-` payment references so generated records are distinguishable;
- preserves unrelated users, profiles, orders, products, variants, and stock;
- does not modify RLS, authentication settings, supplier records, accounting,
  or analytics tables.

Credentials are written to
`development-buyer-credentials.csv`, which is ignored by Git. The file contains
plaintext development passwords and must not be shared or used for production.

## Verify

Run `verify_buyer_history.sql` in the Supabase SQL editor after the seed. It
checks account/profile counts, referential integrity, registration chronology,
order totals, valid variants and addresses, lifecycle consistency, and duplicate
emails. The trailing result sets show monthly registration trends, monthly
order activity, and aggregate buyer/order metrics.
