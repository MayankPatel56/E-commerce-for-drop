"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Table } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Edit,
  Trash2,
  ShoppingCart,
  Loader2,
} from "lucide-react";

interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  updatedAt: Date;
  variants: Array<{
    id: number;
    sku: string;
    variantType: string;
    variantValue: string;
    price: number | null;
    isOutOfStock: boolean;
    stockQuantity: number;
  }>;
}

interface ProductsListProps {
  products: Product[];
}

export function ProductsList({ products }: ProductsListProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete(id: number) {
    if (!confirm("Are you sure you want to delete this product?")) {
      return;
    }

    setIsDeleting(true);
    setDeletingId(id);

    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete product");
      }

      // Refresh the page to get updated list
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete product");
    } finally {
      setIsDeleting(false);
      setDeletingId(null);
    }
  }

  const handleEdit = (id: number) => {
    router.push(`/admin/products/${id}/edit`);
  };

  const handleAddProduct = () => {
    router.push("/admin/products/new");
  };

  return (
    <>
      {products.length === 0 ? (
        <div className="text-center py-12">
          <ShoppingCart className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No products yet</h3>
          <p className="text-muted-foreground mb-4">
            Start by adding your first product.
          </p>
          <Button onClick={handleAddProduct}>
            Add Product
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <thead>
            <tr>
              <th>Product Name</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const firstVariant = product.variants[0];
              const inStock = firstVariant?.isOutOfStock ? false : (firstVariant?.stockQuantity ?? 0) > 0;

              return (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>₹{firstVariant?.price?.toString() ?? product.price.toString()}</td>
                  <td>
                    {inStock ? (
                      <span className="text-green-600">In stock</span>
                    ) : (
                      <span className="text-red-600">Out of stock</span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(product.id)}
                      >
                        <Edit className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(product.id)}
                        disabled={isDeleting && deletingId === product.id}
                      >
                        {isDeleting && deletingId === product.id ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 mr-1" />
                        )}
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          </Table>
        </div>
      )}
    </>
  );
}