import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { createClient } from "@/lib/supabase/server";

/** Landing point of the magic link: exchanges the one-time code for a session cookie. */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/auth/callback">) {
  const { locale } = await ctx.params;
  const lang = hasLocale(locale) ? locale : "en";
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createClient();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(localePath(lang), request.url));
  }
  return NextResponse.redirect(new URL(`${localePath(lang, "/login")}?error=link`, request.url));
}
