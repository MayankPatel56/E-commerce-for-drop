"use client";

import { useRouter } from "next/navigation";
import { OrdersTable } from "@/components/admin/orders-table";

export function OrdersClientWrapper() {
  const router = useRouter();

  const handleViewOrder = (id: number) => {
    router.push(`/admin/orders/${id}`);
  };

  return <OrdersTable onViewOrder={handleViewOrder} />;
}