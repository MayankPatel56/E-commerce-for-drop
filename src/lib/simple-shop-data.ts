import { db } from "@/lib/db";

// Minimal interfaces for initial fetch
interface SimpleProduct {
  id: number;
  name: string;
  slug: string;
  price: number;
  compareAtPrice: number | null;
  badgeText: string | null;
  primaryImage: string | null;
}

/**
 * Fetch simplified product list for server-side shop page
 */
export async function fetchShopProducts(): Promise<SimpleProduct[]> {
  const products = await db.product.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return products.map(p => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    badgeText: p.badgeText,
    primaryImage: p.primaryImage,
  }));
}