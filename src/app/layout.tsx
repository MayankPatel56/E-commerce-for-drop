import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { CartProvider } from "@/context/cart-context";
import { Preloader } from '@/components/Preloader';
import { TrackingInit } from "@/components/store/tracking-init";

// Safe fallback so a missing NEXT_PUBLIC_SITE_URL never produces an
// undefined URL (which would break metadataBase / absolute URL building).
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.indicoreoriginals.me";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Indicore Originals — The Unique Products",
  description:
    "Shop curated products from Indicore Originals. Modern, mobile-first e-commerce platform with COD payment.",
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
     <CartProvider>
        <Preloader />
        {children}
        <Toaster />
        <TrackingInit />
      </CartProvider>
      </body>
    </html>
  );
}