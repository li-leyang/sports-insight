"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasLocale, type Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { status: "idle" } | { status: "sent"; email: string } | { status: "error" };

const emailSchema = z.email().max(254);

/** Emails a one-time sign-in link. */
export async function sendMagicLink(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = emailSchema.safeParse(String(form.get("email") ?? "").trim());
  const locale = String(form.get("locale"));
  const supabase = await createClient();
  if (!email.success || !supabase || !hasLocale(locale)) return { status: "error" };

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}${localePath(locale, "/auth/callback")}` },
  });
  return error ? { status: "error" } : { status: "sent", email: email.data };
}

export async function signOut(locale: Locale) {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect(localePath(locale, "/login"));
}
