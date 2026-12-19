import type { MetadataRoute } from "next";

// Step 7.6: installable on the home screen; opens straight into the athlete's day.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Own The Set",
    short_name: "Own The Set",
    description: "Plan treningowy od trenera, logowanie serii i podpowiedzi ciężaru.",
    lang: "pl",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0e0f0c",
    theme_color: "#0e0f0c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
