"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, AlertCircle, Upload, X, Image as ImageIcon, Trash2, Plus } from "lucide-react";

interface Product {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compareAtPrice: number | null;
  badgeText: string | null;
  primaryImage: string | null;
  galleryImages: string[] | null;
  isPublished: boolean;
  variants: Array<{
    id: number;
    sku: string;
    variantType: string;
    variantValue: string;
    price: number | null;
    stockQuantity: number;
    product: { name: string };
  }>;
}

interface ProductFormSimpleProps {
  productId?: number;
  onSuccess: () => void;
  onCancel: () => void;
}

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
}

export function ProductFormSimple({ productId, onSuccess, onCancel }: ProductFormSimpleProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialData, setInitialData] = useState<Product | null>(null);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [badge, setBadge] = useState("");
  const [tagline, setTagline] = useState("");
  const [highlightText, setHighlightText] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [publish, setPublish] = useState(true);
  const [stockQuantity, setStockQuantity] = useState<string>("0");

  // Colors (variants) - optional, managed via color picker UI
  const [colors, setColors] = useState<Array<{ name: string; hex: string }>>([]);

  // Bundle Offers
  const [bundles, setBundles] = useState<Array<{ quantity: string; price: string; label?: string; compareAtPrice?: string; badge?: string }>>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch product data if editing
  useEffect(() => {
    if (!productId) return;

    const fetchProduct = async () => {
      try {
        const res = await fetch(`/api/admin/products/${productId}`);
        if (!res.ok) throw new Error("Failed to fetch product");
        const p = await res.json();

        console.log("DEBUG: API response variants:", p.variants);

        // Load existing colors on Edit
        const variants = p.variants || [];
        const colorVariants = variants.filter((v: any) => v.variantType === "color");
        setColors(colorVariants.map((v: any) => ({
          name: v.variantValue,
          hex: v.colorHex || "#cccccc"
        })));

        // Load stock quantity from first variant
        const stockFromVariant = variants.length > 0 ? variants[0].stockQuantity : 0;

        setInitialData(p);
        setName(p.name || "");
        setSlug(p.slug || "");
        setSlugManuallyEdited(false);
        setDescription(p.description || "");
        setPrice(String(p.price || ""));
        setStockQuantity(String(stockFromVariant));
        setUploadedImages(p.galleryImages || p.primaryImage ? [p.primaryImage, ...(p.galleryImages || [])] : []);
        setBadge(p.badgeText || "");
        setTagline(p.tagline || "");
        setHighlightText(p.highlightText || "");
        setPublish(p.isPublished !== false);

        // Load bundle offers if any
        if (p.bundleOffers && Array.isArray(p.bundleOffers) && p.bundleOffers.length > 0) {
          setBundles(p.bundleOffers.map((b: any) => ({
            quantity: String(b.quantity || "2"),
            price: String(b.price || ""),
            label: b.label || `Buy ${Number(b.quantity || 2)}`,
            compareAtPrice: b.compareAtPrice ? String(b.compareAtPrice) : "",
            badge: b.badge || "",
          })));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load product");
      }
    };
    fetchProduct();
  }, [productId]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!productId && !slugManuallyEdited) {
      setSlug(generateSlug(value));
    }
  };

  // Validation
  const validate = (): string | null => {
    if (!name.trim()) return "Product name is required";
    if (name.trim().length < 2) return "Product name must be at least 2 characters";
    if (!price || isNaN(Number(price)) || Number(price) <= 0) return "Valid price is required";
    if (compareAtPrice && isNaN(Number(compareAtPrice))) return "Compare at price must be a valid number";
    if (compareAtPrice && Number(compareAtPrice) <= Number(price)) return "Compare at price must be greater than selling price";
    return null;
  };

  // Handle file upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append("files", file);
    });

    try {
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }

      const data = await res.json();
      const newImages = data.images.map((img: any) => img.fullUrl);
      setUploadedImages((prev) => [...prev, ...newImages]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Remove an uploaded image
  const removeImage = (index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index));
  };

  // Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUploadError(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    if (uploadedImages.length === 0) {
      setError("At least one image is required");
      return;
    }

    setIsSubmitting(true);

    try {
      // Set primary image to first image, rest to gallery
      const primaryImage = uploadedImages[0] || null;
      const galleryImages = uploadedImages.slice(1);

      // Build variants - if colors are provided, create color variants; otherwise create a default variant
      const stockQty = Number(stockQuantity) || 0;
      let variantsData;
      if (colors.length > 0) {
        // Create color variants (apply same stock to all colors for simplicity)
        variantsData = colors.map((c, idx) => ({
          sku: `${generateSlug(name).toUpperCase()}-${c.name.toUpperCase().substring(0, 3)}-${idx + 1}`,
          variantType: "color",
          variantValue: c.name,
          colorHex: c.hex || null,
          price: Number(price) || null,
          stockQuantity: stockQty,
        }));
      } else {
        // No colors - create a single default variant
        const sku = `${generateSlug(name).toUpperCase()}-DEF`;
        variantsData = [{
          sku,
          variantType: "size",
          variantValue: "Standard",
          colorHex: null,
          price: Number(price) || null,
          stockQuantity: stockQty,
        }];
      }

      // Build bundle offers array (only include if has valid entries)
      const bundleOffersData = bundles
        .filter((b) => b.quantity && b.price)
        .map((b) => ({
          quantity: Number(b.quantity),
          price: Number(b.price),
          label: b.label || `Buy ${Number(b.quantity)}`,
          compareAtPrice: null,
          badge: null,
        }));

      // Build payload
      const payload = {
        name: name.trim(),
        slug: slug.trim() || generateSlug(name),
        description: description.trim() || null,
        price: Number(price),
        compareAtPrice: compareAtPrice ? Number(compareAtPrice) : null,
        badgeText: badge.trim() || null,
        tagline: tagline.trim() || null,
        highlightText: highlightText.trim() || null,
        soldLabel: null,
        videoUrl: null,
        features: [],
        bundleOffers: bundleOffersData, // Always send array (empty if no bundles)
        seoTitle: null,
        seoDescription: null,
        isPublished: publish,
        primaryImage,
        galleryImages,
        variants: variantsData,
      };

      const url = productId
        ? `/api/admin/products/${productId}`
        : "/api/admin/products";
      const method = productId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || `Failed to ${productId ? "update" : "create"} product`);
      }

      toast.success(data.message || `Product ${productId ? "updated" : "created"} successfully`);
      onSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Error */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {uploadError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{uploadError}</AlertDescription>
        </Alert>
      )}

      {/* Name */}
      <div className="space-y-2">
        <Label htmlFor="product-name">Name *</Label>
        <Input
          id="product-name"
          placeholder="Product name"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          disabled={isSubmitting || isUploading}
          autoFocus
        />
      </div>

      {/* Slug */}
      <div className="space-y-2">
        <Label htmlFor="product-slug">Slug *</Label>
        <Input
          id="product-slug"
          placeholder="product-slug"
          value={slug}
          onChange={(e) => {
            setSlugManuallyEdited(true);
            setSlug(e.target.value);
          }}
          disabled={isSubmitting || isUploading}
        />
        <p className="text-xs text-muted-foreground">
          URL will be: /shop/{slug || "loading..."}
        </p>
      </div>

      {/* Description */}
      <div className="space-y-2">
        <Label htmlFor="product-description">Description</Label>
        <Textarea
          id="product-description"
          placeholder="Product description..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isSubmitting || isUploading}
          rows={4}
        />
      </div>

      {/* Price */}
      <div className="space-y-2">
        <Label htmlFor="product-price">Price (₹) *</Label>
        <Input
          id="product-price"
          type="number"
          min="0"
          step="0.01"
          placeholder="0.00"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Compare At Price */}
      <div className="space-y-2">
        <Label htmlFor="product-compare-at-price">Compare At Price / MRP (₹)</Label>
        <Input
          id="product-compare-at-price"
          type="number"
          min="0"
          step="0.01"
          placeholder="Original/MRP price"
          value={compareAtPrice}
          onChange={(e) => setCompareAtPrice(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Stock Quantity */}
      <div className="space-y-2">
        <Label htmlFor="product-stock">Stock Quantity</Label>
        <Input
          id="product-stock"
          type="number"
          min="0"
          placeholder="0"
          value={stockQuantity}
          onChange={(e) => setStockQuantity(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Image Upload */}
      <div className="space-y-2">
        <Label htmlFor="product-images">Product Images *</Label>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSubmitting || isUploading}
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload Images
          </Button>
          <Input
            id="product-images"
            type="file"
            accept="image/*"
            multiple
            ref={fileInputRef}
            onChange={handleFileChange}
            disabled={isSubmitting || isUploading}
            className="hidden"
          />
        </div>

        {isUploading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Uploading images...
          </div>
        )}

        {/* Image Previews */}
        <div className="grid grid-cols-3 gap-2 mt-2">
          {uploadedImages.map((img, index) => (
            <div key={index} className="relative aspect-square rounded-md overflow-hidden border">
              <img
                src={img}
                alt={`Product image ${index + 1}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeImage(index)}
                disabled={isSubmitting || isUploading}
                className="absolute top-1 right-1 p-1 bg-background rounded-full shadow-md hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          {uploadedImages.length === 0 && !isUploading && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="aspect-square rounded-md border-2 border-dashed border-muted flex flex-col items-center justify-center p-2 cursor-pointer hover:bg-muted/50"
            >
              <ImageIcon className="h-6 w-6 text-muted-foreground mb-1" />
              <span className="text-xs text-muted-foreground">
                Click to upload
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Badge */}
      <div className="space-y-2">
        <Label htmlFor="product-badge">Badge Text</Label>
        <Input
          id="product-badge"
          placeholder="e.g., BEST SELLER, NEW"
          maxLength={40}
          value={badge}
          onChange={(e) => setBadge(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Tagline */}
      <div className="space-y-2">
        <Label htmlFor="product-tagline">Tagline</Label>
        <Input
          id="product-tagline"
          placeholder="Short tagline under product name"
          maxLength={255}
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Highlight Text */}
      <div className="space-y-2">
        <Label htmlFor="product-highlight-text">Highlight text</Label>
        <Input
          id="product-highlight-text"
          placeholder="e.g., Chhota aur lightweight"
          maxLength={255}
          value={highlightText}
          onChange={(e) => setHighlightText(e.target.value)}
          disabled={isSubmitting || isUploading}
        />
      </div>

      {/* Colors Section - Optional */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Product Colors (Optional)</Label>
          <button
            type="button"
            onClick={() => setColors((prev) => [...prev, { name: "", hex: "#cccccc" }])}
            disabled={isSubmitting || isUploading}
            className="flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Plus className="h-3 w-3" />
            Add Color
          </button>
        </div>
        {colors.map((color, idx) => {
          const handleDeleteColor = (indexToDelete: number) => {
            setColors((prev) => prev.filter((_, i) => i !== indexToDelete));
          };
          return (
            <div key={`color-${idx}`} className="flex items-center gap-2">
              <Input
                type="text"
                placeholder={`Color ${idx + 1} name (e.g., Red)`}
                value={color.name}
                onChange={(e) => {
                  setColors((prev) => {
                    const updated = [...prev];
                    updated[idx].name = e.target.value;
                    return updated;
                  });
                }}
                disabled={isSubmitting || isUploading}
              />
              <Input
                type="color"
                value={color.hex}
                onChange={(e) => {
                  setColors((prev) => {
                    const updated = [...prev];
                    updated[idx].hex = e.target.value;
                    return updated;
                  });
                }}
                disabled={isSubmitting || isUploading}
                className="w-10 h-6 p-1 border rounded"
              />
              <button
                type="button"
                onClick={() => handleDeleteColor(idx)}
                disabled={isSubmitting || isUploading}
                className="p-1 text-muted-foreground hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
        {colors.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Leave empty for single-variant product
          </p>
        )}
      </div>

      {/* Bundle Offers */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Bundle Offers (Optional)</Label>
          <button
            type="button"
            onClick={() => setBundles((prev) => [...prev, { quantity: "2", price: "" }])}
            disabled={isSubmitting || isUploading}
            className="flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Plus className="h-3 w-3" />
            Add Bundle
          </button>
        </div>
        {bundles.map((bundle, idx) => {
          const handleDeleteBundle = (indexToDelete: number) => {
            setBundles((prev) => prev.filter((_, i) => i !== indexToDelete));
          };
          return (
            <div key={`bundle-${idx}`} className="flex items-center gap-2">
              <Input
                type="number"
                placeholder="Quantity (e.g., 2)"
                value={bundle.quantity}
                onChange={(e) => {
                  setBundles((prev) => {
                    const updated = [...prev];
                    updated[idx].quantity = e.target.value;
                    return updated;
                  });
                }}
                disabled={isSubmitting || isUploading}
                className="w-20"
              />
              <span className="text-muted-foreground">for</span>
              <Input
                type="number"
                placeholder="Price (e.g., 1699)"
                value={bundle.price}
                onChange={(e) => {
                  setBundles((prev) => {
                    const updated = [...prev];
                    updated[idx].price = e.target.value;
                    return updated;
                  });
                }}
                disabled={isSubmitting || isUploading}
                className="w-24"
              />
              <span className="text-muted-foreground">₹ each</span>
              {bundles.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleDeleteBundle(idx)}
                  disabled={isSubmitting || isUploading}
                  className="p-1 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
        {bundles.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Optional - Add bundles to offer savings on bulk purchases
          </p>
        )}
      </div>

      {/* Publish */}
      <div className="flex items-center space-x-2">
        <input
          type="checkbox"
          id="product-publish"
          checked={publish}
          onChange={(e) => setPublish(e.target.checked)}
          disabled={isSubmitting || isUploading}
        />
        <Label htmlFor="product-publish" className="cursor-pointer">
          Publish immediately
        </Label>
      </div>

      {/* Actions */}
      <div className="flex gap-3 justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting || isUploading}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || isUploading || uploadedImages.length === 0}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              {productId ? "Updating..." : "Creating..."}
            </>
          ) : productId ? (
            "Update Product"
          ) : (
            "Create Product"
          )}
        </Button>
      </div>
    </form>
  );
}