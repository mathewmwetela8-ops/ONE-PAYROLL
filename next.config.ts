import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows one business's live payroll data, so pages render per request.
  cacheComponents: false,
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
