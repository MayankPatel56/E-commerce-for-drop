import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { generateSlug } from "@/lib/slug";
import { revalidateTag } from "next/cache";
import { z } from "zod";

// ─── Validation Schemas ───────────────────────────────────────────────────────

const bundleTierSchema = z.object({
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
  label: z.string().min(1, "Label is required"),
  price: z.number().min(0, "Price must be non-negative"),
  compareAtPrice: z.number().min(0).optional().nullable(),
  badge: z.string().max(40).optional().nullable(),
});

const variantSchema = z.object({
  id: z.number().int().optional(),
  sku: z.string().min(1, "SKU is required"),
  variantType: z.string().min(1, "Variant type is required"),
  variantValue: z.string().min(1, "Variant value is required"),
  colorHex: z.string().optional().nullable(),
  price: z.number().min(0, "Price must be non-negative").optional().nullable(),
  stockQuantity: z.number().int("Stock must be an integer"),
});

const updateProductSchema = z.object({
  name: z.string().min(1, "Name is required").max(255).optional(),
  slug: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  price: z.number().min(0, "Price must be non-negative").optional(),
  compareAtPrice: z.number().min(0).optional().nullable(),
  badgeText: z.string().max(40).optional().nullable(),
  soldLabel: z.string().max(80).optional().nullable(),
  tagline: z.string().max(255).optional().nullable(),
  highlightText: z.string().max(255).optional().nullable(),
  videoUrl: z.string().optional().nullable(),
  features: z.array(z.object({ icon: z.string(), label: z.string() })).optional(),
  bundleOffers: z.array(bundleTierSchema).optional(),
  primaryImage: z.string().optional().nullable(),
  galleryImages: z.array(z.string()).optional().nullable(),
  seoTitle: z.string().optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  isPublished: z.boolean().optional(),
  variants: z.array(variantSchema).optional(),
});

// ─── Slug Collision Handler ───────────────────────────────────────────────────

async function generateUniqueSlug(name: string, excludeId?: number, preferredSlug?: string | null): Promise<string> {
  const baseSource = preferredSlug?.trim() ? preferredSlug.trim() : name;
  const base = generateSlug(baseSource) || generateSlug(name) || "product";
  const existing = await db.product.findMany({
    where: { slug: { startsWith: base }, id: excludeId ? { not: excludeId } : undefined },
    select: { slug: true },
  });

  if (!existing.some((p) => p.slug === base)) {
    return base;
  }

  let counter = 2;
  while (existing.some((p) => p.slug === `${base}-${counter}`)) {
    counter++;
  }
  return `${base}-${counter}`;
}

// ─── GET: Single product ──────────────────────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const productId = parseInt(id, 10);
    if (isNaN(productId)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const product = await db.product.findUnique({
      where: { id: productId },
      include: {
        variants: true,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json(product);
  } catch (err) {
    console.error("GET /api/admin/products/[id] error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─── PUT: Update product ──────────────────────────────────────────────────────

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const productId = parseInt(id, 10);
    if (isNaN(productId)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const existing = await db.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Build update data
    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) {
      updateData.name = data.name;
    }
    if (data.slug !== undefined) {
      updateData.slug = await generateUniqueSlug(data.slug?.trim() || existing.name, productId, data.slug);
    }
    if (data.description !== undefined) updateData.description = data.description;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.compareAtPrice !== undefined) updateData.compareAtPrice = data.compareAtPrice;
    if (data.badgeText !== undefined) updateData.badgeText = data.badgeText;
    if (data.soldLabel !== undefined) updateData.soldLabel = data.soldLabel;
    if (data.tagline !== undefined) updateData.tagline = data.tagline;
    if (data.highlightText !== undefined) updateData.highlightText = data.highlightText;
    if (data.videoUrl !== undefined) updateData.videoUrl = data.videoUrl;
    if (data.features !== undefined) updateData.features = (data.features.length > 0 ? data.features : null) as any;
    if (data.bundleOffers !== undefined) updateData.bundleOffers = (data.bundleOffers.length > 0 ? data.bundleOffers : null) as any;
    if (data.primaryImage !== undefined) updateData.primaryImage = data.primaryImage;
    if (data.galleryImages !== undefined) {
      updateData.galleryImages =
        data.galleryImages && data.galleryImages.length > 0
          ? data.galleryImages
          : null;
    }
    if (data.seoTitle !== undefined) updateData.seoTitle = data.seoTitle;
    if (data.seoDescription !== undefined) updateData.seoDescription = data.seoDescription;
    if (data.isPublished !== undefined) updateData.isPublished = data.isPublished;

    // Update product
    const product = await db.product.update({
      where: { id: productId },
      data: updateData,
      include: {
        variants: true,
      },
    });

    // Handle variant changes: add / update / delete
    if (data.variants !== undefined) {
      const incomingIds = new Set(
        data.variants.filter((v) => v.id !== undefined).map((v) => v.id!)
      );
      const existingIds = new Set(existing.variants.map((v) => v.id));

      // Delete variants that are no longer in the incoming list
      const toDelete = [...existingIds].filter((id) => !incomingIds.has(id));
      if (toDelete.length > 0) {
        await db.productVariant.deleteMany({ where: { id: { in: toDelete } } });
      }

      // Update or create variants
      for (const v of data.variants) {
        const variantData = {
          sku: v.sku,
          variantType: v.variantType,
          variantValue: v.variantValue,
          colorHex: v.colorHex ?? null,
          price: v.price ?? null,
          stockQuantity: v.stockQuantity,
          // isOutOfStock set by DB trigger
        };

        if (v.id !== undefined && existingIds.has(v.id)) {
          await db.productVariant.update({
            where: { id: v.id },
            data: variantData,
          });
        } else {
          await db.productVariant.create({
            data: {
              ...variantData,
              productId,
            },
          });
        }
      }
    }

    // Return updated product with fresh data
    const updated = await db.product.findUnique({
      where: { id: productId },
      include: {
        variants: true,
      },
    });

    // ✅ Invalidate products cache after successful update
    revalidateTag("products", { expire: 0 });

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PUT /api/admin/products/[id] error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─── DELETE: Delete product ───────────────────────────────────────────────────

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const productId = parseInt(id, 10);
    if (isNaN(productId)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const existing = await db.product.findUnique({ where: { id: productId } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await db.product.update({
      where: { id: productId },
      data: {
        deletedAt: new Date(),
        isPublished: false,
      },
    });

    // ✅ Invalidate products cache after successful deletion
    revalidateTag("products", { expire: 0 });

    return NextResponse.json({ message: "Product deleted" });
  } catch (err) {
    console.error("DELETE /api/admin/products/[id] error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}