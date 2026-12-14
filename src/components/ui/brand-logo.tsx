"use client";

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface BrandLogoProps {
  className?: string;
  variant?: "header" | "mobile-header" | "footer" | "drawer" | "admin" | "auth" | "compact";
  priority?: boolean;
  asLink?: boolean;
  href?: string;
  onClick?: () => void;
  width?: number;
  height?: number;
  alt?: string;
}

const VARIANT_STYLES: Record<NonNullable<BrandLogoProps["variant"]>, string> = {
  header: "w-[180px] xl:w-[200px] h-auto max-h-12 object-contain",
  "mobile-header": "w-[130px] sm:w-[150px] h-auto max-h-10 object-contain",
  footer: "w-[180px] sm:w-[200px] h-auto object-contain",
  drawer: "w-[140px] sm:w-[160px] h-auto object-contain",
  admin: "w-[150px] sm:w-[175px] h-auto max-h-9 object-contain",
  auth: "w-[160px] sm:w-[180px] h-auto object-contain",
  compact: "w-[120px] h-auto object-contain",
};

/**
 * Centralized Brand Logo component for Indicore Originals.
 * Uses the official mascot logo (`/indicore-logo.png`) with responsive dimensions
 * and Next.js Image optimization while maintaining aspect ratio (3:1).
 */
export function BrandLogo({
  className,
  variant = "header",
  priority = false,
  asLink = false,
  href = "/",
  onClick,
  width = 600,
  height = 200,
  alt = "Indicore Originals",
}: BrandLogoProps) {
  const imageElement = (
    <Image
      src="/indicore-logo.png"
      alt={alt}
      width={width}
      height={height}
      priority={priority}
      className={cn(VARIANT_STYLES[variant], className)}
    />
  );

  if (asLink) {
    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded-sm shrink-0"
        >
          {imageElement}
        </button>
      );
    }
    return (
      <Link
        href={href}
        className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded-sm shrink-0"
      >
        {imageElement}
      </Link>
    );
  }

  return imageElement;
}
