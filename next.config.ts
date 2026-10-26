import type { NextConfig } from "next";
import pkg from "./package.json" with { type: "json" };

// One id per build. The app compares it with the server's to offer a refresh after a deploy.
const buildId = (process.env.GIT_SHA || process.env.SOURCE_COMMIT || Date.now().toString(36)).slice(0, 12);
const dev = process.env.NODE_ENV !== "production";

// Next.js needs inline scripts to start the page, so scripts are limited to this site rather than by nonce.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Every screen shows one business's live payroll data, so pages render per request.
  cacheComponents: false,
  // A self-contained server for the Docker image (see Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  generateBuildId: async () => buildId,
  env: { NEXT_PUBLIC_BUILD_ID: buildId, NEXT_PUBLIC_APP_VERSION: pkg.version },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Signed-in pages and files hold payroll data: never keep them in a shared cache.
      { source: "/(app|admin|p)/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
