import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The floating dev badge covers the phone tab bar; errors still show as an overlay.
  devIndicators: false,
  images: {
    remotePatterns: [new URL("https://a.espncdn.com/**")],
    // Set NEXT_IMAGE_UNOPTIMIZED=1 where the server can't reach the image host directly
    // (for example behind a restrictive local proxy). Production keeps optimization on.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "1",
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
