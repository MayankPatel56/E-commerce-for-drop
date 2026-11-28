import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { ProductsList } from "./products-list";
import { Plus } from "lucide-react";

interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  updatedAt: Date;
  variants: Array<{
    id: number;
    sku: string;
    variantType: string;
    variantValue: string;
    price: number | null;
    isOutOfStock: boolean;
    stockQuantity: number;
  }>;
}

async function getProducts(): Promise<Product[]> {
  return await db.product.findMany({
    where: { isPublished: true, deletedAt: null },
    orderBy: { name: "asc" },
    include: {
      variants: {
        select: { 
          id: true, 
          sku: true, 
          variantType: true, 
          variantValue: true, 
          price: true, 
          isOutOfStock: true, 
          stockQuantity: true 
        },
      },
    },
  });
}

export default async function AdminProductsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  const products = await getProducts();

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Products</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage your inventory and product details.
            </p>
          </div>
          
          {/* Clean Black Button */}
          <a
            href="/admin/products/new"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-2 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </a>
        </div>

        {/* Products List Component (Directly rendered without a card container) */}
        <ProductsList products={products} />

      </div>
    </Suspense>
  );
}