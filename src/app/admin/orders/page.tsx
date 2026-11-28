import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { OrdersClientWrapper } from "./orders-client-wrapper";

export default async function AdminOrdersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-4">Orders</h1>
        <OrdersClientWrapper />
      </div>
    </Suspense>
  );
}