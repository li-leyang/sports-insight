"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasLocale, type Locale } from "@/i18n/config";
import { localePath, safeNextPath } from "@/i18n/paths";
import { getCurrentUser, isEmailAllowed } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PASSWORD_MAX, PASSWORD_MIN } from "./password";

/** What the sign-in card shows after a submit. One shape for every form on it. */
export type AuthState =
  | { status: "idle" }
  /** An email is on its way: a sign-in link, an account confirmation or a password reset. */
  | { status: "sent"; email: string; kind: "link" | "confirm" | "reset" }
  | { status: "notAllowed"; email: string }
  | { status: "invalidCredentials" }
  | { status: "notConfirmed"; email: string }
  | { status: "exists"; email: string }
  | { status: "weakPassword" }
  | { status: "mismatch" }
  | { status: "rateLimited" }
  | { status: "error" };

export type PasswordState =
  | { status: "idle" }
  | { status: "saved"; at: number }
  | { status: "weakPassword" }
  | { status: "mismatch" }
  | { status: "samePassword" }
  | { status: "signedOut" }
  | { status: "rateLimited" }
  | { status: "error" };

const emailSchema = z.email().max(254);
const passwordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

type AuthError = { code?: string; status?: number; message: string };

/** The email, language and landing page every sign-in form posts, or undefined if they're malformed. */
async function readForm(form: FormData) {
  const email = emailSchema.safeParse(String(form.get("email") ?? "").trim());
  const locale = String(form.get("locale"));
  const supabase = await createClient();
  if (!email.success || !supabase || !hasLocale(locale)) return undefined;
  return {
    supabase,
    locale,
    email: email.data.toLowerCase(),
    next: safeNextPath(String(form.get("next") ?? ""), locale),
  };
}

/** The emailed link's landing route, absolute, carrying where to go once it is opened. */
async function callbackUrl(locale: Locale, next: string): Promise<string> {
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const url = new URL(`${origin}${localePath(locale, "/auth/callback")}`);
  url.searchParams.set("next", next);
  return url.toString();
}

/** Maps the Supabase errors shared by every form; anything unexpected is logged and shown as a generic error. */
function commonError(error: AuthError, what: string): { status: "weakPassword" | "rateLimited" | "error" } {
  if (error.code === "weak_password") return { status: "weakPassword" };
  // Too many emails or attempts, either for this address or for the whole project.
  if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")
    return { status: "rateLimited" };
  console.error(`${what} failed:`, error.code ?? error.status, error.message);
  return { status: "error" };
}

/** Emails a one-time sign-in link to an allowlisted address. The database refuses other sign-ups as well. */
export async function sendMagicLink(_prev: AuthState, form: FormData): Promise<AuthState> {
  const input = await readForm(form);
  if (!input) return { status: "error" };
  const { supabase, locale, email, next } = input;
  if (!(await isEmailAllowed(email))) return { status: "notAllowed", email };

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: await callbackUrl(locale, next) },
  });
  return error ? commonError(error, "Sign-in link") : { status: "sent", email, kind: "link" };
}

/** Signs in with email and password, then goes to `next`. */
export async function signInWithPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const input = await readForm(form);
  const password = String(form.get("password") ?? "");
  if (!input || !password) return { status: "error" };
  const { supabase, email, next } = input;
  if (!(await isEmailAllowed(email))) return { status: "notAllowed", email };

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.code === "invalid_credentials") return { status: "invalidCredentials" };
  if (error?.code === "email_not_confirmed") return { status: "notConfirmed", email };
  if (error) return commonError(error, "Password sign-in");
  redirect(next);
}

/**
 * Creates an account with a password for an allowlisted email. When the project asks new users to confirm
 * their email, Supabase sends a confirmation link instead of signing in right away.
 */
export async function signUpWithPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const input = await readForm(form);
  if (!input) return { status: "error" };
  const password = String(form.get("password") ?? "");
  if (!passwordSchema.safeParse(password).success) return { status: "weakPassword" };
  if (password !== form.get("confirm")) return { status: "mismatch" };
  const { supabase, locale, email, next } = input;
  if (!(await isEmailAllowed(email))) return { status: "notAllowed", email };

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: await callbackUrl(locale, next) },
  });
  if (error?.code === "user_already_exists" || error?.code === "email_exists") return { status: "exists", email };
  if (error) return commonError(error, "Sign-up");
  // With confirmations on, an existing account comes back as a placeholder user with no identities.
  if (data.user && data.user.identities?.length === 0) return { status: "exists", email };
  if (!data.session) return { status: "sent", email, kind: "confirm" };
  redirect(next);
}

/** Emails a link that signs the user in and opens the "set a new password" page. */
export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const input = await readForm(form);
  if (!input) return { status: "error" };
  const { supabase, locale, email } = input;
  if (!(await isEmailAllowed(email))) return { status: "notAllowed", email };

  // The callback sends recovery links to the reset page, whatever `next` says.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await callbackUrl(locale, localePath(locale)),
  });
  return error ? commonError(error, "Password reset") : { status: "sent", email, kind: "reset" };
}

/**
 * Sets a new password for the signed-in user, from the reset page (then goes home) or from Profile
 * (then says it's saved).
 */
export async function updatePassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const locale = String(form.get("locale"));
  const password = String(form.get("password") ?? "");
  const supabase = await createClient();
  if (!supabase || !hasLocale(locale)) return { status: "error" };
  if (!passwordSchema.safeParse(password).success) return { status: "weakPassword" };
  if (password !== form.get("confirm")) return { status: "mismatch" };
  if (!(await getCurrentUser())) return { status: "signedOut" };

  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") return { status: "samePassword" };
  if (error) return commonError(error, "Password change");
  if (form.get("then") === "home") redirect(localePath(locale));
  return { status: "saved", at: Date.now() };
}

export async function signOut(locale: Locale) {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect(localePath(locale, "/login"));
}
