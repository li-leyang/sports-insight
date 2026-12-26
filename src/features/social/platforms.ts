import type { SocialPlatform } from "@/lib/supabase/database.types";

export interface PlatformInfo {
  id: SocialPlatform;
  name: { en: string; zh: string };
  /** Short mark shown in the badge. */
  mark: string;
  /** Background of the card, matching the brand. */
  gradient: string;
  /** Profile URL from a handle, used when she didn't paste a link. */
  urlFromHandle: (handle: string) => string;
}

const clean = (handle: string) => encodeURIComponent(handle.trim().replace(/^@/, ""));

export const platforms: PlatformInfo[] = [
  {
    id: "rednote",
    name: { en: "Rednote", zh: "小红书" },
    mark: "小红书",
    gradient: "linear-gradient(135deg, #ff2442, #ff6b81)",
    urlFromHandle: (h) => `https://www.xiaohongshu.com/search_result?keyword=${clean(h)}`,
  },
  {
    id: "instagram",
    name: { en: "Instagram", zh: "Instagram" },
    mark: "IG",
    gradient: "linear-gradient(135deg, #833ab4, #fd1d1d 55%, #fcb045)",
    urlFromHandle: (h) => `https://www.instagram.com/${clean(h)}/`,
  },
  {
    id: "weibo",
    name: { en: "Weibo", zh: "微博" },
    mark: "微博",
    gradient: "linear-gradient(135deg, #e6162d, #ff8200)",
    urlFromHandle: (h) => `https://weibo.com/n/${clean(h)}`,
  },
  {
    id: "tiktok",
    name: { en: "TikTok", zh: "TikTok" },
    mark: "TikTok",
    gradient: "linear-gradient(135deg, #111111, #25f4ee33 50%, #fe2c5555)",
    urlFromHandle: (h) => `https://www.tiktok.com/@${clean(h)}`,
  },
];

export interface SocialAccount {
  platform: SocialPlatform;
  handle?: string;
  profileUrl?: string;
  followers?: number;
  followersUpdatedAt?: string;
}

export function accountUrl(platform: PlatformInfo, account?: SocialAccount): string | undefined {
  if (account?.profileUrl) return account.profileUrl;
  return account?.handle ? platform.urlFromHandle(account.handle) : undefined;
}
