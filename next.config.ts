import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering for the MVP: pages read the database per request.
  serverExternalPackages: ["sharp", "harfbuzzjs", "web-push"],
  // Share-card renderer reads these at runtime: ship them with the /og functions.
  outputFileTracingIncludes: {
    "/og/**": [
      "./node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-{arabic,latin}-{400,600,700}-normal.woff",
      "./node_modules/harfbuzzjs/dist/*.wasm",
    ],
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
