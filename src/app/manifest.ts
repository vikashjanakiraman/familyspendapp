import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FamilySpend — Group Expense Tracker",
    short_name: "FamilySpend",
    description:
      "Simple, mobile-first multi-group expense tracker and spending analytics.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8f6",
    theme_color: "#15803d",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
