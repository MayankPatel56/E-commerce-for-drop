import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProductEditClient } from "./ProductEditClient";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminProductEditPage({ params }: Props) {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  // Validate ID early so we don't render client with invalid ID
  const { id } = await params;
  const productId = parseInt(id, 10);
  if (isNaN(productId)) {
    redirect("/admin/products");
  }

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <ProductEditClient />
    </Suspense>
  );
}