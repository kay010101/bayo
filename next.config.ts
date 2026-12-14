import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering for the MVP: pages read the database per request.
  serverExternalPackages: ["sharp"],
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
