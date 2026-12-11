# Buyer history seed report

## Existing database structure

The storefront schema has four core customer-commerce tables:

- `auth.users` stores authentication identities.
- `profiles` extends each auth identity with `full_name`, `role`, `phone`,
  theme, and currency preferences.
- `orders` stores one checkout record with customer, payment, currency,
  pricing, delivery, shipping address, and lifecycle fields.
- `order_items` stores the product, price, quantity, size, and color for each
  order.

`products` and `product_variants` provide the catalog and valid size options.
The checkout function validates active products, variants, colors, quantities,
Philippine shipping fields, discounts, and shipping costs before inserting
orders and items. It does not decrement stock or verify a payment.

The application supports three profile roles:

- `customer`: storefront account and order ownership.
- `admin`: legacy role retained by the schema and migrated to `manager`.
- `manager`: catalog, order, analytics, accounting, and supplier operations.

No seller account role exists. Operational suppliers are represented in
`supplier_registry` and related sourcing tables, not as authenticated users.
The buyer seed therefore interacts only with the customer/profile/catalog/order
workflow; supplier and staff accounts are deliberately not created.

## Seed design

The seed creates 120 development-only customer accounts in
`loxada.test` and links them to deterministic, synthetic order histories.
The account distribution is:

| Registration year | Buyers |
| --- | ---: |
| 2024 | 30 |
| 2025 | 40 |
| 2026 | 50 |

This represents 33% growth from 2024 to 2025 and 25% growth from 2025 to
2026. Registrations are spread across every month, with higher weights in
the final quarter to reflect holiday demand. Older cohorts receive more
orders because they have longer purchase histories.

The deterministic dry run produces:

| Metric | Count |
| --- | ---: |
| Buyers | 120 |
| Orders | 487 |
| Order items | 751 |
| Orders per buyer | 4.06 |
| Items per order | 1.54 |

Orders are distributed by purchase year:

| Purchase year | Orders |
| --- | ---: |
| 2024 | 38 |
| 2025 | 151 |
| 2026 | 298 |

The order lifecycle includes pending, processing, shipped, delivered,
cancelled, paid, failed, and refunded states. Recent records remain pending or
in progress; older records are delivered or cancelled/refunded. The seed uses
`DEV-SEED-` payment references and a private Auth app metadata marker to
distinguish synthetic records from production data.

The deterministic lifecycle totals are:

| Order status | Count |
| --- | ---: |
| Delivered | 401 |
| Cancelled | 20 |
| Shipped | 22 |
| Processing | 27 |
| Pending | 17 |

| Payment status | Count |
| --- | ---: |
| Paid | 450 |
| Refunded | 18 |
| Pending | 17 |
| Failed | 2 |

## Integrity and analytics

The seed:

- uses only active catalog products and existing product variants;
- assigns every order to a buyer registered before the order;
- supplies complete Philippine shipping addresses;
- reproduces the application's discount and shipping rules;
- uses unique deterministic IDs and order numbers;
- validates order subtotals and totals before writing;
- preserves unrelated profiles, orders, products, variants, and stock;
- does not modify RLS policies or authentication configuration;
- does not populate synthetic BI facts, accounting journals, supplier records,
  or inventory movements.

`verify_buyer_history.sql` verifies account/profile counts, valid roles,
registration chronology, order-to-buyer relationships, item-to-order
relationships, product/variant validity, shipping fields, totals, lifecycle
consistency, duplicate emails, and empty-order checks. It also returns monthly
registration, monthly order, active-buyer, and revenue trends.

The existing dashboard order metrics can trace directly to `orders` and
`order_items`. The separate analytics tables are intentionally not populated
by this seed because they are explicitly classified as synthetic BI facts,
have no buyer relationship, and were reset in the hosted database.

## Limitations

- The Supabase Admin API creates `auth.users` with the current timestamp.
  Historical registration dates are stored in `profiles.created_at` and
  `user_metadata.seed_registered_at`; the Auth timestamp cannot be backdated
  through the approved Admin API.
- The checkout flow does not decrement inventory or verify payment, so the
  historical orders are test activity rather than evidence of physical sales.
- The database has no buyer address table or seller account type.
- The BI sales facts are separate from storefront orders and cannot be
  attributed to buyers.
- The seed has not been applied because this workspace does not contain a
  Supabase service-role key. It is ready to run with
  `SUPABASE_SERVICE_ROLE_KEY` set in the process environment.
