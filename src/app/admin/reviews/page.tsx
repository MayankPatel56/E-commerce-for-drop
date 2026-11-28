import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { AdminReviewsTable } from "@/components/admin/admin-reviews-table";

async function getReviewStats() {
  const [pendingCount] = await Promise.all([
    db.review.count({ where: { status: "pending" } }),
  ]);
  return { pendingCount };
}

export default async function AdminReviewsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  const { pendingCount } = await getReviewStats();

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-4">Review Management</h1>
        <AdminReviewsTable />
      </div>
    </Suspense>
  );
}