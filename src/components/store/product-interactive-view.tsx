"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import { useCart } from "@/context/cart-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Star,
  ShoppingCart,
  ArrowLeft,
  Package,
  Check,
  Loader2,
  PenSquare,
  LogIn,
  X,
  Play,
  Truck,
  ShieldCheck,
  RotateCcw,
  Lock,
  Zap,
  Heart,
  Minus,
  Plus,
} from "lucide-react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import * as LucideIcons from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/product-types";
import { trackViewContent, trackAddToCart } from "@/lib/tracking";
import dynamic from "next/dynamic";

// Dynamic imports for lazy loading
const ProductReviews = dynamic(() => import("./product-reviews").then((mod) => ({ default: mod.default })), { ssr: false });
const ProductFaqs = dynamic(() => import("./product-faqs").then((mod) => ({ default: mod.default })), { ssr: false });

interface ProductInteractiveViewProps {
  product: Product;
  isAuthenticated?: boolean;
  onNavigate?: (view: string, data?: Record<string, unknown>) => void;
}

type SelectedVariant = {
  value: string;
  variantId: number;
  price: number | null;
  stockQuantity: number;
  isOutOfStock: boolean;
};

const EMPTY_SELECTED_VARIANTS: Record<string, SelectedVariant> = {};

const TRUST_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  RotateCcw,
  Truck,
  ShieldCheck,
  Lock,
};

function getFeatureIcon(name: string): React.ComponentType<{ className?: string }> {
  const Icon = (LucideIcons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name];
  return Icon || Zap;
}

interface TrustBadge {
  icon: string;
  title: string;
  subtitle: string;
}

const DEFAULT_TRUST_BADGES: TrustBadge[] = [
  { icon: "RotateCcw", title: "7 Days", subtitle: "Easy Returns" },
  { icon: "Truck", title: "Free", subtitle: "Shipping" },
  { icon: "ShieldCheck", title: "1 Year", subtitle: "Warranty" },
  { icon: "Lock", title: "Secure", subtitle: "Payment" },
];

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);
}

function getBundleTiers(product: Product, basePrice: number) {
  const offers = product.bundleOffers ?? [];
  const unitCompare = product.compareAtPrice ?? basePrice;
  // If no offer has quantity === 1, prepend a virtual tier with quantity 1
  const hasQtyOne = offers.some((o) => o.quantity === 1);
  const allTiers = !hasQtyOne
    ? [
        { quantity: 1, price: basePrice, label: "Buy 1", compareAtPrice: product.compareAtPrice ?? null, badge: null },
        ...offers,
      ]
    : offers;
  return allTiers.map((t) => ({
    quantity: t.quantity,
    price: t.price,
    label: t.label,
    compareAtPrice: t.compareAtPrice ?? t.quantity * unitCompare,
    badge: t.badge,
    isConfiguredBundle: offers.some((offer) => offer.quantity === t.quantity),
  }));
}

export function ProductInteractiveView({ product, isAuthenticated }: ProductInteractiveViewProps) {
  const router = useRouter();
  const [mainImage, setMainImage] = useState<string>(product.primaryImage || "");
  const [variantSelection, setVariantSelection] = useState<{
    productId: number;
    selected: Record<string, SelectedVariant>;
  }>({ productId: product.id, selected: EMPTY_SELECTED_VARIANTS });
  const selectedVariants = variantSelection.productId === product.id
    ? variantSelection.selected
    : EMPTY_SELECTED_VARIANTS;
  const [isAddingToCart, setIsAddingToCart] = useState<boolean>(false);
  const [showReviewForm, setShowReviewForm] = useState<boolean>(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [selectedBundleIndex, setSelectedBundleIndex] = useState<number>(0);
  const [isWishlisted, setIsWishlisted] = useState<boolean>(false);
  const [imageLoaded, setImageLoaded] = useState<boolean>(false);
  const [showVideo, setShowVideo] = useState<boolean>(false);

  const { addItem } = useCart();

  // ── Derived variant state (must be before hooks that reference them) ──
  const variantTypeKeys = useMemo(
    () => Object.keys(product.variantTypes),
    [product]
  );
  const allVariantTypesSelected =
    product.variants.length === 1 ||
    (variantTypeKeys.length > 0 &&
      variantTypeKeys.every((key) => selectedVariants[key] !== undefined));

  const selectedOptionIds = useMemo(
    () => Object.values(selectedVariants).map((v) => v.variantId),
    [selectedVariants]
  );

  const currentVariant = useMemo(() => {
    if (product.variants.length === 1) return product.variants[0];
    if (!allVariantTypesSelected) return null;
    const matched = product.variants.find((v) =>
      selectedOptionIds.includes(v.id)
    );
    return matched || null;
  }, [product, allVariantTypesSelected, selectedOptionIds]);

  const isCurrentVariantOutOfStock = currentVariant?.isOutOfStock ?? false;
  const isVariantDisabled = !allVariantTypesSelected || isCurrentVariantOutOfStock;
  const noVariantsAvailable = product.variants.length === 0;

  // Track ViewContent on mount
  useEffect(() => {
    const eventId = `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    trackViewContent({
      content_ids: [String(product.id)],
      content_type: "product",
      content_name: product.name,
      content_category: "product",
      value: product.price,
      currency: "INR",
      event_id: eventId,
    });
  }, [product]);

  // Helper to track AddToCart
  const trackAddToCartEvent = useCallback((value: number, numItems: number) => {
    const eventId = `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    trackAddToCart({
      content_ids: [String(currentVariant?.id || product.id)],
      content_type: "product",
      content_name: product.name,
      content_category: "product",
      value,
      currency: "INR",
      num_items: numItems,
      event_id: eventId,
    });
  }, [product, currentVariant]);

  const handleVariantSelect = useCallback(
    (type: string, option: { value: string; variantId: number; colorHex: string | null; price: number | null; stockQuantity: number; isOutOfStock: boolean }) => {
      if (option.isOutOfStock) return;
      setVariantSelection((prev) => {
        const selected = prev.productId === product.id
          ? prev.selected
          : EMPTY_SELECTED_VARIANTS;
        return {
          productId: product.id,
          selected: {
            ...selected,
            [type]: {
              value: option.value,
              variantId: option.variantId,
              price: option.price,
              stockQuantity: option.stockQuantity,
              isOutOfStock: option.isOutOfStock,
            },
          },
        };
      });
    },
    [product.id]
  );

  const displayPrice = currentVariant?.price ?? product.price;
  const basePrice = displayPrice;
  const tiers = getBundleTiers(product, basePrice);
  const selectedTier = tiers[selectedBundleIndex];
  const requestedQuantity = selectedTier?.isConfiguredBundle
    ? selectedTier.quantity
    : quantity;
  const maxStock = currentVariant?.stockQuantity ?? 0;
  const bundleExceedsStock = requestedQuantity > maxStock;
  const isSelectedQuantityValid =
    Number.isSafeInteger(requestedQuantity) &&
    requestedQuantity > 0 &&
    requestedQuantity <= maxStock;
  const selectedPayableMinor = selectedTier?.isConfiguredBundle
    ? Math.round((selectedTier.price * 100) + Number.EPSILON)
    : Math.round((basePrice * 100) + Number.EPSILON) * quantity;
  const canPurchase =
    !noVariantsAvailable &&
    !isVariantDisabled &&
    !isCurrentVariantOutOfStock &&
    isSelectedQuantityValid &&
    !bundleExceedsStock;

  const handleAddToCart = useCallback(async () => {
    if (!currentVariant || !canPurchase) return;

    setIsAddingToCart(true);

    const variantParts = variantTypeKeys
      .map((key) => ({
        key,
        value: selectedVariants[key]?.value ?? product.variantTypes[key]?.[0]?.value,
      }))
      .filter((variant): variant is { key: string; value: string } => Boolean(variant.value))
      .map(
        ({ key, value }) =>
          `${key.charAt(0).toUpperCase() + key.slice(1)}: ${value}`
      );
    const variantDescription = variantParts.join(", ");

    const selectedBundle = tiers[selectedBundleIndex];
    const isConfiguredBundle = selectedBundle?.isConfiguredBundle ?? false;

    try {
      if (selectedBundle && isConfiguredBundle) {
        const bundleQty = selectedBundle.quantity;
        const bundleTotalPrice = selectedPayableMinor / 100;
        const perItemBundlePrice = bundleTotalPrice / bundleQty;
        const calculatedOriginalPrice = basePrice;
        const calculatedTotalOriginalMinor =
          Math.round((calculatedOriginalPrice * 100) + Number.EPSILON) * bundleQty;
        const bundleTotalMinor = selectedPayableMinor;
        const calculatedDiscount = (calculatedTotalOriginalMinor - bundleTotalMinor) / 100;

        addItem({
          variantId: currentVariant.id,
          productId: product.id,
          productName: product.name,
          variantDescription,
          price: perItemBundlePrice,
          quantity: bundleQty,
          imageUrl: product.primaryImage || "",
          stockAvailable: currentVariant.stockQuantity,
          originalPrice: calculatedOriginalPrice,
          payableMinor: bundleTotalMinor,
          bundleLabel: selectedBundle.label,
          bundleDiscount: calculatedDiscount,
          bundleQuantity: bundleQty,
        });
        trackAddToCartEvent(bundleTotalPrice, bundleQty);
      } else {
        addItem({
          variantId: currentVariant.id,
          productId: product.id,
          productName: product.name,
          variantDescription,
          price: basePrice,
          quantity: quantity,
          imageUrl: product.primaryImage || "",
          stockAvailable: currentVariant.stockQuantity,
          originalPrice: basePrice,
          payableMinor: selectedPayableMinor,
          bundleLabel: null,
          bundleDiscount: 0,
          bundleQuantity: null,
        });
        trackAddToCartEvent(basePrice * quantity, quantity);
      }
    } catch {
      return;
    } finally {
      setTimeout(() => setIsAddingToCart(false), 400);
    }
  }, [product, currentVariant, selectedVariants, variantTypeKeys, canPurchase, addItem, quantity, selectedBundleIndex, tiers, basePrice, selectedPayableMinor, trackAddToCartEvent]);

  const handleBuyNow = useCallback(async () => {
    if (!canPurchase) return;
    await handleAddToCart();
    router.push("/checkout");
  }, [canPurchase, handleAddToCart, router]);

  const allImages: string[] = [product.primaryImage, ...product.galleryImages].filter(Boolean) as string[];

  const discountPercent = product.compareAtPrice
    ? Math.round(((product.compareAtPrice - displayPrice) / product.compareAtPrice) * 100)
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mx-auto w-full max-w-6xl px-3 sm:px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] sm:pt-6 sm:pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:pb-6"
    >
      <Link
        href="/shop"
        className="group mb-4 sm:mb-6 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground transition-all min-h-10 sm:min-h-11"
      >
        <ArrowLeft className="size-3.5 sm:size-4 group-hover:-translate-x-1 transition-transform" />
        Back to Shop
      </Link>

      <div className="grid gap-4 sm:gap-6 md:gap-8 lg:grid-cols-2 lg:gap-10">
        {/* Left Column: Image Gallery */}
        <div className="space-y-3 sm:space-y-4">
          <motion.div
            className="relative aspect-square w-full overflow-hidden rounded-xl sm:rounded-2xl border bg-muted/30"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            {mainImage ? (
              <>
                <Image
                  src={mainImage}
                  alt={product.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className={`object-cover transition-opacity duration-500 ${
                    imageLoaded ? "opacity-100" : "opacity-0"
                  }`}
                  priority
                  loading="eager"
                  onLoad={() => setImageLoaded(true)}
                />
                {!imageLoaded && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-6 w-6 sm:h-8 sm:w-8 animate-spin text-muted-foreground" />
                  </div>
                )}
              </>
            ) : (
              <div className="flex size-full items-center justify-center">
                <Package className="size-12 sm:size-16 text-muted-foreground" />
              </div>
            )}

            {product.badgeText && (
              <Badge className="absolute top-2 sm:top-4 left-2 sm:left-4 bg-primary text-primary-foreground rounded-full px-3 sm:px-4 py-1 sm:py-1.5 text-[10px] sm:text-sm font-semibold shadow-lg">
                {product.badgeText}
              </Badge>
            )}

            {discountPercent > 0 && (
              <Badge className="absolute top-2 sm:top-4 right-2 sm:right-4 bg-red-500 text-white rounded-full px-3 sm:px-4 py-1 sm:py-1.5 text-[10px] sm:text-sm font-semibold shadow-lg">
                {discountPercent}% OFF
              </Badge>
            )}

            {product.videoUrl && (
              <button
                type="button"
                onClick={() => setShowVideo(true)}
                className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors group"
              >
                <div className="rounded-full bg-white/90 p-3 sm:p-4 shadow-lg group-hover:scale-110 transition-transform">
                  <Play className="size-6 sm:size-8 text-primary fill-primary" />
                </div>
              </button>
            )}
          </motion.div>

          {showVideo && product.videoUrl && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
              onClick={() => setShowVideo(false)}
            >
              <div className="relative w-full max-w-3xl aspect-video" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setShowVideo(false)}
                  className="absolute -top-10 sm:-top-12 right-0 text-white hover:text-gray-300 transition-colors min-h-10 min-w-10 sm:min-h-11 sm:min-w-11"
                >
                  <X className="size-6 sm:size-8" />
                </button>
                <iframe
                  src={product.videoUrl}
                  className="w-full h-full rounded-xl sm:rounded-2xl"
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                />
              </div>
            </div>
          )}

          {allImages.length > 1 && (
            <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-1">
              {allImages.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setMainImage(img);
                    setImageLoaded(false);
                  }}
                  className={`relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-lg sm:rounded-xl border-2 transition-all min-h-10 min-w-10 sm:min-h-11 sm:min-w-11 ${
                    mainImage === img
                      ? "border-primary ring-2 ring-primary/30 shadow-md"
                      : "border-transparent hover:border-primary/30"
                  }`}
                >
                  <Image
                    src={img}
                    alt={`${product.name} image ${idx + 1}`}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Product Info */}
        <motion.div
          className="space-y-4 sm:space-y-5"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <Breadcrumb>
            <BreadcrumbList className="flex-wrap">
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/" className="text-xs sm:text-sm hover:text-primary transition-colors">
                    Home
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="text-xs sm:text-sm" />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/shop" className="text-xs sm:text-sm hover:text-primary transition-colors">
                    Shop
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="text-xs sm:text-sm" />
              <BreadcrumbItem>
                <BreadcrumbPage className="line-clamp-1 text-xs sm:text-sm">{product.name}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <h1 className="text-xl sm:text-2xl font-bold leading-tight md:text-3xl lg:text-4xl">
            {product.name}
          </h1>

          {(product.tagline || product.soldLabel) && (
          <p className="text-sm sm:text-base font-medium leading-snug text-green-600 wrap-break-word">
              {product.tagline || product.soldLabel}
            </p>
          )}

          
          <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-primary">
              {formatPrice(displayPrice)}
            </span>
            {product.compareAtPrice && (
              <span className="text-base sm:text-lg text-muted-foreground line-through">
                {formatPrice(product.compareAtPrice)}
              </span>
            )}
            {discountPercent > 0 && (
              <Badge variant="destructive" className="rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
                Save {discountPercent}%
              </Badge>
            )}
          </div>

          {product.highlightText && (
            <div className="flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
             <Zap className="mt-0.5 size-4 shrink-0 text-primary" />
              <p className="min-w-0 flex-1 text-sm leading-snug text-foreground/80 wrap-break-word">
                {product.highlightText}
                {product.reviewCount > 0 && (
               <span className="ml-1.5 whitespace-nowrap text-xs text-muted-foreground">
                 ({product.reviewCount} {product.reviewCount === 1 ? "Review" : "Reviews"})
                </span>
               )}
              </p>
            </div>
          )}

          {product.description && (
             <p className="whitespace-pre-line wrap-break-word text-sm sm:text-base leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          )}

          {product.features && product.features.length > 0 && (
            <div className="space-y-1.5 pt-2">
              {product.features.map((feature, idx) => {
                const IconComponent = getFeatureIcon(feature.icon);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    {IconComponent ? (
                      <IconComponent className="size-4 text-primary shrink-0" />
                    ) : (
                      <span className="text-lg">{feature.icon}</span>
                    )}
                    <span className="text-sm text-muted-foreground">{feature.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          <Separator />

          {variantTypeKeys.map((type) => {
            const options = product.variantTypes[type];
            if (!options || options.length === 0) return null;

            // Hide Size variant selector if there's only one option
            if (options.length === 1 && type.toLowerCase() === "size") return null;

            const selected = selectedVariants[type];
            const selectedValue = selected?.value ?? (
              product.variants.length === 1
                ? options.find((option) => option.variantId === currentVariant?.id)?.value
                : undefined
            );
            const isColorType = type.toLowerCase() === "color";

            return (
              <div key={type} className="space-y-2 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-sm font-medium">
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </label>
                  {selectedValue && (
                    <span className="text-xs sm:text-sm text-muted-foreground">
                      Selected: {selectedValue}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {options.map((option) => {
                    const isSelected =
                      selected?.variantId === option.variantId ||
                      (product.variants.length === 1 && currentVariant?.id === option.variantId);
                    const isOOS = option.isOutOfStock;
                    const colorHex = product.variants.find(v => v.id === option.variantId)?.colorHex;

                    return (
                      <button
                        key={option.variantId}
                        type="button"
                        disabled={isOOS}
                        onClick={() => handleVariantSelect(type, option)}
                        className={`relative min-h-10 sm:min-h-12 rounded-lg sm:rounded-xl border-2 px-3 sm:px-5 py-2 text-xs sm:text-sm font-medium transition-all ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                            : isOOS
                              ? "cursor-not-allowed border-border/30 opacity-40"
                              : "border-border hover:border-primary/50 hover:bg-accent/50"
                        }`}
                      >
                        {isColorType && colorHex ? (
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <span
                              className="size-4 sm:size-5 rounded-full border shadow-inner shrink-0"
                              style={{ backgroundColor: colorHex }}
                            />
                            <span className="truncate max-w-15 sm:max-w-none">{option.value}</span>
                          </div>
                        ) : (
                          <span className="truncate max-w-20 sm:max-w-none">{option.value}</span>
                        )}
                        {isOOS && (
                          <span className="ml-1 text-[10px] sm:text-xs">(OOS)</span>
                        )}
                        {isSelected && (
                          <Check className="ml-1 inline size-3 sm:size-4" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {product.bundleOffers && product.bundleOffers.length > 0 && (
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="h-px flex-1 bg-border" />
                <h3 className="text-xs sm:text-sm font-bold tracking-wide uppercase">Bundle &amp; Save</h3>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="space-y-3">
                {tiers.map((tier, idx) => {
                  const isSelected = selectedBundleIndex === idx;
                  const isHighestBundle = idx === tiers.length - 1;
                  const qty = tier.quantity;
                  const titleSave = basePrice * qty - tier.price;
                  const subSave = tier.compareAtPrice - tier.price;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedBundleIndex(idx)}
                      className={`relative w-full flex flex-wrap items-center justify-between gap-2 rounded-lg sm:rounded-xl border-2 px-3 sm:px-4 py-2.5 sm:py-3 text-left transition-all ${
                        isSelected
                          ? "border-foreground bg-muted/50"
                          : "border-border hover:border-foreground/30"
                      }`}
                    >
                      {isHighestBundle && tiers.length > 1 && (
                        <span className="absolute -top-2 right-2 sm:right-4 bg-foreground text-background text-[9px] sm:text-[11px] font-semibold px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full">
                          {tier.badge || "Limited Time Deal"}
                        </span>
                      )}
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <span
                          className={`flex size-4 sm:size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            isSelected ? "border-foreground" : "border-muted-foreground/40"
                          }`}
                        >
                          {isSelected && <span className="size-2 sm:size-2.5 rounded-full bg-foreground" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm">
                            Buy {qty}{titleSave > 0 && ` & Save ${formatPrice(titleSave)}`}
                          </p>
                          {subSave > 0 && (
                            <p className="text-[10px] sm:text-xs text-muted-foreground">
                              Save {formatPrice(subSave)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-sm">{formatPrice(tier.price)}</p>
                        {tier.compareAtPrice > tier.price && (
                          <p className="text-[10px] sm:text-xs text-muted-foreground line-through">
                            {formatPrice(tier.compareAtPrice)}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(!product.bundleOffers || product.bundleOffers.length === 0) && !noVariantsAvailable && !isCurrentVariantOutOfStock && allVariantTypesSelected && (
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <label className="text-sm font-medium">Quantity</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg sm:rounded-xl border flex items-center justify-center hover:bg-muted transition-colors min-h-9 min-w-9 sm:min-h-10 sm:min-w-10"
                  disabled={quantity <= 1}
                >
                  <Minus className="size-3.5 sm:size-4" />
                </button>
                <span className="w-10 sm:w-12 text-center font-medium text-base sm:text-lg">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity(Math.min(maxStock, quantity + 1))}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg sm:rounded-xl border flex items-center justify-center hover:bg-muted transition-colors min-h-9 min-w-9 sm:min-h-10 sm:min-w-10"
                  disabled={quantity >= maxStock}
                >
                  <Plus className="size-3.5 sm:size-4" />
                </button>
              </div>
              <span className="text-xs sm:text-sm text-muted-foreground">
                {maxStock} available
              </span>
            </div>
          )}

          {allVariantTypesSelected && !isCurrentVariantOutOfStock && maxStock > 0 && maxStock <= 20 && (
            <div className="rounded-lg sm:rounded-xl bg-orange-50 border border-orange-200 px-3 sm:px-4 py-2.5 sm:py-3 space-y-1.5 sm:space-y-2">
              <p className="text-xs sm:text-sm font-medium text-orange-700">
                🔥 HURRY! Only {maxStock} {maxStock === 1 ? "item" : "items"} left in stock
              </p>
              <div className="h-1.5 sm:h-2 w-full rounded-full bg-orange-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-linear-to-r from-orange-400 to-red-500 transition-all"
                  style={{ width: `${Math.max(15, 100 - (maxStock / 20) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {product.bundleOffers && product.bundleOffers.length > 0 && quantity > maxStock && allVariantTypesSelected && (
            <p className="text-xs sm:text-sm text-destructive">
              Only {maxStock} {maxStock === 1 ? "unit" : "units"} in stock — this bundle ({quantity} units) is currently unavailable.
            </p>
          )}

          <div className="hidden pt-1 space-y-2.5 sm:pt-2 sm:space-y-3 md:block">
            {noVariantsAvailable ? (
              <Button
                disabled
                className="w-full min-h-12 sm:min-h-13 text-sm sm:text-base font-semibold rounded-xl sm:rounded-2xl"
              >
                <ShoppingCart className="size-4 sm:size-5 mr-2" />
                No variants available
              </Button>
            ) : isCurrentVariantOutOfStock && allVariantTypesSelected ? (
              <Button
                disabled
                className="w-full min-h-12 sm:min-h-13 text-sm sm:text-base font-semibold rounded-xl sm:rounded-2xl"
              >
                <ShoppingCart className="size-4 sm:size-5 mr-2" />
                Out of Stock
              </Button>
            ) : (
              <>
                <div className="flex gap-2 sm:gap-3">
                  <Button
                    disabled={isVariantDisabled || isAddingToCart || bundleExceedsStock}
                    onClick={handleAddToCart}
                    className="flex-1 min-h-12 sm:min-h-13 text-sm sm:text-base font-semibold rounded-xl sm:rounded-2xl shadow-lg shadow-primary/20 hover:shadow-xl transition-shadow"
                  >
                    {isAddingToCart ? (
                      <Loader2 className="size-4 sm:size-5 animate-spin mr-2" />
                    ) : (
                      <ShoppingCart className="size-4 sm:size-5 mr-2" />
                    )}
                    {isAddingToCart
                      ? "Adding..."
                      : !allVariantTypesSelected
                        ? "Select Options"
                        : "Add to Cart"}
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    className="min-h-12 min-w-12 sm:min-h-13 sm:min-w-13 rounded-xl sm:rounded-2xl border-2"
                    onClick={() => setIsWishlisted(!isWishlisted)}
                  >
                    <Heart className={`size-4 sm:size-5 transition-all ${isWishlisted ? "fill-red-500 text-red-500" : ""}`} />
                  </Button>
                </div>

                <Button
                  disabled={!canPurchase || isAddingToCart}
                  onClick={handleBuyNow}
                  variant="outline"
                  className="w-full min-h-12 sm:min-h-13 text-sm sm:text-base font-semibold rounded-xl sm:rounded-2xl border-2 hover:bg-primary hover:text-primary-foreground transition-all"
                >
                  Buy Now
                </Button>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2.5 pt-1 sm:pt-2">
            {DEFAULT_TRUST_BADGES.map((badge, idx) => {
              const IconComponent = TRUST_ICONS[badge.icon] || ShieldCheck;
              return (
                <div key={idx} className="flex flex-col items-center text-center p-2 sm:p-3 rounded-lg sm:rounded-xl bg-muted/30">
                  <IconComponent className="size-4 sm:size-5 text-primary mb-0.5 sm:mb-1" />
                  <span className="text-[10px] sm:text-sm font-semibold leading-tight">{badge.title}</span>
                  <span className="text-[8px] sm:text-xs text-muted-foreground leading-tight">{badge.subtitle}</span>
                </div>
              );
            })}
          </div>

        </motion.div>
      </div>

      <Separator className="my-8 sm:my-10" />

      <motion.section
        className="space-y-4 sm:space-y-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
          <div>
          </div>
        </div>

        <ProductReviews
              productId={product.id}
              reviews={product.reviews}
              reviewCount={product.reviewCount}
              averageRating={product.averageRating}
              isAuthenticated={isAuthenticated}
            />
            <ProductFaqs />
      </motion.section>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur supports-[backdrop-filter]:bg-background/85 md:hidden"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)" }}
        role="region"
        aria-label="Product purchase actions"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-3 pt-2.5">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              {selectedTier?.isConfiguredBundle
                ? selectedTier.label
                : `${requestedQuantity} ${requestedQuantity === 1 ? "item" : "items"}`}
            </span>
            <span className="shrink-0 text-base font-bold tabular-nums text-foreground" aria-live="polite">
              {formatPrice(selectedPayableMinor / 100)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              disabled={!canPurchase || isAddingToCart}
              onClick={handleAddToCart}
              className="min-h-11 min-w-0 rounded-xl px-2 text-xs font-semibold sm:px-3 sm:text-sm"
              aria-label={isAddingToCart ? "Adding selected product to cart" : "Add selected product to cart"}
            >
              {isAddingToCart ? (
                <Loader2 className="mr-1.5 size-4 shrink-0 animate-spin" />
              ) : (
                <ShoppingCart className="mr-1.5 size-4 shrink-0" />
              )}
              <span className="truncate">
                {isAddingToCart
                  ? "Adding..."
                  : noVariantsAvailable
                    ? "Unavailable"
                    : isCurrentVariantOutOfStock && allVariantTypesSelected
                      ? "Out of Stock"
                      : !allVariantTypesSelected
                        ? "Select Options"
                        : bundleExceedsStock
                          ? "Unavailable"
                          : "Add to Cart"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!canPurchase || isAddingToCart}
              onClick={handleBuyNow}
              className="min-h-11 min-w-0 rounded-xl border-2 px-2 text-xs font-semibold sm:px-3 sm:text-sm"
              aria-label="Buy selected product now"
            >
              <span className="truncate">
                {!allVariantTypesSelected && !noVariantsAvailable
                  ? "Select Options"
                  : isCurrentVariantOutOfStock && allVariantTypesSelected
                    ? "Out of Stock"
                    : bundleExceedsStock
                      ? "Unavailable"
                      : "Buy Now"}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}