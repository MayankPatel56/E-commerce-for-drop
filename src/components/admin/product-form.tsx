"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Loader2,
  Upload,
  X,
  ImagePlus,
  AlertCircle,
  ChevronDown,
} from "lucide-react";

interface ProductFormProps {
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
    .replace(/^-+|-+$/g, "");
}

export function ProductForm({ productId, onSuccess, onCancel }: ProductFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  // Marketing fields
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [badgeText, setBadgeText] = useState("");
  const [soldLabel, setSoldLabel] = useState("");
  const [tagline, setTagline] = useState("");
  const [highlightText, setHighlightText] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [features, setFeatures] = useState<{ icon: string; label: string }[]>([]);
  const [bundleOffers, setBundleOffers] = useState<
    {
      quantity: number;
      label: string;
      price: number;
      compareAtPrice: number | null;
      badge: string | null;
    }[]
  >([]);

  // Images
  const [primaryImage, setPrimaryImage] = useState<string | null>(null);
  const [primaryFile, setPrimaryFile] = useState<File | null>(null);
  const [primaryPreview, setPrimaryPreview] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);

  // Slug auto-generate tracking
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Upload a single image
  const uploadImage = useCallback(async (file: File): Promise<{ galleryUrl: string; thumbnailUrl: string } | null> => {
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await fetch("/api/admin/upload/image", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }
      return await res.json();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
      return null;
    }
  }, []);

  // Fetch product data if editing
  useEffect(() => {
    if (!productId) return;

    const fetchProduct = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/admin/products/${productId}`);
        if (!res.ok) throw new Error("Failed to fetch product");
        const p = await res.json();

        setName(p.name || "");
        setSlug(p.slug || "");
        setDescription(p.description || "");
        setPrice(String(p.price || ""));
        setSeoTitle(p.seoTitle || "");
        setSeoDescription(p.seoDescription || "");
        setIsPublished(p.isPublished || false);
        setSlugManuallyEdited(Boolean(p.slug));
        setCompareAtPrice(p.compareAtPrice != null ? String(p.compareAtPrice) : "");
        setBadgeText(p.badgeText || "");
        setSoldLabel(p.soldLabel || "");
        setTagline(p.tagline || "");
        setHighlightText(p.highlightText || "");
        setVideoUrl(p.videoUrl || "");
        setFeatures(Array.isArray(p.features) ? p.features : []);
        setBundleOffers(Array.isArray(p.bundleOffers) ? p.bundleOffers : []);

        // Images
        if (p.primaryImage) {
          setPrimaryImage(p.primaryImage);
          setPrimaryPreview(p.primaryImage);
        }

        // Gallery images - API returns parsed array (native Json column)
        if (p.galleryImages && Array.isArray(p.galleryImages)) {
          setGalleryImages(p.galleryImages);
          setGalleryPreviews(p.galleryImages);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load product");
      } finally {
        setIsLoading(false);
      }
    };
    fetchProduct();
  }, [productId]);

  // Auto-generate slug from name
  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugManuallyEdited) {
      setSlug(generateSlug(value));
    }
  };

  const handleSlugChange = (value: string) => {
    setSlug(value);
    setSlugManuallyEdited(true);
  };

  // Primary image handling
  const handlePrimaryFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }

    setPrimaryFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPrimaryPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Gallery images handling
  const handleGalleryFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remaining = 10 - galleryPreviews.length;
    if (remaining <= 0) {
      toast.error("Maximum 10 gallery images allowed");
      return;
    }

    const validFiles = files
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, remaining);

    if (validFiles.length < files.length) {
      toast.error("Some files were skipped — only image files are allowed");
    }

    setGalleryFiles((prev) => [...prev, ...validFiles]);

    validFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setGalleryPreviews((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeGalleryImage = (index: number) => {
    setGalleryPreviews((prev) => prev.filter((_, i) => i !== index));
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
    setGalleryFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Validation
  const validate = (): string | null => {
    if (!name.trim()) return "Product name is required";
    if (name.trim().length < 2) return "Product name must be at least 2 characters";
    if (!price || isNaN(Number(price)) || Number(price) <= 0) return "Valid price is required";
    return null;
  };

  // Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);

    try {
      // Upload primary image if new file selected
      let finalPrimaryImage = primaryImage;
      if (primaryFile) {
        const result = await uploadImage(primaryFile);
        if (result) {
          finalPrimaryImage = result.galleryUrl;
        }
      }

      // Upload gallery images
      const finalGalleryImages = [...galleryImages];
      for (const file of galleryFiles) {
        const result = await uploadImage(file);
        if (result) {
          finalGalleryImages.push(result.galleryUrl);
        }
      }

      // Build payload
      const payload: Record<string, unknown> = {
        name: name.trim(),
        slug: slug.trim() || generateSlug(name),
        description: description.trim(),
        price: Number(price),
        compareAtPrice: compareAtPrice.trim() ? Number(compareAtPrice) : null,
        badgeText: badgeText.trim() || null,
        soldLabel: soldLabel.trim() || null,
        tagline: tagline.trim() || null,
        highlightText: highlightText.trim() || null,
        videoUrl: videoUrl.trim() || null,
        features,
        bundleOffers: bundleOffers.filter((b) => b.label.trim() && b.price > 0),
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        isPublished,
        primaryImage: finalPrimaryImage || null,
        galleryImages: finalGalleryImages,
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

  if (isLoading && productId) {
    return (
      <div className="space-y-6 p-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="md:col-span-2 space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Error */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Basic Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="product-name">Name *</Label>
          <Input
            id="product-name"
            placeholder="Product name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            disabled={isSubmitting}
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-slug">Slug *</Label>
          <Input
            id="product-slug"
            placeholder="product-slug"
            value={slug}
            onChange={(e) => handleSlugChange(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div className="md:col-span-2 space-y-2">
          <Label htmlFor="product-description">Description</Label>
          <Textarea
            id="product-description"
            placeholder="Product description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isSubmitting}
            rows={4}
          />
        </div>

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
            disabled={isSubmitting}
          />
        </div>
      </div>

      <Separator />

      {/* Marketing */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium">Marketing &amp; Display</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="product-compare-price">Original Price (₹) — for discount strikethrough</Label>
            <Input
              id="product-compare-price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Leave blank for no discount shown"
              value={compareAtPrice}
              onChange={(e) => setCompareAtPrice(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-badge">Badge Text</Label>
            <Input
              id="product-badge"
              placeholder="e.g., BEST SELLER, NEW"
              maxLength={40}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-sold-label">Social Proof Text</Label>
            <Input
              id="product-sold-label"
              placeholder="e.g., 500+ sold this month"
              maxLength={80}
              value={soldLabel}
              onChange={(e) => setSoldLabel(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-tagline">Tagline</Label>
            <Input
              id="product-tagline"
              placeholder="Short tagline under product name"
              maxLength={255}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-highlight-text">Highlight text</Label>
            <Input
              id="product-highlight-text"
              placeholder="e.g., Chhota aur lightweight"
              maxLength={255}
              value={highlightText}
              onChange={(e) => setHighlightText(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-video">Video URL (optional)</Label>
            <Input
              id="product-video"
              placeholder="https://..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </div>
      </div>

      <Separator />

      {/* SEO */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium">SEO</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="seo-title">SEO Title</Label>
            <Input
              id="seo-title"
              placeholder="SEO title (optional)"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="seo-description">SEO Description</Label>
            <Input
              id="seo-description"
              placeholder="SEO description (optional)"
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </div>
      </div>

      <Separator />

      {/* Primary Image */}
      <div className="space-y-3">
        <Label>Primary Image</Label>
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {primaryPreview ? (
            <div className="relative group">
              <div className="h-32 w-32 rounded-md overflow-hidden border bg-muted">
                <Image
                  src={primaryPreview}
                  alt="Primary preview"
                  width={128}
                  height={128}
                  className="h-full w-full object-cover"
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={() => {
                  setPrimaryPreview(null);
                  setPrimaryFile(null);
                  setPrimaryImage(null);
                }}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center h-32 w-32 rounded-md border-2 border-dashed border-muted-foreground/25 cursor-pointer hover:border-primary/50 hover:bg-muted/50 transition-colors">
              <Upload className="h-8 w-8 text-muted-foreground/50 mb-2" />
              <span className="text-xs text-muted-foreground">Upload</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePrimaryFileChange}
                disabled={isSubmitting}
              />
            </label>
          )}
          <p className="text-xs text-muted-foreground sm:self-center">
            Click to upload. JPG, PNG, or WebP recommended.
          </p>
        </div>
      </div>

      <Separator />

      {/* Gallery Images */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Gallery Images ({galleryPreviews.length}/10)</Label>
          <label className="cursor-pointer">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting || galleryPreviews.length >= 10}
              className="min-h-11"
              asChild
            >
              <span>
                <ImagePlus className="h-4 w-4 mr-2" />
                Add Images
              </span>
            </Button>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleGalleryFilesChange}
              disabled={isSubmitting || galleryPreviews.length >= 10}
            />
          </label>
        </div>
        {galleryPreviews.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {galleryPreviews.map((src, index) => (
              <div key={index} className="relative group">
                <div className="aspect-square rounded-md overflow-hidden border bg-muted">
                  <Image
                    src={src}
                    alt={`Gallery ${index + 1}`}
                    width={128}
                    height={128}
                    className="h-full w-full object-cover"
                  />
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => removeGalleryImage(index)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Published Toggle */}
      <div className="flex items-center gap-3">
        <Switch
          id="product-published"
          checked={isPublished}
          onCheckedChange={setIsPublished}
          disabled={isSubmitting}
        />
        <Label htmlFor="product-published" className="cursor-pointer">
          Publish immediately
        </Label>
      </div>

      <Separator />

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
          className="min-h-11"
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting} className="min-h-11">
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