import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright chạy dev server qua 127.0.0.1 thay vì localhost.
  allowedDevOrigins: ["127.0.0.1"],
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
