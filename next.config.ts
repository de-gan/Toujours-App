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
  // Memories became the Canvas: old links and bookmarks still arrive.
  async redirects() {
    return [{ source: "/:lang(en|fr)/memories", destination: "/:lang/canvas", permanent: true }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
