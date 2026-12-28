/**
 * next/image's loader: ESPN's own resizer (`a.espncdn.com/combiner/i`) scales every image, so none goes
 * through Vercel's image optimization, whose free tier counts each transformation. All images are ESPN
 * headshots and team logos (see `remotePatterns` in next.config.ts); anything else is used as is.
 */
import type { ImageLoaderProps } from "next/image";

const HOST = "a.espncdn.com";

export default function espnLoader({ src, width }: ImageLoaderProps): string {
  const url = new URL(src, `https://${HOST}`);
  if (url.hostname !== HOST || !url.pathname.startsWith("/i/")) return src;
  // Width only: the resizer keeps the aspect ratio, so a 600x436 headshot asked at 96 is 96x70.
  return `https://${HOST}/combiner/i?img=${encodeURIComponent(url.pathname)}&w=${width}`;
}
