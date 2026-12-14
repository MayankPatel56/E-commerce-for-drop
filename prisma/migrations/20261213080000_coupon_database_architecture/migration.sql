CREATE TYPE "CouponDiscountType" AS ENUM ('PERCENTAGE', 'FIXED');

CREATE TABLE "Coupon" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120),
    "description" TEXT,
    "discountType" "CouponDiscountType" NOT NULL,
    "discountValue" INTEGER NOT NULL,
    "minEligibleSubtotalMinor" INTEGER NOT NULL DEFAULT 0,
    "maxDiscountMinor" INTEGER,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "usageLimit" INTEGER,
    "perCustomerLimit" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Coupon_code_normalized_check"
      CHECK ("code" = upper(btrim("code")) AND "code" ~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'),
    CONSTRAINT "Coupon_discount_value_check"
      CHECK (
        ("discountType" = 'PERCENTAGE' AND "discountValue" BETWEEN 1 AND 10000)
        OR ("discountType" = 'FIXED' AND "discountValue" > 0)
      ),
    CONSTRAINT "Coupon_min_eligible_subtotal_check"
      CHECK ("minEligibleSubtotalMinor" >= 0),
    CONSTRAINT "Coupon_max_discount_check"
      CHECK ("maxDiscountMinor" IS NULL OR "maxDiscountMinor" > 0),
    CONSTRAINT "Coupon_usage_limit_check"
      CHECK ("usageLimit" IS NULL OR "usageLimit" > 0),
    CONSTRAINT "Coupon_per_customer_limit_check"
      CHECK ("perCustomerLimit" IS NULL OR "perCustomerLimit" > 0),
    CONSTRAINT "Coupon_date_window_check"
      CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt")
);

CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX "idx_coupons_active_public" ON "Coupon"("isActive", "isPublic");

CREATE TABLE "CouponProduct" (
    "couponId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,

    CONSTRAINT "CouponProduct_pkey" PRIMARY KEY ("couponId", "productId"),
    CONSTRAINT "CouponProduct_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CouponProduct_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "Product"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_coupon_products_product_coupon"
  ON "CouponProduct"("productId", "couponId");

ALTER TABLE "Order"
  ADD COLUMN "couponId" INTEGER,
  ADD COLUMN "couponCode" VARCHAR(64),
  ADD COLUMN "couponDiscountMinor" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "couponEligibleSubtotalMinor" INTEGER,
  ADD COLUMN "couponDiscountType" "CouponDiscountType",
  ADD COLUMN "couponDiscountValue" INTEGER,
  ADD CONSTRAINT "Order_couponId_fkey"
    FOREIGN KEY ("couponId") REFERENCES "Coupon"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_coupon_snapshot_check"
    CHECK (
      (
        "couponId" IS NULL
        AND "couponCode" IS NULL
        AND "couponDiscountMinor" = 0
        AND "couponEligibleSubtotalMinor" IS NULL
        AND "couponDiscountType" IS NULL
        AND "couponDiscountValue" IS NULL
      )
      OR
      (
        "couponId" IS NOT NULL
        AND "couponCode" IS NOT NULL
        AND "couponDiscountMinor" >= 0
        AND "couponEligibleSubtotalMinor" IS NOT NULL
        AND "couponEligibleSubtotalMinor" >= 0
        AND "couponDiscountMinor" <= "couponEligibleSubtotalMinor"
        AND "couponDiscountType" IS NOT NULL
        AND "couponDiscountValue" IS NOT NULL
        AND "couponDiscountValue" > 0
      )
    );

CREATE INDEX "idx_orders_coupon_id" ON "Order"("couponId");
CREATE UNIQUE INDEX "Order_id_couponId_key" ON "Order"("id", "couponId");

CREATE TABLE "CouponRedemption" (
    "id" SERIAL NOT NULL,
    "couponId" INTEGER NOT NULL,
    "orderId" INTEGER NOT NULL,
    "customerId" TEXT,
    "redeemerKeyHash" VARCHAR(64) NOT NULL,
    "eligibleSubtotalMinor" INTEGER NOT NULL,
    "discountMinor" INTEGER NOT NULL,
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CouponRedemption_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CouponRedemption_orderId_couponId_fkey"
      FOREIGN KEY ("orderId", "couponId") REFERENCES "Order"("id", "couponId")
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CouponRedemption_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
      ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CouponRedemption_amount_check"
      CHECK (
        "eligibleSubtotalMinor" >= 0
        AND "discountMinor" >= 0
        AND "discountMinor" <= "eligibleSubtotalMinor"
      ),
    CONSTRAINT "CouponRedemption_redeemer_hash_check"
      CHECK ("redeemerKeyHash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "CouponRedemption_orderId_key"
  ON "CouponRedemption"("orderId");
CREATE UNIQUE INDEX "CouponRedemption_orderId_couponId_key"
  ON "CouponRedemption"("orderId", "couponId");
CREATE INDEX "idx_coupon_redemptions_coupon_redeemer"
  ON "CouponRedemption"("couponId", "redeemerKeyHash");
CREATE INDEX "idx_coupon_redemptions_coupon_date"
  ON "CouponRedemption"("couponId", "redeemedAt");
CREATE INDEX "idx_coupon_redemptions_customer"
  ON "CouponRedemption"("customerId");
