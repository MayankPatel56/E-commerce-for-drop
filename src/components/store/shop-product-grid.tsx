"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Package } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useStoreNavigate } from "@/hooks/useStoreNavigate";

interface SimpleProduct {
  id: number;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number | null;
  badgeText?: string | null;
  primaryImage: string | null;
}

interface Product extends SimpleProduct {
  inStock: boolean;
  reviewCount: number;
  averageRating: number;
}

interface ShopProductGridProps {
  products: SimpleProduct[];
}

export function ShopProductGrid({ products }: ShopProductGridProps) {
  const { addItem } = useCart();
  const navigate = useStoreNavigate();

  if (!products.length) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="rounded-full bg-muted p-6 mb-4">
          <Package className="h-10 w-10 text-muted-foreground/40" />
        </div>
        <h3 className="text-lg font-medium">No products found</h3>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm px-4">
          There are no products available at the moment.
        </p>
      </div>
    );
  }

  const handleAddToCart = (e: React.MouseEvent, product: SimpleProduct) => {
    e.stopPropagation();
    e.preventDefault();
    addItem({
      variantId: product.id,
      productId: product.id,
      productName: product.name,
      variantDescription: "Default",
      price: product.price,
      quantity: 1,
      imageUrl: product.primaryImage || "",
      stockAvailable: 99,
    });
    toast.success("Added to cart");
  };

  const handleBuyNow = (e: React.MouseEvent, product: SimpleProduct) => {
    e.stopPropagation();
    e.preventDefault();
    addItem({
      variantId: product.id,
      productId: product.id,
      productName: product.name,
      variantDescription: "Default",
      price: product.price,
      quantity: 1,
      imageUrl: product.primaryImage || "",
      stockAvailable: 99,
    });
    navigate("product", { slug: product.slug });
  };

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6">
      {products.map((product) => {
        const discountPercent = product.compareAtPrice
          ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
          : 0;

        return (
          <Card
            key={product.id}
            className="group cursor-pointer flex flex-col h-full overflow-hidden rounded-xl border-neutral-200 bg-white transition-all duration-300 hover:shadow-lg hover:border-orange-200 active:scale-[0.98]"
            onClick={() => navigate("product", { slug: product.slug })}
          >
            <CardContent className="p-0 flex flex-col h-full">
              {/* Image Container */}
              <div className="relative aspect-square w-full shrink-0 bg-neutral-100 overflow-hidden">
                {product.primaryImage ? (
                  <img
                    src={product.primaryImage}
                    alt={product.name}
                    className="object-cover transition-transform duration-500 group-hover:scale-110 w-full h-full"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <span className="text-muted-foreground text-xs">No image</span>
                  </div>
                )}

                {/* Badges */}
                <div className="absolute top-2 left-2 flex flex-col gap-1.5">
                  {product.badgeText && (
                    <Badge className="bg-orange-500 hover:bg-orange-600 text-white border-0 shadow-sm text-[10px] px-2 py-0.5">
                      {product.badgeText}
                    </Badge>
                  )}
                  {discountPercent > 0 && (
                    <Badge className="bg-red-500 hover:bg-red-600 text-white border-0 shadow-sm text-[10px] px-2 py-0.5">
                      {discountPercent}% OFF
                    </Badge>
                  )}
                </div>
              </div>

              {/* Product Details */}
              <div className="p-4 flex flex-col flex-1 gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 line-clamp-2 leading-snug group-hover:text-orange-600 transition-colors">
                    {product.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <p className="text-base font-bold text-neutral-900">
                      ₹{product.price.toLocaleString("en-IN")}
                    </p>
                    {product.compareAtPrice && (
                      <p className="text-xs text-muted-foreground line-through">
                        ₹{product.compareAtPrice.toLocaleString("en-IN")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Buttons Row */}
                <div className="flex items-center gap-2 mt-auto pt-2">
                  <Button
                    variant="outline"
                    className="flex-1 text-xs h-9 rounded-lg border-neutral-200 hover:bg-neutral-50"
                    onClick={(e) => handleAddToCart(e, product)}
                  >
                    Add to Cart
                  </Button>
                  <Button
                    className="flex-1 text-xs h-9 rounded-lg bg-orange-500 hover:bg-orange-600 text-white"
                    onClick={(e) => handleBuyNow(e, product)}
                  >
                    Buy Now
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}