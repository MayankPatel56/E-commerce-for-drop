import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  calculateCartPricing,
  CartPricingError,
  serializeCartPricing,
} from "@/lib/cart-pricing";

const cartItemSchema = z.object({
  variant_id: z.number().int().positive(),
  quantity: z.number().int().positive(),
  bundle_quantity: z.number().int().positive().nullable().optional(),
  client_line_id: z.string().min(1),
});

const validateBodySchema = z.object({
  cart: z.array(cartItemSchema).min(1, "Cart cannot be empty"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = validateBodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { cart } = parsed.data;
    const variantIds = [...new Set(cart.map((item) => item.variant_id))];
    const [variants, settings] = await Promise.all([
      db.productVariant.findMany({
        where: { id: { in: variantIds } },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              isPublished: true,
              bundleOffers: true,
              primaryImage: true,
            },
          },
        },
      }),
      db.setting.findMany({
        where: { key: { in: ["cod_min_order", "cod_max_order"] } },
      }),
    ]);

    const pricing = calculateCartPricing(cart, variants);
    const codSettings = { codMin: 0, codMax: 50000 };
    for (const setting of settings) {
      const value = setting.value as { value?: number };
      if (setting.key === "cod_min_order") codSettings.codMin = value.value ?? 0;
      if (setting.key === "cod_max_order") codSettings.codMax = value.value ?? 50000;
    }

    const pricingResponse = serializeCartPricing(pricing);
    const payable = pricingResponse.finalPayable;
    if (payable < codSettings.codMin || payable > codSettings.codMax) {
      return NextResponse.json(
        {
          valid: false,
          error: payable < codSettings.codMin
            ? `COD available for orders above ₹${codSettings.codMin.toLocaleString("en-IN")}`
            : `COD available for orders up to ₹${codSettings.codMax.toLocaleString("en-IN")}`,
          code: "COD_OUT_OF_RANGE",
          codMin: codSettings.codMin,
          codMax: codSettings.codMax,
          pricing: pricingResponse,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      valid: true,
      codMin: codSettings.codMin,
      codMax: codSettings.codMax,
      itemCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      pricing: pricingResponse,
    });
  } catch (error) {
    if (error instanceof CartPricingError) {
      return NextResponse.json(
        { error: error.message, code: error.code, details: error.details },
        { status: error.status }
      );
    }
    console.error("POST /api/orders/validate error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
