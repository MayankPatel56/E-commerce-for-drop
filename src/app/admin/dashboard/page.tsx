import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";

async function getAdminDashboard() {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  // Fetch products count
  const productsCount = await db.product.count({ where: { isPublished: true } });

  // Fetch recent orders
  const recentOrders = await db.order.findMany({
    where: { status: "delivered" },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: {
      customer: { select: { name: true, email: true } },
      orderItems: {
        include: { variant: { include: { product: true } } },
      },
    },
  });

  return { productsCount, recentOrders };
}

export default async function AdminDashboardPage() {
  const data = await getAdminDashboard();
  if (!data) {
    return null; // Error handled by layout redirect
  }

  const { productsCount, recentOrders } = data;

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Admin Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white rounded border">
          <div className="text-3xl font-bold">{productsCount}</div>
          <div className="text-sm text-muted-foreground">Total Products</div>
        </div>
        {/* Add more stats cards as needed */}
      </div>

      <h2 className="text-xl font-bold mb-4">Recent Orders</h2>
      {recentOrders.length === 0 ? (
        <p className="text-muted-foreground">No orders found</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-2 text-left font-medium">Order #</th>
                <th className="px-4 py-2 text-left font-medium">Customer</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 text-center font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((order) => (
                <tr key={order.id} className="border-b hover:bg-muted/50">
                  <td className="px-4 py-2 font-mono">{order.id}</td>
                  <td className="px-4 py-2">{order.customer?.name ?? "Guest"}</td>
                  <td className="px-4 py-2">{order.status}</td>
                  <td className="px-4 py-2 text-right">₹{order.cartTotal?.toString() ?? "0"}</td>
                  <td className="px-4 py-2 text-center">
                    <a
                      href={`/admin/orders/${order.id}`}
                      className="inline-flex items-center justify-center rounded-md px-3 py-1 text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      View
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
