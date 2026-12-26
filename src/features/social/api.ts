import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { SocialAccount } from "./platforms";

export async function getSocialAccounts(): Promise<SocialAccount[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("social_accounts")
    .select("platform, handle, profile_url, followers, followers_updated_at");
  if (error) throw new Error(`Could not load social accounts: ${error.message}`);
  return (data ?? []).map((a) => ({
    platform: a.platform,
    handle: a.handle ?? undefined,
    profileUrl: a.profile_url ?? undefined,
    followers: a.followers ?? undefined,
    followersUpdatedAt: a.followers_updated_at ?? undefined,
  }));
}
