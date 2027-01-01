import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { resolveBuild } from "./scripts/lib/version.mjs";

/**
 * The version this build shows (see scripts/lib/version.mjs), worked out once: the config is loaded again by
 * build workers, which inherit these and so all agree, build time included.
 */
function pinBuildInfo(dev: boolean) {
  if (!process.env.NEXT_PUBLIC_APP_VERSION) {
    const { version, sha } = resolveBuild({ dev });
    process.env.NEXT_PUBLIC_APP_VERSION = version;
    process.env.NEXT_PUBLIC_APP_COMMIT = sha ?? "";
    process.env.NEXT_PUBLIC_APP_BUILT_AT = new Date().toISOString();
  }
  return {
    NEXT_PUBLIC_APP_VERSION: process.env.NEXT_PUBLIC_APP_VERSION,
    NEXT_PUBLIC_APP_COMMIT: process.env.NEXT_PUBLIC_APP_COMMIT ?? "",
    NEXT_PUBLIC_APP_BUILT_AT: process.env.NEXT_PUBLIC_APP_BUILT_AT ?? "",
    // Names this build for the service worker, so each deploy (even a redeploy of one release) is a new
    // worker (see src/app/sw.js).
    SW_BUILD_ID: `${process.env.NEXT_PUBLIC_APP_VERSION}+${process.env.NEXT_PUBLIC_APP_BUILT_AT}`,
  };
}

const nextConfig = (phase: string): NextConfig => ({
  env: pinBuildInfo(phase === PHASE_DEVELOPMENT_SERVER),
  cacheComponents: true,
  partialPrefetching: true,
  // The floating dev badge covers the phone tab bar; errors still show as an overlay.
  devIndicators: false,
  // Saved booking emails (.eml) can be uploaded on Trips; Vercel caps a request at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // The sign-in page's video and posters (public/login-video/v1/): a new cut goes in a new folder, so a year's
  // immutable caching never serves a stale file.
  async headers() {
    return [
      {
        source: "/login-video/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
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
});

export default nextConfig;
