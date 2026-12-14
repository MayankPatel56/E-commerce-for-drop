"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Edit,
  Loader2,
  Package,
  Truck,
  CheckCircle,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

interface Variant {
  id: number;
  sku: string;
  variantType: string;
  variantValue: string;
  price: number | null;
  product: { name: string; slug: string };
}

interface OrderItem {
  id?: number;
  variantId?: number;
  quantity: number;
  unitPrice: number;
  lineTotal?: number | null;
  variantSnapshot: {
    sku: string;
    variantType: string;
    variantValue: string;
    productName: string;
    pricing?: { bundleLabel?: string | null };
  } | null;
  variant: Variant | null;
}

interface Customer {
  name: string | null;
  email: string;
  phone: string | null;
}

interface Order {
  id: number;
  orderNumber: string;
  status: string;
  cartTotal: number;
  createdAt: Date | string;
  updatedAt: Date | string | null;
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  customer: Customer | null;
  orderItems: OrderItem[];
}

interface OrdersDetailClientProps {
  order: Order;
  shippingAddress: Record<string, string> & {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  variants: Variant[];
}

type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "returned";

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; next: OrderStatus | null }> = {
  pending: { label: "Pending", color: "yellow", next: "confirmed" },
  confirmed: { label: "Confirmed", color: "blue", next: "shipped" },
  shipped: { label: "Shipped", color: "orange", next: "delivered" },
  delivered: { label: "Delivered", color: "green", next: null },
  cancelled: { label: "Cancelled", color: "red", next: null },
  return_requested: { label: "Return Requested", color: "amber", next: "returned" },
  returned: { label: "Returned", color: "gray", next: null },
};

function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatCurrency(amount?: number | null): string {
  if (amount === undefined || amount === null) return "₹0";
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function OrdersDetailClient({ order, shippingAddress, variants }: OrdersDetailClientProps) {
  const router = useRouter();
  const [isUpdating, setIsUpdating] = useState(false);

  const currentStatus = order.status as OrderStatus;
  const statusInfo = STATUS_CONFIG[currentStatus] || STATUS_CONFIG.pending;

  const handleStatusUpdate = async () => {
    if (!statusInfo.next) return;

    setIsUpdating(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: statusInfo.next }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update status");
      }

      toast.success(`Order status updated to ${STATUS_CONFIG[statusInfo.next].label}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setIsUpdating(false);
    }
  };

  const canUpdateStatus = statusInfo.next !== null && isUpdating === false;

  return (
    <div className="space-y-6">
      {/* Customer Info */}
      <Card>
        <CardHeader>
          <CardTitle>Customer Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{order.customer?.name || "Guest"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{order.customer?.email}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Phone</p>
              <p className="font-medium">{order.customer?.phone || "—"}</p>
            </div>
            <div className="md:col-span-2">
              <p className="text-sm text-muted-foreground">Shipping Address</p>
              <p className="font-medium">
                {shippingAddress.street}, {shippingAddress.city}, {shippingAddress.state} - {shippingAddress.pincode}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Order Items */}
      <Card>
        <CardHeader>
          <CardTitle>Items Ordered</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {order.orderItems.length === 0 ? (
              <p className="text-muted-foreground">No items in this order.</p>
            ) : (
              order.orderItems.map((item, index) => {
                const variant = item.variant ?? variants[index];
                return (
                  <div
                    key={item.id ?? item.variantId ?? `item-${index}`}
                    className="flex items-center gap-4 p-4 border rounded-lg"
                  >
                    <div className="flex-1">
                      <p className="font-medium">{variant?.product?.name || item.variantSnapshot?.productName || "Product"}</p>
                      {variant?.variantType && (
                        <p className="text-sm text-muted-foreground">
                          {variant.variantType}: {variant.variantValue} ({item.variantSnapshot?.sku})
                        </p>
                      )}
                      {item.variantSnapshot?.pricing?.bundleLabel && (
                        <p className="text-sm font-medium text-green-700 dark:text-green-400">
                          {item.variantSnapshot.pricing.bundleLabel}
                        </p>
                      )}
                      <p className="text-sm text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.unitPrice)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{formatCurrency(item.lineTotal ?? item.unitPrice * item.quantity)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Order Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Order Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status:</span>
                <Badge
                  variant="outline"
                  className={`${
                    statusInfo.color === "yellow" ? "border-yellow-200 text-yellow-800" :
                    statusInfo.color === "blue" ? "border-blue-200 text-blue-800" :
                    statusInfo.color === "orange" ? "border-orange-200 text-orange-800" :
                    statusInfo.color === "green" ? "border-green-200 text-green-800" :
                    statusInfo.color === "red" ? "border-red-200 text-red-800" :
                    statusInfo.color === "amber" ? "border-amber-200 text-amber-800" :
                    "border-gray-200 text-gray-800"
                  }`}
                >
                  {statusInfo.label}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Order Date:</span>
                <span>{formatDate(order.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Method:</span>
                <span>COD</span>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-lg font-semibold">
                <span>Total:</span>
                <span>{formatCurrency(order.cartTotal)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Status Update Actions */}
      {canUpdateStatus && (
        <Card>
          <CardHeader>
            <CardTitle>Status Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-3">
              <Button
                onClick={handleStatusUpdate}
                disabled={isUpdating}
                className="flex-1"
              >
                {isUpdating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Truck className="h-4 w-4 mr-2" />
                    Mark as {STATUS_CONFIG[statusInfo.next!].label}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => router.back()}
              >
                <Edit className="h-4 w-4 mr-2" />
                Edit Order
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status Cannot Update */}
      {!canUpdateStatus && (
        <Card>
          <CardHeader>
            <CardTitle>Order Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                This order is already {statusInfo.label}. No status updates available.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}