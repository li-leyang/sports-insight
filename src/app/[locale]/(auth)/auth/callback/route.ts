import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "@/i18n/config";
import { localePath, safeNextPath } from "@/i18n/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * The emailed links the site accepts: account confirmation, password reset, an invite from the dashboard and an
 * email change. Not one-time sign-in links ("email", "magiclink"): signing in always takes the password, so such
 * a link, even one asked for straight from Supabase's API, is turned away here.
 */
const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "recovery", "email_change"];

/**
 * Landing point of every emailed link: account confirmation and password reset.
 * A password reset link signs the user in and always opens the "set a new password" page.
 * Supports both link styles:
 * - `token_hash` + `type` (our email template): works even when the link is opened on another device.
 * - `code` (Supabase's default template): must be opened in the browser that asked for the link.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/auth/callback">) {
  const { locale } = await ctx.params;
  const lang = hasLocale(locale) ? locale : "en";
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"), lang);
  const supabase = await createClient();

  if (supabase) {
    const tokenHash = params.get("token_hash");
    const type = params.get("type") as EmailOtpType | null;
    const code = params.get("code");
    const { error } =
      tokenHash && type && OTP_TYPES.includes(type)
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        : code
          ? await supabase.auth.exchangeCodeForSession(code)
          : { error: new Error("No sign-in token") };
    if (!error) {
      const landing = type === "recovery" ? localePath(lang, "/auth/reset-password") : next;
      return NextResponse.redirect(new URL(landing, request.url));
    }
  }
  return NextResponse.redirect(new URL(`${localePath(lang, "/login")}?error=link`, request.url));
}
