export interface PricingCartItem {
  variant_id: number;
  quantity: number;
  bundle_quantity?: number | null;
  client_line_id?: string;
}

export interface PricingVariant {
  id: number;
  stockQuantity: number;
  price: number | null;
  product: {
    id: number;
    name: string;
    price: number;
    isPublished: boolean;
    bundleOffers: unknown;
    primaryImage?: string | null;
  };
}

export interface PricedCartLine {
  clientLineId?: string;
  variantId: number;
  productId: number;
  productName: string;
  variantDescription: string;
  imageUrl: string;
  quantity: number;
  stockAvailable: number;
  bundleQuantity: number | null;
  bundleLabel: string | null;
  regularUnitPriceMinor: number;
  regularSubtotalMinor: number;
  bundleDiscountMinor: number;
  payableMinor: number;
  unitPrice: number;
}

export interface CartPricing {
  regularSubtotalMinor: number;
  bundleDiscountMinor: number;
  finalPayableMinor: number;
  lines: PricedCartLine[];
}

export class CartPricingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "CartPricingError";
  }
}

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new CartPricingError("A product price is invalid.", "INVALID_PRICE");
  }
  const minorUnits = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(minorUnits)) {
    throw new CartPricingError("A product price is outside the supported range.", "INVALID_PRICE");
  }
  return minorUnits;
}

export function fromMinorUnits(amount: number): number {
  return amount / 100;
}

function getBundleOffer(offers: unknown, quantity: number): { priceMinor: number; label: string } {
  if (!Array.isArray(offers)) {
    throw new CartPricingError("The selected bundle is no longer available.", "BUNDLE_UNAVAILABLE");
  }

  const offer = offers.find(
    (value): value is Record<string, unknown> =>
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      value.quantity === quantity
  );
  if (!offer || typeof offer.price !== "number") {
    throw new CartPricingError("The selected bundle is no longer available.", "BUNDLE_UNAVAILABLE");
  }

  const priceMinor = toMinorUnits(offer.price);
  return {
    priceMinor,
    label: typeof offer.label === "string" ? offer.label : `Buy ${quantity}`,
  };
}

export function calculateCartPricing(
  cart: PricingCartItem[],
  variants: PricingVariant[]
): CartPricing {
  const variantMap = new Map(variants.map((variant) => [variant.id, variant]));
  const quantitiesByVariant = new Map<number, number>();
  const lines: PricedCartLine[] = [];

  for (const item of cart) {
    const variant = variantMap.get(item.variant_id);
    if (!variant) {
      throw new CartPricingError(
        `Variant ID ${item.variant_id} was not found.`,
        "VARIANT_UNAVAILABLE"
      );
    }
    if (!variant.product.isPublished) {
      throw new CartPricingError(
        `${variant.product.name} is no longer available.`,
        "PRODUCT_UNAVAILABLE"
      );
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new CartPricingError("Cart quantities must be positive whole numbers.", "INVALID_QUANTITY");
    }

    quantitiesByVariant.set(
      item.variant_id,
      (quantitiesByVariant.get(item.variant_id) ?? 0) + item.quantity
    );

    const regularUnitPriceMinor = toMinorUnits(variant.price ?? variant.product.price);
    const regularSubtotalMinor = regularUnitPriceMinor * item.quantity;
    if (!Number.isSafeInteger(regularSubtotalMinor)) {
      throw new CartPricingError("The cart total is outside the supported range.", "INVALID_PRICE");
    }

    let bundleQuantity: number | null = null;
    let bundleLabel: string | null = null;
    let bundleDiscountMinor = 0;
    let payableMinor = regularSubtotalMinor;

    if (item.bundle_quantity != null) {
      if (!Number.isSafeInteger(item.bundle_quantity) || item.bundle_quantity <= 0) {
        throw new CartPricingError("The selected bundle quantity is invalid.", "INVALID_BUNDLE");
      }
      if (item.quantity !== item.bundle_quantity) {
        throw new CartPricingError(
          "A bundle must contain exactly its configured quantity. Change the quantity or reselect the bundle.",
          "BUNDLE_QUANTITY_MISMATCH"
        );
      }

      const offer = getBundleOffer(variant.product.bundleOffers, item.bundle_quantity);
      if (offer.priceMinor > regularSubtotalMinor) {
        throw new CartPricingError(
          "The configured bundle price exceeds its regular product price.",
          "INVALID_BUNDLE_CONFIGURATION"
        );
      }
      bundleQuantity = item.bundle_quantity;
      bundleLabel = offer.label;
      payableMinor = offer.priceMinor;
      bundleDiscountMinor = regularSubtotalMinor - payableMinor;
    }

    lines.push({
      clientLineId: item.client_line_id,
      variantId: variant.id,
      productId: variant.product.id,
      productName: variant.product.name,
      variantDescription: "",
      imageUrl: variant.product.primaryImage ?? "",
      quantity: item.quantity,
      stockAvailable: variant.stockQuantity,
      bundleQuantity,
      bundleLabel,
      regularUnitPriceMinor,
      regularSubtotalMinor,
      bundleDiscountMinor,
      payableMinor,
      unitPrice: fromMinorUnits(payableMinor) / item.quantity,
    });
  }

  for (const [variantId, quantity] of quantitiesByVariant) {
    const variant = variantMap.get(variantId)!;
    if (quantity > variant.stockQuantity) {
      throw new CartPricingError(
        `Insufficient stock for ${variant.product.name}. Only ${variant.stockQuantity} available.`,
        "INSUFFICIENT_STOCK",
        400,
        { variantId, available: variant.stockQuantity, requested: quantity }
      );
    }
  }

  const pricing = lines.reduce<CartPricing>(
    (pricing, line) => ({
      regularSubtotalMinor: pricing.regularSubtotalMinor + line.regularSubtotalMinor,
      bundleDiscountMinor: pricing.bundleDiscountMinor + line.bundleDiscountMinor,
      finalPayableMinor: pricing.finalPayableMinor + line.payableMinor,
      lines: [...pricing.lines, line],
    }),
    {
      regularSubtotalMinor: 0,
      bundleDiscountMinor: 0,
      finalPayableMinor: 0,
      lines: [],
    }
  );
  if (
    !Number.isSafeInteger(pricing.regularSubtotalMinor) ||
    !Number.isSafeInteger(pricing.bundleDiscountMinor) ||
    !Number.isSafeInteger(pricing.finalPayableMinor)
  ) {
    throw new CartPricingError("The cart total is outside the supported range.", "INVALID_PRICE");
  }
  return pricing;
}

export function serializeCartPricing(pricing: CartPricing) {
  return {
    regularSubtotalMinor: pricing.regularSubtotalMinor,
    bundleDiscountMinor: pricing.bundleDiscountMinor,
    finalPayableMinor: pricing.finalPayableMinor,
    regularSubtotal: fromMinorUnits(pricing.regularSubtotalMinor),
    bundleDiscount: fromMinorUnits(pricing.bundleDiscountMinor),
    finalPayable: fromMinorUnits(pricing.finalPayableMinor),
    lines: pricing.lines.map((line) => ({
      ...line,
      regularUnitPrice: fromMinorUnits(line.regularUnitPriceMinor),
      regularSubtotal: fromMinorUnits(line.regularSubtotalMinor),
      bundleDiscount: fromMinorUnits(line.bundleDiscountMinor),
      payable: fromMinorUnits(line.payableMinor),
    })),
  };
}
