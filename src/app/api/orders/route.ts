import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendTelegramNotification } from "@/lib/telegram";
import {
  calculateCartPricing,
  CartPricingError,
  fromMinorUnits,
  serializeCartPricing,
} from "@/lib/cart-pricing";

// Plan: §Phase 4 — Order Creation Transaction with Row-Level Locks
// Uses DIRECT_URL (non-PgBouncer) for FOR UPDATE support in transactions

// ─── Validation Schemas ──────────────────────────────────────────────────────

const addressSchema = z.object({
  street: z.string().trim().min(1, "Street address is required"),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().trim().min(1, "State is required"), // Resolution #8: state field required
  pincode: z
    .string()
    .trim()
    .min(1, "Pincode is required")
    .regex(/^[0-9]{6}$/, "Pincode must be a 6-digit number"),
});

const cartItemSchema = z.object({
  variant_id: z.number().int().positive(),
  quantity: z.number().int().positive(),
  bundle_quantity: z.number().int().positive().nullable().optional(),
  client_line_id: z.string().trim().min(1),
});

const createOrderSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, "Enter a valid 10-digit phone number"),
  address: addressSchema,
  cart: z.array(cartItemSchema).min(1, "Cart cannot be empty"),
  expected_total_minor: z.number().int().nonnegative(),
  consent: z.boolean().optional().default(false), // Resolution #7: consent optional
});

const idempotencyKeySchema = z.string().uuid();

class PriceChangedError extends Error {
  constructor(readonly pricing: ReturnType<typeof serializeCartPricing>) {
    super("Prices changed while placing your order. Review the updated total and try again.");
    this.name = "PriceChangedError";
  }
}

// ─── Helper: Generate Order Number ──────────────────────────────────────────

function generateOrderNumber(): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let random = "";
  for (let i = 0; i < 6; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `ORD-${timestamp}-${random}`;
}

function formatRupees(minorUnits: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromMinorUnits(minorUnits));
}

function createRequestFingerprint(data: z.infer<typeof createOrderSchema>): string {
  const normalizedCart = data.cart
    .map((item) => ({
      client_line_id: item.client_line_id,
      variant_id: item.variant_id,
      quantity: item.quantity,
      bundle_quantity: item.bundle_quantity ?? null,
    }))
    .sort((left, right) =>
      left.client_line_id.localeCompare(right.client_line_id) ||
      left.variant_id - right.variant_id ||
      left.quantity - right.quantity ||
      (left.bundle_quantity ?? 0) - (right.bundle_quantity ?? 0)
    );
  const normalizedRequest = {
    email: data.email.toLowerCase(),
    name: data.name,
    phone: data.phone,
    address: data.address,
    cart: normalizedCart,
    expected_total_minor: data.expected_total_minor,
    consent: data.consent,
  };
  return createHash("sha256").update(JSON.stringify(normalizedRequest)).digest("hex");
}

function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function findIdempotentResponse(
  idempotencyKey: string,
  scopeHash: string,
  requestFingerprint: string
): Promise<NextResponse | null> {
  const existing = await db.orderIdempotency.findUnique({
    where: { idempotencyKey },
  });
  if (!existing) return null;

  if (existing.scopeHash !== scopeHash) {
    return NextResponse.json(
      {
        error: "The previous checkout attempt could not be verified for this checkout identity.",
        code: "IDEMPOTENCY_SCOPE_MISMATCH",
      },
      { status: 409 }
    );
  }

  if (existing.requestFingerprint !== requestFingerprint) {
    return NextResponse.json(
      {
        error: "This checkout key has already been used for a different order request.",
        code: "IDEMPOTENCY_CONFLICT",
      },
      { status: 409 }
    );
  }

  if (existing.orderId === null || !existing.response || !isJsonObject(existing.response)) {
    return NextResponse.json(
      { error: "The previous order request is still being resolved.", code: "IDEMPOTENCY_IN_PROGRESS" },
      { status: 503 }
    );
  }

  return NextResponse.json({ ...existing.response, duplicate: true });
}

function isIdempotencyKeyConflict(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }

  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("idempotencyKey");
  }
  return typeof target === "string" &&
    (target.includes("idempotencyKey") || target.includes("OrderIdempotency_pkey"));
}

// ─── POST /api/orders ────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const rawIdempotencyKey = request.headers.get("x-idempotency-key");
    const parsedIdempotencyKey = idempotencyKeySchema.safeParse(rawIdempotencyKey);
    if (!parsedIdempotencyKey.success) {
      return NextResponse.json(
        { error: "A valid idempotency key is required.", code: "INVALID_IDEMPOTENCY_KEY" },
        { status: 400 }
      );
    }
    const idempotencyKey = parsedIdempotencyKey.data.toLowerCase();

    // 1. Parse and validate request body
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);

    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      return NextResponse.json(
        { error: "Validation failed", details: fieldErrors },
        { status: 400 }
      );
    }

    const { email, name, phone, address, cart, consent, expected_total_minor: expectedTotalMinor } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const session = await getServerSession(authOptions);
    const sessionEmail = session?.user?.email?.trim().toLowerCase();
    const isAuthenticatedCheckout = sessionEmail === normalizedEmail;
    const scopeHash = createHash("sha256")
      .update(`${isAuthenticatedCheckout ? "authenticated" : "guest"}\0${normalizedEmail}`)
      .digest("hex");
    const requestFingerprint = createRequestFingerprint(parsed.data);

    const priorResponse = await findIdempotentResponse(
      idempotencyKey,
      scopeHash,
      requestFingerprint
    );
    if (priorResponse) return priorResponse;

    // 2. Get COD settings
    const settings = await db.setting.findMany({
      where: { key: { in: ["cod_min_order", "cod_max_order"] } },
    });

    let codMin = 0;
    let codMax = 50000;
    for (const s of settings) {
      const val = s.value as { value: number };
      if (s.key === "cod_min_order") codMin = val.value ?? 0;
      if (s.key === "cod_max_order") codMax = val.value ?? 50000;
    }

    // 3. Pre-fetch variants for initial validation (before transaction)
    // Plan: §Phase 4 — We do a light check here, then re-validate inside the transaction
    //       with row-level locks to prevent race conditions.
    const variantIds = cart.map((item) => item.variant_id);
    const preCheckVariants = await db.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });

    const preCheckPricing = calculateCartPricing(cart, preCheckVariants);
    const preCheckPricingResponse = serializeCartPricing(preCheckPricing);
    const cartTotal = preCheckPricingResponse.finalPayable;
    if (preCheckPricing.finalPayableMinor !== expectedTotalMinor) {
      throw new PriceChangedError(preCheckPricingResponse);
    }

    // 5. Validate COD range
    if (cartTotal < codMin) {
      return NextResponse.json(
        {
          error: `COD available for orders above ₹${codMin.toLocaleString("en-IN")}`,
        },
        { status: 400 }
      );
    }
    if (cartTotal > codMax) {
      return NextResponse.json(
        {
          error: `COD available for orders up to ₹${codMax.toLocaleString("en-IN")}`,
        },
        { status: 400 }
      );
    }

    // Prepare a placeholder hash before opening the transaction; customer writes remain atomic with the order.
    const existingCustomer = await db.customer.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    let placeholderHash: string | null = null;
    if (!existingCustomer) {
      const bcrypt = await import("bcryptjs");
      placeholderHash = await bcrypt.hash(
        `guest_${Date.now()}_${Math.random().toString(36)}`,
        10
      );
    }

    // 7. Generate unique order number (retry if collision — extremely unlikely)
    let orderNumber = generateOrderNumber();
    let orderExists = await db.order.findUnique({
      where: { orderNumber },
    });
    let retries = 0;
    while (orderExists && retries < 5) {
      orderNumber = generateOrderNumber();
      orderExists = await db.order.findUnique({ where: { orderNumber } });
      retries++;
    }

    // 8. Create order with transaction — Plan: §Phase 4 Row-Level Locks
    //    1. Lock variants FOR UPDATE (prevents concurrent stock race conditions)
    //    2. Re-validate stock under lock
    //    3. Deduct inventory (is_out_of_stock trigger fires automatically)
    //    4. Create order + order items
    let transactionResult: {
      order: { id: number; orderNumber: string };
      pricing: ReturnType<typeof calculateCartPricing>;
      response: Prisma.InputJsonObject;
    } | null = null;
    try {
      transactionResult = await db.$transaction(async (tx) => {
      // The unique reservation serializes concurrent requests with the same key.
      // It commits only with the order, so failures leave no successful-looking record.
      await tx.orderIdempotency.create({
        data: {
          idempotencyKey,
          scopeHash,
          requestFingerprint,
        },
      });

      let customerId: string;
      const customer = await tx.customer.findUnique({
        where: { email: normalizedEmail },
      });
      if (customer) {
        await tx.customer.update({
          where: { id: customer.id },
          data: {
            phone,
            name,
            address,
            ...(consent ? { emailConsentGiven: true } : {}),
          },
        });
        customerId = customer.id;
      } else {
        if (!placeholderHash) {
          throw new Error("Could not prepare guest customer account.");
        }
        const user = await tx.user.upsert({
          where: { email: normalizedEmail },
          create: {
            id: crypto.randomUUID(),
            email: normalizedEmail,
            name,
            password: placeholderHash,
          },
          update: {},
        });
        const newCustomer = await tx.customer.upsert({
          where: { email: normalizedEmail },
          create: {
            id: user.id,
            email: normalizedEmail,
            name,
            phone,
            address,
            isRegistered: false,
            role: "customer",
            emailConsentGiven: consent,
          },
          update: {
            phone,
            name,
            address,
            ...(consent ? { emailConsentGiven: true } : {}),
          },
        });
        customerId = newCustomer.id;
      }

      // ── Step 1: Lock variants for update (row-level lock) ──
      // Plan: SELECT * FROM product_variants WHERE id IN (variant_ids) FOR UPDATE;
      const lockedVariants = await tx.$queryRaw<
        Array<{
          id: number;
          sku: string;
          "productId": number;
          "variantType": string;
          "variantValue": string;
          price: number | null;
          "stockQuantity": number;
          "isOutOfStock": boolean;
        }>
      >(Prisma.sql`SELECT * FROM "ProductVariant" WHERE id IN (${Prisma.join(variantIds)}) FOR UPDATE`);

      const lockedMap = new Map(lockedVariants.map((v) => [v.id, v]));

      const variantProducts = await tx.$queryRaw<Array<{ productId: number }>>(
        Prisma.sql`SELECT "productId" FROM "ProductVariant" WHERE id IN (${Prisma.join(variantIds)})`
      );
      const productIds = [...new Set(variantProducts.map((variant) => variant.productId))];
      await tx.$queryRaw<Array<{ id: number }>>(
        Prisma.sql`SELECT id FROM "Product" WHERE id IN (${Prisma.join(productIds)}) FOR SHARE`
      );

      // Re-read product pricing and publication state after acquiring inventory and product locks.
      const currentVariants = await tx.productVariant.findMany({
        where: { id: { in: variantIds } },
        include: { product: true },
      });
      const transactionPricing = calculateCartPricing(cart, currentVariants);
      if (transactionPricing.finalPayableMinor !== expectedTotalMinor) {
        throw new PriceChangedError(serializeCartPricing(transactionPricing));
      }

      const transactionTotal = fromMinorUnits(transactionPricing.finalPayableMinor);
      if (transactionTotal < codMin) {
        throw new CartPricingError(
          `COD available for orders above ₹${codMin.toLocaleString("en-IN")}`,
          "COD_OUT_OF_RANGE"
        );
      }
      if (transactionTotal > codMax) {
        throw new CartPricingError(
          `COD available for orders up to ₹${codMax.toLocaleString("en-IN")}`,
          "COD_OUT_OF_RANGE"
        );
      }

      // Deduct combined quantity once per variant, including separate bundle/regular lines.
      const quantitiesByVariant = new Map<number, number>();
      for (const item of cart) {
        quantitiesByVariant.set(
          item.variant_id,
          (quantitiesByVariant.get(item.variant_id) ?? 0) + item.quantity
        );
      }
      for (const [variantId, quantity] of quantitiesByVariant) {
        const newStock = lockedMap.get(variantId)!.stockQuantity - quantity;
        await tx.productVariant.update({
          where: { id: variantId },
          data: { stockQuantity: newStock },
          // isOutOfStock is set by the DB trigger (set_is_out_of_stock)
        });
      }

      // ── Step 4: Create order ──
      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          status: "pending",
          cartTotal: transactionTotal,
          shippingAddress: address,
          consentGiven: consent ?? false,
        },
      });

      // ── Step 5: Create order items ──
      for (const [index, line] of transactionPricing.lines.entries()) {
        const cartItem = cart[index];
        const variantId = cartItem.variant_id;
        const lockedVariant = lockedMap.get(variantId)!;

        await tx.orderItem.create({
          data: {
            orderId: newOrder.id,
            variantId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            variantSnapshot: {
              sku: lockedVariant.sku,
              variantType: lockedVariant.variantType,
              variantValue: lockedVariant.variantValue,
              productName: line.productName,
              pricing: {
                currency: "INR",
                regularUnitPriceMinor: line.regularUnitPriceMinor,
                regularSubtotalMinor: line.regularSubtotalMinor,
                bundleDiscountMinor: line.bundleDiscountMinor,
                lineTotalMinor: line.payableMinor,
                bundleQuantity: line.bundleQuantity,
                bundleLabel: line.bundleLabel,
              },
            },
          },
        });
      }

      const serializedPricing = serializeCartPricing(transactionPricing);
      const response: Prisma.InputJsonObject = {
        success: true,
        orderNumber: newOrder.orderNumber,
        pricing: {
          ...serializedPricing,
          lines: serializedPricing.lines.map((line, index) => ({
            ...line,
            clientLineId: cart[index].client_line_id,
          })),
        },
      };
      await tx.orderIdempotency.update({
        where: { idempotencyKey },
        data: {
          orderId: newOrder.id,
          response,
        },
      });

      return { order: newOrder, pricing: transactionPricing, response };
      });
    } catch (transactionError) {
      if (isIdempotencyKeyConflict(transactionError)) {
        const duplicateResponse = await findIdempotentResponse(
          idempotencyKey,
          scopeHash,
          requestFingerprint
        );
        if (duplicateResponse) return duplicateResponse;
        return NextResponse.json(
          {
            error: "The order request is still being resolved. Retry with the same idempotency key.",
            code: "IDEMPOTENCY_IN_PROGRESS",
          },
          { status: 503, headers: { "Retry-After": "1" } }
        );
      }
      throw transactionError;
    }

    if (!transactionResult) {
      throw new Error("Order transaction completed without a result.");
    }
    const { order, pricing: committedPricing, response: orderResponse } = transactionResult;

    // ... order create hone ke baad, response se pehle:
    // Wrap Telegram notification in try/catch so order saves even if notification fails
    try {
      await sendTelegramNotification(
        `🛍️ <b>Naya Order!</b>\n\n` +
        `Order #: ${order.orderNumber}\n` +
        `Amount: ₹${formatRupees(committedPricing.finalPayableMinor)}\n` +
        `Regular subtotal: ₹${formatRupees(committedPricing.regularSubtotalMinor)}\n` +
        `Bundle discount: ₹${formatRupees(committedPricing.bundleDiscountMinor)}\n\n` +
        `Name: ${name}\n` +
        `Phone: ${phone}\n` +
        `Email: ${email}\n\n` +
        `Address: ${address.street}, ${address.city}, ${address.state} - ${address.pincode}\n\n` +
        `Items: ${committedPricing.lines.length}\n` +
        committedPricing.lines.map((line) =>
          `• ${line.productName}${line.bundleLabel ? ` (${line.bundleLabel})` : ""} × ${line.quantity}: ₹${formatRupees(line.payableMinor)}`
        ).join("\n")
      );
    } catch (telegramError) {
      console.error("Telegram notification failed:", telegramError);
      // Order is already saved, we just log the error and continue
    }

    // NOTE: No email notification sent (Resolution #1). Admin monitors dashboard manually.

    return NextResponse.json(orderResponse);
  } catch (error) {
    if (error instanceof PriceChangedError) {
      return NextResponse.json(
        { error: error.message, code: "PRICE_CHANGED", pricing: error.pricing },
        { status: 409 }
      );
    }
    if (error instanceof CartPricingError) {
      return NextResponse.json(
        { error: error.message, code: error.code, details: error.details },
        { status: error.status }
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2028")
    ) {
      return NextResponse.json(
        {
          error: "The order could not be completed yet. Retry with the same idempotency key.",
          code: "ORDER_RETRYABLE",
        },
        { status: 503, headers: { "Retry-After": "1" } }
      );
    }
    console.error("POST /api/orders error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}