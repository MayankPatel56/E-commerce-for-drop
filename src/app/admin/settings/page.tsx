import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { SettingsManager } from "@/components/admin/settings-manager";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-6">Admin Settings</h1>
        <SettingsManager />
      </div>
    </Suspense>
  );
}