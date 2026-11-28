"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ProductFormSimple } from "@/components/admin/product-form-simple";

export default function AdminProductNewPage() {
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient) {
    return <div className="p-8 text-center">Loading...</div>;
  }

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