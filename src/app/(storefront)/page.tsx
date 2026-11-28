import { Metadata } from "next";
import { Suspense } from "react";
import StorefrontHomepage from "@/components/store/storefront-homepage";
import { ProductDetailSkeleton } from "@/components/store/product-detail";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.indicoreoriginals.me";

// Force dynamic rendering so build doesn't require DB connection
export const dynamic = "force-dynamic";

interface JsonValue {
  [key: string]: JsonValue | string | number | boolean | null | JsonValue[];
}

interface HomepageContent {
  id: number;
  updatedAt: Date;
  heroBanner: JsonValue;
  featuredProductIds: JsonValue;
  categoriesSection: JsonValue;
  whyChooseUs: JsonValue;
  customerReviews: JsonValue;
  footer: JsonValue;
}

export async function generateMetadata(): Promise<Metadata> {
  let homepageContent: any = null;
  try {
    const db = await import("@/lib/db");
    homepageContent = await db.db.homepageContent.findUnique({
      where: { id: 1 },
    });
  } catch {
    // DB not available at build time — use fallback
  }

  const heroBanner = homepageContent?.heroBanner as JsonValue | undefined;
  const title = (heroBanner?.text as string ?? "Curated Unique Products") + " — Indicore Originals";
  const description =
    "Shop curated unique products from Indicore Originals. Modern, mobile-first e-commerce with COD payment and free delivery across India.";

  const ogImageUrl = heroBanner?.image_url as string | undefined;
  const ogImage = ogImageUrl
    ? ogImageUrl.startsWith("http")
      ? ogImageUrl
      : `${SITE_URL}${ogImageUrl}`
    : `${SITE_URL}/logo.png`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: SITE_URL,
      siteName: "Indicore Originals",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

// ── Server: fetch minimal homepage data for the component ──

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
  contact_text: string;
  social_links: Record<string, string>;
  copyright_text: string;
}

interface SimpleHomepageData {
  heroBanner: SimpleHeroBanner;
  featuredProducts: SimpleFeaturedProduct[];
  whyChooseUs: SimpleWhyChooseUs[];
  footer: SimpleFooter;
}

async function fetchSimpleHomepageData(): Promise<SimpleHomepageData> {
  // Default fallback data
  const fallbackData: SimpleHomepageData = {
    heroBanner: {
      image_url: "",
      text: "Curated Unique Products",
      cta_text: "Shop Now",
      cta_link: "/shop",
    },
    featuredProducts: [],
    whyChooseUs: [],
    footer: {
      contact_text: "Get in touch",
      social_links: {},
      copyright_text: "",
    },
  };

  try {
    const db = await import("@/lib/db");

    // Fetch singleton homepage content
    const homepageContent = await db.db.homepageContent.findUnique({
      where: { id: 1 },
    });

    if (!homepageContent) {
      return fallbackData;
    }

    // Extract JSON data from homepageContent
    const heroBanner = homepageContent.heroBanner as JsonValue | undefined;
    const featuredProductIds = homepageContent.featuredProductIds as JsonValue | undefined;
    const whyChooseUs = homepageContent.whyChooseUs as JsonValue | undefined;
    const footer = homepageContent.footer as JsonValue | undefined;

    // featuredProductIds is stored as an array of numeric IDs (e.g. [1, 3, 5]),
    // NOT full product objects. Fetch the real products so each item carries its
    // genuine database `id` — otherwise `p.id` is undefined and collapses to 0,
    // which React keys off of (duplicate key `0`).
    const ids = Array.isArray(featuredProductIds)
      ? featuredProductIds
          .map((id) => Number(id))
          .filter((n): n is number => Number.isFinite(n))
      : [];

    const featuredProducts: SimpleFeaturedProduct[] = ids.length
      ? await db.db.product
          .findMany({
            where: { id: { in: ids }, isPublished: true },
            include: {
              variants: {
                select: {
                  id: true,
                  variantType: true,
                  variantValue: true,
                  price: true,
                  stockQuantity: true,
                  isOutOfStock: true,
                },
              },
            },
          })
          .then((products) => {
            const byId = new Map(products.map((p) => [p.id, p]));
            // Preserve the order the admin saved them in (findMany does not
            // guarantee `IN` order), and drop IDs that no longer exist.
            return ids
              .map((id) => byId.get(id))
              .filter((p): p is NonNullable<typeof p> => p != null)
              .map((p) => ({
                id: p.id,
                name: p.name,
                slug: p.slug,
                price: p.price,
                primaryImage: p.primaryImage,
                compareAtPrice: p.compareAtPrice ?? null,
                badgeText: p.badgeText ?? null,
                variants: p.variants.map((v) => ({
                  id: v.id,
                  variantType: v.variantType,
                  variantValue: v.variantValue,
                  price: v.price,
                  stockQuantity: v.stockQuantity,
                  isOutOfStock: v.isOutOfStock,
                })),
              }));
          })
      : [];

    return {
      heroBanner: {
        image_url: (heroBanner?.image_url as string) ?? "",
        text: (heroBanner?.text as string) ?? "Curated Unique Products",
        cta_text: (heroBanner?.cta_text as string) ?? "Shop Now",
        cta_link: (heroBanner?.cta_link as string) ?? "/shop",
      },
      featuredProducts,
      whyChooseUs: ((whyChooseUs as unknown as JsonValue[]) ?? []).map((f: JsonValue) => ({
        icon: (f.icon as string) ?? "ShieldCheck",
        title: (f.title as string) ?? "",
        description: (f.description as string) ?? "",
      })),
      footer: {
        contact_text: (footer?.contact_text as string) ?? "Get in touch",
        social_links: (footer?.social_links as Record<string, string>) ?? {},
        copyright_text: (footer?.copyright_text as string) ?? "",
      },
    };
  } catch {
    // DB not available at build time — return fallback
    return fallbackData;
  }
}

export default async function HomePage() {
  const data = await fetchSimpleHomepageData();
  if (process.env.NEXT_PUBLIC_DEBUG_HOMEPAGE === "1") {
    // eslint-disable-next-line no-console
    console.log("[homepage] featuredProducts:", JSON.stringify(data.featuredProducts));
  }

  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <StorefrontHomepage data={data} />
    </Suspense>
  );
}