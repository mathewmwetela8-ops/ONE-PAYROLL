import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
  return ["", "/signup", "/privacy", "/terms"].map((p) => ({ url: `${base}${p}`, changeFrequency: "monthly", priority: p ? 0.5 : 1 }));
}
