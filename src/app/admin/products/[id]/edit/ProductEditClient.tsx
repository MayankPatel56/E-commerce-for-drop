"use client";

import { useRouter, useParams } from "next/navigation";
import { ProductFormSimple } from "@/components/admin/product-form-simple";

export function ProductEditClient() {
  const router = useRouter();
  const params = useParams();
  const idValue = params.id;
  const idStr = typeof idValue === "string" ? idValue : (idValue?.[0] ?? "");
  const productId = parseInt(idStr, 10);

  if (isNaN(productId)) {
    return <div className="p-8">Invalid product ID</div>;
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Edit Product</h1>
      <ProductFormSimple
        productId={productId}
        onSuccess={() => router.push("/admin/products")}
        onCancel={() => router.back()}
      />
    </div>
  );
}
