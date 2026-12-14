import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { OrdersDetailClient } from "./orders-detail-client";

interface Variant {
  id: number;
  sku: string;
  variantType: string;
  variantValue: string;
  price: number | null;
  product: { name: string; slug: string };
}

interface OrderItem {
  id: number;
  variantId: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  variantSnapshot: {
    sku: string;
    variantType: string;
    variantValue: string;
    productName: string;
  } | null;
  variant: Variant | null;
}

interface Customer {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
}

interface Order {
  id: number;
  orderNumber: string;
  status: string;
  cartTotal: number;
  createdAt: Date;
  updatedAt: Date | null;
  shippingAddress: Record<string, string>;
  customer: Customer | null;
  orderItems: OrderItem[];
}

async function getOrderById(id: number): Promise<Order | null> {
  const order = await db.order.findUnique({
    where: { id },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      },
      orderItems: {
        include: {
          variant: {
            include: {
              product: { select: { name: true, slug: true } },
            },
          },
        },
      },
    },
  });
  if (!order) return null;

  return {
    ...order,
    orderItems: order.orderItems.map((item) => {
      const snapshot = item.variantSnapshot as {
        pricing?: { lineTotalMinor?: number };
      } | null;
      const savedLineTotal = snapshot?.pricing?.lineTotalMinor;
      return {
        ...item,
        lineTotal: typeof savedLineTotal === "number"
          ? savedLineTotal / 100
          : Number((item.unitPrice * item.quantity).toFixed(2)),
      };
    }),
  } as Order;
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect("/login");

  const { id } = await params;
  const orderId = parseInt(id);
  if (isNaN(orderId)) {
    redirect("/admin/orders");
  }

  const order = await getOrderById(orderId);
  if (!order) {
    redirect("/admin/orders");
  }

  const shippingAddress = order.shippingAddress as Record<string, string> & {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };

  // Extract variants from order items for the client component
  const variantsFromItems = order.orderItems
    .filter((item): item is OrderItem & { variant: Variant } => item.variant !== null)
    .map((item) => item.variant);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Order #{order.orderNumber}</h1>
      {/* Type assertion to satisfy client component expectations */}
      <OrdersDetailClient
        order={order as any}
        shippingAddress={shippingAddress}
        variants={variantsFromItems}
      />
    </div>
  );
}