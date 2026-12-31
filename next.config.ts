import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/security/csp";

/** Baseline security headers, the same on every response (docs/ARCHITECTURE.md, "Security"). */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      development: process.env.NODE_ENV === "development",
      preview: process.env.VERCEL_ENV === "preview",
    }),
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The dev badge would sit on top of the mobile bottom navigation. Error overlays still appear.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Memories became the Canvas, and the Canvas gave way to the coloring book: old links and
  // bookmarks still arrive. Not permanent: browsers would remember it if the Canvas came back.
  async redirects() {
    return [
      ...["memories", "canvas"].map((old) => ({
        source: `/:lang(en|fr)/${old}`,
        destination: "/:lang/coloring",
        permanent: false,
      })),
      // My creations became the coloring book's first page (finished ones have their own).
      { source: "/:lang(en|fr)/coloring/creations", destination: "/:lang/coloring", permanent: false },
      { source: "/:lang(en|fr)/world/:path*", destination: "/:lang/tree", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
