import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js developer badge so it does not cover the Log out button in demos.
  devIndicators: false,
  // Every page talks to the Django API from the browser, so the portal
  // needs no special server features.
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
