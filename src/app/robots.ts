import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
  return {
    rules: { userAgent: "*", allow: ["/", "/privacy", "/terms", "/signup"], disallow: ["/app", "/admin", "/p/", "/api", "/set-password"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
