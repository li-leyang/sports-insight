import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

/**
 * Refreshes the Supabase auth token so Server Components see a valid session, and reports whether
 * there is one. `redirect` keeps any refreshed cookies when the proxy sends the browser elsewhere.
 */
export async function refreshSession(request: NextRequest): Promise<{
  response: NextResponse;
  signedIn: boolean;
  redirect: (url: URL) => NextResponse;
}> {
  let response = NextResponse.next({ request });
  const withCookies = (url: URL) => {
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };
  const env = getSupabaseEnv();
  if (!env) return { response, signedIn: false, redirect: withCookies };

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  // Validates and, if needed, refreshes the token. Do not remove.
  const { data } = await supabase.auth.getClaims();
  return { response, signedIn: Boolean(data?.claims?.sub), redirect: withCookies };
}
