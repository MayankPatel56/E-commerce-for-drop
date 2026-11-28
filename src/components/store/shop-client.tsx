"use client";

import { useRouter } from "next/navigation";
import { ProductListing } from "./product-listing";

interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number | null;
  badgeText?: string | null;
  primaryImage: string | null;
  inStock: boolean;
  reviewCount: number;
  averageRating: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ShopClientProps {
  initialData: {
    products: Product[];
    pagination: Pagination;
  };
  initialCategory?: string;
}

export function ShopClient({ initialData }: ShopClientProps) {
  const router = useRouter();

  const handleNavigate = (view: string, data?: Record<string, unknown>) => {
    if (view === "product" && data?.slug) {
      router.push(`/shop/products/${data.slug}`);
      return;
    }
    if (view === "shop") { router.push("/shop"); return; }
    if (view === "home") { router.push("/"); return; }
    router.push(`/${view}`);
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <ProductListing
        initialData={initialData}
        onNavigate={handleNavigate}
      />
    </div>
  );
}