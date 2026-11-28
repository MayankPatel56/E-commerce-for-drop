"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  SlidersHorizontal,
  X,
  Package,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import Image from "next/image";
import { StarRating, SkeletonGrid, FilterSidebarContent, ProductListingSkeleton } from "./product-listing-helpers";
import { useCart } from "@/context/cart-context";

// --- Interfaces ---

interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number | null; // Discount ke liye
  badgeText?: string | null;      // New/Sale badge ke liye
  primaryImage: string | null;
  inStock: boolean;
  reviewCount: number;
  averageRating: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ProductListingProps {
  initialData?: {
    products: Product[];
    pagination: Pagination;
  };
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
}

// --- Sort option labels ---
const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "name_asc", label: "Name: A-Z" },
] as const;

export { ProductListingSkeleton } from "./product-listing-helpers";

export function ProductListing({
  initialData,
  onNavigate,
}: ProductListingProps) {
  // Filter state
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(initialData?.pagination.page ?? 1);
  const limit = 20;

  // Data state
  const [products, setProducts] = useState<Product[]>(
    initialData?.products ?? []
  );
  const [pagination, setPagination] = useState<Pagination>(
    initialData?.pagination ?? {
      page: 1,
      limit,
      total: 0,
      totalPages: 0,
    }
  );
  const [isLoading, setIsLoading] = useState(!initialData);
  const [isFiltersLoading, setIsFiltersLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mountedRef = useRef(false);

  // Debounced search
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch products
  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (inStockOnly) params.set("inStock", "true");
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", String(limit));

      const res = await fetch(`/api/products?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch products");

      const data = await res.json();
      setProducts(data.products || []);
      setPagination(
        data.pagination || { page: 1, limit, total: 0, totalPages: 0 }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  }, [search, inStockOnly, minPrice, maxPrice, sort, page]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const clearAllFilters = () => {
    setSearch("");
    setSearchInput("");
    setMinPrice("");
    setMaxPrice("");
    setInStockOnly(false);
    setSort("newest");
    setPage(1);
  };

  const hasActiveFilters =
    search !== "" ||
    minPrice !== "" ||
    maxPrice !== "" ||
    inStockOnly;

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const getVisiblePageNumbers = (): number[] => {
    const { page: current, totalPages: total } = pagination;
    if (total <= 5) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: number[] = [];
    let start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    if (end - start < 4) {
      start = Math.max(1, end - 4);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  const showingFrom = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const showingTo = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
      {/* --- Desktop Sidebar --- */}
      <aside className="hidden lg:block w-64 shrink-0">
        <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto custom-scrollbar rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <SlidersHorizontal className="h-4 w-4" />
            <h2 className="font-semibold text-sm">Filters</h2>
            {hasActiveFilters && (
              <Badge variant="secondary" className="ml-auto text-xs">
                Active
              </Badge>
            )}
          </div>
          <FilterSidebarContent
            searchInput={searchInput}
            onSearchInputChange={setSearchInput}
            isFiltersLoading={isFiltersLoading}
            minPrice={minPrice}
            onMinPriceChange={(val) => { setMinPrice(val); setPage(1); }}
            maxPrice={maxPrice}
            onMaxPriceChange={(val) => { setMaxPrice(val); setPage(1); }}
            inStockOnly={inStockOnly}
            onInStockOnlyChange={(checked) => { setInStockOnly(checked); setPage(1); }}
            sort={sort}
            onSortChange={(val) => { setSort(val); setPage(1); }}
            hasActiveFilters={hasActiveFilters}
            onClearAllFilters={clearAllFilters}
            sortOptions={SORT_OPTIONS}
          />
        </div>
      </aside>

      {/* --- Mobile Filter Button + Sheet --- */}
      <div className="lg:hidden">
        <div className="flex items-center gap-2 mb-4">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="min-h-[44px] min-w-[44px] bg-background">
                <Filter className="h-4 w-4" />
                <span className="ml-2">Filters</span>
                {hasActiveFilters && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Active
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85%] sm:w-[320px] overflow-y-auto p-5">
              <SheetHeader className="text-left mb-4">
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>
                  Narrow down products by applying filters
                </SheetDescription>
              </SheetHeader>
              <FilterSidebarContent
                searchInput={searchInput}
                onSearchInputChange={setSearchInput}
                isFiltersLoading={isFiltersLoading}
                minPrice={minPrice}
                onMinPriceChange={(val) => { setMinPrice(val); setPage(1); }}
                maxPrice={maxPrice}
                onMaxPriceChange={(val) => { setMaxPrice(val); setPage(1); }}
                inStockOnly={inStockOnly}
                onInStockOnlyChange={(checked) => { setInStockOnly(checked); setPage(1); }}
                sort={sort}
                onSortChange={(val) => { setSort(val); setPage(1); }}
                hasActiveFilters={hasActiveFilters}
                onClearAllFilters={clearAllFilters}
                sortOptions={SORT_OPTIONS}
              />
            </SheetContent>
          </Sheet>
          <Select value={sort} onValueChange={(val) => { setSort(val); setPage(1); }}>
            <SelectTrigger className="min-h-[44px] flex-1 bg-background">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* --- Main Content Area --- */}
      <main className="flex-1 min-w-0">
        {/* Desktop sort */}
        <div className="hidden lg:flex items-center justify-between mb-6">
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? "Loading products..."
              : pagination.total > 0
                ? `Showing ${showingFrom}–${showingTo} of ${pagination.total} products`
                : "No products found"}
          </p>
        </div>

        {/* Mobile result count */}
        <p className="text-sm text-muted-foreground mb-3 lg:hidden">
          {isLoading ? "Loading products..." : pagination.total > 0 ? `${pagination.total} product${pagination.total !== 1 ? "s" : ""}` : "No products found"}
        </p>

        {/* Active filters chips */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {/* ... (same filter chips code) ... */}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-6 text-center">
            <p className="text-sm text-destructive mb-3">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchProducts}>
              Try Again
            </Button>
          </div>
        )}

        {isLoading && !error && <SkeletonGrid />}

        {!isLoading && !error && products.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="rounded-full bg-muted p-6 mb-4">
              <Package className="h-10 w-10 text-muted-foreground/40" />
            </div>
            <h3 className="text-lg font-medium">No products found</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm px-4">
              {hasActiveFilters ? "Try adjusting your filters or search terms to find what you're looking for." : "There are no products available at the moment."}
            </p>
            {hasActiveFilters && (
              <Button className="mt-6" onClick={clearAllFilters}>
                <X className="h-4 w-4 mr-2" /> Clear Filters
              </Button>
            )}
          </div>
        )}

        {/* ✅ PREMIUM PRODUCT GRID */}
        {!isLoading && !error && products.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6">
              {products.map((product) => {
                // Discount calculation
                const discountPercent = product.compareAtPrice
                  ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
                  : 0;

                const { addItem } = useCart();

                // Use productId as fallback variantId since we only have product-level data
                const defaultVariantId = product.id;

                const handleAddToCart = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  e.preventDefault();
                  addItem({
                    variantId: defaultVariantId,
                    productId: product.id,
                    productName: product.name,
                    variantDescription: "Default",
                    price: product.price,
                    quantity: 1,
                    imageUrl: product.primaryImage || "",
                    stockAvailable: product.inStock ? 99 : 0,
                  });
                  toast.success("Added to cart");
                };

                const handleBuyNow = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  e.preventDefault();
                  addItem({
                    variantId: defaultVariantId,
                    productId: product.id,
                    productName: product.name,
                    variantDescription: "Default",
                    price: product.price,
                    quantity: 1,
                    imageUrl: product.primaryImage || "",
                    stockAvailable: product.inStock ? 99 : 0,
                  });
                  onNavigate("checkout");
                };

                return (
                  <Card
                    key={product.id}
                    className="group cursor-pointer flex flex-col h-full overflow-hidden rounded-xl border-neutral-200 bg-white transition-all duration-300 hover:shadow-lg hover:border-orange-200 active:scale-[0.98]"
                    onClick={() => onNavigate("product", { slug: product.slug })}
                  >
                    <CardContent className="p-0 flex flex-col h-full">
                      {/* Image Container */}
                      <div className="relative aspect-square w-full shrink-0 bg-neutral-100 overflow-hidden">
                        {product.primaryImage ? (
                          <Image
                            src={product.primaryImage}
                            alt={product.name}
                            fill
                            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package className="h-10 w-10 text-neutral-300" />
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
                          <div className="mt-2 flex items-center gap-1">
                            <StarRating rating={product.averageRating} count={product.reviewCount} />
                          </div>
                        </div>

                        {/* Buttons Row */}
                        <div className="flex items-center gap-2 mt-auto pt-2">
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
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-10 border-t pt-6">
                <p className="text-xs sm:text-sm text-muted-foreground order-2 sm:order-1">
                  Showing {showingFrom}&ndash;{showingTo} of{" "}
                  {pagination.total.toLocaleString("en-IN")} products
                </p>
                <div className="flex items-center gap-1 order-1 sm:order-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(pagination.page - 1)}
                    disabled={pagination.page <= 1}
                    className="min-h-[40px] min-w-[40px]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  {getVisiblePageNumbers().map((pageNum) => (
                    <Button
                      key={pageNum}
                      variant={pageNum === pagination.page ? "default" : "outline"}
                      size="sm"
                      onClick={() => handlePageChange(pageNum)}
                      className="min-h-[40px] min-w-[40px] text-sm"
                    >
                      {pageNum}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(pagination.page + 1)}
                    disabled={pagination.page >= pagination.totalPages}
                    className="min-h-[40px] min-w-[40px]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: var(--border); border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: var(--muted-foreground); }
      `}</style>
    </div>
  );
}