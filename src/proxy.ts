import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, LOCALE_COOKIE } from "@/i18n/config";
import { localePath, safeNextPath } from "@/i18n/paths";
import { refreshSession } from "@/lib/supabase/proxy";

/**
 * Pages anyone can open: the sign-in page, the emailed link's landing route, the offline page, and the privacy
 * policy and terms (Google's OAuth consent screen links them, so they must open signed out).
 */
const PUBLIC_PAGES = new Set(["login", "auth", "offline", "privacy", "terms"]);

/**
 * 1. Sends paths without a language prefix to the remembered language (English by default).
 * 2. Keeps the Supabase sign-in session fresh.
 * 3. Sends signed-out visitors to the sign-in page, and signed-in ones away from it.
 *    Pages check again on the server (see `(app)/layout.tsx`); this just saves a round trip.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, first, section] = pathname.split("/");

  if (!hasLocale(first)) {
    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    const locale = hasLocale(saved) ? saved : defaultLocale;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }

  const { response, signedIn, redirect } = await refreshSession(request);
  const isPublic = PUBLIC_PAGES.has(section ?? "");
  if (!signedIn && !isPublic) {
    const url = new URL(localePath(first, "/login"), request.url);
    if (pathname !== localePath(first)) url.searchParams.set("next", pathname + search);
    return redirect(url);
  }
  if (signedIn && section === "login") {
    return redirect(new URL(safeNextPath(request.nextUrl.searchParams.get("next"), first), request.url));
  }
  return response;
}

export const config = {
  // Skip Next internals, API routes and files with an extension (images, icons, manifest).
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
