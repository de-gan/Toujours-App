import type { NextConfig } from "next";

/**
 * Baseline security headers. A nonce-based Content-Security-Policy is planned
 * with the auth phase (see docs/FRONTEND_ARCHITECTURE.md, "Security").
 */
const securityHeaders = [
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
