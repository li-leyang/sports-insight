import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, LOCALE_COOKIE } from "@/i18n/config";
import { refreshSession } from "@/lib/supabase/proxy";

/**
 * 1. Sends paths without a language prefix to the remembered language (English by default).
 * 2. Keeps the Supabase sign-in session fresh.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (!hasLocale(first)) {
    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    const locale = hasLocale(saved) ? saved : defaultLocale;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }

  return refreshSession(request);
}

export const config = {
  // Skip Next internals, API routes and files with an extension (images, icons, manifest).
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
