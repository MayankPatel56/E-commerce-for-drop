import { Metadata } from "next";
import { fetchShopProducts } from "@/lib/simple-shop-data";
import { ShopProductGrid } from "@/components/store/shop-product-grid";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.indicoreoriginals.me";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const title = "Shop All Products — Indicore Originals";
  const description =
    "Browse our curated collection of unique products at Indicore Originals. COD available, free delivery across India.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/shop`,
      siteName: "Indicore Originals",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function ShopPage() {
  let products: Awaited<ReturnType<typeof fetchShopProducts>> = [];
  try {
    products = await fetchShopProducts();
  } catch {
    // DB not available at build time — show empty state
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold">All Products</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {products.length} product{products.length !== 1 ? "s" : ""} available
        </p>
      </div>

      <ShopProductGrid products={products} />
    </div>
  );
}