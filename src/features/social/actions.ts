"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";

export type SocialFormState = { ok: boolean; error?: boolean };

const schema = z.object({
  platform: z.enum(["rednote", "instagram", "weibo", "tiktok"]),
  handle: z
    .string()
    .trim()
    .max(100)
    .transform((v) => v || null),
  profile_url: z.union([z.url({ protocol: /^https$/ }).max(500), z.literal("")]).transform((v) => v || null),
  followers: z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .pipe(z.union([z.literal(""), z.string().regex(/^\d{1,12}$/)]))
    .transform((v) => (v ? Number(v) : null)),
});

export async function saveSocialAccount(_prev: SocialFormState, form: FormData): Promise<SocialFormState> {
  const parsed = schema.safeParse({
    platform: form.get("platform"),
    handle: form.get("handle") ?? "",
    profile_url: form.get("profile_url") ?? "",
    followers: form.get("followers") ?? "",
  });
  if (!parsed.success) return { ok: false, error: true };
  const { user, supabase } = await requireUserClient();
  const { error } = await supabase.from("social_accounts").upsert({
    user_id: user.id,
    ...parsed.data,
    followers_updated_at: parsed.data.followers === null ? null : new Date().toISOString(),
  });
  if (error) return { ok: false, error: true };
  revalidatePath("/[locale]/social", "page");
  return { ok: true };
}
