# Coupon Database Architecture Report

## Scope and implementation status

This change adds the persistence foundation only:

1. `prisma/schema.prisma`
2. `prisma/migrations/20261213080000_coupon_database_architecture/migration.sql`
3. `COUPON_DATABASE_ARCHITECTURE_REPORT.md`

No checkout UI, API route, pricing helper, authentication behavior, or existing order/idempotency logic was modified. The new schema does **not** make coupon redemption available until a separately reviewed server-side checkout integration is implemented.

No tests, lint, type checks, Prisma commands, builds, database connections, migrations, or runtime verification were run. The additive migration has not been applied, and the live database schema/migration state remains **unverified**.

## Source-grounded design

- `src/lib/cart-pricing.ts` calculates bundle line totals and aggregate payable amounts in integer minor units (`regularSubtotalMinor`, `bundleDiscountMinor`, `payableMinor`, and `finalPayableMinor`). Coupon data uses integer paise and is intended to be applied after bundle pricing.
- `src/app/api/orders/route.ts` creates the customer, deducts inventory, creates the order/items, and persists the idempotency response in one Prisma transaction. A future coupon redemption must join that transaction rather than consume a coupon before order creation.
- `Order` currently stores `cartTotal` as a `Float`, while exact line pricing is preserved in `OrderItem.variantSnapshot` JSON. This change does not alter those existing columns or their semantics.
- `Order.status` is an open string. The admin status transition route permits cancellation from pending/confirmed/shipped and return progression from delivered through `return_requested` to `returned`. The return route only changes status/notes; no coupon reversal or refund accounting exists.
- `src/lib/db.ts` uses Prisma for application data. The inspected Supabase client in `src/lib/image-processing.ts` uses a service-role key for product-image storage, not coupon-table queries. No source `CREATE POLICY` or equivalent coupon-table RLS policy was found; Prisma's schema comments themselves warn that RLS needs separate setup.

## Data model

### `Coupon`

- Canonical `code` is stored uppercase and trimmed. The database `CHECK` accepts only normalized codes matching `[A-Z0-9][A-Z0-9_-]{1,63}`; the unique constraint is therefore case-insensitive in practice when request codes are normalized to uppercase before lookup/insertion. Private codes are supported by `isPublic = false`; that flag controls discoverability only, never whether a code can be manually redeemed.
- `discountType` is `PERCENTAGE` or `FIXED`. `discountValue` means basis points for percentage coupons (1–10,000; e.g. 1,500 = 15%) and paise for fixed coupons. `maxDiscountMinor` caps percentage reductions. `minEligibleSubtotalMinor` is the minimum eligible amount after bundle discounts and before coupon discount.
- `startsAt`, `endsAt`, `isActive`, `usageLimit`, and `perCustomerLimit` represent lifecycle and usage policy. SQL checks reject invalid ranges and nonpositive configured limits.
- `isPublic` is independent of activity, dates, eligibility, and redemption limits. A public-list endpoint must still return only currently discoverable coupons; checkout must validate all rules regardless of visibility.

### Product eligibility

`CouponProduct` is a many-to-many allowlist. No rows for a coupon means all products are eligible; one or more rows restrict eligibility to those products. Eligibility is product-level, so variants of an allowed product share the rule. A future pricing integration should use the existing server-calculated line payable after bundle discounts to calculate the eligible subtotal; it must not trust a client-provided discount or subtotal.

### Order snapshot

`Order` gains optional `couponId` plus purchase-time snapshot fields: `couponCode`, `couponDiscountMinor`, `couponEligibleSubtotalMinor`, `couponDiscountType`, and `couponDiscountValue`. The SQL check requires a complete snapshot when a coupon is attached and zero/empty coupon values otherwise. It also prevents coupon discount from exceeding the eligible subtotal. The schema does not prevent later edits to these snapshot fields; application code must treat them as write-once. Coupon edits/deactivation therefore do not need to alter historical order display data.

The foreign key restricts deleting a coupon referenced by an order. Coupon records should normally be deactivated rather than deleted.

### Redemption ledger

`CouponRedemption` records one committed use per order. A unique `orderId` prevents a second redemption record for that order. Its composite foreign key to `(Order.id, Order.couponId)` also prevents the ledger's coupon from disagreeing with the coupon snapshot on the order. The row stores the optional customer relation, eligible subtotal, final discount, redemption time, and `redeemerKeyHash`. The hash column accepts a lowercase 64-character SHA-256-sized hex value; checkout integration should populate it with a keyed HMAC of a normalized checkout identity, not a plain email or an unsalted hash. It avoids keeping guest email addresses in a usage ledger.

## Pricing and concurrency contract for future API integration

The schema deliberately has no mutable `usageCount` counter. Redemption counts should be derived from committed `CouponRedemption` rows to avoid counter/ledger drift. A future order API should, inside its existing transaction:

1. Perform the existing idempotency lookup first; a committed same-key retry returns its saved response and must not create another redemption.
2. Lock the selected `Coupon` row (`SELECT ... FOR UPDATE`) before checking global/per-identity limits. Every code path that creates a redemption must take this lock. The lock serializes competing uses of that coupon.
3. Re-read coupon state and count committed redemption rows (globally and for the redeemer hash), then validate code, activity/window, eligible products, minimum, limits, and discount.
4. Compute the coupon against the eligible subtotal after bundle discounts, cap the discount, and clamp no further than the eligible subtotal; ensure final payable is nonnegative. Apply COD min/max checks to the resulting final payable.
5. In the same transaction, create the order with its snapshot and a `CouponRedemption` row, then save the existing idempotency response. A transaction rollback must roll back all three, including stock deductions and redemption.

This is a design contract, not implemented behavior. Database row locks and the unique order key are required; a preflight availability check alone is not safe for enforcing limits.

## Guest identity, limits, and privacy

The existing guest checkout scope is based on normalized email, as shown in `src/app/api/orders/route.ts`. An HMAC of that normalized value provides a stable pseudonymous key for per-customer limits, but it does not prove that multiple email addresses belong to distinct or identical real-world people. Guests can evade email-based limits by using another address. Registered accounts can additionally associate `customerId`, but email-derived HMACs remain useful for consistent identity handling when guest and registered checkouts use the same address.

The HMAC key must be a server-only secret with explicit rotation/versioning policy before implementing per-customer limits. This migration adds neither secrets nor personal checkout fields.

## Cancellation and returns

Source inspection found status transitions for cancellation and returns, but no coupon/refund reversal workflow. The proposed default is that a coupon use remains consumed once its order transaction commits, even if the order is later cancelled or returned. Do not delete the redemption record or silently decrement usage during a status update. If business policy later restores coupon eligibility, implement an explicit auditable reversal/reissue state in a separately reviewed schema/API change.

## Database authorization and deployment

The repository contains generic Prisma RLS warnings but no verified RLS policies. `src/lib/db.ts` accesses PostgreSQL through Prisma; Supabase usage inspected here is image storage through its service-role client, not direct coupon data access. If browser/direct Supabase table access is introduced later, it needs separate least-privilege policies and must not rely on the current service-role client as user authorization.

The new migration is additive: it creates coupon tables/type/indexes and adds nullable/defaulted coupon snapshot fields and a foreign key to `Order`. It does not alter historical migrations, `OrderIdempotency`, existing order prices, or existing rows intentionally. No database changes have been applied. The migration's prerequisites and actual live schema must be confirmed before deployment, especially because `prisma/migrations/0_init/migration.sql` and the current Prisma schema differ in other areas.

When an operator is ready to validate/deploy in a controlled environment, the manual command sequence should be reviewed against the repository's deployment process; this task did not execute any commands:

```powershell
npx prisma validate
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate
```

Do not use `prisma db push` or a reset as a substitute for reviewing/deploying this additive migration. Do not apply it to production until the migration baseline, backups, RLS policy posture, and actual table/constraint state are confirmed.

## Remaining risks and blockers

- Coupon validation, discount calculation, admin management, public discovery, and redemption are not implemented. Existing checkout continues to ignore coupons.
- A future API must calculate and snapshot all money in integer paise and include coupon inputs/results in the idempotency fingerprint and saved response. The current idempotency fingerprint has no coupon field.
- Per-customer guest limits are only email-identity limits, not person-level enforcement.
- Concurrent usage limits are safe only if all redemption creation uses the documented coupon-row locking transaction.
- Cancellation/return coupon restoration policy remains a business decision; current source has no refund mechanism.
- No RLS policy or live migration state has been verified. This report does not claim production readiness.

## Manual review scenarios

Review these after API integration and controlled migration validation; they were not run for this database-only change:

1. Insert codes with normalized uppercase form; confirm duplicate codes differing only by input case are normalized to one unique value and invalid/non-normalized direct inserts fail the check.
2. Exercise percentage basis-point boundaries (1 and 10,000), fixed-paise values, optional cap, minimum subtotal, and invalid negative/zero limits.
3. Confirm no eligible-product rows mean unrestricted eligibility and a populated allowlist restricts eligibility to those products.
4. Verify order snapshot constraints reject partial coupon snapshots and discounts above eligible subtotal.
5. Confirm duplicate redemption `orderId` is rejected and coupon/product/customer/order foreign-key deletion rules preserve historical records.
6. With the future order transaction, race requests at global and per-identity usage limits; only allowed committed redemptions should persist, while failures roll back redemption, order, and inventory together.
7. Retry a committed order with the same idempotency key and verify the saved response is returned without a second redemption; reject a same-key, different-coupon payload.
8. Confirm cancellation/return leaves redemption history intact unless an explicit reversal policy is implemented.
