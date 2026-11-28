"use client";

import { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Star,
  ArrowRight,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Headphones,
  Package,
  Heart,
  Zap,
  Lock,
  BadgeCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { useStoreNavigate } from "@/hooks/useStoreNavigate";
import { useCart } from "@/context/cart-context";
import { getQuickAddState, toCartItem, type QuickAddState } from "@/lib/quick-add";

// ── Types ──────────────────────────────────────────────────────────────────
interface SimpleHeroBanner {
  image_url: string;
  text: string;
  cta_text: string;
  cta_link: string;
}

import { SimpleVariant } from "@/lib/simple-shop-data";

interface SimpleFeaturedProduct {
  id: number;
  name: string;
  slug: string;
  price: number;
  primaryImage: string | null;
  compareAtPrice: number | null;
  badgeText: string | null;
  variants: SimpleVariant[];
}

interface SimpleWhyChooseUs {
  icon: string;
  title: string;
  description: string;
}

interface SimpleFooter {
  contact_text?: string;
  social_links?: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
    youtube?: string;
  };
  copyright_text?: string;
}

interface StorefrontHomepageProps {
  data: {
    heroBanner: SimpleHeroBanner;
    featuredProducts: SimpleFeaturedProduct[];
    whyChooseUs: SimpleWhyChooseUs[];
    footer?: SimpleFooter;
  };
}

// ── Icon mapping ───────────────────────────────────────────────────────────
const iconMap: Record<string, LucideIcon> = {
  truck: ShieldCheck,
  "shield-check": ShieldCheck,
  "refresh-cw": RefreshCw,
  headphones: Headphones,
  package: Package,
  star: Star,
  heart: Heart,
  zap: Zap,
  lock: Lock,
  "badge-check": BadgeCheck,
};

// ── Product Card ───────────────────────────────────────────────────────────
function ProductCard({
  product,
  navigate,
  index,
}: {
  product: SimpleFeaturedProduct;
  navigate: (view: string, data?: Record<string, unknown>) => void;
  index: number;
}) {
  const { addItem } = useCart();
  const discountPercent = product.compareAtPrice
    ? Math.round(
        ((product.compareAtPrice - product.price) / product.compareAtPrice) *
          100,
      )
    : 0;

  const state = getQuickAddState(product);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (state.kind !== "single") return;
    const payload = toCartItem(product, state);
    addItem(payload);
    toast.success("Added to cart");
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (state.kind !== "single") return;
    const payload = toCartItem(product, state);
    addItem(payload);
    navigate("checkout");
  };

  const handleAddToCartChoose = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    navigate("product", { slug: product.slug });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      whileHover={{ y: -4 }}
    >
      <Card
        className="w-64 shrink-0 cursor-pointer snap-start rounded-2xl transition-all duration-300 hover:shadow-xl hover:border-orange-200 sm:w-auto group"
        onClick={() => navigate("product", { slug: product.slug })}
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-t-2xl bg-neutral-100">
          {product.primaryImage ? (
            <>
              <Image
                src={product.primaryImage}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 256px, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition-transform duration-500 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all duration-300" />
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <Package className="size-10 text-neutral-300" />
            </div>
          )}

          {product.badgeText && (
            <Badge className="absolute top-3 left-3 bg-linear-to-r from-orange-500 to-orange-400 text-white border-0 shadow-lg">
              {product.badgeText}
            </Badge>
          )}

          {discountPercent > 0 && (
            <Badge className="absolute top-3 right-3 bg-red-500 text-white border-0 shadow-lg">
              {discountPercent}% OFF
            </Badge>
          )}
        </div>
        <CardContent className="p-4 flex flex-col gap-3">
          <div>
            <h3 className="truncate text-sm font-semibold group-hover:text-orange-500 transition-colors">
              {product.name}
            </h3>
            <div className="mt-1 flex items-center gap-2">
              <p className="text-sm font-bold text-primary">
                ₹{product.price.toLocaleString("en-IN")}
              </p>
              {product.compareAtPrice && (
                <p className="text-xs text-muted-foreground line-through">
                  ₹{product.compareAtPrice.toLocaleString("en-IN")}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 mt-auto pt-2">
            {state.kind === "single" && (
              <>
                <Button
                  variant="outline"
                  className="flex-1 text-xs h-9 rounded-lg border-neutral-200 hover:bg-neutral-50"
                  onClick={handleAddToCart}
                >
                  Add to Cart
                </Button>
                <Button
                  className="flex-1 text-xs h-9 rounded-lg bg-orange-500 hover:bg-orange-600 text-white"
                  onClick={handleBuyNow}
                >
                  Buy Now
                </Button>
              </>
            )}
            {state.kind === "choose" && (
              <Button
                variant="outline"
                className="flex-1 text-xs h-9 rounded-lg border-neutral-200 hover:bg-neutral-50"
                onClick={handleAddToCartChoose}
              >
                Select Options
              </Button>
            )}
            {state.kind === "soldout" && (
              <>
                <Button
                  variant="outline"
                  disabled
                  className="flex-1 text-xs h-9 rounded-lg border-neutral-200"
                >
                  Out of Stock
                </Button>
                <Button
                  disabled
                  className="flex-1 text-xs h-9 rounded-lg bg-neutral-300 text-neutral-500"
                >
                  Out of Stock
                </Button>
              </>
            )}
            {state.kind === "unavailable" && (
              <>
                <Button
                  variant="outline"
                  disabled
                  className="flex-1 text-xs h-9 rounded-lg border-neutral-200"
                >
                  Unavailable
                </Button>
                <Button
                  disabled
                  className="flex-1 text-xs h-9 rounded-lg bg-neutral-300 text-neutral-500"
                >
                  Unavailable
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────
export default function StorefrontHomepage({ data }: StorefrontHomepageProps) {
  const navigate = useStoreNavigate();
  const [heroImageError, setHeroImageError] = useState(false);

  const { heroBanner, featuredProducts, whyChooseUs } = data;

  const storeName = "Indicore Originals";

  return (
    <div className="min-h-screen bg-white">
      {/* ── Section 1: Hero Banner ─────────────────────────────────────── */}
      <section className="relative isolate overflow-hidden bg-black">
        {heroBanner.image_url && !heroImageError && (
          <Image
            src={heroBanner.image_url}
            alt={heroBanner.text || storeName}
            fill
            priority
            sizes="100vw"
            className="object-cover object-right"
            onError={() => setHeroImageError(true)}
          />
        )}

        <div className="absolute inset-0 bg-linear-to-r from-black via-black/85 to-black/30" />

        <div className="relative mx-auto flex min-h-115 max-w-7xl items-center px-4 py-16 sm:px-6 md:min-h-130 lg:min-h-150 lg:px-8">
          <div className="max-w-xl text-left">
            <div className="inline-flex items-center gap-2 rounded-full bg-orange-500/20 px-4 py-1.5 text-sm font-medium text-orange-400 backdrop-blur-sm mb-4">
              <Sparkles className="h-4 w-4" />
              New Collection
            </div>

            <h1 className="text-2xl font-bold leading-tight text-white xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl">
              {heroBanner.text ? (
                heroBanner.text
              ) : (
                <>
                  Original Products.
                  <br />
                  Curated for{" "}
                  <span className="bg-linear-to-r from-orange-400 to-orange-300 bg-clip-text text-transparent">
                    Modern Living.
                  </span>
                </>
              )}
            </h1>
            <p className="mt-3 xs:mt-4 max-w-md text-sm xs:text-base sm:text-lg text-white/60">
              Unique, high-quality products selected for people who value
              originality.
            </p>
            <div className="mt-6 xs:mt-8 flex flex-col gap-2.5 xs:gap-3 sm:flex-row">
              {heroBanner.cta_text && (
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Button
                    asChild
                    size="lg"
                    className="min-h-12 xs:min-h-14 gap-2 bg-linear-to-r from-orange-500 to-orange-400 px-6 xs:px-8 text-sm xs:text-base font-semibold text-black shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all rounded-lg xs:rounded-xl"
                  >
                    <a href={heroBanner.cta_link || "/shop"}>
                      {heroBanner.cta_text}
                      <ArrowRight className="size-4" />
                    </a>
                  </Button>
                </motion.div>
              )}
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="min-h-12 border-white/30 bg-transparent px-8 text-base font-semibold text-white hover:bg-white/10 hover:border-white/50 transition-all"
                >
                  <a href="/shop">Explore Products</a>
                </Button>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: Featured Products ───────────────────────────────── */}
      <section className="py-12 md:py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-center justify-between md:mb-10">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="h-0.75 w-6 bg-linear-to-r from-orange-500 to-orange-400 rounded-full" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                  Best Sellers
                </span>
              </div>
              <h2 className="text-2xl font-bold md:text-3xl">
                Featured Products
              </h2>
            </div>

            <Button
              asChild
              variant="ghost"
              className="hidden gap-1 text-sm sm:inline-flex group hover:text-orange-500"
            >
              <a href="/shop" className="flex items-center gap-1">
                Shop All
                <ChevronRight className="size-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </Button>
          </div>

          {featuredProducts && featuredProducts.length > 0 ? (
            <>
              <div className="flex gap-4 overflow-x-auto pb-4 sm:hidden snap-x snap-mandatory scrollbar-hide">
                {featuredProducts.map((product, index) => (
                  <ProductCard
                    key={`featured-product-${index}-${product.id || "no-id"}`}
                    product={product}
                    navigate={navigate}
                    index={index}
                  />
                ))}
              </div>

              <div className="hidden grid-cols-2 gap-4 sm:grid md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                {featuredProducts.map((product, index) => (
                  <ProductCard
                    key={`featured-product-${index}-${product.id || "no-id"}`}
                    product={product}
                    navigate={navigate}
                    index={index}
                  />
                ))}
              </div>

              <div className="mt-6 text-center sm:hidden">
                <Button asChild variant="outline" className="gap-1">
                  <a href="/shop">
                    Shop All <ArrowRight className="size-4" />
                  </a>
                </Button>
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-muted-foreground">
              No featured products available at the moment. Check back soon!
            </p>
          )}
        </div>
      </section>

      {/* ── Section 3: Why Choose Us ───────────────────────────────────── */}
      {whyChooseUs && whyChooseUs.length > 0 && (
        <section className="bg-white py-12 md:py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 text-center md:mb-10">
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="h-0.75 w-6 bg-linear-to-r from-orange-500 to-orange-400 rounded-full" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                  Why Us
                </span>
              </div>
              <h2 className="text-2xl font-bold text-neutral-900 md:text-3xl">
                Why Choose Us
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {whyChooseUs.map((item, index) => {
                const Icon = iconMap[item.icon] ?? Package;
                return (
                  <motion.div key={index} whileHover={{ y: -4 }}>
                    <Card className="h-full rounded-2xl border-neutral-200 bg-white transition-all duration-300 hover:shadow-xl hover:border-orange-200">
                      <CardContent className="flex h-full flex-col items-start gap-3 p-5 md:p-6">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                          <Icon className="size-6" />
                        </div>
                        <h3 className="font-semibold text-neutral-900">
                          {item.title}
                        </h3>
                        <p className="text-sm text-neutral-600">
                          {item.description}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}