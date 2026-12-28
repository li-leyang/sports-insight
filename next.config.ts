import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The floating dev badge covers the phone tab bar; errors still show as an overlay.
  devIndicators: false,
  images: {
    remotePatterns: [new URL("https://a.espncdn.com/**")],
    // ESPN resizes its own images, so Vercel's image optimization (billed per transformation) is never used.
    loader: "custom",
    loaderFile: "./src/lib/images/espn-loader.ts",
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
