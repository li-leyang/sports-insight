"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasLocale, type Locale } from "@/i18n/config";
import { localePath, safeNextPath } from "@/i18n/paths";
import { isEmailAllowed } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SignInState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "notAllowed"; email: string }
  | { status: "rateLimited" }
  | { status: "error" };

const emailSchema = z.email().max(254);

/** Emails a one-time sign-in link to an allowlisted address. The database refuses other sign-ups as well. */
export async function sendMagicLink(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = emailSchema.safeParse(String(form.get("email") ?? "").trim());
  const locale = String(form.get("locale"));
  const supabase = await createClient();
  if (!email.success || !supabase || !hasLocale(locale)) return { status: "error" };

  const address = email.data.toLowerCase();
  if (!(await isEmailAllowed(address))) return { status: "notAllowed", email: address };

  const next = safeNextPath(String(form.get("next") ?? ""), locale);
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const callback = new URL(`${origin}${localePath(locale, "/auth/callback")}`);
  callback.searchParams.set("next", next);
  const { error } = await supabase.auth.signInWithOtp({
    email: address,
    options: { emailRedirectTo: callback.toString() },
  });
  if (!error) return { status: "sent", email: address };
  console.error("Sign-in link failed:", error.code ?? error.status, error.message);
  // Too many emails, either for this address or for the project's email sender.
  return error.status === 429 || error.code === "over_email_send_rate_limit"
    ? { status: "rateLimited" }
    : { status: "error" };
}

export async function signOut(locale: Locale) {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect(localePath(locale, "/login"));
}
