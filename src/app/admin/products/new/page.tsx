import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProductNewClient } from "./ProductNewClient";

export default async function AdminProductNewPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <ProductNewClient />
    </Suspense>
  );
}