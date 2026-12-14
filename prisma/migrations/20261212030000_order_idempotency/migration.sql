CREATE TABLE "OrderIdempotency" (
    "idempotencyKey" TEXT NOT NULL,
    "scopeHash" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "orderId" INTEGER,
    "response" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderIdempotency_pkey" PRIMARY KEY ("idempotencyKey"),
    CONSTRAINT "OrderIdempotency_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "OrderIdempotency_orderId_key"
  ON "OrderIdempotency"("orderId");

CREATE INDEX "idx_order_idempotency_scope_hash"
  ON "OrderIdempotency"("scopeHash");
