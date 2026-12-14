"use client";

import { useRouter } from "next/navigation";
import { ProductFormSimple } from "@/components/admin/product-form-simple";

export function ProductNewClient() {
  const router = useRouter();

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Create New Product</h1>
      <ProductFormSimple
        onSuccess={() => router.push("/admin/products")}
        onCancel={() => router.back()}
      />
    </div>
  );
}
