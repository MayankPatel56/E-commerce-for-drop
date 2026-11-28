import type { SimpleProduct, SimpleVariant } from "./simple-shop-data";

/**
 * Determines the quick-add state for a product based on its variants.
 * Pure function — no side effects, no React dependencies.
 */
export function getQuickAddState(product: SimpleProduct): QuickAddState {
  const variants = product.variants ?? [];

  // No variants at all
  if (variants.length === 0) {
    return { kind: "unavailable" };
  }

  // Exactly one variant
  if (variants.length === 1) {
    const variant = variants[0];
    const inStock = variant.stockQuantity > 0 && !variant.isOutOfStock;

    if (!inStock) {
      return { kind: "soldout" };
    }

    return {
      kind: "single",
      variant,
      price: variant.price ?? product.price,
      stock: variant.stockQuantity,
      description: `${variant.variantType}: ${variant.variantValue}`,
    };
  }

  // Two or more variants
  return { kind: "choose" };
}

/**
 * Builds the CartItem payload for addItem.
 * Always uses variant.id as variantId (never product.id).
 */
export function toCartItem(
  product: SimpleProduct,
  state: Extract<QuickAddState, { kind: "single" }>
): CartItemPayload {
  const { variant, price, stock, description } = state;
  return {
    variantId: variant.id,
    productId: product.id,
    productName: product.name,
    variantDescription: description,
    price,
    quantity: 1,
    imageUrl: product.primaryImage || "",
    stockAvailable: stock,
  };
}

// ─── Types ────────────────────────────────────────────────────────────────

export type QuickAddState =
  | { kind: "single"; variant: SimpleVariant; price: number; stock: number; description: string }
  | { kind: "soldout" }
  | { kind: "choose" }
  | { kind: "unavailable" };

export interface CartItemPayload {
  variantId: number;
  productId: number;
  productName: string;
  variantDescription: string;
  price: number;
  quantity: number;
  imageUrl: string;
  stockAvailable: number;
}