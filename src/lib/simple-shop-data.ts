import { db } from "@/lib/db";

// Minimal variant type for shop cards — plain serializable data
export interface SimpleVariant {
  id: number;
  variantType: string;
  variantValue: string;
  price: number | null;
  stockQuantity: number;
  isOutOfStock: boolean;
}

// Minimal interfaces for initial fetch
export interface SimpleProduct {
  id: number;
  name: string;
  slug: string;
  price: number;
  compareAtPrice: number | null;
  badgeText: string | null;
  primaryImage: string | null;
  variants: SimpleVariant[];
}

/**
 * Fetch simplified product list for server-side shop page
 */
export async function fetchShopProducts(): Promise<SimpleProduct[]> {
  const products = await db.product.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: {
      variants: {
        select: {
          id: true,
          variantType: true,
          variantValue: true,
          price: true,
          stockQuantity: true,
          isOutOfStock: true,
        },
      },
    },
  });

  return products.map(p => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    badgeText: p.badgeText,
    primaryImage: p.primaryImage,
    variants: p.variants.map(v => ({
      id: v.id,
      variantType: v.variantType,
      variantValue: v.variantValue,
      price: v.price,
      stockQuantity: v.stockQuantity,
      isOutOfStock: v.isOutOfStock,
    })),
  }));
}