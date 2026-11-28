import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "origin-when-cross-origin",
  },
  {
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "img-src 'self' data: blob: https://*.supabase.co https://*.supabase.in",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' https://fonts.gstatic.com",
      "connect-src 'self' https://*.supabase.co https://*.supabase.in",
      "frame-ancestors 'self'",
    ].join("; "),
  },
];

const nextConfig = {
  typescript: {
    // strict: true removed to allow clean builds after all TS errors fixed
  },

  reactStrictMode: false,

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "gefenowenqvlhbrfnibl.supabase.co",
        pathname: "/storage/v1/object/public/product-images/**",
      },
    ],
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
        ],
      },
      {
        source: "/api/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
        ],
      },
    ];
  },

  // ✅ Redirects added here
  async redirects() {
    return [
      {
        source: "/home",
        destination: "/",
        permanent: true,
      },
      {
        source: "/customer/dashboard",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/customer/orders",
        destination: "/account/orders",
        permanent: true,
      },
      {
        source: "/customer/wishlist",
        destination: "/account/wishlist",
        permanent: true,
      },
      {
        source: "/customer/reviews",
        destination: "/account/reviews",
        permanent: true,
      },
      {
        source: "/customer/profile",
        destination: "/account/profile",
        permanent: true,
      },
    ];
  },
} satisfies NextConfig;

export default nextConfig;