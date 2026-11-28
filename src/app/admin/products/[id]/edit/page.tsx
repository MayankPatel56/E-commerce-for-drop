"use client";

import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ProductFormSimple } from "@/components/admin/product-form-simple";

export default function AdminProductEditPage() {
  const router = useRouter();
  const params = useParams();
  const [productId, setProductId] = useState<number | null>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    const idValue = params.id;
    const idStr = typeof idValue === 'string' ? idValue : (idValue?.[0] ?? '');
    const id = parseInt(idStr, 10);
    if (!isNaN(id)) {
      setProductId(id);
    }
  }, [params]);

  if (!isClient) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  if (productId === null) {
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