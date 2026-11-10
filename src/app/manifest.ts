import type { MetadataRoute } from "next";

// Makes OnePayroll installable: "Add to Home screen" on phones, "Install app" in Chrome and Edge on computers.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "OnePayroll by One Digital",
    short_name: "OnePayroll",
    description: "Payroll for Zambian businesses: PAYE, NAPSA, NHIMA, casual workers and mobile money.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0E3B2E",
    theme_color: "#2FCB74",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Daily register", url: "/app/register", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Pay runs", url: "/app/runs", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Report a problem", url: "/app/help", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
