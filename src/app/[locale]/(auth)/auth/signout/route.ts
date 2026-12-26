import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs out and returns to the sign-in page. Used when a signed-in email is no longer on the allowlist,
 * so the sign-in page can explain why instead of bouncing back and forth.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/auth/signout">) {
  const { locale } = await ctx.params;
  const lang = hasLocale(locale) ? locale : "en";
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  const reason = request.nextUrl.searchParams.get("reason") === "notAllowed" ? "?error=notAllowed" : "";
  return NextResponse.redirect(new URL(`${localePath(lang, "/login")}${reason}`, request.url));
}
