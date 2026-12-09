import type { MetadataRoute } from "next";

/**
 * PWA manifest. Phase 1 makes the app installable; offline support and push
 * (service worker, push_subscriptions) come later: see FRONTEND_ARCHITECTURE.md.
 * Names stay "Toujours" in both languages, so a single manifest suffices.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Toujours",
    short_name: "Toujours",
    description: "A private place for the two of you. Un endroit privé, rien que pour vous deux.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f4ee",
    theme_color: "#f7f4ee",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
